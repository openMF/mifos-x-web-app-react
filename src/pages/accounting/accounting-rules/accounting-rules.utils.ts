/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type {
  AccountRuleRequest,
  AccountingTagRuleData,
  CodeValueData,
  GLAccountDataForLookup,
} from '@/fineract-api'

export type RuleType = 'fixedAccount' | 'listOfAccounts'

// The OpenAPI request type has no tag fields, but Fineract accepts them.
export type AccountingRuleForm = AccountRuleRequest & {
  debitTags?: number[]
  creditTags?: number[]
  allowMultipleDebitEntries?: boolean
  allowMultipleCreditEntries?: boolean
}

/**
 * Safely formats debit/credit tag rules into a comma-separated list of tag names,
 * preventing `[object Object]` rendering in the UI.
 */
export const formatTags = (tags?: AccountingTagRuleData[]): string => {
  if (!tags || tags.length === 0) return '—'
  const names = tags.map(t => t.tag?.name).filter(Boolean)
  return names.length > 0 ? names.join(', ') : '—'
}

/**
 * Safely formats debit/credit accounts into a comma-separated list of account names.
 */
export const formatAccounts = (accounts?: GLAccountDataForLookup[]): string => {
  if (!accounts || accounts.length === 0) return '—'
  const names = accounts.map(a => a.name).filter(Boolean)
  return names.length > 0 ? names.join(', ') : '—'
}

/**
 * Fineract rejects a side that has both an account and tags, so each side
 * keeps only the fields of its rule type.
 */
export const buildRulePayload = (
  form: AccountingRuleForm,
  debitRuleType: RuleType,
  creditRuleType: RuleType
): AccountingRuleForm => {
  const payload = { ...form }
  if (debitRuleType === 'fixedAccount') {
    delete payload.debitTags
    delete payload.allowMultipleDebitEntries
  } else {
    delete payload.accountToDebit
  }
  if (creditRuleType === 'fixedAccount') {
    delete payload.creditTags
    delete payload.allowMultipleCreditEntries
  } else {
    delete payload.accountToCredit
  }
  return payload
}

export const hasTagsForRuleType = (
  form: AccountingRuleForm,
  debitRuleType: RuleType,
  creditRuleType: RuleType
): boolean =>
  (debitRuleType === 'fixedAccount' || (form.debitTags?.length ?? 0) > 0) &&
  (creditRuleType === 'fixedAccount' || (form.creditTags?.length ?? 0) > 0)

/**
 * Tag options for a picker. A rule's saved tags are kept even if the template
 * did not load or no longer lists them, so they stay visible and removable.
 */
export const tagOptionsWithSaved = (
  options?: CodeValueData[],
  saved?: AccountingTagRuleData[]
): CodeValueData[] => {
  const merged = [...(options ?? [])]
  for (const rule of saved ?? []) {
    if (rule.tag?.id !== undefined && !merged.some(o => o.id === rule.tag!.id))
      merged.push(rule.tag)
  }
  return merged
}
