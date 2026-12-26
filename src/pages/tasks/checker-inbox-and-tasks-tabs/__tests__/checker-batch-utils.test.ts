/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import {
  buildCheckerBatchRequests,
  getApiErrorMessage,
  getBatchErrorMessage,
  reconcileSelectedIds,
  toggleSelectAll,
} from '../checker-batch-utils'

describe('checker-batch-utils', () => {
  describe('buildCheckerBatchRequests', () => {
    it('builds loan approval batch requests', () => {
      const requests = buildCheckerBatchRequests(
        [10, 20],
        'loan-approve',
        '30 November 2026'
      )
      expect(requests).toEqual([
        {
          requestId: 1,
          method: 'POST',
          relativeUrl: 'loans/10?command=approve',
          body: JSON.stringify({
            approvedOnDate: '30 November 2026',
            dateFormat: 'dd MMMM yyyy',
            locale: 'en',
          }),
        },
        {
          requestId: 2,
          method: 'POST',
          relativeUrl: 'loans/20?command=approve',
          body: JSON.stringify({
            approvedOnDate: '30 November 2026',
            dateFormat: 'dd MMMM yyyy',
            locale: 'en',
          }),
        },
      ])
    })

    it('builds loan disbursal batch requests', () => {
      const requests = buildCheckerBatchRequests(
        [7],
        'loan-disburse',
        '30 November 2026'
      )
      expect(requests).toEqual([
        {
          requestId: 1,
          method: 'POST',
          relativeUrl: 'loans/7?command=disburse',
          body: JSON.stringify({
            actualDisbursementDate: '30 November 2026',
            dateFormat: 'dd MMMM yyyy',
            locale: 'en',
          }),
        },
      ])
    })

    it('builds client approval batch requests', () => {
      const requests = buildCheckerBatchRequests(
        [3],
        'client-approve',
        '30 November 2026'
      )
      expect(requests).toEqual([
        {
          requestId: 1,
          method: 'POST',
          relativeUrl: 'clients/3?command=activate',
          body: JSON.stringify({
            activationDate: '30 November 2026',
            dateFormat: 'dd MMMM yyyy',
            locale: 'en',
          }),
        },
      ])
    })

    it('returns an empty array when no ids are provided', () => {
      expect(
        buildCheckerBatchRequests([], 'loan-approve', '30 November 2026')
      ).toEqual([])
    })
  })

  describe('getBatchErrorMessage', () => {
    it('returns null when all batch items return 200', () => {
      expect(
        getBatchErrorMessage(
          [
            { requestId: 1, statusCode: 200, body: '{}' },
            { requestId: 2, statusCode: 200, body: '{}' },
          ],
          'Fallback error'
        )
      ).toBeNull()
    })

    it('extracts errors[0].defaultUserMessage from a non-200 batch item', () => {
      expect(
        getBatchErrorMessage(
          [
            { requestId: 1, statusCode: 200, body: '{}' },
            {
              requestId: 2,
              statusCode: 403,
              body: JSON.stringify({
                errors: [
                  { defaultUserMessage: 'User has no permission to approve' },
                ],
              }),
            },
          ],
          'Fallback error'
        )
      ).toBe('User has no permission to approve')
    })

    it('falls back to top-level defaultUserMessage or generic fallback', () => {
      expect(
        getBatchErrorMessage(
          [
            {
              requestId: 1,
              statusCode: 400,
              body: JSON.stringify({ defaultUserMessage: 'Validation failed' }),
            },
          ],
          'Fallback error'
        )
      ).toBe('Validation failed')

      expect(
        getBatchErrorMessage(
          [{ requestId: 1, statusCode: 500, body: 'not-json' }],
          'Fallback error'
        )
      ).toBe('Fallback error')
    })

    it('returns an error message when batch response is not an array or is empty', () => {
      expect(getBatchErrorMessage(undefined, 'Fallback error')).toBe(
        'Fallback error'
      )
      expect(
        getBatchErrorMessage(null as unknown as undefined, 'Fallback error')
      ).toBe('Fallback error')
      expect(
        getBatchErrorMessage(
          { invalid: true } as unknown as undefined,
          'Fallback error'
        )
      ).toBe('Fallback error')
      expect(
        getBatchErrorMessage(
          'Unexpected response' as unknown as undefined,
          'Fallback error'
        )
      ).toBe('Fallback error')
      expect(
        getBatchErrorMessage(
          { defaultUserMessage: 'Batch failed' } as unknown as undefined,
          'Fallback error'
        )
      ).toBe('Batch failed')
      expect(
        getBatchErrorMessage(
          {
            errors: [{ defaultUserMessage: 42 }],
            defaultUserMessage: 'Batch failed',
          } as unknown as undefined,
          'Fallback error'
        )
      ).toBe('Batch failed')
      expect(
        getBatchErrorMessage(
          {
            errors: 'not-an-array',
            defaultUserMessage: 123,
          } as unknown as undefined,
          'Fallback error'
        )
      ).toBe('Fallback error')
      expect(getBatchErrorMessage([], 'Fallback error')).toBe('Fallback error')
    })

    it('returns fallback when any batch item is missing or not an object', () => {
      expect(
        getBatchErrorMessage([null] as unknown as undefined, 'Fallback error')
      ).toBe('Fallback error')
      expect(
        getBatchErrorMessage(
          [undefined] as unknown as undefined,
          'Fallback error'
        )
      ).toBe('Fallback error')
      expect(
        getBatchErrorMessage([false] as unknown as undefined, 'Fallback error')
      ).toBe('Fallback error')
      expect(
        getBatchErrorMessage([0] as unknown as undefined, 'Fallback error')
      ).toBe('Fallback error')
      expect(
        getBatchErrorMessage(['bad'] as unknown as undefined, 'Fallback error')
      ).toBe('Fallback error')
    })
  })

  describe('getApiErrorMessage', () => {
    it('extracts nested Fineract message or returns fallback', () => {
      expect(
        getApiErrorMessage(
          {
            response: {
              data: {
                errors: [{ defaultUserMessage: 'Insufficient permissions' }],
              },
            },
          },
          'Fallback'
        )
      ).toBe('Insufficient permissions')

      expect(getApiErrorMessage(new Error('Network error'), 'Fallback')).toBe(
        'Fallback'
      )
    })
  })

  describe('toggleSelectAll', () => {
    it('selects and unselects visible ids while preserving hidden selections', () => {
      expect(toggleSelectAll([99], [1, 2, null, undefined])).toEqual([99, 1, 2])
      expect(toggleSelectAll([99, 1, 2], [1, 2])).toEqual([99])
    })
  })

  describe('reconcileSelectedIds', () => {
    it('retains only selected ids present in the reloaded pending list', () => {
      expect(
        reconcileSelectedIds([1, 2, 3], [2, 3, 4, null, undefined])
      ).toEqual([2, 3])
      expect(reconcileSelectedIds([], [1, 2])).toEqual([])
      expect(reconcileSelectedIds([1, 2], [])).toEqual([])
    })
  })
})
