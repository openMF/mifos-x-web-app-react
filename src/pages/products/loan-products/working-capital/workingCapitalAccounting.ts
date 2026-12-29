/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type productsEn from '@/locales/en-US/products.json'
import type { WorkingCapitalProduct } from './workingCapitalProductsApi'

export const WC_ACCOUNTING_RULE = {
  none: 'NONE',
  accrual: 'ACC_DEF_REV_AM',
} as const

/** Translation keys under loanProductAccounting.fields */
type AccountLabel = keyof (typeof productsEn)['loanProductAccounting']['fields']

export type WorkingCapitalAccountSection =
  | 'assetsLiabilities'
  | 'assets'
  | 'income'
  | 'expenses'
  | 'liabilities'

export type WorkingCapitalAccount = {
  /** Key in the product's accountingMappings */
  key: string
  label: AccountLabel
  section: WorkingCapitalAccountSection
  /**
   * 'always': listed whenever the product has accounting (Not mapped if
   * missing); 'accrual': only for accrual; 'ifMapped': only when mapped.
   */
  shown: 'always' | 'accrual' | 'ifMapped'
}

/**
 * The GL accounts the Angular web app's product summary lists for a working
 * capital product, in its order and with its conditions; the keys are the
 * ones Fineract returns (WorkingCapitalProductAccountingMappingServiceImpl).
 */
export const WORKING_CAPITAL_ACCOUNTS: WorkingCapitalAccount[] = [
  {
    key: 'fundSourceAccount',
    label: 'fundSource',
    section: 'assetsLiabilities',
    shown: 'always',
  },
  {
    key: 'loanPortfolioAccount',
    label: 'loanPortfolio',
    section: 'assets',
    shown: 'always',
  },
  {
    key: 'receivableFeeAccount',
    label: 'feesReceivable',
    section: 'assets',
    shown: 'accrual',
  },
  {
    key: 'receivablePenaltyAccount',
    label: 'penaltiesReceivable',
    section: 'assets',
    shown: 'accrual',
  },
  {
    key: 'transfersInSuspenseAccount',
    label: 'transfersInSuspense',
    section: 'assets',
    shown: 'always',
  },
  {
    key: 'incomeFromDiscountFeeAccount',
    label: 'incomeFromDiscountFee',
    section: 'income',
    shown: 'always',
  },
  {
    key: 'incomeFromFeeAccount',
    label: 'incomeFromFees',
    section: 'income',
    shown: 'always',
  },
  {
    key: 'incomeFromPenaltyAccount',
    label: 'incomeFromPenalties',
    section: 'income',
    shown: 'always',
  },
  {
    key: 'incomeFromRecoveryAccount',
    label: 'incomeFromRecovery',
    section: 'income',
    shown: 'always',
  },
  {
    key: 'incomeFromChargeOffInterestAccount',
    label: 'incomeFromChargeOffInterest',
    section: 'income',
    shown: 'ifMapped',
  },
  {
    key: 'incomeFromChargeOffFeesAccount',
    label: 'incomeFromChargeOffFees',
    section: 'income',
    shown: 'ifMapped',
  },
  {
    key: 'incomeFromChargeOffPenaltyAccount',
    label: 'incomeFromChargeOffPenalty',
    section: 'income',
    shown: 'ifMapped',
  },
  {
    key: 'incomeFromGoodwillCreditInterestAccount',
    label: 'incomeFromGoodwillCreditInterest',
    section: 'income',
    shown: 'ifMapped',
  },
  {
    key: 'incomeFromGoodwillCreditFeesAccount',
    label: 'incomeFromGoodwillCreditFees',
    section: 'income',
    shown: 'ifMapped',
  },
  {
    key: 'incomeFromGoodwillCreditPenaltyAccount',
    label: 'incomeFromGoodwillCreditPenalty',
    section: 'income',
    shown: 'ifMapped',
  },
  {
    key: 'writeOffAccount',
    label: 'lossesWrittenOff',
    section: 'expenses',
    shown: 'always',
  },
  {
    key: 'goodwillCreditAccount',
    label: 'goodwillCreditExpense',
    section: 'expenses',
    shown: 'ifMapped',
  },
  {
    key: 'chargeOffExpenseAccount',
    label: 'chargeOffExpense',
    section: 'expenses',
    shown: 'ifMapped',
  },
  {
    key: 'chargeOffFraudExpenseAccount',
    label: 'chargeOffFraudExpense',
    section: 'expenses',
    shown: 'ifMapped',
  },
  {
    key: 'overpaymentLiabilityAccount',
    label: 'overpaymentLiability',
    section: 'liabilities',
    shown: 'always',
  },
  {
    key: 'deferredIncomeLiabilityAccount',
    label: 'deferredIncomeLiability',
    section: 'liabilities',
    shown: 'ifMapped',
  },
]

export const usesAccounting = (product: WorkingCapitalProduct) =>
  !!product.accountingRule?.id &&
  product.accountingRule.id !== WC_ACCOUNTING_RULE.none

/** The accounts the summary lists for a product, grouped by section in order */
export const accountsShownFor = (product: WorkingCapitalProduct) => {
  if (!usesAccounting(product)) return []
  const accrual = product.accountingRule?.id === WC_ACCOUNTING_RULE.accrual
  return WORKING_CAPITAL_ACCOUNTS.filter(account =>
    account.shown === 'always'
      ? true
      : account.shown === 'accrual'
        ? accrual
        : !!product.accountingMappings?.[account.key]?.id
  ).map(account => ({
    ...account,
    account: product.accountingMappings?.[account.key],
  }))
}
