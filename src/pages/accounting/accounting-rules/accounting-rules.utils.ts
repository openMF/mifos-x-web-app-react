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
 * keeps only the fields of its rule type. A fixed account side sends its
 * multiple entries flag as false, because Fineract keeps a saved flag that
 * an update leaves out.
 */
export const buildRulePayload = (
  form: AccountingRuleForm,
  debitRuleType: RuleType,
  creditRuleType: RuleType
): AccountingRuleForm => {
  const payload = { ...form }
  if (debitRuleType === 'fixedAccount') {
    delete payload.debitTags
    payload.allowMultipleDebitEntries = false
  } else {
    delete payload.accountToDebit
  }
  if (creditRuleType === 'fixedAccount') {
    delete payload.creditTags
    payload.allowMultipleCreditEntries = false
  } else {
    delete payload.accountToCredit
  }
  return payload
}

/** Each side needs its account when it is a fixed account, or at least one tag */
export const hasBothRuleSides = (
  form: AccountingRuleForm,
  debitRuleType: RuleType,
  creditRuleType: RuleType
): boolean =>
  (debitRuleType === 'fixedAccount'
    ? Boolean(form.accountToDebit)
    : (form.debitTags?.length ?? 0) > 0) &&
  (creditRuleType === 'fixedAccount'
    ? Boolean(form.accountToCredit)
    : (form.creditTags?.length ?? 0) > 0)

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
