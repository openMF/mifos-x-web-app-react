/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toDecimal } from '@/lib/decimal'
import fineract from '@/lib/axios'
import {
  canViewBaseTellerEntry,
  hasAllPermissions,
  hasStrictPermission,
} from '../baseTellerPermissions'
import {
  DEFAULT_TELLER_CASH_THRESHOLDS,
  evaluateCashLimit,
  findCashLimit,
  resolveThresholds,
} from '../baseTellerCashPolicy'
import { parseSearchTerms, searchOperations } from '../baseTellerSearch'
import {
  BASE_TELLER_WORKFLOWS,
  DEFAULT_FREQUENT_OPERATIONS,
  authorizedWorkflows,
  isWorkflowAuthorized,
  resolveFrequentOperations,
  workflowAvailability,
  workflowById,
} from '../baseTellerWorkflows'
import {
  buildMovement,
  deriveHistoryFacts,
  matchingHoldings,
  recentOperations,
  summarizeRegister,
} from '../baseTellerView'
import {
  isCashierActiveOnDate,
  loadHoldings,
  registerFromContext,
  resolveAssignments,
} from '../baseTellerApi'
import { isSearchShortcut } from '../baseTellerKeyboard'
import type { WorkspaceIdentity } from '../types'

vi.mock('@/lib/axios', () => ({
  default: {
    get: vi.fn(),
  },
}))

const identity: WorkspaceIdentity = {
  tenant: 'default',
  userId: 1,
  officeId: 1,
  staffId: 7,
  businessDate: '2026-12-31',
  key: 'default|1|1|7|2026-12-31',
}

describe('baseTellerPermissions', () => {
  it('enforces strict permissions for FX without ALL_FUNCTIONS_READ', () => {
    expect(hasStrictPermission(['ALL_FUNCTIONS'], 'READ_BASE_TELLER_FX')).toBe(
      true
    )
    expect(
      hasStrictPermission(['ALL_FUNCTIONS_READ'], 'READ_BASE_TELLER_FX')
    ).toBe(false)
    expect(
      hasStrictPermission(['READ_BASE_TELLER_FX'], 'READ_BASE_TELLER_FX')
    ).toBe(true)
  })

  it('requires every permission in hasAllPermissions', () => {
    expect(
      hasAllPermissions(
        ['ALL_FUNCTIONS_READ'],
        ['READ_CLIENT', 'READ_SAVINGSACCOUNT']
      )
    ).toBe(true)
    expect(
      hasAllPermissions(['READ_CLIENT'], ['READ_CLIENT', 'READ_SAVINGSACCOUNT'])
    ).toBe(false)
    expect(canViewBaseTellerEntry(['READ_BASE_TELLER_WITHDRAWAL'])).toBe(true)
    expect(canViewBaseTellerEntry(['READ_CLIENT'])).toBe(false)
  })
})

describe('baseTellerWorkflows', () => {
  it('marks cashAllocation as tracked by MXWAR-147 and keeps all unmigrated routes disabled', () => {
    const allocation = workflowById('cashAllocation')
    expect(allocation?.trackedBy).toBe('MXWAR-147')
    expect(workflowAvailability(allocation!, 'open')).toEqual({
      enabled: false,
      reasonKey: 'baseTeller.availability.trackedSeparately',
    })
    expect(BASE_TELLER_WORKFLOWS.every(w => !w.implemented)).toBe(true)
  })

  it('filters authorized workflows strictly for FX', () => {
    const readAll = authorizedWorkflows(['ALL_FUNCTIONS_READ'])
    expect(readAll.some(w => w.id === 'foreignCurrency')).toBe(false)
    expect(readAll.some(w => w.id === 'denominationCatalog')).toBe(true)
    expect(
      isWorkflowAuthorized(workflowById('foreignCurrency')!, [
        'READ_BASE_TELLER_FX',
      ])
    ).toBe(true)
  })

  it('falls back to defaults when frequent operation config is invalid', () => {
    expect(
      resolveFrequentOperations([{ shortcut: 'F2', operationId: 'withdrawal' }])
    ).toEqual(DEFAULT_FREQUENT_OPERATIONS)
  })
})

