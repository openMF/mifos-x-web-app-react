/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import fineract from '@/lib/axios'

/**
 * The SINPE (Costa Rica fast payment) enrollment endpoints of the interbank
 * transfers connector, which runs beside Fineract. The same requests as the
 * Angular web app's SavingsService.
 */

/** A phone number linked to a savings account */
export type LinkedPhone = {
  savingsAccountId?: string | number
  iban?: string | null
  maskedIban?: string | null
  mobileNumber?: string | null
  status?: string | null
}

/**
 * The 8 digit national number: digits only, without the 506 country code
 * when it was typed in.
 */
export function normalizePhoneNumber(value: unknown): string {
  const digits = `${value ?? ''}`.replace(/\D/g, '')
  return digits.length === 11 && digits.startsWith('506')
    ? digits.slice(3)
    : digits
}

export const isValidPhoneNumber = (value: unknown) =>
  normalizePhoneNumber(value).length === 8

export const isValidOtp = (value: string) => /^[0-9]+$/.test(value)

/**
 * The OTP an enrollment request answers with, when the connector sends it
 * back (a test setup does), so the form can fill it in.
 */
export function otpFromResponse(response: unknown): string {
  const otp = (response as { changes?: { otp?: unknown } } | null)?.changes?.otp
  return otp == null ? '' : `${otp}`
}

/** The account as the list shows it: the masked IBAN when there is one */
export const linkedAccountLabel = (phone: LinkedPhone) =>
  phone.maskedIban || phone.iban || ''

const BASE = 'v2/sinpe/enrollment'

export const paymentSystemApi = {
  linkedPhones: (savingsAccountId: number) =>
    fineract
      .get<LinkedPhone[]>(`${BASE}/savingsaccounts/${savingsAccountId}/phones`)
      .then(r => r.data ?? []),

  /** Sends an OTP to the phone */
  requestOtp: (clientId: number, mobileNumber: string) =>
    fineract
      .post(`${BASE}/request`, { clientId, mobileNumber })
      .then(r => r.data),

  /** Checks the phone can be enrolled, after the OTP was sent */
  verifyPhone: (phoneNumber: string) =>
    fineract.get(`${BASE}/phone/${phoneNumber}`),

  link: (body: {
    clientId: number
    phoneNumber: string
    iban: string
    otp: string
  }) => fineract.post(`${BASE}/subscription`, body),

  unlink: (phoneNumber: string, body: { clientId: number; otp: string }) =>
    fineract.delete(`${BASE}/subscription/${phoneNumber}`, { data: body }),
}
