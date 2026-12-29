/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import { ADVANCED_PAYMENT_ALLOCATION_STRATEGY as ADVANCED } from '../../loanScheduleRules'
import {
  initialAllocations,
  type AllocationTemplate,
} from '../../shared-steps/payment-allocation/allocationModel'
// The allocation options a Fineract sandbox sends with the loan product template
import allocationTemplate from '../../__tests__/fixtures/loanProductTemplate.json'
import { toCreateRequest } from '../config/createRequest'
import { buildPayload } from '../config/payload'
import { initialStateFor } from '../config/profiles'

const allocations = initialAllocations(
  allocationTemplate as unknown as AllocationTemplate
)
const payloadWith = (strategy: string) => ({
  ...buildPayload(initialStateFor('personal'), 'personal'),
  transactionProcessingStrategyCode: strategy,
})

describe('toCreateRequest', () => {
  it('adds the allocations with the advanced strategy', () => {
    const request = toCreateRequest(payloadWith(ADVANCED), {
      allocations,
      accounting: {},
    })

    expect(request.paymentAllocation).toHaveLength(1)
    expect(request.paymentAllocation?.[0].transactionType).toBe('DEFAULT')
    expect(request.creditAllocation).toEqual([])
  })

  it('leaves the allocations out with any other strategy', () => {
    const request = toCreateRequest(payloadWith('mifos-standard-strategy'), {
      allocations,
      accounting: {},
    })

    expect(request).not.toHaveProperty('paymentAllocation')
    expect(request).not.toHaveProperty('creditAllocation')
  })

  it('sends an Auto Loan on a Cumulative schedule without allocations or a processing type', () => {
    const payload = buildPayload(
      {
        ...initialStateFor('auto'),
        loanScheduleType: 'Cumulative',
        transactionProcessingStrategyCode: 'mifos-standard-strategy',
      },
      'auto'
    )

    const request = toCreateRequest(payload, { allocations, accounting: {} })

    expect(request.loanScheduleType).toBe('CUMULATIVE')
    expect(request).not.toHaveProperty('paymentAllocation')
    expect(request).not.toHaveProperty('creditAllocation')
    expect(request).not.toHaveProperty('loanScheduleProcessingType')
  })

  it('takes the accounting rule and accounts from the Accounting step', () => {
    const request = toCreateRequest(payloadWith(ADVANCED), {
      allocations,
      accounting: { accountingRule: 3, fundSourceAccountId: 7 },
    })

    expect(request.accountingRule).toBe(3)
    expect(request.fundSourceAccountId).toBe(7)
  })

  it('writes the request in the locale and date format Classic uses', () => {
    const request = toCreateRequest(payloadWith(ADVANCED), {
      allocations,
      accounting: {},
    })

    expect(request.locale).toBe('en')
    expect(request.dateFormat).toBe('dd MMMM yyyy')
  })
})
