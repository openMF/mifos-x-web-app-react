/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { template22Mock, create15Mock, retrieveAll16Mock, retrieve1Mock } =
  vi.hoisted(() => ({
    template22Mock: vi.fn(),
    create15Mock: vi.fn(),
    retrieveAll16Mock: vi.fn(),
    retrieve1Mock: vi.fn(),
  }))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  UsersApi: class {
    template22 = template22Mock
    create15 = create15Mock
  },
  StaffApi: class {
    retrieveAll16 = retrieveAll16Mock
  },
  PasswordPreferencesApi: class {
    retrieve1 = retrieve1Mock
  },
}))

import CreateUsers from '../CreateUsers'

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/appusers/create']}>
      <Routes>
        <Route path="/appusers/create" element={<CreateUsers />} />
        <Route path="/appusers" element={<div>Users list</div>} />
      </Routes>
    </MemoryRouter>
  )

const officer = { id: 9, displayName: 'Officer, Ada', officeId: 1 }

/** The request body as axios sends it: JSON drops undefined keys. */
const sentPayload = () =>
  JSON.parse(JSON.stringify(create15Mock.mock.calls[0][0]))

const fillRequiredFields = async () => {
  const type = (placeholder: string, value: string) =>
    fireEvent.change(screen.getByPlaceholderText(placeholder), {
      target: { value },
    })
  await screen.findByPlaceholderText('Enter username')
  type('Enter username', 'new.user')
  type('Enter email', 'new.user@example.com')
  type('Enter First Name', 'New')
  type('Enter Last Name', 'User')
  type('Enter password', 'Kx7-mifos-Edit!')
  type('Repeat password', 'Kx7-mifos-Edit!')
}

const pickOption = async (label: string, option: string) => {
  fireEvent.pointerDown(screen.getByRole('combobox', { name: label }), {
    button: 0,
    pointerType: 'mouse',
  })
  fireEvent.click(await screen.findByRole('option', { name: option }))
}

const tickRoles = async (...roles: string[]) => {
  fireEvent.click(await screen.findByRole('button', { name: 'Roles *' }))
  for (const role of roles) {
    fireEvent.click(await screen.findByRole('checkbox', { name: role }))
  }
}

const submit = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

describe('CreateUsers', () => {
  let alertSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.clearAllMocks()
    alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => undefined)
    template22Mock.mockResolvedValue({
      data: {
        allowedOffices: [
          { id: 1, name: 'Head Office' },
          { id: 2, name: 'Branch Office' },
        ],
        availableRoles: [
          { id: 1, name: 'Super user' },
          { id: 3, name: 'Loan Officer' },
          { id: 4, name: 'Checker' },
        ],
      },
    })
    retrieveAll16Mock.mockResolvedValue({ data: [officer] })
    retrieve1Mock.mockResolvedValue({ data: { description: 'Any password' } })
    create15Mock.mockResolvedValue({ data: { resourceId: 12 } })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    cleanup()
  })

  it('sends every role ticked', async () => {
    renderPage()
    await fillRequiredFields()
    await pickOption('Office *', 'Head Office')
    await tickRoles('Loan Officer', 'Checker')
    submit()

    expect(await screen.findByText('Users list')).toBeTruthy()
    expect(create15Mock).toHaveBeenCalledTimes(1)
    expect(sentPayload().roles).toEqual([3, 4])
  })

  it('asks for a role instead of creating a user with none', async () => {
    renderPage()
    await fillRequiredFields()
    await pickOption('Office *', 'Head Office')
    submit()

    expect(alertSpy).toHaveBeenCalledWith('Please fill all required fields.')
    expect(create15Mock).not.toHaveBeenCalled()
  })

  it('creates a user without staff when the office has staff', async () => {
    renderPage()
    await fillRequiredFields()
    await pickOption('Office *', 'Head Office')
    // The office's staff are offered, and none is picked
    fireEvent.pointerDown(screen.getByRole('combobox', { name: 'Staff' }), {
      button: 0,
      pointerType: 'mouse',
    })
    expect(
      await screen.findByRole('option', { name: 'Officer, Ada' })
    ).toBeTruthy()
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' })
    await tickRoles('Loan Officer')
    submit()

    expect(await screen.findByText('Users list')).toBeTruthy()
    expect(create15Mock).toHaveBeenCalledTimes(1)
    expect(sentPayload()).toEqual(
      expect.objectContaining({ officeId: 1, roles: [3] })
    )
    expect(sentPayload()).not.toHaveProperty('staffId')
  })

  it('links the staff member picked', async () => {
    renderPage()
    await fillRequiredFields()
    await pickOption('Office *', 'Head Office')
    await pickOption('Staff', 'Officer, Ada')
    await tickRoles('Loan Officer')
    submit()

    expect(await screen.findByText('Users list')).toBeTruthy()
    expect(sentPayload()).toEqual(
      expect.objectContaining({ officeId: 1, staffId: 9, roles: [3] })
    )
  })

  it('clears a picked staff member with None', async () => {
    renderPage()
    await fillRequiredFields()
    await pickOption('Office *', 'Head Office')
    await pickOption('Staff', 'Officer, Ada')
    await pickOption('Staff', 'None')
    await tickRoles('Loan Officer')
    submit()

    expect(await screen.findByText('Users list')).toBeTruthy()
    expect(sentPayload()).not.toHaveProperty('staffId')
  })

  it('shows no staff options for an office without staff', async () => {
    renderPage()
    await pickOption('Office *', 'Branch Office')
    fireEvent.pointerDown(screen.getByRole('combobox', { name: 'Staff' }), {
      button: 0,
      pointerType: 'mouse',
    })

    expect(await screen.findByText('No options available')).toBeTruthy()
    expect(screen.queryByRole('option', { name: 'None' })).toBeNull()
  })

  it('sends one create when Submit is clicked twice', async () => {
    let finishCreate = () => {}
    create15Mock.mockReturnValue(
      new Promise(resolve => {
        finishCreate = () => resolve({ data: { resourceId: 12 } })
      })
    )
    renderPage()
    await fillRequiredFields()
    await pickOption('Office *', 'Head Office')
    await tickRoles('Loan Officer')

    submit()
    const saving = screen.getByRole('button', { name: 'Submitting...' })
    expect((saving as HTMLButtonElement).disabled).toBe(true)
    fireEvent.submit(saving.closest('form')!)
    expect(create15Mock).toHaveBeenCalledTimes(1)

    finishCreate()
    expect(await screen.findByText('Users list')).toBeTruthy()
  })

  it('shows the Fineract error when the create fails', async () => {
    create15Mock.mockRejectedValue({
      response: {
        data: {
          errors: [
            {
              defaultUserMessage: 'User with username new.user already exists.',
            },
          ],
        },
      },
    })
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    renderPage()
    await fillRequiredFields()
    await pickOption('Office *', 'Head Office')
    await tickRoles('Loan Officer')
    submit()

    await vi.waitFor(() =>
      expect(alertSpy).toHaveBeenCalledWith(
        'User with username new.user already exists.'
      )
    )
    expect(screen.queryByText('Users list')).toBeNull()
  })
})