describe('baseTellerSearch', () => {
  it('ranks label matches ahead of synonym and description matches', () => {
    const items = BASE_TELLER_WORKFLOWS.slice(0, 3).map(workflow => ({
      workflow,
      label:
        workflow.id === 'withdrawal'
          ? 'Cash and Check Withdrawals'
          : workflow.id === 'savingsDeposit'
            ? 'Savings Account Deposit'
            : 'Cash Deposits',
      description: 'Sample operation',
      terms: parseSearchTerms('cash out, withdraw', 'key'),
    }))
    const matches = searchOperations(items, 'withdraw')
    expect(matches[0].workflow.id).toBe('withdrawal')
  })
})

describe('baseTellerCashPolicy', () => {
  it('handles missing, invalid, warning, danger, near, and exceeded levels', () => {
    expect(resolveThresholds({ barWarning: 95, barDanger: 90 })).toEqual(
      DEFAULT_TELLER_CASH_THRESHOLDS
    )
    expect(evaluateCashLimit(toDecimal('100'), null)).toEqual({
      state: 'unavailable',
      reason: 'no-limit',
    })
    expect(evaluateCashLimit(toDecimal('100'), '-5')).toEqual({
      state: 'unavailable',
      reason: 'invalid-limit',
    })
    expect(evaluateCashLimit(toDecimal('70'), '100')).toMatchObject({
      state: 'available',
      barLevel: 'warning',
      alert: 'none',
    })
    expect(evaluateCashLimit(toDecimal('80'), '100')).toMatchObject({
      state: 'available',
      barLevel: 'warning',
      alert: 'near',
    })
    expect(evaluateCashLimit(toDecimal('105'), '100')).toMatchObject({
      state: 'available',
      barLevel: 'danger',
      alert: 'exceeded',
    })
    expect(
      findCashLimit({ limits: [{ currencyCode: 'usd', limit: 500 }] }, 'USD')
    ).toBe(500)
  })
})

describe('baseTellerView', () => {
  it('computes cash-only movement summary matching backend formula', () => {
    const summary = buildMovement({
      cashierId: 10,
      businessDate: '2026-12-31',
      currencyCode: 'usd',
      openingFunds: '100.00',
      inflows: '50.00',
      outflows: '20.00',
      settlementsAndDeposits: '30.00',
      currentBalance: '100.00',
    })
    expect(summary?.currencyCode).toBe('USD')
    expect(summary?.expectedCash.units).toBe(10000n)
    expect(summary?.difference.units).toBe(0n)
    expect(summary?.inflowShare).toBe(71)
  })

  it('filters mismatched holdings and summarizes register state', () => {
    const result = matchingHoldings(
      [
        {
          cashierId: 10,
          businessDate: '2026-12-31',
          currencyCode: 'USD',
          openingFunds: 1,
          inflows: 0,
          outflows: 0,
          settlementsAndDeposits: 0,
          currentBalance: 1,
        },
        {
          cashierId: 99,
          businessDate: '2026-12-31',
          currencyCode: 'USD',
          openingFunds: 1,
          inflows: 0,
          outflows: 0,
          settlementsAndDeposits: 0,
          currentBalance: 1,
        },
      ],
      10,
      '2026-12-31'
    )
    expect(result.rows).toHaveLength(1)
    expect(result.mismatched).toBe(true)
    expect(
      summarizeRegister([
        { currencyCode: 'USD', state: 'completed', closingId: 1 },
        { currencyCode: 'EUR', state: 'open', closingId: null },
      ])
    ).toBe('open')
  })

  it('derives history facts and recent operations newest first', () => {
    const search = {
      totalFilteredRecords: 2,
      offset: 0,
      limit: 500,
      items: [
        {
          historyId: 'CASH_ALLOCATION:1',
          transactionDate: '2026-12-31T08:00:00Z',
          operation: 'ALLOCATE_CASH',
          inflow: '500.00',
          outflow: '0.00',
          currencyCode: 'USD',
          decimalPlaces: 2,
          concept: 'OPERATIONAL_TELLER_ALLOCATION',
          status: 'COMPLETED',
          reference: 'ALLOC-1',
        },
        {
          historyId: 'WITHDRAWAL:2',
          transactionDate: '2026-12-31T10:00:00Z',
          operation: 'CASH_OUT',
          inflow: '0.00',
          outflow: '25.00',
          currencyCode: 'USD',
          decimalPlaces: 2,
          concept: 'WITHDRAWAL',
          status: 'COMPLETED',
          reference: 'WDR-2',
        },
      ],
    }
    const facts = deriveHistoryFacts(search, 'USD')
    expect(facts.openedAt).toBe('2026-12-31T08:00:00Z')
    expect(facts.outflowCount).toBe(1)
    const recent = recentOperations(search.items)
    expect(recent[0].historyId).toBe('WITHDRAWAL:2')
    expect(recent[0].direction).toBe('out')
  })
})

