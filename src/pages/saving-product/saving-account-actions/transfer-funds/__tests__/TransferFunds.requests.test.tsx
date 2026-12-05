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
import axios, { type InternalAxiosRequestConfig } from 'axios'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

// The page reads the tenant once, when it loads. Another tab then signs in
// to tenant2, which the generated client would read when it builds a request.
vi.mock('@/lib/http-client', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/http-client')>()),
  getTenantId: () => 'default',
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

import TransferFunds from '../TransferFunds'

const originalAdapter = axios.defaults.adapter

// answers like Fineract for the choices made so far
const fakeTemplate = (url: URL) => ({
  fromClient: { id: 720, displayName: 'GSoC Check A', officeId: 1 },
  fromAccount: { accountNo: '000225', productName: 'Saving usd' },
  currency: { code: 'USD' },
  toOfficeOptions: [{ id: 1, name: 'Head Office' }],
  toAccountTypeOptions: [{ id: 2, value: 'Savings Account' }],
  toClientOptions: url.searchParams.get('toOfficeId')
    ? [{ id: 679, displayName: 'GSoC Check accounts' }]
    : undefined,
  toAccountOptions: url.searchParams.get('toAccountType')
    ? [{ id: 216, accountNo: '000216', productName: 'Saving usd' }]
    : undefined,
})

describe('TransferFunds requests', () => {
  afterEach(() => {
    cleanup()
    axios.defaults.adapter = originalAdapter
    localStorage.removeItem('mifosTenant')
  })

  // Importing the generated client (one ~5 MB module) can take several
  // seconds on a cold cache.
  it(
    'sends every request to the tenant the form was loaded in',
    { timeout: 30_000 },
    async () => {
      // the generated client calls through the global axios instance
      const sent: InternalAxiosRequestConfig[] = []
      axios.defaults.adapter = async config => {
        sent.push(config)
        const url = new URL(config.url ?? '', 'http://localhost')
        const data = url.pathname.endsWith('/accounttransfers/template')
          ? fakeTemplate(url)
          : url.pathname.endsWith('/accounttransfers')
            ? { resourceId: 1 }
            : {}
        return { data, status: 200, statusText: 'OK', headers: {}, config }
      }
      localStorage.setItem('mifosTenant', 'tenant2')

      render(
        <MemoryRouter
          initialEntries={[
            '/groups/720/savings-accounts/225/actions/TransferFunds',
          ]}
        >
          <Routes>
            <Route
              path="/groups/:groupId/savings-accounts/:accountId/general"
              element={<div>Savings account page</div>}
            />
            <Route
              path="/groups/:groupId/savings-accounts/:accountId/actions/TransferFunds"
              element={<TransferFunds />}
            />
          </Routes>
        </MemoryRouter>
      )

      await screen.findByText('Saving usd - 000225')
      fireEvent.change(screen.getByLabelText('Office*'), {
        target: { value: '1' },
      })
      const clientInput = screen.getByLabelText('Client*')
      await waitFor(() => expect(clientInput).toHaveProperty('disabled', false))
      fireEvent.change(clientInput, { target: { value: 'gsoc' } })
      fireEvent.click(await screen.findByText('GSoC Check accounts'))
      fireEvent.change(screen.getByLabelText('Account Type*'), {
        target: { value: '2' },
      })
      await screen.findByText('Saving usd - 000216')
      fireEvent.change(screen.getByLabelText('Account*'), {
        target: { value: '216' },
      })
      fireEvent.change(screen.getByLabelText('Transfer Amount*'), {
        target: { value: '5' },
      })
      fireEvent.change(screen.getByLabelText('Description*'), {
        target: { value: 'Rent share' },
      })
      await waitFor(() =>
        expect(
          (screen.getByLabelText('Transaction Date*') as HTMLInputElement).value
        ).not.toBe('')
      )
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
      await screen.findByText('Savings account page')

      const transferRequests = sent.filter(config =>
        config.url?.includes('/accounttransfers')
      )
      const post = transferRequests.find(config => config.method === 'post')
      expect(post).toBeTruthy()
      expect(transferRequests.length).toBeGreaterThan(1)
      for (const config of transferRequests) {
        expect(config.headers['Fineract-Platform-TenantId']).toBe('default')
      }
    }
  )
})
