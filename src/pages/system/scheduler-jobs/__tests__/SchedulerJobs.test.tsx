/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { getMock, postMock } = vi.hoisted(() => ({
  getMock: vi.fn(),
  postMock: vi.fn(),
}))

vi.mock('@/lib/axios', () => ({ default: { get: getMock, post: postMock } }))

import SchedulerJobs from '../SchedulerJobs'

const job = (jobId: number, displayName: string, currentlyRunning = false) => ({
  jobId,
  displayName,
  currentlyRunning,
  active: true,
})

// The list for v1/jobs, the single job for v1/jobs/<id>, and a running scheduler
const serveJobs = (...jobs: ReturnType<typeof job>[]) =>
  getMock.mockImplementation((url: string) =>
    Promise.resolve({
      data:
        url === 'v1/scheduler'
          ? { active: true }
          : url === 'v1/jobs'
            ? jobs
            : jobs.find(j => url.endsWith(`/${j.jobId}`)),
    })
  )

// Row order: the header checkbox, then one per job
const checkboxes = () => screen.getAllByRole('checkbox')
const runButton = () =>
  screen.getByRole('button', { name: /run ?selected/i }) as HTMLButtonElement

const confirmButton = () =>
  screen.getByRole('button', { name: 'Run Jobs' }) as HTMLButtonElement

const startRun = () => {
  fireEvent.click(runButton())
  fireEvent.click(confirmButton())
}

async function renderJobs() {
  render(
    <MemoryRouter>
      <SchedulerJobs />
    </MemoryRouter>
  )
  await waitFor(() => expect(checkboxes().length).toBeGreaterThan(1))
}