describe('baseTellerApi', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns no-staff without making HTTP calls', async () => {
    const res = await resolveAssignments({ ...identity, staffId: null })
    expect(res).toEqual({ kind: 'none', reason: 'no-staff' })
    expect(fineract.get).not.toHaveBeenCalled()
  })

  it('fails closed if any teller cashier lookup fails', async () => {
    vi.mocked(fineract.get)
      .mockResolvedValueOnce({
        data: [
          { id: 1, name: 'Teller 1' },
          { id: 2, name: 'Teller 2' },
        ],
      })
      .mockResolvedValueOnce({
        data: {
          cashiers: [{ id: 10, staffId: 7, staffName: 'Alice' }],
        },
      })
      .mockRejectedValueOnce(new Error('network error'))

    const res = await resolveAssignments(identity)
    expect(res).toEqual({ kind: 'error', reason: 'unavailable' })
  })

  it('parses exact decimal strings from holdings response', async () => {
    vi.mocked(fineract.get).mockResolvedValueOnce({
      data: '[{"cashierId":10,"businessDate":"2026-12-31","currencyCode":"USD","openingFunds":100.00,"inflows":0.10,"outflows":0.00,"settlementsAndDeposits":0.00,"currentBalance":100.100001}]',
    })
    const section = await loadHoldings(10, '2026-12-31')
    expect(section.status).toBe('ready')
    if (section.status === 'ready') {
      expect(section.data[0].currentBalance).toBe('100.100001')
    }
  })

  it('excludes ended cashier assignments and keeps active ones on the business date', async () => {
    expect(
      isCashierActiveOnDate(
        { id: 1, startDate: [2026, 12, 1], endDate: [2026, 12, 30] },
        '2026-12-31'
      )
    ).toBe(false)
    expect(
      isCashierActiveOnDate(
        { id: 2, startDate: '2026-12-01', endDate: '2027-01-31' },
        '2026-12-31'
      )
    ).toBe(true)

    vi.mocked(fineract.get)
      .mockResolvedValueOnce({
        data: [{ id: 1, name: 'Window 1' }],
      })
      .mockResolvedValueOnce({
        data: {
          cashiers: [
            {
              id: 10,
              staffId: 7,
              staffName: 'Alice',
              startDate: [2026, 11, 1],
              endDate: [2026, 12, 30],
            },
            {
              id: 11,
              staffId: 7,
              staffName: 'Alice',
              startDate: [2026, 12, 1],
              endDate: [2027, 1, 31],
            },
          ],
        },
      })

    const res = await resolveAssignments(identity)
    expect(res).toEqual({
      kind: 'resolved',
      assignments: [
        {
          cashierId: 11,
          tellerId: 1,
          tellerName: 'Window 1',
          cashierName: 'Alice',
          officeName: null,
        },
      ],
    })
  })

  it('recognizes Ctrl/Meta+K on non-Latin keyboard layouts via code fallback', () => {
    expect(
      isSearchShortcut({
        key: 'л',
        code: 'KeyK',
        ctrlKey: true,
        metaKey: false,
        altKey: false,
        shiftKey: false,
      } as KeyboardEvent)
    ).toBe(true)
    expect(
      isSearchShortcut({
        key: 'л',
        code: 'KeyK',
        ctrlKey: true,
        metaKey: false,
        altKey: true,
        shiftKey: false,
      } as KeyboardEvent)
    ).toBe(false)
  })

  it('derives register state strictly from closing context', () => {
    expect(
      registerFromContext({
        cashierId: 10,
        businessDate: '2026-12-31',
        currencyCode: 'USD',
        status: 'OPEN',
        registerStatus: 'OPEN',
      })
    ).toBe('open')
    expect(
      registerFromContext({
        cashierId: 10,
        businessDate: '2026-12-31',
        currencyCode: 'USD',
        status: 'OPEN',
        registerStatus: null,
      })
    ).toBe('unknown')
  })
})
