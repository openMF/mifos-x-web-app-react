/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type {
  CodeValueData,
  GLAccountData,
  GetGLAccountsTemplateResponse,
} from '@/fineract-api'

/**
 * Fineract /glaccounts/template returns incomeHeaderAccountOptions alongside
 * the other four account types, but the generated OpenAPI schema omits it.
 */
export interface ExtendedGLAccountsTemplateResponse extends GetGLAccountsTemplateResponse {
  incomeHeaderAccountOptions?: GLAccountData[]
}

const GL_ACCOUNT_OPTION_KEYS: Record<
  number,
  {
    parentKey: keyof ExtendedGLAccountsTemplateResponse
    tagKey: keyof ExtendedGLAccountsTemplateResponse
  }
> = {
  1: {
    parentKey: 'assetHeaderAccountOptions',
    tagKey: 'allowedAssetsTagOptions',
  },
  2: {
    parentKey: 'liabilityHeaderAccountOptions',
    tagKey: 'allowedLiabilitiesTagOptions',
  },
  3: {
    parentKey: 'equityHeaderAccountOptions',
    tagKey: 'allowedEquityTagOptions',
  },
  4: {
    parentKey: 'incomeHeaderAccountOptions',
    tagKey: 'allowedIncomeTagOptions',
  },
  5: {
    parentKey: 'expenseHeaderAccountOptions',
    tagKey: 'allowedExpensesTagOptions',
  },
}

/**
 * Resolves the Parent header accounts and Tag code values allowed for a
 * given GL Account Type id, returning empty arrays for unknown types.
 */
export function getGlAccountTypeOptions(
  template: ExtendedGLAccountsTemplateResponse | null | undefined,
  accountType: string
): { parentOptions: GLAccountData[]; tagOptions: CodeValueData[] } {
  const keys = GL_ACCOUNT_OPTION_KEYS[parseInt(accountType, 10)]
  if (!keys || !template) {
    return { parentOptions: [], tagOptions: [] }
  }

  return {
    parentOptions: (template[keys.parentKey] as GLAccountData[]) ?? [],
    tagOptions: (template[keys.tagKey] as CodeValueData[]) ?? [],
  }
}
