/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
// The allocation options a Fineract sandbox sends with the loan product template
import template from '../../../__tests__/fixtures/loanProductTemplate.json'
import {
  addableTransactionTypes,
  allocationProblems,
  allocationReducer,
  dueTypeOf,
  initialAllocations,
  mixesDueTypes,
  toAllocationPayload,
  withAllocations,
  type AllocationAction,
  type AllocationState,
} from '../allocationModel'

const TEMPLATE_ORDER = [
  'PAST_DUE_PENALTY',
  'PAST_DUE_FEE',
  'PAST_DUE_PRINCIPAL',
  'PAST_DUE_INTEREST',
  'DUE_PENALTY',
  'DUE_FEE',
  'DUE_PRINCIPAL',
  'DUE_INTEREST',
  'IN_ADVANCE_PENALTY',
  'IN_ADVANCE_FEE',
  'IN_ADVANCE_PRINCIPAL',
  'IN_ADVANCE_INTEREST',
]

const run = (...actions: AllocationAction[]) =>
  actions.reduce(allocationReducer, initialAllocations(template))

const add = (code: string, kind: 'payment' | 'credit'): AllocationAction => ({
  type: 'add',
  transactionType: { code, kind },
  template,
})

describe('initialAllocations', () => {
  it('starts with a DEFAULT allocation in the template order', () => {
    expect(initialAllocations(template)).toEqual([
      {
        kind: 'payment',
        transactionType: 'DEFAULT',
        order: TEMPLATE_ORDER,
        futureInstallmentRule: 'NEXT_INSTALLMENT',
      },
    ])
  })
})

describe('addableTransactionTypes', () => {
  it('offers every payment type but DEFAULT, then the credit types', () => {
    const addable = addableTransactionTypes(
      initialAllocations(template),
      template
    )
    expect(addable).toHaveLength(15)
    expect(addable[0]).toEqual({ code: 'REPAYMENT', kind: 'payment' })
    expect(addable.at(-1)).toEqual({ code: 'CHARGEBACK', kind: 'credit' })
    expect(addable.map(type => type.code)).not.toContain('DEFAULT')
  })

  it('leaves out the types already added', () => {
    const state = run(add('REPAYMENT', 'payment'), add('CHARGEBACK', 'credit'))
    const codes = addableTransactionTypes(state, template).map(t => t.code)
    expect(codes).not.toContain('REPAYMENT')
    expect(codes).not.toContain('CHARGEBACK')
    expect(codes).toHaveLength(13)
  })
})

describe('allocationReducer', () => {
  it('adds a payment type in the template order, as Angular does', () => {
    const [, repayment] = run(add('REPAYMENT', 'payment'))
    expect(repayment).toEqual({
      kind: 'payment',
      transactionType: 'REPAYMENT',
      order: TEMPLATE_ORDER,
      futureInstallmentRule: 'NEXT_INSTALLMENT',
    })
  })

  it('adds a credit type as rule based with its 4 rules', () => {
    const [, chargeback] = run(add('CHARGEBACK', 'credit'))
    expect(chargeback).toEqual({
      kind: 'credit',
      transactionType: 'CHARGEBACK',
      strategy: 'RULE_BASED',
      order: ['PENALTY', 'FEE', 'PRINCIPAL', 'INTEREST'],
    })
  })

  it('does not add a type twice', () => {
    expect(
      run(add('REPAYMENT', 'payment'), add('REPAYMENT', 'payment'))
    ).toHaveLength(2)
  })

  it('removes an added type but never DEFAULT', () => {
    const state = run(
      add('REPAYMENT', 'payment'),
      { type: 'remove', transactionType: 'REPAYMENT' },
      { type: 'remove', transactionType: 'DEFAULT' }
    )
    expect(state.map(tab => tab.transactionType)).toEqual(['DEFAULT'])
  })

  it('moves a rule and leaves out-of-range moves alone', () => {
    const [moved] = run({
      type: 'move',
      transactionType: 'DEFAULT',
      from: 1,
      to: 0,
    })
    expect(moved.order.slice(0, 2)).toEqual([
      'PAST_DUE_FEE',
      'PAST_DUE_PENALTY',
    ])

    const [unchanged] = run({
      type: 'move',
      transactionType: 'DEFAULT',
      from: 0,
      to: 12,
    })
    expect(unchanged.order).toEqual(TEMPLATE_ORDER)
  })

  it('sets the future installment rule and the credit strategy', () => {
    const [defaultTab, chargeback] = run(
      add('CHARGEBACK', 'credit'),
      {
        type: 'setFutureRule',
        transactionType: 'DEFAULT',
        rule: 'LAST_INSTALLMENT',
      },
      {
        type: 'setCreditStrategy',
        transactionType: 'CHARGEBACK',
        strategy: 'PRINCIPAL_ONLY',
      }
    )
    expect(defaultTab).toMatchObject({
      futureInstallmentRule: 'LAST_INSTALLMENT',
    })
    // The order stays, so going back to rule based restores it
    expect(chargeback).toMatchObject({
      strategy: 'PRINCIPAL_ONLY',
      order: ['PENALTY', 'FEE', 'PRINCIPAL', 'INTEREST'],
    })
  })

  it('resets to the DEFAULT allocation', () => {
    expect(
      allocationReducer(run(add('REPAYMENT', 'payment')), {
        type: 'reset',
        template,
      })
    ).toEqual(initialAllocations(template))
  })
})

