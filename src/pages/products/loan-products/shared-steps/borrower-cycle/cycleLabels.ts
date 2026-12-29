/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'

import {
  CYCLE_LIMITS,
  FIRST_CYCLE_LOAN,
  type CycleError,
  type CycleProblem,
  type CycleRow,
  type CycleTerm,
  type CycleValue,
} from './cycleModel'

/** The words the loan cycle step, the review and the classic form share. */
export const useCycleLabels = () => {
  const { t } = useTranslation('products')
  const { t: tc } = useTranslation('common')

  const list = (term: CycleTerm) => t(`loanProductBorrowerCycle.lists.${term}`)
  const column = (value: CycleValue) =>
    t(`loanProductBorrowerCycle.columns.${value}`)

  /** "Loan 2" for the first row, or "Loan 3 onwards" for a last second one. */
  const loan = (position: number, total: number) => {
    const number = FIRST_CYCLE_LOAN + position - 1
    return position === total
      ? t('loanProductBorrowerCycle.loanOnwards', { number })
      : t('loanProductBorrowerCycle.loan', { number })
  }

  const error = (term: CycleTerm, code: CycleError) => {
    const { min, max, decimals } = CYCLE_LIMITS[term]
    switch (code) {
      case 'required':
        return tc('errors.required')
      case 'min':
        return t('loanProductTemplates.wizard.errors.min', { min })
      case 'max':
        return t('loanProductTemplates.wizard.errors.max', { max })
      case 'decimals':
        return decimals
          ? t('loanProductTemplates.wizard.errors.decimals', {
              places: decimals,
            })
          : t('loanProductTemplates.wizard.errors.wholeNumber')
      case 'precision':
        return t('loanProductTemplates.wizard.errors.precision')
      default:
        return t(`loanProductBorrowerCycle.errors.${code}`)
    }
  }

  /** An input's full name: its list, its loan and its column. */
  const input = (
    term: CycleTerm,
    position: number,
    total: number,
    value: CycleValue
  ) =>
    t('loanProductBorrowerCycle.input', {
      list: list(term),
      loan: loan(position, total),
      column: column(value),
    })

  return {
    list,
    column,
    loan,
    error,
    input,
    /** One sentence saying which value to fix, and how. */
    problem: ({ term, position, total, value, error: code }: CycleProblem) =>
      `${input(term, position, total, value)}: ${error(term, code)}`,
    /** A list in one line: "Loan 2: 100 (50–200) · Loan 3 onwards: 300". */
    summary: (rows: readonly CycleRow[]) =>
      rows.length === 0
        ? t('loanProductBorrowerCycle.sameForAll')
        : rows
            .map((row, index) => {
              const limits =
                row.min === '' && row.max === ''
                  ? ''
                  : ` (${row.min || '—'}–${row.max || '—'})`
              return `${loan(index + 1, rows.length)}: ${row.default || '—'}${limits}`
            })
            .join(' · '),
  }
}
