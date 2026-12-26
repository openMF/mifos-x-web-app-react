/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type { ReactNode } from 'react'
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import i18next from 'i18next'
import {
  Link,
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import centersLocale from '@/locales/en-US/centers.json'
import groupsLocale from '@/locales/en-US/groups.json'

const { retrieveCenterMock, createGroupMock } = vi.hoisted(() => ({
  retrieveCenterMock: vi.fn(),
  createGroupMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  CentersApi: class {
    retrieveOne14 = retrieveCenterMock
  },
  GroupsApi: class {
    create8 = createGroupMock
  },
  OfficesApi: class {
    retrieveOffices = vi
      .fn()
      .mockResolvedValue({ data: [{ id: 3, name: 'Branch' }] })
  },
  StaffApi: class {
    retrieveAll16 = vi.fn().mockResolvedValue({ data: [] })
  },
}))
vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))

// The Radix select does not open in jsdom, so a native select stands in for it.
vi.mock('@/components/custom/select/AppSelect', () => ({
  default: ({
    selectLabel,
    selectValue,
    selectOnChange,
    selectOptions,
    disabled,
  }: {
    selectLabel: string
    selectValue: string
    selectOnChange: (value: string) => void
    selectOptions: { id: string; name: ReactNode }[]
    disabled?: boolean
  }) => (
    <select
      aria-label={selectLabel}
      value={selectValue}
      disabled={disabled}
      onChange={e => selectOnChange(e.target.value)}
    >
      <option value="">-</option>
      {selectOptions.map(o => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      ))}
    </select>
  ),
}))

import CreateGroups from '../CreateGroups'

const Location = () => <p data-testid="location">{useLocation().pathname}</p>

const renderPage = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/groups/create" element={<CreateGroups />} />
        <Route path="*" element={<Location />} />
      </Routes>
    </MemoryRouter>
  )

const fillNameAndSubmit = () => {
  // The page's own labels are not tied to these inputs; Name comes first.
  fireEvent.change(screen.getAllByRole('textbox')[0], {
    target: { value: 'New Group' },
  })
  fireEvent.change(document.querySelector('input[type="date"]')!, {
    target: { value: '2026-12-26' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
}

describe('CreateGroups', () => {
  beforeEach(() => {
    i18next.addResourceBundle('en-US', 'groups', groupsLocale)
    i18next.addResourceBundle('en-US', 'centers', centersLocale)
    vi.clearAllMocks()
    retrieveCenterMock.mockResolvedValue({
      data: { id: 35, name: 'Center 35', officeId: 3 },
    })
    createGroupMock.mockResolvedValue({ data: { groupId: 9 } })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('creates the group in the center and its office', async () => {
    renderPage('/groups/create?centerId=35')

    expect(await screen.findByDisplayValue('Center 35')).toBeTruthy()
    const office = screen.getByLabelText<HTMLSelectElement>('Office*')
    await waitFor(() => expect(office.value).toBe('3'))
    expect(office.disabled).toBe(true)

    fillNameAndSubmit()

    await waitFor(() =>
      expect(createGroupMock).toHaveBeenCalledWith({
        name: 'New Group',
        officeId: 3,
        active: false,
        centerId: 35,
      })
    )
    expect((await screen.findByTestId('location')).textContent).toBe(
      '/groups/9/general'
    )
  })

  it('returns to the center on cancel', async () => {
    renderPage('/groups/create?centerId=35')
    await screen.findByDisplayValue('Center 35')

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.getByTestId('location').textContent).toBe(
      '/centers/35/general'
    )
  })

  it('cannot be submitted when the center does not load', async () => {
    retrieveCenterMock.mockRejectedValue(new Error('down'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderPage('/groups/create?centerId=35')

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Failed to load center details.'
    )
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Submit' }).disabled
    ).toBe(true)
  })

  it('is not submitted by the keyboard before the center has loaded', async () => {
    retrieveCenterMock.mockRejectedValue(new Error('down'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderPage('/groups/create?centerId=35')
    await screen.findByRole('alert')

    // The save shortcut submits the form without using the disabled button.
    fireEvent.submit(document.querySelector('form')!)

    expect(createGroupMock).not.toHaveBeenCalled()
  })

  it('ignores a center that answers after the user left it', async () => {
    let answer: (value: unknown) => void = () => {}
    retrieveCenterMock.mockReturnValue(
      new Promise((_, reject) => {
        answer = reject
      })
    )
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <MemoryRouter initialEntries={['/groups/create?centerId=35']}>
        <Link to="/groups/create">plain</Link>
        <CreateGroups />
      </MemoryRouter>
    )
    fireEvent.click(screen.getByRole('link', { name: 'plain' }))

    await act(async () => answer(new Error('too late')))

    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('creates a group without a center as before', async () => {
    renderPage('/groups/create')
    const office = screen.getByLabelText<HTMLSelectElement>('Office*')
    await screen.findByRole('option', { name: 'Branch' })
    expect(office.disabled).toBe(false)
    expect(screen.queryByLabelText('Center')).toBeNull()
    fireEvent.change(office, { target: { value: '3' } })

    fillNameAndSubmit()

    await waitFor(() =>
      expect(createGroupMock).toHaveBeenCalledWith({
        name: 'New Group',
        officeId: 3,
        active: false,
      })
    )
    expect(retrieveCenterMock).not.toHaveBeenCalled()
    expect((await screen.findByTestId('location')).textContent).toBe('/groups')
  })
})
