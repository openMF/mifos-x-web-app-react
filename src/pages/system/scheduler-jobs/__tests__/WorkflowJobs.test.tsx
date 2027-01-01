/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { StrictMode } from 'react'
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { getMock, putMock } = vi.hoisted(() => ({
  getMock: vi.fn(),
  putMock: vi.fn(),
}))

vi.mock('@/lib/axios', () => ({ default: { get: getMock, put: putMock } }))

// The Radix select needs a real browser; a native one is enough here
vi.mock('@/components/ui/select', () => ({
  Select: ({
    value,
    onValueChange,
    disabled,
    children,
  }: {
    disabled?: boolean
    value: string
    onValueChange: (v: string) => void
    children: React.ReactNode
  }) => (
    <select
      value={value}
      disabled={disabled}
      onChange={e => onValueChange(e.target.value)}
    >
      <option value="" />
      {children}
    </select>
  ),
  SelectTrigger: (props: React.ComponentProps<'button'>) => (
    <button type="button" {...props} />
  ),
  SelectValue: () => null,
  SelectContent: ({ children }: { children: React.ReactNode }) => children,
  SelectItem: ({
    value,
    children,
  }: {
    value: string
    children: React.ReactNode
  }) => <option value={value}>{children}</option>,
}))

import WorkflowJobs from '../WorkflowJobs'

const serve = () =>
  getMock.mockImplementation((url: string) => {
    if (url.endsWith('v1/jobs/names'))
      return Promise.resolve({ data: { businessJobs: ['LOAN_CLOSE'] } })
    if (url.endsWith('available-steps'))
      return Promise.resolve({
        data: {
          availableBusinessSteps: ['A', 'B', 'C'].map(n => ({
            stepName: n,
            stepDescription: `Step ${n}`,
          })),
        },
      })
    if (url.endsWith('v1/jobs/LOAN_CLOSE/steps'))
      return Promise.resolve({
        data: {
          businessSteps: [
            { stepName: 'B', order: 2 },
            { stepName: 'A', order: 1 },
          ],
        },
      })
    return Promise.reject(new Error(`Unexpected GET ${url}`))
  })

// The breadcrumbs are list items too, so look only inside the step list
const rows = () =>
  Array.from(document.querySelectorAll('ol.divide-y > li')).map(li =>
    li.textContent?.slice(1)
  )
const button = (name: string) =>
  screen.getByRole('button', { name }) as HTMLButtonElement

async function openJob() {
  serve()
  render(
    <MemoryRouter>
      <WorkflowJobs />
    </MemoryRouter>
  )
  await screen.findByText('LOAN CLOSE')
  fireEvent.change(screen.getByRole('combobox'), {
    target: { value: 'LOAN_CLOSE' },
  })
  await screen.findByRole('button', { name: 'jobs.workflow.apply' })
}

// These tests find elements by translation key, even once the namespace loads
i18next.removeResourceBundle('en-US', 'organization')

