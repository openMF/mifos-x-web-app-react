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

const { retrieveOne31Mock, template22Mock, update26Mock, retrieveAll16Mock } =
  vi.hoisted(() => ({
    retrieveOne31Mock: vi.fn(),
    template22Mock: vi.fn(),
    update26Mock: vi.fn(),
    retrieveAll16Mock: vi.fn(),
  }))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  UsersApi: class {
    retrieveOne31 = retrieveOne31Mock
    template22 = template22Mock
    update26 = update26Mock
  },
  StaffApi: class {
    retrieveAll16 = retrieveAll16Mock
  },
}))

import EditUsers from '../EditUsers'

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/appusers/4/edit']}>
      <Routes>
        <Route path="/appusers/:id/edit" element={<EditUsers />} />
        <Route path="/appusers" element={<div>Users list</div>} />
      </Routes>
    </MemoryRouter>
  )

const user = {
  id: 4,
  username: 'two.roles',
  firstname: 'Two',
  lastname: 'Roles',
  email: 'two.roles@example.com',
  officeId: 1,
  selectedRoles: [
    { id: 3, name: 'Loan Officer' },
    { id: 4, name: 'Checker' },
  ],
}

const officer = { id: 9, displayName: 'Officer, Ada', officeId: 1 }

const openRoles = async () => {
  await screen.findByText('Loan Officer, Checker')
  fireEvent.click(screen.getByRole('button', { name: 'Roles *' }))
}

const submit = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

describe('EditUsers', () => {
  let alertSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.clearAllMocks()
    alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => undefined)
    retrieveOne31Mock.mockResolvedValue({ data: user })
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
    retrieveAll16Mock.mockResolvedValue({ data: [] })
    update26Mock.mockResolvedValue({ data: { resourceId: 4 } })
  })

  afterEach(() => {
    alertSpy.mockRestore()
    cleanup()
  })

  it('keeps every saved role when only the email changes', async () => {
    renderPage()
    await screen.findByDisplayValue('two.roles@example.com')

    fireEvent.change(screen.getByPlaceholderText('Enter email'), {
      target: { value: 'two.roles.updated@example.com' },
    })
    submit()

    expect(await screen.findByText('Users list')).toBeTruthy()
    expect(update26Mock).toHaveBeenCalledTimes(1)
    expect(update26Mock).toHaveBeenCalledWith(
      4,
      expect.objectContaining({
        email: 'two.roles.updated@example.com',
        officeId: 1,
        roles: [3, 4],
      })
    )
  })

  it('sends only the roles left ticked', async () => {
    renderPage()
    await openRoles()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Loan Officer' }))
    submit()

    expect(await screen.findByText('Users list')).toBeTruthy()
    expect(update26Mock).toHaveBeenCalledTimes(1)
    expect(update26Mock).toHaveBeenCalledWith(
      4,
      expect.objectContaining({ roles: [4] })
    )
  })

  it('asks for a role instead of saving a user with none', async () => {
    renderPage()
    await openRoles()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Loan Officer' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Checker' }))
    submit()

    expect(alertSpy).toHaveBeenCalledWith('Please fill all required fields.')
    expect(update26Mock).not.toHaveBeenCalled()
  })

  it('lists a disabled role the user has, so it can be removed', async () => {
    retrieveOne31Mock.mockResolvedValue({
      data: {
        ...user,
        selectedRoles: [
          { id: 3, name: 'Loan Officer' },
          { id: 2, name: 'Self Service User' },
        ],
      },
    })
    renderPage()
    fireEvent.click(
      await screen.findByText('Loan Officer, Self Service User (disabled)')
    )

    fireEvent.click(
      screen.getByRole('checkbox', { name: 'Self Service User (disabled)' })
    )
    submit()

    expect(await screen.findByText('Users list')).toBeTruthy()
    expect(update26Mock).toHaveBeenCalledTimes(1)
    expect(update26Mock).toHaveBeenCalledWith(
      4,
      expect.objectContaining({ roles: [3] })
    )
  })

  it('keeps the staff member the user is linked to', async () => {
    retrieveOne31Mock.mockResolvedValue({ data: { ...user, staff: officer } })
    retrieveAll16Mock.mockResolvedValue({ data: [officer] })
    renderPage()
    await screen.findByDisplayValue('two.roles@example.com')

    submit()

    expect(await screen.findByText('Users list')).toBeTruthy()
    expect(update26Mock).toHaveBeenCalledTimes(1)
    expect(update26Mock).toHaveBeenCalledWith(
      4,
      expect.objectContaining({ staffId: 9, roles: [3, 4] })
    )
  })

  it('saves a user without staff when the office has staff', async () => {
    retrieveAll16Mock.mockResolvedValue({ data: [officer] })
    renderPage()
    await screen.findByDisplayValue('two.roles@example.com')

    submit()

    expect(await screen.findByText('Users list')).toBeTruthy()
    expect(update26Mock).toHaveBeenCalledTimes(1)
    expect(update26Mock).toHaveBeenCalledWith(
      4,
      expect.objectContaining({ staffId: null })
    )
  })

  it('unlinks the staff member when the office changes', async () => {
    retrieveOne31Mock.mockResolvedValue({ data: { ...user, staff: officer } })
    retrieveAll16Mock.mockResolvedValue({ data: [officer] })
    renderPage()
    await screen.findByDisplayValue('two.roles@example.com')

    fireEvent.pointerDown(screen.getByRole('combobox', { name: 'Office *' }), {
      button: 0,
      pointerType: 'mouse',
    })
    fireEvent.click(
      await screen.findByRole('option', { name: 'Branch Office' })
    )
    submit()

    expect(await screen.findByText('Users list')).toBeTruthy()
    expect(update26Mock).toHaveBeenCalledTimes(1)
    expect(update26Mock).toHaveBeenCalledWith(
      4,
      expect.objectContaining({ officeId: 2, staffId: null })
    )
  })

  it('shows the Fineract error and lets the user try again when the update fails', async () => {
    update26Mock.mockRejectedValue({
      response: {
        data: {
          errors: [
            { defaultUserMessage: 'Staff with identifier 9 does not exist' },
          ],
        },
      },
    })
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined)
    renderPage()
    await screen.findByDisplayValue('two.roles@example.com')

    submit()

    await vi.waitFor(() =>
      expect(alertSpy).toHaveBeenCalledWith(
        'Staff with identifier 9 does not exist'
      )
    )
    expect(screen.queryByText('Users list')).toBeNull()
    expect(
      (screen.getByRole('button', { name: 'Submit' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
    consoleErrorSpy.mockRestore()
  })

  it('sends one update when Submit is clicked twice', async () => {
    let finishUpdate = () => {}
    update26Mock.mockReturnValue(
      new Promise(resolve => {
        finishUpdate = () => resolve({ data: { resourceId: 4 } })
      })
    )
    renderPage()
    await screen.findByDisplayValue('two.roles@example.com')

    submit()
    const saving = screen.getByRole('button', { name: 'Submitting...' })
    expect((saving as HTMLButtonElement).disabled).toBe(true)
    fireEvent.submit(saving.closest('form')!)
    expect(update26Mock).toHaveBeenCalledTimes(1)

    finishUpdate()
    expect(await screen.findByText('Users list')).toBeTruthy()
  })
})