describe('toAllocationPayload', () => {
  it('numbers the payment rules in their order', () => {
    const { paymentAllocation } = toAllocationPayload(
      initialAllocations(template)
    )
    expect(paymentAllocation).toHaveLength(1)
    expect(paymentAllocation[0]).toMatchObject({
      transactionType: 'DEFAULT',
      futureInstallmentAllocationRule: 'NEXT_INSTALLMENT',
    })
    expect(paymentAllocation[0].paymentAllocationOrder).toEqual(
      TEMPLATE_ORDER.map((rule, index) => ({
        paymentAllocationRule: rule,
        order: index + 1,
      }))
    )
  })

  // The two cases of Angular's payment-allocation-model.spec
  it('sends PRINCIPAL_ONLY without creditAllocationOrder', () => {
    const state = run(add('CHARGEBACK', 'credit'), {
      type: 'setCreditStrategy',
      transactionType: 'CHARGEBACK',
      strategy: 'PRINCIPAL_ONLY',
    })
    expect(toAllocationPayload(state).creditAllocation).toEqual([
      {
        transactionType: 'CHARGEBACK',
        creditAllocationStrategy: 'PRINCIPAL_ONLY',
      },
    ])
  })

  it('sends RULE_BASED with the ordered allocation rules', () => {
    expect(
      toAllocationPayload(run(add('CHARGEBACK', 'credit'))).creditAllocation
    ).toEqual([
      {
        transactionType: 'CHARGEBACK',
        creditAllocationStrategy: 'RULE_BASED',
        creditAllocationOrder: [
          { order: 1, creditAllocationRule: 'PENALTY' },
          { order: 2, creditAllocationRule: 'FEE' },
          { order: 3, creditAllocationRule: 'PRINCIPAL' },
          { order: 4, creditAllocationRule: 'INTEREST' },
        ],
      },
    ])
  })
})

describe('due types', () => {
  it('reads the due type from the rule code', () => {
    expect(dueTypeOf('PAST_DUE_FEE')).toBe('pastDue')
    expect(dueTypeOf('DUE_FEE')).toBe('due')
    expect(dueTypeOf('IN_ADVANCE_FEE')).toBe('inAdvance')
    expect(dueTypeOf('PENALTY')).toBeNull()
  })

  it('accepts the template order and moves within a group', () => {
    expect(mixesDueTypes(TEMPLATE_ORDER)).toBe(false)
    const swapped = [...TEMPLATE_ORDER]
    ;[swapped[4], swapped[7]] = [swapped[7], swapped[4]]
    expect(mixesDueTypes(swapped)).toBe(false)
  })

  it('accepts whole groups in another order', () => {
    expect(
      mixesDueTypes([...TEMPLATE_ORDER.slice(8), ...TEMPLATE_ORDER.slice(0, 8)])
    ).toBe(false)
  })

  it('refuses a rule moved into another group, like Fineract', () => {
    const mixed = [
      'IN_ADVANCE_FEE',
      ...TEMPLATE_ORDER.filter(r => r !== 'IN_ADVANCE_FEE'),
    ]
    expect(mixesDueTypes(mixed)).toBe(true)
  })
})

