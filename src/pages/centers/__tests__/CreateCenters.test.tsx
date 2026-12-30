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
import i18next from 'i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import centersLocale from '@/locales/en-US/centers.json'

const { createMock, templateMock, groupsMock, allStaffMock } = vi.hoisted(
  () => ({
    createMock: vi.fn(),
    templateMock: vi.fn(),
    groupsMock: vi.fn(),
    allStaffMock: vi.fn(),
  })
)

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  CentersApi: class {
    create7 = createMock
    retrieveTemplate6 = templateMock
  },
  GroupsApi: class {
    retrieveAll24 = groupsMock
  },
  OfficesApi: class {
    retrieveOffices = async () => ({
      data: [
        { id: 1, name: 'Head Office' },
        { id: 2, name: 'Branch Office' },
      ],
    })
  },
  StaffApi: class {
    retrieveAll16 = allStaffMock
  },
}))

import CreateCenters from '../CreateCenters'

const STAFF: Record<number, { id: number; displayName: string }[]> = {
  1: [{ id: 10, displayName: 'Head, Hana' }],
  2: [{ id: 20, displayName: 'Branch, Bob' }],
}
const GROUPS: Record<number, { id: number; name: string }[]> = {
  1: [{ id: 100, name: 'Head Group' }],
  2: [
    { id: 200, name: 'Branch Group A' },
    { id: 201, name: 'Branch Group B' },
  ],
}

const OFFICE = 'Office*'
const STAFF_LABEL = 'Staff'
const GROUP_LABEL = 'Select and add groups'

const field = (name: string) => screen.getByRole('combobox', { name })

const openSelect = (name: string) =>
  fireEvent.keyDown(field(name), { key: 'ArrowDown' })

const optionNames = () =>
  screen.queryAllByRole('option').map(option => option.textContent)

const closeSelect = () =>
  fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' })

const pick = async (name: string, option: string) => {
  openSelect(name)
  fireEvent.keyDown(await screen.findByRole('option', { name: option }), {
    key: 'Enter',
  })
  // Lets the requests for a newly picked office answer.
  await act(async () => {})
}

const renderPage = async () => {
  const view = render(
    <MemoryRouter>
      <CreateCenters />
    </MemoryRouter>
  )
  await act(async () => {})
  return view
}

const submit = async (container: HTMLElement) => {
  fireEvent.submit(container.querySelector('form')!)
  await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1))
  return createMock.mock.calls[0][0]
}

describe('CreateCenters staff and groups', () => {
  beforeEach(() => {
    i18next.addResourceBundle('en-US', 'centers', centersLocale, true, true)
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    createMock.mockResolvedValue({ data: {} })
    allStaffMock.mockResolvedValue({ data: [...STAFF[1], ...STAFF[2]] })
    templateMock.mockImplementation(async (_command, officeId: number) => ({
      data: { staffOptions: STAFF[officeId] },
    }))
    groupsMock.mockImplementation(async (officeId: number) => ({
      data: GROUPS[officeId],
    }))
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('keeps staff and groups closed until an office is picked', async () => {
    await renderPage()

    expect(field(STAFF_LABEL)).toHaveProperty('disabled', true)
    expect(field(GROUP_LABEL)).toHaveProperty('disabled', true)
    expect(templateMock).not.toHaveBeenCalled()
    expect(groupsMock).not.toHaveBeenCalled()
  })

  it('lists only the staff of the picked office', async () => {
    await renderPage()
    await pick(OFFICE, 'Branch Office')

    openSelect(STAFF_LABEL)

    expect(optionNames()).toEqual(['Branch, Bob'])
    expect(templateMock).toHaveBeenCalledWith(undefined, 2, true)
  })

  it('lists only unassigned groups of the picked office', async () => {
    await renderPage()
    await pick(OFFICE, 'Branch Office')

    openSelect(GROUP_LABEL)

    expect(optionNames()).toEqual(['Branch Group A', 'Branch Group B'])
    const args = groupsMock.mock.calls[0]
    expect(args[0]).toBe(2)
    expect(args[10]).toBe(true)
  })

  it('sends the staff and the groups left after a removal', async () => {
    const { container } = await renderPage()
    await pick(OFFICE, 'Branch Office')
    await pick(STAFF_LABEL, 'Branch, Bob')
    await pick(GROUP_LABEL, 'Branch Group A')

    // An added group is no longer offered.
    openSelect(GROUP_LABEL)
    expect(optionNames()).toEqual(['Branch Group B'])
    closeSelect()

    await pick(GROUP_LABEL, 'Branch Group B')
    fireEvent.click(
      screen.getByRole('button', { name: 'Remove Branch Group A' })
    )

    expect(await submit(container)).toMatchObject({
      officeId: 2,
      staffId: '20',
      groupMembers: [201],
    })
  })

  it('drops the picked staff and groups when the office changes', async () => {
    const { container } = await renderPage()
    await pick(OFFICE, 'Branch Office')
    await pick(STAFF_LABEL, 'Branch, Bob')
    await pick(GROUP_LABEL, 'Branch Group A')

    await pick(OFFICE, 'Head Office')

    expect(screen.queryByText('Branch Group A')).toBeNull()
    expect(await submit(container)).toMatchObject({
      officeId: 1,
      staffId: '',
      groupMembers: [],
    })
  })

  it('ignores a late answer for an office picked earlier', async () => {
    let answerBranch: (value: unknown) => void = () => {}
    templateMock.mockImplementation((_command, officeId: number) =>
      officeId === 2
        ? new Promise(resolve => {
            answerBranch = resolve
          })
        : Promise.resolve({ data: { staffOptions: STAFF[officeId] } })
    )
    await renderPage()
    await pick(OFFICE, 'Branch Office')
    await pick(OFFICE, 'Head Office')
    await act(async () => answerBranch({ data: { staffOptions: STAFF[2] } }))

    openSelect(STAFF_LABEL)

    expect(optionNames()).toEqual(['Head, Hana'])
  })

  it('handles an office without staff', async () => {
    templateMock.mockResolvedValue({ data: {} })
    await renderPage()
    await pick(OFFICE, 'Branch Office')

    openSelect(STAFF_LABEL)

    expect(optionNames()).toEqual([])
  })

  it('says so when staff cannot be loaded and still lists the groups', async () => {
    templateMock.mockRejectedValue(new Error('boom'))
    await renderPage()
    await pick(OFFICE, 'Branch Office')

    openSelect(STAFF_LABEL)
    expect(screen.getByText('Failed to load staff')).toBeTruthy()
    closeSelect()

    openSelect(GROUP_LABEL)
    expect(optionNames()).toEqual(['Branch Group A', 'Branch Group B'])
  })

  it('says so when groups cannot be loaded and still lists the staff', async () => {
    groupsMock.mockRejectedValue(new Error('boom'))
    await renderPage()
    await pick(OFFICE, 'Branch Office')

    openSelect(GROUP_LABEL)
    expect(screen.getByText('Failed to load groups')).toBeTruthy()
    closeSelect()

    openSelect(STAFF_LABEL)
    expect(optionNames()).toEqual(['Branch, Bob'])
  })
})
