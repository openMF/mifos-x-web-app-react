/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { afterEach, describe, expect, it } from 'vitest'

import {
  clearPaymentsForTests,
  markAnswered,
  markSending,
  markUnconfirmed,
  paymentKey,
  paymentState,
  readShown,
  startRead,
} from '../payments-in-flight'
import { routeId } from '@/lib/route-id'

const bank = { server: 'https://fineract.example', tenant: 'default' }
const key = (chargeId: string) => paymentKey(bank, 1, Number(chargeId))

describe('payments in flight', () => {
  afterEach(() => clearPaymentsForTests())

  it('keeps one record per charge', () => {
    markSending(key('10'))
    const other = markSending(key('11'))
    markAnswered(key('11'), other)
    readShown(key('11'), startRead())

    expect(paymentState(key('10'))).toBe('sending')
    expect(paymentState(key('11'))).toBeUndefined()
  })

  it('keeps the records of different tenants and servers apart', () => {
    markSending(paymentKey(bank, 1, 10))

    expect(
      paymentState(paymentKey({ ...bank, tenant: 'other' }, 1, 10))
    ).toBeUndefined()
    expect(
      paymentState(paymentKey({ ...bank, server: 'https://b.example' }, 1, 10))
    ).toBeUndefined()
  })

  it('treats 010 and 10 as the same charge, as the API does', () => {
    markSending(paymentKey(bank, routeId('0720')!, routeId('010')!))

    expect(paymentState(paymentKey(bank, 720, 10))).toBe('sending')
  })

  it('ends an answered payment only when a read that started after it is shown', () => {
    const attempt = markSending(key('10'))
    const olderRead = startRead()
    markAnswered(key('10'), attempt)

    readShown(key('10'), olderRead)
    expect(paymentState(key('10'))).toBe('answered')

    readShown(key('10'), startRead())
    expect(paymentState(key('10'))).toBeUndefined()
  })

  it('ends an unconfirmed payment only with a read that started after it', () => {
    const attempt = markSending(key('10'))
    markAnswered(key('10'), attempt)
    const olderRead = startRead()
    markUnconfirmed(key('10'), attempt)

    readShown(key('10'), olderRead)
    expect(paymentState(key('10'))).toBe('unconfirmed')

    readShown(key('10'), startRead())
    expect(paymentState(key('10'))).toBeUndefined()
  })

  it('does not end a payment that is still on its way with a read', () => {
    markSending(key('10'))

    readShown(key('10'), startRead())

    expect(paymentState(key('10'))).toBe('sending')
  })

  it('lets an older payment’s late news change nothing of a newer payment', () => {
    const first = markSending(key('10'))
    markAnswered(key('10'), first)
    readShown(key('10'), startRead())
    markSending(key('10'))

    markUnconfirmed(key('10'), first)
    markAnswered(key('10'), first)

    expect(paymentState(key('10'))).toBe('sending')
  })
})
