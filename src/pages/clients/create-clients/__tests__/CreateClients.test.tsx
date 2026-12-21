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
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import RouteSuccessMessage from '@/components/custom/route-success-message/RouteSuccessMessage'
import clientsLocale from '@/locales/en-US/clients.json'

const { retrieveTemplateMock, createMock } = vi.hoisted(() => ({
  retrieveTemplateMock: vi.fn(),
  createMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ClientApi: class {
    retrieveTemplate5 = retrieveTemplateMock
    create6 = createMock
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

import CreateClients from '../CreateClients'

const renderAndSubmit = async () => {
  render(
    <MemoryRouter initialEntries={['/clients/create']}>
      <Routes>
        <Route path="/clients/create" element={<CreateClients />} />
        <Route
          path="/clients"
          element={
            <>
              <div>Clients list</div>
              <RouteSuccessMessage />
            </>
          }
        />
        <Route path="/clients/:id" element={<div>Client page</div>} />
      </Routes>
    </MemoryRouter>
  )

  fireEvent.change(await screen.findByLabelText('Office*'), {
    target: { value: '1' },
  })
  fireEvent.change(document.getElementById('firstname')!, {
    target: { value: 'GSoC Check' },
  })
  fireEvent.change(document.getElementById('lastname')!, {
    target: { value: 'Held Client' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
  await waitFor(() => expect(createMock).toHaveBeenCalled())
}

describe('CreateClients', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'clients')) {
      i18next.addResourceBundle('en-US', 'clients', clientsLocale)
    }
    retrieveTemplateMock.mockResolvedValue({
      data: { officeOptions: [{ id: 1, name: 'Head Office' }] },
    })
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('goes to the new client after a normal create', async () => {
    createMock.mockResolvedValue({ data: { clientId: 901, resourceId: 901 } })
    await renderAndSubmit()

    expect(await screen.findByText('Client page')).toBeTruthy()
  })

  it('goes to the clients list and says the client awaits approval when maker-checker holds the create', async () => {
    createMock.mockResolvedValue({
      data: { commandId: 57, resourceId: null, rollbackTransaction: true },
    })
    await renderAndSubmit()

    expect(await screen.findByText('Clients list')).toBeTruthy()
    expect(
      screen.getByText(
        'Client sent for approval (command 57). It will be created once a checker approves it.'
      )
    ).toBeTruthy()
    expect(screen.queryByText('Client created successfully.')).toBeNull()
  })
})
