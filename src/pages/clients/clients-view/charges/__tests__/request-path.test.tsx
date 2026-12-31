/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

// These tests run the generated Fineract client and getConfiguration for
// real, with only the network replaced, to see which tenant a request
// really carries when another tab signs in to another tenant after the
// page's check and before the client builds the request.

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import axios, { type InternalAxiosRequestConfig } from 'axios'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { switchTo } = vi.hoisted(() => ({
  // the tenant another tab signs in to right after the next check
  switchTo: { tenant: undefined as string | undefined },
}))

// The page's own check runs as it is; another tab signs in to another
// tenant the moment it has passed, before the generated client reads the
// headers.
vi.mock('@/lib/request-target', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/request-target')>()
  return {
    ...actual,
    signedInElsewhere: (
      target: Parameters<typeof actual.signedInElsewhere>[0]
    ) => {
      const elsewhere = actual.signedInElsewhere(target)
      if (switchTo.tenant) {
        localStorage.setItem('mifosTenant', switchTo.tenant)
        switchTo.tenant = undefined
      }
      return elsewhere
    },
  }
})

vi.mock('@/lib/business-date', () => ({
  currentBusinessDate: async () => '2026-12-19',
}))

vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({ can: () => true }),
}))

import { ClientChargesApi } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { captureTarget, setTenantId } from '@/lib/http-client'
import { boundTo } from '@/lib/request-target'
import PayClientCharge from '../pay-charge/PayClientCharge'
import { clearPaymentsForTests } from '../pay-charge/payments-in-flight'
import ViewCharge from '../view-charge/ViewCharge'
import ClientsGeneralTab from '../../general-tab/ClientsGeneralTab'

const charge = {
  id: 10,
  clientId: 720,
  name: 'Membership fee',
  amount: 12,
  amountPaid: 5,
  amountWaived: 0,
  amountOutstanding: 7,
  isPaid: false,
  isWaived: false,
  currency: { code: 'USD' },
  chargeTimeType: { id: 2, value: 'Specified due date' },
  clientTransactionDatas: [
    {
      id: 55,
      type: { code: 'clientTransactionType.payCharge', value: 'Pay Charge' },
      date: [2026, 12, 1],
      amount: 5,
      reversed: false,
    },
  ],
}

const originalAdapter = axios.defaults.adapter
// every request the generated clients sent, in order
let sent: InternalAxiosRequestConfig[] = []

const tenantOf = (config: InternalAxiosRequestConfig) =>
  config.headers['Fineract-Platform-TenantId']

const posts = () => sent.filter(config => config.method === 'post')

beforeEach(() => {
  sent = []
  switchTo.tenant = undefined
  setTenantId('default')
  // The generated clients call through the global axios instance.
  axios.defaults.adapter = async config => {
    sent.push(config)
    const data = config.method === 'get' ? charge : { resourceId: 1 }
    return { data, status: 200, statusText: 'OK', headers: {}, config }
  }
})

afterEach(() => {
  cleanup()
  clearPaymentsForTests()
  axios.defaults.adapter = originalAdapter
  localStorage.clear()
})

describe('boundTo', () => {
  it(
    'keeps the tenant of the target when storage changes before the client builds the request',
    { timeout: 30_000 },
    async () => {
      const api = new ClientChargesApi(getConfiguration())
      const target = captureTarget()
      setTenantId('other-bank')

      await api.payOrWaiveClientCharge(720, 10, {}, 'waive')
      await api.payOrWaiveClientCharge(720, 10, {}, 'waive', boundTo(target))

      // without it the request follows storage
      expect(tenantOf(sent[0])).toBe('other-bank')
      expect(tenantOf(sent[1])).toBe('default')
      // and keeps its other options
      await api.retrieveClientCharge(
        720,
        10,
        boundTo(target, { params: { associations: 'all' } })
      )
      expect(tenantOf(sent[2])).toBe('default')
      expect(sent[2].params).toEqual({ associations: 'all' })
    }
  )
})

