/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { create3 } = vi.hoisted(() => ({ create3: vi.fn() }))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  OfficesApi: class {
    retrieveOffices = async () => ({ data: [{ id: 7, name: 'Head Office' }] })
  },
  StaffApi: class {
    create3 = create3
  },
}))

import CreateEmployees from '../CreateEmployees'

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/organization/employees/create']}>
      <Routes>
        <Route
          path="/organization/employees/create"
          element={<CreateEmployees />}
        />
        <Route path="/organization/employees" element={<p>Employees list</p>} />
      </Routes>
    </MemoryRouter>
  )

const selectOffice = async () => {
  fireEvent.pointerDown(screen.getByRole('combobox', { name: /Office/ }), {
    button: 0,
    pointerType: 'mouse',
  })
  fireEvent.click(await screen.findByRole('option', { name: 'Head Office' }))
}

const fillNames = (first: string, last: string) => {
  fireEvent.change(screen.getByLabelText(/First Name/), {
    target: { value: first },
  })
  fireEvent.change(screen.getByLabelText(/Last Name/), {
    target: { value: last },
  })
}

const submit = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

describe('CreateEmployees', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('shows all three required errors without submitting an empty form', async () => {
    renderPage()
    await screen.findByRole('combobox')
    expect(screen.queryByRole('alert')).toBeNull()
    submit()
    expect(create3).not.toHaveBeenCalled()
    expect(screen.getAllByRole('alert')).toHaveLength(3)
  })

  it.each([
    ['Office', 'Ada', 'Lovelace'],
    ['First Name', '', 'Lovelace'],
    ['Last Name', 'Ada', ''],
    ['First Name', '   ', 'Lovelace'],
    ['Last Name', 'Ada', '   '],
  ])(
    'rejects missing %s with names "%s" and "%s"',
    async (field, first, last) => {
      renderPage()
      if (field !== 'Office') await selectOffice()
      fillNames(first, last)
      submit()

      expect(create3).not.toHaveBeenCalled()
      const control = screen.getByLabelText(new RegExp(field))
      const error = screen.getByRole('alert')
      expect(error.textContent).toBe('This field is required')
      expect(control.getAttribute('aria-invalid')).toBe('true')
      expect(control.getAttribute('aria-describedby')).toBe(error.id)
    }
  )

  it('creates a valid employee on the first submission without validation errors', async () => {
    create3.mockResolvedValueOnce({ data: { resourceId: 42 } })
    renderPage()
    await selectOffice()
    fillNames('Grace', 'Hopper')
    expect(screen.queryByRole('alert')).toBeNull()
    submit()

    expect(await screen.findByText('Employees list')).toBeTruthy()
    expect(create3).toHaveBeenCalledTimes(1)
    expect(create3).toHaveBeenCalledWith(
      expect.objectContaining({
        officeId: 7,
        firstname: 'Grace',
        lastname: 'Hopper',
        isLoanOfficer: false,
      })
    )
  })

  it('clears corrected errors and creates the employee once before returning to the list', async () => {
    renderPage()
    await screen.findByRole('combobox')
    submit()
    await selectOffice()
    expect(screen.getAllByRole('alert')).toHaveLength(2)
    fillNames('Ada', 'Lovelace')
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.click(screen.getByRole('checkbox'))
    submit()

    expect(await screen.findByText('Employees list')).toBeTruthy()
    expect(create3).toHaveBeenCalledTimes(1)
    expect(create3).toHaveBeenCalledWith({
      officeId: 7,
      firstname: 'Ada',
      lastname: 'Lovelace',
      isLoanOfficer: true,
      mobileNo: undefined,
      joiningDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      dateFormat: 'yyyy-MM-dd',
      locale: 'en',
    })
  })
})
