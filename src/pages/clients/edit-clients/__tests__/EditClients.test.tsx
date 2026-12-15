/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import i18next from 'i18next'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import clientsLocale from '@/locales/en-US/clients.json'

const { retrieveOneMock, updateMock } = vi.hoisted(() => ({
  retrieveOneMock: vi.fn(),
  updateMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ClientApi: class {
    retrieveOne11 = retrieveOneMock
    update10 = updateMock
  },
}))

// a plain select, so the test can pick an option
vi.mock('@/components/custom/select/AppSelect', () => ({
  default: ({
    selectLabel,
    selectValue,
    selectOnChange,
    selectOptions,
  }: {
    selectLabel: string
    selectValue: string
    selectOnChange: (value: string) => void
    selectOptions: { id: number | string; name: string }[]
  }) => (
    <select
      // the real AppSelect labels the box with selectLabel only
      aria-label={selectLabel}
      value={selectValue}
      onChange={e => selectOnChange(e.target.value)}
    >
      <option value="">Select</option>
      {selectOptions.map(opt => (
        <option key={opt.id} value={String(opt.id)}>
          {opt.name}
        </option>
      ))}
    </select>
  ),
}))

import EditClients from '../EditClients'

const person = {
  id: 760,
  displayName: 'GSoC Check Edit Person',
  officeName: 'BRANCH Office',
  accountNo: '000000760',
  legalForm: { id: 1 },
  firstname: 'GSoC Check',
  lastname: 'Edit Person',
  mobileNo: '+919876501234',
  active: true,
  timeline: {
    submittedOnDate: [2026, 12, 3],
    activatedOnDate: [2026, 12, 4],
  },
  staffOptions: [{ id: 12, displayName: 'Dehingia, Bharat' }],
  genderOptions: [
    { id: 28, name: 'Male' },
    { id: 29, name: 'Female' },
  ],
  clientTypeOptions: [{ id: 23, name: 'Individual' }],
  clientClassificationOptions: [],
}

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/clients/760/edit']}>
      {/* test only links, like the breadcrumbs, to leave the page */}
      <Link to="/home">Leave page</Link>
      <Link to="/clients/761/edit">Other client</Link>
      <Routes>
        <Route path="/home" element={<div>Home page</div>} />
        <Route path="/clients/:id/edit" element={<EditClients />} />
        <Route
          path="/clients/:id/general"
          element={<div>Client general page</div>}
        />
      </Routes>
    </MemoryRouter>
  )

