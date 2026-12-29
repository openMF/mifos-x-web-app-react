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
  cycleReducer,
  NO_CYCLES,
} from '../../shared-steps/borrower-cycle/cycleModel'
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
      cycles: NO_CYCLES,
      accounting: {},
    })

    expect(request.paymentAllocation).toHaveLength(1)
    expect(request.paymentAllocation?.[0].transactionType).toBe('DEFAULT')
    expect(request.creditAllocation).toEqual([])
  })

  it('leaves the allocations out with any other strategy', () => {
    const request = toCreateRequest(payloadWith('mifos-standard-strategy'), {
      allocations,
      cycles: NO_CYCLES,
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

    const request = toCreateRequest(payload, {
      allocations,
      cycles: NO_CYCLES,
      accounting: {},
    })

    expect(request.loanScheduleType).toBe('CUMULATIVE')
    expect(request).not.toHaveProperty('paymentAllocation')
    expect(request).not.toHaveProperty('creditAllocation')
    expect(request).not.toHaveProperty('loanScheduleProcessingType')
  })

  it('takes the accounting rule and accounts from the Accounting step', () => {
    const request = toCreateRequest(payloadWith(ADVANCED), {
      allocations,
      cycles: NO_CYCLES,
      accounting: { accountingRule: 3, fundSourceAccountId: 7 },
    })

    expect(request.accountingRule).toBe(3)
    expect(request.fundSourceAccountId).toBe(7)
  })

  it('writes the request in the locale and date format Classic uses', () => {
    const request = toCreateRequest(payloadWith(ADVANCED), {
      allocations,
      cycles: NO_CYCLES,
      accounting: {},
    })

    expect(request.locale).toBe('en')
    expect(request.dateFormat).toBe('dd MMMM yyyy')
  })

  describe('the loan cycle variations', () => {
    const twoLoans = cycleReducer(NO_CYCLES, { type: 'add', term: 'principal' })
    const cycles = ['100', '200'].reduce(
      (state, text, index) =>
        cycleReducer(state, {
          type: 'change',
          term: 'principal',
          id: twoLoans.rows.principal[index].id,
          value: 'default',
          text,
        }),
      twoLoans
    )
    const jlg = (useBorrowerCycle: boolean) =>
      toCreateRequest(
        buildPayload({ ...initialStateFor('jlg'), useBorrowerCycle }, 'jlg'),
        { allocations, cycles, accounting: {} }
      )

    it('go with a JLG Loan whose terms vary by loan cycle', () => {
      expect(jlg(true)).toMatchObject({
        useBorrowerCycle: true,
        principalVariationsForBorrowerCycle: [
          { valueConditionType: 2, borrowerCycleNumber: 1, defaultValue: 100 },
          { valueConditionType: 3, borrowerCycleNumber: 1, defaultValue: 200 },
        ],
        numberOfRepaymentVariationsForBorrowerCycle: [],
        interestRateVariationsForBorrowerCycle: [],
      })
    })

    it('go empty once the terms no longer vary', () => {
      expect(jlg(false)).toMatchObject({
        useBorrowerCycle: false,
        principalVariationsForBorrowerCycle: [],
      })
    })
  })
})
