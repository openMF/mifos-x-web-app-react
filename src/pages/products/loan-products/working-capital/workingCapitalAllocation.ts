/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { AllocationEntry } from './workingCapitalProductFormUtils'

/** The first, fixed entry; every product has it and it cannot be removed */
export const DEFAULT_TRANSACTION_TYPE = 'DEFAULT'

export type WcAllocationAction =
  | { type: 'add'; transactionType: string; rules: string[] }
  | { type: 'remove'; transactionType: string }
  | { type: 'move'; transactionType: string; from: number; to: number }

export const allocationReducer = (
  state: AllocationEntry[],
  action: WcAllocationAction
): AllocationEntry[] => {
  switch (action.type) {
    case 'add':
      return state.some(e => e.transactionType === action.transactionType)
        ? state
        : [
            ...state,
            { transactionType: action.transactionType, rules: action.rules },
          ]
    case 'remove':
      return action.transactionType === DEFAULT_TRANSACTION_TYPE
        ? state
        : state.filter(e => e.transactionType !== action.transactionType)
    case 'move':
      return state.map(entry => {
        if (entry.transactionType !== action.transactionType) return entry
        if (action.to < 0 || action.to >= entry.rules.length) return entry
        const rules = [...entry.rules]
        const [moved] = rules.splice(action.from, 1)
        rules.splice(action.to, 0, moved)
        return { ...entry, rules }
      })
  }
}

/** Transaction types the user can still add, without DEFAULT */
export const addableTypes = (
  all: { code: string }[],
  state: AllocationEntry[]
) =>
  all
    .map(t => t.code)
    .filter(
      code =>
        code !== DEFAULT_TRANSACTION_TYPE &&
        !state.some(e => e.transactionType === code)
    )