describe('SchedulerJobs selection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    postMock.mockResolvedValue({})
  })

  afterEach(() => {
    cleanup()
  })

  it('does not let a running job be selected', async () => {
    serveJobs(job(1, 'Idle'), job(2, 'Busy', true))
    await renderJobs()

    const running = checkboxes()[2] as HTMLButtonElement
    expect(running.disabled).toBe(true)
    fireEvent.click(running)
    expect(running.getAttribute('aria-checked')).toBe('false')
    expect(runButton().disabled).toBe(true)
  })

  it('leaves running jobs out of select all and shows it as checked', async () => {
    serveJobs(job(1, 'Idle'), job(2, 'Busy', true), job(3, 'Waiting'))
    await renderJobs()

    fireEvent.click(checkboxes()[0])
    expect(checkboxes()[0].getAttribute('aria-checked')).toBe('true')
    expect(checkboxes()[2].getAttribute('aria-checked')).toBe('false')

    startRun()
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(2))
    expect(postMock.mock.calls.map(c => c[0])).toEqual([
      'v1/jobs/1',
      'v1/jobs/3',
    ])
  })

  it('keeps select all unchecked and disabled when every job is running', async () => {
    serveJobs(job(1, 'Busy', true))
    await renderJobs()

    const all = checkboxes()[0] as HTMLButtonElement
    expect(all.disabled).toBe(true)
    expect(all.getAttribute('aria-checked')).toBe('false')
  })

  it('drops a selected job that a refresh reports as running', async () => {
    serveJobs(job(1, 'Idle'))
    await renderJobs()
    fireEvent.click(checkboxes()[1])
    expect(runButton().disabled).toBe(false)

    serveJobs(job(1, 'Idle', true))
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }))

    await waitFor(() => expect(runButton().disabled).toBe(true))
    expect(checkboxes()[1].getAttribute('aria-checked')).toBe('false')
  })

  it('ignores an older refresh that finishes after a newer one', async () => {
    serveJobs(job(1, 'Idle'))
    await renderJobs()

    let finishOlder: (res: { data: unknown }) => void = () => {}
    getMock.mockReturnValueOnce(
      new Promise(resolve => {
        finishOlder = resolve
      })
    )
    const refresh = screen.getByRole('button', { name: /refresh/i })
    fireEvent.click(refresh)
    fireEvent.click(refresh)
    // Each load asks for the jobs and the scheduler status
    await waitFor(() => expect(getMock).toHaveBeenCalledTimes(6))
    fireEvent.click(checkboxes()[1])

    await act(async () => finishOlder({ data: [job(1, 'Idle', true)] }))

    expect(checkboxes()[1].getAttribute('aria-checked')).toBe('true')
    expect(runButton().disabled).toBe(false)
  })

  it('does not start a selected job that is running by the time its turn comes', async () => {
    serveJobs(job(1, 'First'), job(2, 'Second'))
    await renderJobs()
    fireEvent.click(checkboxes()[1])
    fireEvent.click(checkboxes()[2])

    serveJobs(job(1, 'First'), job(2, 'Second', true))
    startRun()

    await waitFor(() =>
      expect(screen.getByText('Second: is already running')).toBeTruthy()
    )
    expect(postMock).toHaveBeenCalledTimes(1)
    expect(postMock).toHaveBeenCalledWith(
      'v1/jobs/1',
      {},
      expect.objectContaining({ params: { command: 'executeJob' } })
    )
  })

  it('runs nothing once another tab has switched tenant', async () => {
    serveJobs(job(1, 'First'), job(2, 'Second'))
    await renderJobs()
    fireEvent.click(checkboxes()[0])

    localStorage.setItem('mifosTenant', 'another')
    startRun()

    await screen.findByText(
      'The server or tenant changed in another tab. Refresh the list.'
    )
    // No job is looked up on the other tenant, and no reload replaces the list
    expect(getMock).toHaveBeenCalledTimes(2)
    expect(postMock).not.toHaveBeenCalled()
  })

  it('does not start a job when the tenant changes during its status check', async () => {
    serveJobs(job(1, 'First'), job(2, 'Second'))
    await renderJobs()
    fireEvent.click(checkboxes()[0])

    getMock.mockImplementationOnce(() => {
      localStorage.setItem('mifosTenant', 'another')
      return Promise.resolve({ data: job(1, 'First') })
    })
    startRun()

    await screen.findByText(
      'The server or tenant changed in another tab. Refresh the list.'
    )
    expect(getMock).toHaveBeenCalledTimes(3)
    expect(postMock).not.toHaveBeenCalled()
  })

  it('keeps a job found running unselectable when the last refresh fails', async () => {
    serveJobs(job(1, 'First'))
    await renderJobs()
    fireEvent.click(checkboxes()[1])

    getMock.mockImplementation((url: string) =>
      url === 'v1/jobs/1'
        ? Promise.resolve({ data: job(1, 'First', true) })
        : Promise.reject(new Error('offline'))
    )
    startRun()

    // The status check, then both requests of the failed refresh
    await waitFor(() => expect(getMock).toHaveBeenCalledTimes(5))
    await waitFor(() =>
      expect(checkboxes()[1]).toHaveProperty('disabled', true)
    )
    expect(checkboxes()[1].getAttribute('aria-checked')).toBe('false')
    expect(runButton().disabled).toBe(true)
    expect(postMock).not.toHaveBeenCalled()
    // The failed refresh does not hide why the job was skipped
    expect(screen.getByText('First: is already running')).toBeTruthy()
  })

  it('clears the changed-target warning of a run once a refresh succeeds', async () => {
    serveJobs(job(1, 'First'))
    await renderJobs()
    fireEvent.click(checkboxes()[1])

    localStorage.setItem('mifosTenant', 'another')
    startRun()
    await screen.findByText(/changed in another tab/)

    // Back on the tenant the list came from
    localStorage.removeItem('mifosTenant')
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }))
    await waitFor(() =>
      expect(screen.queryByText(/changed in another tab/)).toBeNull()
    )
  })

  it('reports a job whose status check fails and still runs the next one', async () => {
    serveJobs(job(1, 'First'), job(2, 'Second'))
    await renderJobs()
    fireEvent.click(checkboxes()[0])
    getMock.mockRejectedValueOnce(new Error('offline'))
    startRun()

    await screen.findByText('First: could not be started')
    expect(postMock.mock.calls.map(c => c[0])).toEqual(['v1/jobs/2'])
  })

  it('selects only the jobs the filter shows', async () => {
    serveJobs(job(1, 'First'), job(2, 'Second'))
    await renderJobs()
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'second' },
    })
    fireEvent.click(checkboxes()[0])
    startRun()

    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(1))
    expect(postMock.mock.calls[0][0]).toBe('v1/jobs/2')
  })

  it('leaves the scheduler alone once another tab has switched tenant', async () => {
    serveJobs(job(1, 'First'))
    await renderJobs()

    localStorage.setItem('mifosTenant', 'another')
    fireEvent.click(screen.getByRole('button', { name: /suspend scheduler/i }))

    await waitFor(() =>
      expect(
        screen.getByText(new RegExp('changed in another tab'))
      ).toBeTruthy()
    )
    expect(postMock).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /refresh/i }))
    await waitFor(() =>
      expect(screen.queryByText(/changed in another tab/)).toBeNull()
    )
  })

  it('returns focus to the button that opened the dialog', async () => {
    serveJobs(job(1, 'First'))
    await renderJobs()
    fireEvent.click(checkboxes()[1])
    const opener = runButton()
    // A click does not focus the button, as in Safari
    fireEvent.click(opener)
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))

    await waitFor(() => expect(document.activeElement).toBe(opener))
  })

  it('focuses the filter when the opening button is disabled', async () => {
    serveJobs(job(1, 'First'))
    await renderJobs()
    fireEvent.click(checkboxes()[1])
    postMock.mockReturnValueOnce(new Promise<void>(() => {}))
    startRun()

    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('textbox'))
    )
  })

  it('disables Refresh while a run is in progress', async () => {
    serveJobs(job(1, 'First'))
    await renderJobs()
    fireEvent.click(checkboxes()[1])
    postMock.mockReturnValueOnce(new Promise<void>(() => {}))
    startRun()

    expect(screen.getByRole('button', { name: /refresh/i })).toHaveProperty(
      'disabled',
      true
    )
  })

  it('clears results and errors when a refresh lands on another tenant', async () => {
    serveJobs(job(1, 'First'), job(2, 'Second'))
    await renderJobs()
    fireEvent.click(checkboxes()[0])
    postMock.mockRejectedValueOnce(new Error('refused'))
    startRun()
    await screen.findByText(/^Started 1/)
    expect(screen.getByText('First: could not be started')).toBeTruthy()

    localStorage.setItem('mifosTenant', 'another')
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }))

    await waitFor(() => expect(screen.queryByText(/^Started 1/)).toBeNull())
    expect(screen.queryByText('First: could not be started')).toBeNull()
  })

  it('drops the selection when a refresh lands on another tenant', async () => {
    serveJobs(job(1, 'First'))
    await renderJobs()
    fireEvent.click(checkboxes()[1])
    expect(runButton()).toHaveProperty('disabled', false)

    localStorage.setItem('mifosTenant', 'another')
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }))

    await waitFor(() => expect(runButton()).toHaveProperty('disabled', true))
  })
})

