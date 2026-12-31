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
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import clientsLocale from '@/locales/en-US/clients.json'

const { retrieveAllClientChargesMock } = vi.hoisted(() => ({
  retrieveAllClientChargesMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ClientChargesApi: class {
    retrieveAllClientCharges = retrieveAllClientChargesMock
  },
}))

import ChargesOverview from '../ChargesOverview'

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/clients/720/charges/overview']}>
      <Routes>
        <Route
          path="/clients/:clientId/charges/overview"
          element={<ChargesOverview />}
        />
        <Route
          path="/clients/:clientId/charges/:chargeId"
          element={<h1>View charge</h1>}
        />
      </Routes>
    </MemoryRouter>
  )

const makeCharge = (id: number, extra = {}) => ({
  id,
  name: `Charge ${id}`,
  amount: 10,
  amountPaid: 0,
  amountWaived: 0,
  amountOutstanding: 10,
  isPaid: false,
  isWaived: false,
  ...extra,
})

describe('ChargesOverview', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'clients')) {
      i18next.addResourceBundle('en-US', 'clients', clientsLocale)
    }
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('lists every charge of the client, paid and waived ones too', async () => {
    retrieveAllClientChargesMock.mockResolvedValue({
      data: {
        pageItems: [
          makeCharge(1),
          makeCharge(2, { isPaid: true, amountPaid: 10, amountOutstanding: 0 }),
          makeCharge(3, {
            isWaived: true,
            amountWaived: 10,
            amountOutstanding: 0,
          }),
        ],
      },
    })

    renderPage()

    expect(await screen.findByText('Charge 1')).toBeTruthy()
    expect(screen.getByText('Charge 2')).toBeTruthy()
    expect(screen.getByText('Charge 3')).toBeTruthy()
    // all charges, not only the ones still to pay, first page of ten
    expect(retrieveAllClientChargesMock).toHaveBeenCalledWith(
      720,
      undefined,
      undefined,
      10,
      0
    )
  })

  it('opens a charge when its row is clicked', async () => {
    retrieveAllClientChargesMock.mockResolvedValue({
      data: { pageItems: [makeCharge(4)] },
    })

    renderPage()
    fireEvent.click(await screen.findByText('Charge 4'))

    expect(screen.getByRole('heading', { name: 'View charge' })).toBeTruthy()
  })

  it('asks Fineract for one page at a time', async () => {
    // Fineract pages the list itself and sends 10 rows when no limit is given
    const all = Array.from({ length: 12 }, (_, i) => makeCharge(i + 1))
    retrieveAllClientChargesMock.mockImplementation(
      (_id, _status, _pending, limit: number, offset: number) =>
        Promise.resolve({
          data: {
            totalFilteredRecords: all.length,
            pageItems: all.slice(offset, offset + limit),
          },
        })
    )

    renderPage()
    expect(await screen.findByText('Charge 10')).toBeTruthy()
    expect(screen.queryByText('Charge 11')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    const table = screen.getByRole('table')
    expect(await within(table).findByText('Charge 11')).toBeTruthy()
    expect(within(table).queryByText('Charge 1')).toBeNull()
    expect(retrieveAllClientChargesMock).toHaveBeenLastCalledWith(
      720,
      undefined,
      undefined,
      10,
      10
    )
    expect(
      (screen.getByRole('button', { name: 'Next' }) as HTMLButtonElement)
        .disabled
    ).toBe(true)
  })

  it('says when the client has no charges', async () => {
    retrieveAllClientChargesMock.mockResolvedValue({ data: { pageItems: [] } })

    renderPage()

    expect(await screen.findByText('This client has no charges.')).toBeTruthy()
  })

  it('says when the charges cannot be loaded', async () => {
    retrieveAllClientChargesMock.mockRejectedValue(new Error('network'))

    renderPage()

    expect(
      await screen.findByText('Failed to load the client’s charges.')
    ).toBeTruthy()
  })

  it('opens a charge from the keyboard through its name link', async () => {
    retrieveAllClientChargesMock.mockResolvedValue({
      data: { pageItems: [makeCharge(4)], totalFilteredRecords: 1 },
    })

    renderPage()
    const link = await screen.findByRole('link', { name: 'Charge 4' })

    expect(link.getAttribute('href')).toBe('/clients/720/charges/4')
  })

  it('keeps the page number with the rows it belongs to while the next page loads', async () => {
    const all = Array.from({ length: 12 }, (_, i) => makeCharge(i + 1))
    let answerPage2: (value: unknown) => void = () => {}
    retrieveAllClientChargesMock.mockImplementation(
      (_id, _status, _pending, limit: number, offset: number) =>
        offset === 0
          ? Promise.resolve({
              data: {
                totalFilteredRecords: all.length,
                pageItems: all.slice(0, limit),
              },
            })
          : new Promise(resolve => {
              answerPage2 = resolve
            })
    )

    renderPage()
    expect(await screen.findByText(/Page 1 of 2/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    // still page 1's rows, so the caption still says page 1
    expect(screen.getByText(/Page 1 of 2/)).toBeTruthy()
    expect(screen.getByText('Charge 1')).toBeTruthy()

    answerPage2({
      data: { totalFilteredRecords: all.length, pageItems: all.slice(10) },
    })
    expect(await screen.findByText(/Page 2 of 2/)).toBeTruthy()
    expect(screen.getByText('Charge 11')).toBeTruthy()
  })

  it('sends nothing when the address has a client id that isn’t plain digits', async () => {
    render(
      <MemoryRouter initialEntries={['/clients/7.2e2/charges/overview']}>
        <Routes>
          <Route
            path="/clients/:clientId/charges/overview"
            element={<ChargesOverview />}
          />
        </Routes>
      </MemoryRouter>
    )
    expect(
      await screen.findByText(/isn’t written in plain digits/)
    ).toBeTruthy()
    expect(retrieveAllClientChargesMock).not.toHaveBeenCalled()
  })
})