describe('allocationProblems', () => {
  const mixed: AllocationState = [
    {
      kind: 'payment',
      transactionType: 'DEFAULT',
      order: ['DUE_FEE', ...TEMPLATE_ORDER.filter(r => r !== 'DUE_FEE')],
      futureInstallmentRule: 'NEXT_INSTALLMENT',
    },
  ]

  it('finds nothing in the initial allocation', () => {
    expect(
      allocationProblems(initialAllocations(template), 'HORIZONTAL')
    ).toEqual([])
  })

  it('requires a DEFAULT allocation', () => {
    const [repayment] = run(add('REPAYMENT', 'payment')).slice(1)
    expect(allocationProblems([repayment])).toEqual([
      { kind: 'missingDefault' },
    ])
  })

  it('finds a duplicate type, a short rule list and a missing future rule', () => {
    const [defaultTab] = initialAllocations(template)
    const state: AllocationState = [
      defaultTab,
      {
        kind: 'payment',
        transactionType: 'DEFAULT',
        order: TEMPLATE_ORDER.slice(1),
        futureInstallmentRule: '',
      },
    ]
    expect(allocationProblems(state, 'VERTICAL')).toEqual([
      { kind: 'duplicateType', transactionType: 'DEFAULT' },
      {
        kind: 'ruleCount',
        transactionType: 'DEFAULT',
        expected: 12,
        actual: 11,
      },
      { kind: 'missingFutureRule', transactionType: 'DEFAULT' },
    ])
  })

  it('refuses mixed due types under Horizontal, also when the type is unset', () => {
    const problem = { kind: 'mixedDueTypes', transactionType: 'DEFAULT' }
    expect(allocationProblems(mixed, 'HORIZONTAL')).toEqual([problem])
    expect(allocationProblems(mixed, undefined)).toEqual([problem])
  })

  it('allows mixed due types under Vertical', () => {
    expect(allocationProblems(mixed, 'VERTICAL')).toEqual([])
  })

  it('checks the credit rules only when rule based', () => {
    const principalOnly: AllocationState = [
      ...initialAllocations(template),
      {
        kind: 'credit',
        transactionType: 'CHARGEBACK',
        strategy: 'PRINCIPAL_ONLY',
        order: [],
      },
    ]
    expect(allocationProblems(principalOnly)).toEqual([])
    expect(
      allocationProblems([
        ...initialAllocations(template),
        {
          kind: 'credit',
          transactionType: 'CHARGEBACK',
          strategy: 'RULE_BASED',
          order: ['FEE'],
        },
      ])
    ).toEqual([
      {
        kind: 'ruleCount',
        transactionType: 'CHARGEBACK',
        expected: 4,
        actual: 1,
      },
    ])
  })
})

describe('withAllocations', () => {
  const allocations = run(add('CHARGEBACK', 'credit'))

  it('adds the allocations for the advanced strategy', () => {
    const payload = withAllocations(
      {
        name: 'Advanced',
        transactionProcessingStrategyCode:
          'advanced-payment-allocation-strategy',
        loanScheduleProcessingType: 'HORIZONTAL',
      },
      allocations
    )
    expect(payload).toMatchObject({
      name: 'Advanced',
      loanScheduleProcessingType: 'HORIZONTAL',
      ...toAllocationPayload(allocations),
    })
  })

  it('sends neither allocations nor a processing type for another strategy', () => {
    expect(
      withAllocations(
        {
          name: 'Standard',
          transactionProcessingStrategyCode: 'mifos-standard-strategy',
          loanScheduleProcessingType: 'HORIZONTAL',
          paymentAllocation: [],
        },
        allocations
      )
    ).toEqual({
      name: 'Standard',
      transactionProcessingStrategyCode: 'mifos-standard-strategy',
    })
  })
})