describe('charge pages, through the real request path', () => {
  it(
    'pays in the tenant that was checked when another tab signs in to another tenant right after the check',
    { timeout: 30_000 },
    async () => {
      render(
        <MemoryRouter initialEntries={['/clients/720/charges/10/pay']}>
          <Routes>
            <Route
              path="/clients/:clientId/charges/:chargeId/pay"
              element={<PayClientCharge />}
            />
            <Route
              path="/clients/:clientId/general"
              element={<h1>General</h1>}
            />
          </Routes>
        </MemoryRouter>
      )
      const submit = await screen.findByRole('button', { name: 'Submit' })
      await waitFor(() =>
        expect((submit as HTMLButtonElement).disabled).toBe(false)
      )
      expect(tenantOf(sent[0])).toBe('default')

      switchTo.tenant = 'other-bank'
      fireEvent.click(submit)

      await waitFor(() => expect(posts()).toHaveLength(1))
      expect(localStorage.getItem('mifosTenant')).toBe('other-bank')
      expect(posts()[0].url).toContain(
        '/v1/clients/720/charges/10?command=paycharge'
      )
      expect(tenantOf(posts()[0])).toBe('default')
    }
  )

  it(
    'reads the charge in the tenant that was checked when another tab signs in right after the check',
    { timeout: 30_000 },
    async () => {
      switchTo.tenant = 'other-bank'
      render(
        <MemoryRouter initialEntries={['/clients/720/charges/10/pay']}>
          <Routes>
            <Route
              path="/clients/:clientId/charges/:chargeId/pay"
              element={<PayClientCharge />}
            />
          </Routes>
        </MemoryRouter>
      )
      await screen.findByRole('button', { name: 'Submit' })
      expect(localStorage.getItem('mifosTenant')).toBe('other-bank')
      expect(tenantOf(sent[0])).toBe('default')
    }
  )

  const renderViewCharge = () =>
    render(
      <MemoryRouter initialEntries={['/clients/720/charges/10']}>
        <Routes>
          <Route
            path="/clients/:clientId/charges/:chargeId"
            element={<ViewCharge />}
          />
        </Routes>
      </MemoryRouter>
    )

  it(
    'waives on View Charge in the tenant that was checked when another tab signs in right after the check',
    { timeout: 30_000 },
    async () => {
      renderViewCharge()
      fireEvent.click(
        await screen.findByRole('button', { name: /Waive Charge/ })
      )
      const dialog = await screen.findByRole('alertdialog')

      switchTo.tenant = 'other-bank'
      fireEvent.click(
        within(dialog).getByRole('button', { name: /Waive|Confirm/ })
      )

      await waitFor(() => expect(posts()).toHaveLength(1))
      expect(posts()[0].url).toContain(
        '/v1/clients/720/charges/10?command=waive'
      )
      expect(tenantOf(posts()[0])).toBe('default')
    }
  )

  it(
    'undoes on View Charge in the tenant that was checked when another tab signs in right after the check',
    { timeout: 30_000 },
    async () => {
      renderViewCharge()
      fireEvent.click(
        await screen.findByRole('button', { name: 'Undo transaction 55' })
      )
      const dialog = await screen.findByRole('alertdialog')

      switchTo.tenant = 'other-bank'
      fireEvent.click(
        within(dialog).getByRole('button', { name: /Undo|Confirm/ })
      )

      await waitFor(() => expect(posts()).toHaveLength(1))
      expect(posts()[0].url).toContain(
        '/v1/clients/720/transactions/55?command=undo'
      )
      expect(tenantOf(posts()[0])).toBe('default')
    }
  )

  it(
    'waives from the General tab in the tenant the list came from when another tab signs in right after the check',
    { timeout: 30_000 },
    async () => {
      axios.defaults.adapter = async config => {
        sent.push(config)
        const url = config.url ?? ''
        const data =
          config.method === 'post'
            ? { resourceId: 1 }
            : url.includes('/charges')
              ? { pageItems: [charge] }
              : url.includes('/runreports/')
                ? { data: [] }
                : {}
        return { data, status: 200, statusText: 'OK', headers: {}, config }
      }
      render(
        <MemoryRouter initialEntries={['/clients/720/general']}>
          <Routes>
            <Route
              path="/clients/:id/general"
              element={<ClientsGeneralTab />}
            />
          </Routes>
        </MemoryRouter>
      )
      const waive = (await screen.findByRole('button', {
        name: 'Waive Membership fee',
      })) as HTMLButtonElement
      await waitFor(() => expect(waive.disabled).toBe(false))
      fireEvent.click(waive)

      switchTo.tenant = 'other-bank'
      fireEvent.click(screen.getByRole('button', { name: 'Waive Charge' }))

      await waitFor(() => expect(posts()).toHaveLength(1))
      expect(posts()[0].url).toContain(
        '/v1/clients/720/charges/10?command=waive'
      )
      expect(tenantOf(posts()[0])).toBe('default')
    }
  )
})
