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
vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  SchedulerApi: class {
    retrieveStatus = vi.fn().mockResolvedValue({ data: { active: true } })
  },
}))

import SchedulerJobs from '../SchedulerJobs'

const job = (jobId: number, displayName: string, currentlyRunning = false) => ({
  jobId,
  displayName,
  currentlyRunning,
  active: true,
})

const serveJobs = (...jobs: ReturnType<typeof job>[]) =>
  getMock.mockResolvedValue({ data: jobs })

// Row order: the header checkbox, then one per job
const checkboxes = () => screen.getAllByRole('checkbox')
const runButton = () =>
  screen.getByRole('button', { name: /run ?selected/i }) as HTMLButtonElement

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

    fireEvent.click(runButton())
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
    await waitFor(() => expect(getMock).toHaveBeenCalledTimes(3))
    fireEvent.click(checkboxes()[1])

    await act(async () => finishOlder({ data: [job(1, 'Idle', true)] }))

    expect(checkboxes()[1].getAttribute('aria-checked')).toBe('true')
    expect(runButton().disabled).toBe(false)
  })
})