describe('WorkflowJobs', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    putMock.mockResolvedValue({})
  })

  afterEach(() => {
    cleanup()
  })

  it('lists the steps by order and offers only unlinked ones', async () => {
    await openJob()

    expect(rows()).toEqual(['Step A', 'Step B'])
    const offered = Array.from(
      (screen.getAllByRole('combobox')[1] as HTMLSelectElement).options
    ).map(o => o.value)
    expect(offered).toEqual(['', 'C'])
    expect(button('jobs.workflow.apply').disabled).toBe(true)
  })

  it('ignores a superseded load that answers late', async () => {
    serve()
    const respond = getMock.getMockImplementation()!
    let answer: (value: unknown) => void = () => {}
    let held = false
    getMock.mockImplementation((url: string) => {
      if (!url.endsWith('v1/jobs/LOAN_CLOSE/steps') || held) return respond(url)
      held = true
      return new Promise(resolve => {
        answer = resolve
      })
    })
    render(
      <StrictMode>
        <MemoryRouter>
          <WorkflowJobs />
        </MemoryRouter>
      </StrictMode>
    )
    await screen.findByText('LOAN CLOSE')
    fireEvent.change(screen.getByRole('combobox'), {
      target: { value: 'LOAN_CLOSE' },
    })
    await screen.findByRole('button', { name: 'jobs.workflow.apply' })

    await act(async () => answer({ data: { businessSteps: [] } }))

    expect(rows()).toEqual(['Step A', 'Step B'])
  })

  it('sends the new order numbered from 1', async () => {
    await openJob()
    fireEvent.change(screen.getAllByRole('combobox')[1], {
      target: { value: 'C' },
    })
    fireEvent.click(button('jobs.workflow.addStep'))
    // The third row is the added step
    fireEvent.click(
      screen.getAllByRole('button', { name: 'jobs.workflow.moveUp' })[2]
    )
    fireEvent.click(button('jobs.workflow.apply'))

    await waitFor(() => expect(putMock).toHaveBeenCalledTimes(1))
    expect(putMock).toHaveBeenCalledWith('v1/jobs/LOAN_CLOSE/steps', {
      businessSteps: [
        { stepName: 'A', order: 1 },
        { stepName: 'C', order: 2 },
        { stepName: 'B', order: 3 },
      ],
    })
  })

  it('removes only after confirmation, and cancel restores', async () => {
    await openJob()
    fireEvent.click(
      screen.getAllByRole('button', { name: 'jobs.workflow.remove' })[0]
    )
    expect(rows()).toHaveLength(2)

    fireEvent.click(button('jobs.workflow.confirmRemove'))
    expect(rows()).toEqual(['Step B'])
    await waitFor(() =>
      expect(document.activeElement).toBe(button('jobs.workflow.step'))
    )

    fireEvent.click(button('Cancel'))
    expect(rows()).toEqual(['Step A', 'Step B'])
    expect(putMock).not.toHaveBeenCalled()
  })

  it('keeps the edit and shows the server message when saving fails', async () => {
    putMock.mockRejectedValue({
      response: { data: { defaultUserMessage: 'Not allowed' } },
    })
    await openJob()
    fireEvent.click(
      screen.getAllByRole('button', { name: 'jobs.workflow.moveDown' })[0]
    )
    fireEvent.click(button('jobs.workflow.apply'))

    expect((await screen.findByRole('alert')).textContent).toBe('Not allowed')
    expect(rows()).toEqual(['Step B', 'Step A'])
  })

  it('cancel also clears a picked but not yet added step', async () => {
    await openJob()
    fireEvent.click(
      screen.getAllByRole('button', { name: 'jobs.workflow.remove' })[0]
    )
    fireEvent.click(button('jobs.workflow.confirmRemove'))
    fireEvent.change(screen.getAllByRole('combobox')[1], {
      target: { value: 'A' },
    })
    fireEvent.click(button('Cancel'))

    expect(button('jobs.workflow.addStep').disabled).toBe(true)
  })

  it('takes the applied order as the new baseline', async () => {
    await openJob()
    fireEvent.click(
      screen.getAllByRole('button', { name: 'jobs.workflow.moveDown' })[0]
    )
    fireEvent.click(button('jobs.workflow.apply'))

    await screen.findByText('jobs.workflow.saved')
    expect(rows()).toEqual(['Step B', 'Step A'])
    expect(button('jobs.workflow.apply').disabled).toBe(true)
  })

  it('cancels to the server list when a save response is lost', async () => {
    await openJob()
    const respond = getMock.getMockImplementation()!
    getMock.mockImplementation((url: string) =>
      url.endsWith('v1/jobs/LOAN_CLOSE/steps')
        ? Promise.resolve({
            data: { businessSteps: [{ stepName: 'B', order: 1 }] },
          })
        : respond(url)
    )
    putMock.mockRejectedValue(new Error('Network Error'))
    fireEvent.click(
      screen.getAllByRole('button', { name: 'jobs.workflow.moveDown' })[0]
    )
    fireEvent.click(button('jobs.workflow.apply'))
    await screen.findByRole('alert')
    await waitFor(() => expect(button('Cancel').disabled).toBe(false))
    fireEvent.click(button('Cancel'))

    expect(rows()).toEqual(['Step B'])
  })

  const moveAndApply = () => {
    fireEvent.click(
      screen.getAllByRole('button', { name: 'jobs.workflow.moveDown' })[0]
    )
    fireEvent.click(button('jobs.workflow.apply'))
    return screen.findByRole('alert')
  }

  it('reports success when the re-read shows the lost save landed', async () => {
    await openJob()
    const respond = getMock.getMockImplementation()!
    getMock.mockImplementation((url: string) =>
      url.endsWith('v1/jobs/LOAN_CLOSE/steps')
        ? Promise.resolve({
            data: {
              businessSteps: [
                { stepName: 'B', order: 1 },
                { stepName: 'A', order: 2 },
              ],
            },
          })
        : respond(url)
    )
    putMock.mockRejectedValue(new Error('Network Error'))
    fireEvent.click(
      screen.getAllByRole('button', { name: 'jobs.workflow.moveDown' })[0]
    )
    fireEvent.click(button('jobs.workflow.apply'))

    await screen.findByText('jobs.workflow.saved')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(button('jobs.workflow.apply').disabled).toBe(true)
  })

  it('keeps the draft and blocks cancel when the re-read fails too', async () => {
    await openJob()
    getMock.mockRejectedValue(new Error('Network Error'))
    putMock.mockRejectedValue(new Error('Network Error'))
    await moveAndApply()
    await waitFor(() =>
      expect(button('jobs.workflow.apply').disabled).toBe(false)
    )

    expect(button('Cancel').disabled).toBe(true)
    expect(rows()).toEqual(['Step B', 'Step A'])
  })

  it('still asks before switching when the saved steps are unknown', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await openJob()
    getMock.mockRejectedValue(new Error('Network Error'))
    putMock.mockRejectedValue(new Error('Network Error'))
    await moveAndApply()
    await waitFor(() =>
      expect(button('jobs.workflow.apply').disabled).toBe(false)
    )
    // Back to the order last known to be saved
    fireEvent.click(
      screen.getAllByRole('button', { name: 'jobs.workflow.moveDown' })[0]
    )
    fireEvent.change(screen.getAllByRole('combobox')[0], {
      target: { value: '' },
    })

    expect(confirm).toHaveBeenCalled()
    confirm.mockRestore()
  })

  it('locks the job selector while a save is in flight', async () => {
    putMock.mockReturnValue(new Promise(() => {}))
    await openJob()
    fireEvent.click(
      screen.getAllByRole('button', { name: 'jobs.workflow.moveDown' })[0]
    )
    fireEvent.click(button('jobs.workflow.apply'))

    const selector = screen.getAllByRole('combobox')[0] as HTMLSelectElement
    expect(selector.disabled).toBe(true)
  })

  it('asks before switching jobs drops an unsaved edit', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    serve()
    const respond = getMock.getMockImplementation()!
    getMock.mockImplementation((url: string) =>
      url.endsWith('v1/jobs/names')
        ? Promise.resolve({
            data: { businessJobs: ['LOAN_CLOSE', 'OTHER_JOB'] },
          })
        : respond(url)
    )
    render(
      <MemoryRouter>
        <WorkflowJobs />
      </MemoryRouter>
    )
    await screen.findByText('LOAN CLOSE')
    const job = screen.getByRole('combobox') as HTMLSelectElement
    fireEvent.change(job, { target: { value: 'LOAN_CLOSE' } })
    await screen.findByRole('button', { name: 'jobs.workflow.apply' })
    fireEvent.change(screen.getAllByRole('combobox')[1], {
      target: { value: 'C' },
    })
    fireEvent.click(button('jobs.workflow.addStep'))

    fireEvent.change(job, { target: { value: 'OTHER_JOB' } })
    expect(job.value).toBe('LOAN_CLOSE')
    expect(rows()).toHaveLength(3)

    confirm.mockReturnValue(true)
    await act(async () => {
      fireEvent.change(job, { target: { value: 'OTHER_JOB' } })
    })
    expect(job.value).toBe('OTHER_JOB')
    confirm.mockRestore()
  })

  it('shows the server message when the job names fail to load', async () => {
    getMock.mockRejectedValue({
      response: { data: { defaultUserMessage: 'No access' } },
    })
    render(
      <MemoryRouter>
        <WorkflowJobs />
      </MemoryRouter>
    )

    expect((await screen.findByRole('alert')).textContent).toBe('No access')
  })

  it('does not apply the steps to a tenant chosen in another tab', async () => {
    await openJob()
    localStorage.setItem('mifosTenant', 'other')
    fireEvent.click(
      screen.getAllByRole('button', { name: 'jobs.workflow.moveDown' })[0]
    )
    fireEvent.click(button('jobs.workflow.apply'))

    expect(await screen.findByText('jobs.workflow.targetChanged')).toBeTruthy()
    expect(putMock).not.toHaveBeenCalled()
  })

  it('does not read a failed save back from another tenant', async () => {
    await openJob()
    putMock.mockImplementation(() => {
      localStorage.setItem('mifosTenant', 'other')
      return Promise.reject(new Error('down'))
    })
    getMock.mockClear()
    fireEvent.click(
      screen.getAllByRole('button', { name: 'jobs.workflow.moveDown' })[0]
    )
    fireEvent.click(button('jobs.workflow.apply'))

    await waitFor(() =>
      expect(button('jobs.workflow.apply').disabled).toBe(false)
    )
    expect(putMock).toHaveBeenCalledOnce()
    expect(getMock).not.toHaveBeenCalled()
  })
})
