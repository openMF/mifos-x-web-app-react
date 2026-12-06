/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import enSavings from '@/locales/en-US/savings.json'
import esSavings from '@/locales/es-ES/savings.json'

const { http, retrieveAccount } = vi.hoisted(() => ({
  http: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
  retrieveAccount: vi.fn(),
}))
vi.mock('@/lib/axios', () => ({ default: http }))
vi.mock('@/lib/env-config', () => ({
  envConfig: { interbankTransfersEnabled: true, tenantId: 'default' },
}))
vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))
vi.mock('@/fineract-api', () => ({
  SavingsAccountApi: class {
    retrieveOne25 = retrieveAccount
  },
}))
vi.mock('@/components/custom/breadcrumbs/AppBreadCrumbs', () => ({
  AppBreadCrumbs: () => null,
}))
vi.mock('../../useSavingsActionBreadcrumbs', () => ({
  useSavingsActionBreadcrumbs: () => [],
}))

import { setTenantId } from '@/lib/http-client'

import LinkPaymentSystem from '../LinkPaymentSystem'

const linked = { maskedIban: 'CR**1234', mobileNumber: '88881234' }

const open = async (lng = 'en-US') => {
  const i18n = i18next.createInstance()
  await i18n.use(initReactI18next).init({
    lng,
    ns: ['savings'],
    defaultNS: 'savings',
    resources: {
      'en-US': { savings: enSavings },
      'es-ES': { savings: esSavings },
    },
    interpolation: { escapeValue: false },
  })
  render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={['/clients/7/savings-accounts/42/link']}>
        <Routes>
          <Route
            path="/clients/:clientId/savings-accounts/:accountId/link"
            element={<LinkPaymentSystem />}
          />
        </Routes>
      </MemoryRouter>
    </I18nextProvider>
  )
}

describe('LinkPaymentSystem', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    setTenantId('default')
    retrieveAccount.mockResolvedValue({
      data: { clientId: 7, externalId: 'CR001234' },
    })
    http.get.mockResolvedValue({ data: [linked] })
    // the connector answers with the OTP it sent
    http.post.mockResolvedValue({ data: { changes: { otp: 123456 } } })
  })
  afterEach(cleanup)

  it('leaves the OTP blank when linking, so it has to be typed in', async () => {
    await open()
    await screen.findByText('CR**1234')
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    fireEvent.change(screen.getByLabelText('Phone*'), {
      target: { value: '88885678' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Request OTP' }))

    await screen.findByText('An OTP was sent to the phone.')
    const otp = screen.getByLabelText<HTMLInputElement>('OTP*')
    expect(otp.value).toBe('')
    const submit = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Add',
    })
    expect(submit.disabled).toBe(true)

    fireEvent.change(otp, { target: { value: '123456' } })
    expect(submit.disabled).toBe(false)
  })

  it('leaves the OTP blank when unlinking, so it has to be typed in', async () => {
    await open()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Remove +506 88881234' })
    )

    await screen.findByText('An OTP was sent to the phone.')
    const otp = screen.getByLabelText<HTMLInputElement>('OTP*')
    expect(otp.value).toBe('')
    const submit = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Remove',
    })
    expect(submit.disabled).toBe(true)

    fireEvent.change(otp, { target: { value: '123456' } })
    expect(submit.disabled).toBe(false)
  })

  it('is shown in the chosen language', async () => {
    http.get.mockRejectedValue(new Error('offline'))
    await open('es-ES')
    const { messages, add } = esSavings.linkPaymentSystem
    await screen.findByText(new RegExp(messages.loadPhones))
    expect(screen.getByRole('button', { name: add })).toBeTruthy()
  })

  it('says the IBAN is missing when the account loads after Add opened', async () => {
    let loaded = (_: unknown) => {}
    retrieveAccount.mockReturnValue(new Promise(resolve => (loaded = resolve)))
    await open()
    await screen.findByText('CR**1234')
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.queryByText(/has no IBAN/)).toBeNull()

    await act(async () => loaded({ data: { clientId: 7 } }))
    expect(screen.getByText(/has no IBAN/)).toBeTruthy()
  })

  it('sends nothing after another tab signed in to another tenant', async () => {
    await open()
    const remove = await screen.findByRole('button', {
      name: 'Remove +506 88881234',
    })
    setTenantId('other')
    fireEvent.click(remove)

    await screen.findByText(enSavings.view.targetChanged)
    expect(http.post).not.toHaveBeenCalled()
    expect(screen.queryByLabelText('OTP*')).toBeNull()
  })
})
