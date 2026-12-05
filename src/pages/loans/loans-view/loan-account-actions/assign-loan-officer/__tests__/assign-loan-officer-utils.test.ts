/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import {
  buildAssignLoanOfficerPayload,
  getAssignOfficerErrorMessage,
  getLoanReturnPath,
  mapOfficerOptions,
} from '../assign-loan-officer-utils'

describe('assign-loan-officer-utils', () => {
  describe('mapOfficerOptions', () => {
    it('maps Fineract staff displayName values and skips items without id', () => {
      expect(
        mapOfficerOptions([
          { id: 1, displayName: 'Alice Smith' },
          { displayName: 'Missing ID' },
          { id: 2 },
        ])
      ).toEqual([
        { id: '1', name: 'Alice Smith' },
        { id: '2', name: '' },
      ])
      expect(mapOfficerOptions(undefined)).toEqual([])
    })
  })

  describe('buildAssignLoanOfficerPayload', () => {
    it('builds payload without fromLoanOfficerId when loan has no prior officer', () => {
      expect(
        buildAssignLoanOfficerPayload({
          toLoanOfficerId: 12,
          assignmentDate: '2026-11-30',
        })
      ).toEqual({
        toLoanOfficerId: 12,
        assignmentDate: '2026-11-30',
        dateFormat: 'yyyy-MM-dd',
        locale: 'en',
      })
    })

    it('includes fromLoanOfficerId when loan already has an assigned officer', () => {
      expect(
        buildAssignLoanOfficerPayload({
          toLoanOfficerId: 15,
          fromLoanOfficerId: 9,
          assignmentDate: '2026-11-30',
        })
      ).toEqual({
        toLoanOfficerId: 15,
        fromLoanOfficerId: 9,
        assignmentDate: '2026-11-30',
        dateFormat: 'yyyy-MM-dd',
        locale: 'en',
      })
    })
  })

  describe('getLoanReturnPath', () => {
    it('resolves client and group loan general routes', () => {
      expect(getLoanReturnPath({ clientId: '5', loanId: '101' })).toBe(
        '/clients/5/loans-accounts/101/general'
      )
      expect(getLoanReturnPath({ groupId: '8', loanId: '101' })).toBe(
        '/groups/8/loans-accounts/101/general'
      )
      expect(getLoanReturnPath({ loanId: '101' })).toBeNull()
    })
  })

  describe('getAssignOfficerErrorMessage', () => {
    it('prefers nested errors[0].defaultUserMessage, then top-level, then fallback', () => {
      expect(
        getAssignOfficerErrorMessage(
          {
            response: {
              data: {
                defaultUserMessage: 'Top error',
                errors: [{ defaultUserMessage: 'Detailed error' }],
              },
            },
          },
          'Fallback'
        )
      ).toBe('Detailed error')

      expect(
        getAssignOfficerErrorMessage(
          { response: { data: { defaultUserMessage: 'Top error' } } },
          'Fallback'
        )
      ).toBe('Top error')

      expect(getAssignOfficerErrorMessage(new Error('fail'), 'Fallback')).toBe(
        'Fallback'
      )
    })
  })
})
