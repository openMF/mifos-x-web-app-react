/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import {
  buildRulePayload,
  formatAccounts,
  formatTags,
  hasBothRuleSides,
  tagOptionsWithSaved,
} from '../accounting-rules.utils'

describe('accounting-rules.utils', () => {
  describe('formatTags', () => {
    it('returns "—" when tags array is undefined or null', () => {
      expect(formatTags(undefined)).toBe('—')
    })

    it('returns "—" when tags array is empty', () => {
      expect(formatTags([])).toBe('—')
    })

    it('extracts tag names and does not render [object Object]', () => {
      const mockTags = [
        { id: 1, tag: { id: 101, name: 'Loans' } },
        { id: 2, tag: { id: 102, name: 'Savings' } },
      ]
      const result = formatTags(mockTags)
      expect(result).toBe('Loans, Savings')
      expect(result).not.toContain('[object Object]')
    })

    it('filters out undefined or missing names gracefully', () => {
      const mockTags = [
        { id: 1, tag: { id: 101, name: 'Shares' } },
        { id: 2, tag: {} },
      ]
      expect(formatTags(mockTags)).toBe('Shares')
    })

    it('returns "—" if all tag objects lack names', () => {
      const mockTags = [{ id: 1, tag: {} }, { id: 2 }]
      expect(formatTags(mockTags)).toBe('—')
    })
  })

  describe('formatAccounts', () => {
    it('returns "—" when accounts array is undefined', () => {
      expect(formatAccounts(undefined)).toBe('—')
    })

    it('returns "—" when accounts array is empty', () => {
      expect(formatAccounts([])).toBe('—')
    })

    it('joins account names with comma separation', () => {
      const mockAccounts = [
        { id: 1, name: 'Petty Cash' },
        { id: 2, name: 'Main Vault' },
      ]
      expect(formatAccounts(mockAccounts)).toBe('Petty Cash, Main Vault')
    })

    it('filters out accounts without names', () => {
      const mockAccounts = [{ id: 1, name: 'Petty Cash' }, { id: 2 }]
      expect(formatAccounts(mockAccounts)).toBe('Petty Cash')
    })
  })

  describe('buildRulePayload', () => {
    const form = {
      name: 'Rule',
      officeId: 1,
      accountToDebit: 10,
      accountToCredit: 11,
      debitTags: [21],
      creditTags: [31],
      allowMultipleDebitEntries: true,
      allowMultipleCreditEntries: true,
    }

    it('keeps only the accounts for fixed account sides and turns their multiple entries off', () => {
      expect(buildRulePayload(form, 'fixedAccount', 'fixedAccount')).toEqual({
        name: 'Rule',
        officeId: 1,
        accountToDebit: 10,
        accountToCredit: 11,
        allowMultipleDebitEntries: false,
        allowMultipleCreditEntries: false,
      })
    })

    it('keeps only the tags for tag sides', () => {
      expect(
        buildRulePayload(form, 'listOfAccounts', 'listOfAccounts')
      ).toEqual({
        name: 'Rule',
        officeId: 1,
        debitTags: [21],
        creditTags: [31],
        allowMultipleDebitEntries: true,
        allowMultipleCreditEntries: true,
      })
    })
  })

  describe('hasBothRuleSides', () => {
    it('needs at least one tag on each tag side', () => {
      expect(
        hasBothRuleSides(
          { accountToCredit: 11 },
          'listOfAccounts',
          'fixedAccount'
        )
      ).toBe(false)
      expect(
        hasBothRuleSides(
          { debitTags: [21], accountToCredit: 11 },
          'listOfAccounts',
          'fixedAccount'
        )
      ).toBe(true)
    })

    it('needs the account on each fixed account side', () => {
      expect(hasBothRuleSides({}, 'fixedAccount', 'fixedAccount')).toBe(false)
      expect(
        hasBothRuleSides({ accountToDebit: 10 }, 'fixedAccount', 'fixedAccount')
      ).toBe(false)
      expect(
        hasBothRuleSides(
          { accountToDebit: 10, accountToCredit: 11 },
          'fixedAccount',
          'fixedAccount'
        )
      ).toBe(true)
    })
  })

  describe('tagOptionsWithSaved', () => {
    it('adds saved tags that are missing from the options', () => {
      expect(
        tagOptionsWithSaved(
          [{ id: 21, name: 'Loan Asset' }],
          [
            { id: 1, tag: { id: 21, name: 'Loan Asset' } },
            { id: 2, tag: { id: 22, name: 'Old Tag' } },
          ]
        )
      ).toEqual([
        { id: 21, name: 'Loan Asset' },
        { id: 22, name: 'Old Tag' },
      ])
    })

    it('returns the saved tags when there are no options', () => {
      expect(
        tagOptionsWithSaved(undefined, [
          { id: 1, tag: { id: 21, name: 'Loan Asset' } },
        ])
      ).toEqual([{ id: 21, name: 'Loan Asset' }])
    })
  })
})