describe('SchedulerJobs run confirmation and error log', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    postMock.mockResolvedValue({})
  })

  afterEach(() => {
    cleanup()
  })

  const selectBothAndOpenDialog = async () => {
    getMock.mockImplementation((url: string) =>
      Promise.resolve({
        data:
          url === 'v1/jobs'
            ? [job(1, 'First'), job(2, 'Second')]
            : job(1, 'First'),
      })
    )
    await renderJobs()
    fireEvent.click(checkboxes()[0])
    fireEvent.click(runButton())
  }

  it('starts nothing when the confirmation is cancelled', async () => {
    await selectBothAndOpenDialog()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(postMock).not.toHaveBeenCalled()
  })

  it('runs only the jobs left checked, with their named parameters', async () => {
    await selectBothAndOpenDialog()
    // Dialog checkboxes, in list order: First, Second
    fireEvent.click(checkboxes()[1])
    const add = screen.getAllByRole('button', {
      name: /add parameter to/i,
    })[0]
    fireEvent.click(add)
    fireEvent.click(add)
    fireEvent.change(screen.getAllByLabelText('Parameter name')[0], {
      target: { value: 'officeId' },
    })
    fireEvent.change(screen.getAllByLabelText('Parameter value')[0], {
      target: { value: '1' },
    })

    fireEvent.click(confirmButton())

    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(1))
    expect(postMock).toHaveBeenCalledWith(
      'v1/jobs/1',
      { jobParameters: [{ parameterName: 'officeId', parameterValue: '1' }] },
      expect.objectContaining({ params: { command: 'executeJob' } })
    )
  })

  it('blocks the run while a parameter value has no name', async () => {
    await selectBothAndOpenDialog()
    fireEvent.click(
      screen.getAllByRole('button', { name: /add parameter to/i })[0]
    )
    fireEvent.change(screen.getByLabelText('Parameter value'), {
      target: { value: '1' },
    })
    expect(confirmButton().disabled).toBe(true)

    fireEvent.change(screen.getByLabelText('Parameter name'), {
      target: { value: ' officeId ' },
    })
    fireEvent.click(confirmButton())

    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(2))
    expect(postMock.mock.calls[0][1]).toEqual({
      jobParameters: [{ parameterName: 'officeId', parameterValue: '1' }],
    })
    expect(postMock.mock.calls[1][1]).toEqual({})
  })

  it('reports the started and the rejected job separately', async () => {
    postMock.mockImplementation((url: string) =>
      url === 'v1/jobs/2'
        ? Promise.reject(new Error('no'))
        : Promise.resolve({})
    )
    await selectBothAndOpenDialog()
    getMock.mockImplementation((url: string) =>
      Promise.resolve({
        data:
          url === 'v1/jobs'
            ? [job(1, 'First'), job(2, 'Second')]
            : url === 'v1/jobs/2'
              ? job(2, 'Second')
              : job(1, 'First'),
      })
    )

    fireEvent.click(confirmButton())

    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain('First')
    )
    expect(screen.getByRole('alert').textContent).toContain('Second')
  })

  it('opens the full error log of a failed run', async () => {
    getMock.mockResolvedValue({
      data: [
        {
          ...job(1, 'Broken'),
          lastRunHistory: {
            status: 'failed',
            jobRunErrorMessage: 'boom',
            jobRunErrorLog: 'java.lang.IllegalStateException: boom at Line 1',
          },
        },
      ],
    })
    await renderJobs()

    const opener = screen.getByRole('button', { name: /view error log of/i })
    fireEvent.click(opener)

    expect(screen.getByRole('dialog').textContent).toContain(
      'java.lang.IllegalStateException: boom at Line 1'
    )

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    await waitFor(() => expect(document.activeElement).toBe(opener))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