describe('EditClients', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'clients')) {
      i18next.addResourceBundle('en-US', 'clients', clientsLocale)
    }
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('loads the client with its template and shows the saved values', async () => {
    retrieveOneMock.mockResolvedValue({ data: person })
    renderPage()

    expect(await screen.findByDisplayValue('GSoC Check')).toBeTruthy()
    expect(retrieveOneMock).toHaveBeenCalledWith(760, true, {
      params: { template: true },
    })
    expect(screen.getByText('Person')).toBeTruthy()
    // the mobile number is split into the country and the local number
    expect(screen.getByLabelText('Country Code')).toHaveProperty('value', 'IN')
    expect(screen.getByDisplayValue('9876501234')).toBeTruthy()
    expect(screen.getByDisplayValue('2026-12-04')).toBeTruthy()
  })

  it('saves the changed fields and goes back to the client', async () => {
    retrieveOneMock.mockResolvedValue({ data: person })
    updateMock.mockResolvedValue({ data: {} })
    renderPage()

    await screen.findByDisplayValue('GSoC Check')
    fireEvent.change(screen.getByLabelText('Middle Name'), {
      target: { value: 'Mid' },
    })
    fireEvent.change(screen.getByLabelText('Gender'), {
      target: { value: '29' },
    })
    fireEvent.change(screen.getByLabelText('Staff'), {
      target: { value: '12' },
    })
    fireEvent.change(screen.getByLabelText('Email Address'), {
      target: { value: 'gsoc.check@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(await screen.findByText('Client general page')).toBeTruthy()
    expect(updateMock).toHaveBeenCalledWith(760, {
      firstname: 'GSoC Check',
      middlename: 'Mid',
      lastname: 'Edit Person',
      genderId: 29,
      externalId: null,
      staffId: 12,
      mobileNo: '+919876501234',
      emailAddress: 'gsoc.check@example.com',
      clientTypeId: null,
      clientClassificationId: null,
      submittedOnDate: '2026-12-03',
      activationDate: '2026-12-04',
      locale: 'en',
      dateFormat: 'yyyy-MM-dd',
    })
  })

  it('edits the full name of an entity', async () => {
    retrieveOneMock.mockResolvedValue({
      data: {
        ...person,
        legalForm: { id: 2 },
        firstname: undefined,
        lastname: undefined,
        fullname: 'GSoC Check Edit Entity',
      },
    })
    updateMock.mockResolvedValue({ data: {} })
    renderPage()

    await screen.findByDisplayValue('GSoC Check Edit Entity')
    expect(screen.queryByLabelText('First Name*')).toBeNull()
    expect(screen.queryByLabelText('Gender')).toBeNull()
    fireEvent.change(screen.getByLabelText('Full Name*'), {
      target: { value: 'GSoC Check Edit Entity Ltd' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await screen.findByText('Client general page')
    expect(updateMock.mock.calls[0][1]).toMatchObject({
      fullname: 'GSoC Check Edit Entity Ltd',
    })
    expect(updateMock.mock.calls[0][1]).not.toHaveProperty('firstname')
  })

  it('does not save a wrong email address', async () => {
    retrieveOneMock.mockResolvedValue({ data: person })
    renderPage()

    await screen.findByDisplayValue('GSoC Check')
    fireEvent.change(screen.getByLabelText('Email Address'), {
      target: { value: 'not an email' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(
      await screen.findByText('Please enter a valid email address.')
    ).toBeTruthy()
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('shows the error from Fineract and stays on the form', async () => {
    retrieveOneMock.mockResolvedValue({ data: person })
    updateMock.mockRejectedValue({
      response: {
        data: {
          errors: [
            {
              defaultUserMessage:
                'Client activation date cannot be a date before the office opening date.',
            },
          ],
        },
      },
    })
    renderPage()

    await screen.findByDisplayValue('GSoC Check')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(
      await screen.findByText(
        'Client activation date cannot be a date before the office opening date.'
      )
    ).toBeTruthy()
    expect(screen.queryByText('Client general page')).toBeNull()
  })

  it('lets the officer try again when the client does not load', async () => {
    retrieveOneMock
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({ data: person })
    renderPage()

    await screen.findByText('Failed to load the client.')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByDisplayValue('GSoC Check')).toBeTruthy()
  })

  it('does not go back to the client if the officer already left the page', async () => {
    let finishSave: () => void = () => {}
    retrieveOneMock.mockResolvedValue({ data: person })
    updateMock.mockImplementation(
      () => new Promise<void>(resolve => (finishSave = resolve))
    )
    renderPage()

    await screen.findByDisplayValue('GSoC Check')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    fireEvent.click(screen.getByText('Leave page'))
    await screen.findByText('Home page')
    finishSave()

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1))
    expect(screen.getByText('Home page')).toBeTruthy()
    expect(screen.queryByText('Client general page')).toBeNull()
  })

  it('does not keep the form of the old client when the client changes', async () => {
    retrieveOneMock
      .mockResolvedValueOnce({ data: person })
      // the other client never answers
      .mockImplementationOnce(() => new Promise(() => {}))
    renderPage()

    await screen.findByDisplayValue('GSoC Check')
    fireEvent.click(screen.getByText('Other client'))

    expect(await screen.findByText('Loading client...')).toBeTruthy()
    expect(screen.queryByDisplayValue('GSoC Check')).toBeNull()
  })

  it('accepts an email with spaces around it and saves it trimmed', async () => {
    retrieveOneMock.mockResolvedValue({ data: person })
    updateMock.mockResolvedValue({ data: {} })
    renderPage()

    await screen.findByDisplayValue('GSoC Check')
    fireEvent.change(screen.getByLabelText('Email Address'), {
      target: { value: '  gsoc.check@example.com ' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(await screen.findByText('Client general page')).toBeTruthy()
    expect(updateMock.mock.calls[0][1]).toMatchObject({
      emailAddress: 'gsoc.check@example.com',
    })
  })

  it('locks the fields while saving and unlocks them if the save fails', async () => {
    let failSave: (reason: unknown) => void = () => {}
    retrieveOneMock.mockResolvedValue({ data: person })
    updateMock.mockImplementation(
      () => new Promise((_, reject) => (failSave = reject))
    )
    renderPage()

    const firstName = await screen.findByDisplayValue('GSoC Check')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    // the fields sit in a disabled fieldset, so they cannot be changed
    expect(firstName.matches(':disabled')).toBe(true)

    failSave({ response: { data: {} } })
    expect(await screen.findByText('Failed to update client.')).toBeTruthy()
    expect(firstName.matches(':disabled')).toBe(false)
  })

  it('stays on another client opened while an earlier save was running', async () => {
    let finishSave: () => void = () => {}
    retrieveOneMock
      .mockResolvedValueOnce({ data: person })
      .mockResolvedValueOnce({
        data: { ...person, id: 761, firstname: 'Other Client' },
      })
    updateMock.mockImplementation(
      () => new Promise<void>(resolve => (finishSave = resolve))
    )
    renderPage()

    await screen.findByDisplayValue('GSoC Check')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    fireEvent.click(screen.getByText('Other client'))
    const otherName = await screen.findByDisplayValue('Other Client')
    finishSave()

    await waitFor(() => expect(otherName.matches(':disabled')).toBe(false))
    expect(screen.queryByText('Client general page')).toBeNull()
  })

  it('does not lock another client opened while a save is still running', async () => {
    retrieveOneMock
      .mockResolvedValueOnce({ data: person })
      .mockResolvedValueOnce({
        data: { ...person, id: 761, firstname: 'Other Client' },
      })
    // the save of the first client never finishes
    updateMock.mockImplementation(() => new Promise<void>(() => {}))
    renderPage()

    await screen.findByDisplayValue('GSoC Check')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    fireEvent.click(screen.getByText('Other client'))

    const otherName = await screen.findByDisplayValue('Other Client')
    expect(otherName.matches(':disabled')).toBe(false)
  })

  it('does not show the error of an earlier save on another client', async () => {
    let failSave: (reason: unknown) => void = () => {}
    retrieveOneMock
      .mockResolvedValueOnce({ data: person })
      .mockResolvedValueOnce({
        data: { ...person, id: 761, firstname: 'Other Client' },
      })
    updateMock.mockImplementation(
      () => new Promise((_, reject) => (failSave = reject))
    )
    renderPage()

    await screen.findByDisplayValue('GSoC Check')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    fireEvent.click(screen.getByText('Other client'))
    const otherName = await screen.findByDisplayValue('Other Client')
    failSave({ response: { data: {} } })

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1))
    expect(screen.queryByText('Failed to update client.')).toBeNull()
    expect(otherName.matches(':disabled')).toBe(false)
  })
})
