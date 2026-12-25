/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useSyncExternalStore } from 'react'

/**
 * Payments of client charges whose result isn't on screen yet, one record
 * per charge (server, tenant, client and charge). The record outlives the
 * pay page, so leaving the page and coming back can't start a second
 * payment.
 *
 * - `sending`: the payment is on its way and Fineract hasn't answered.
 * - `answered`: Fineract answered, but the pay page hasn't yet shown the
 *   charge as it is after that answer.
 * - `unconfirmed`: the payment failed and the charge couldn't be read
 *   afterwards, so nobody knows whether Fineract saved it.
 *
 * A charge with a record can't be paid. Only one thing ends a record: a pay
 * page showing a read of the charge that started after the record was made
 * (`readShown`). So the figures on screen always come after the payment,
 * and an older read that answers late can't end it. If nobody has the page
 * open, the record waits; the next visit's first read ends it.
 *
 * Each payment gets its own number (`attempt`). The answer to a payment,
 * and what happens after it, only change the record of that same payment,
 * so a late answer to an older payment can never touch a newer one.
 */
export type PaymentState = 'sending' | 'answered' | 'unconfirmed'

const records = new Map<
  string,
  { state: PaymentState; at: number; attempt: number }
>()
const listeners = new Set<() => void>()
let clock = 0

const changed = () => listeners.forEach(listener => listener())

/**
 * The record's key. Client and charge ids are only unique within one
 * Fineract server and tenant, so both are part of it. The ids are the
 * numbers the API is sent (see routeId), so two addresses for one charge,
 * such as "010" and "10", share one record.
 */
export const paymentKey = (
  target: { server: string; tenant: string },
  clientId: number,
  chargeId: number
) => JSON.stringify([target.server, target.tenant, clientId, chargeId])

/** A point in time, taken when a read of a charge starts */
export const startRead = () => ++clock

/** A payment starts; returns its number */
export const markSending = (key: string) => {
  const attempt = ++clock
  records.set(key, { state: 'sending', at: attempt, attempt })
  changed()
  return attempt
}

// changes the record only if it still belongs to that payment
const update = (key: string, attempt: number, state: PaymentState) => {
  if (records.get(key)?.attempt !== attempt) return
  records.set(key, { state, at: ++clock, attempt })
  changed()
}

/** Fineract answered the payment, with success or an error */
export const markAnswered = (key: string, attempt: number) =>
  update(key, attempt, 'answered')

/** The charge couldn't be read after that payment */
export const markUnconfirmed = (key: string, attempt: number) =>
  update(key, attempt, 'unconfirmed')

/**
 * A pay page now shows a read of the charge that started at `startedAt`.
 * It ends the record only if the payment has answered and the read started
 * after the record's last change.
 */
export const readShown = (key: string, startedAt: number) => {
  const record = records.get(key)
  if (record && record.state !== 'sending' && startedAt > record.at) {
    records.delete(key)
    changed()
  }
}

export const paymentState = (key: string): PaymentState | undefined =>
  records.get(key)?.state

/** The number of the payment the record belongs to, if any */
export const paymentAttempt = (key: string): number | undefined =>
  records.get(key)?.attempt

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The payment record of one charge, kept up to date */
export const usePaymentState = (key: string) =>
  useSyncExternalStore(subscribe, () => paymentState(key))

/** Only for tests: forget every record */
export const clearPaymentsForTests = () => {
  records.clear()
  changed()
}
