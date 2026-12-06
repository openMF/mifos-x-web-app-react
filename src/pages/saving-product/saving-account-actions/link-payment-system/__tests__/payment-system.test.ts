/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { http } = vi.hoisted(() => ({
  http: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}))
vi.mock('@/lib/axios', () => ({ default: http }))

import {
  isValidOtp,
  isValidPhoneNumber,
  linkedAccountLabel,
  normalizePhoneNumber,
  otpFromResponse,
  paymentSystemApi,
} from '../payment-system'

describe('phone numbers', () => {
  it('keeps the 8 digit national number', () => {
    expect(normalizePhoneNumber('8888-1234')).toBe('88881234')
    expect(normalizePhoneNumber('+506 8888 1234')).toBe('88881234')
    expect(normalizePhoneNumber(undefined)).toBe('')
  })

  it('accepts only 8 digits', () => {
    expect(isValidPhoneNumber('88881234')).toBe(true)
    expect(isValidPhoneNumber('50688881234')).toBe(true)
    expect(isValidPhoneNumber('8888123')).toBe(false)
    expect(isValidPhoneNumber('888812345')).toBe(false)
  })
})

describe('OTP', () => {
  it('accepts digits only', () => {
    expect(isValidOtp('123456')).toBe(true)
    expect(isValidOtp('12a456')).toBe(false)
    expect(isValidOtp('')).toBe(false)
  })

  it('reads the OTP the request answers with, when there is one', () => {
    expect(otpFromResponse({ changes: { otp: 123456 } })).toBe('123456')
    expect(otpFromResponse({ changes: {} })).toBe('')
    expect(otpFromResponse(null)).toBe('')
  })
})

describe('linkedAccountLabel', () => {
  it('prefers the masked IBAN', () => {
    expect(
      linkedAccountLabel({ maskedIban: 'CR**1234', iban: 'CR001234' })
    ).toBe('CR**1234')
    expect(linkedAccountLabel({ iban: 'CR001234' })).toBe('CR001234')
  })
})

describe('paymentSystemApi', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    http.get.mockResolvedValue({ data: [] })
    http.post.mockResolvedValue({ data: {} })
    http.delete.mockResolvedValue({ data: {} })
  })

  it('sends the same requests as the Angular web app', async () => {
    await paymentSystemApi.linkedPhones(42)
    expect(http.get).toHaveBeenCalledWith(
      'v2/sinpe/enrollment/savingsaccounts/42/phones'
    )

    await paymentSystemApi.requestOtp(7, '88881234')
    expect(http.post).toHaveBeenCalledWith('v2/sinpe/enrollment/request', {
      clientId: 7,
      mobileNumber: '88881234',
    })

    await paymentSystemApi.verifyPhone('88881234')
    expect(http.get).toHaveBeenCalledWith('v2/sinpe/enrollment/phone/88881234')

    const link = {
      clientId: 7,
      phoneNumber: '88881234',
      iban: 'CR001234',
      otp: '123456',
    }
    await paymentSystemApi.link(link)
    expect(http.post).toHaveBeenCalledWith(
      'v2/sinpe/enrollment/subscription',
      link
    )

    await paymentSystemApi.unlink('88881234', { clientId: 7, otp: '123456' })
    expect(http.delete).toHaveBeenCalledWith(
      'v2/sinpe/enrollment/subscription/88881234',
      { data: { clientId: 7, otp: '123456' } }
    )
  })
})
