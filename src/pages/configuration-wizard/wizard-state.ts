/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  ORGANIZATION_WIZARD_STEPS,
  type OrganizationWizardStep,
} from './organization-steps'
import type { WizardMutationResult, WizardStepId } from './types'

export type StepOutcome =
  | { status: 'unresolved' }
  | { status: 'kept' }
  | { status: 'unavailable'; reason: 'noUsableOffices' }
  | {
      status: 'recorded'
      savedCount: number
      pendingCount: number
      commandId?: number
    }

export type EffectiveStepOutcome =
  | StepOutcome
  | {
      status: 'unavailable'
      reason: 'missingPermissions'
      missingPermissions: string[]
    }

export interface WizardRunState {
  outcomes: Record<WizardStepId, StepOutcome>
  currenciesLocked: boolean
  currencyEditsConfirmed: boolean
}

export const createInitialWizardState = (): WizardRunState => ({
  outcomes: {
    offices: { status: 'unresolved' },
    currencies: { status: 'unresolved' },
    holidays: { status: 'unresolved' },
    employees: { status: 'unresolved' },
    'working-days': { status: 'unresolved' },
  },
  currenciesLocked: false,
  currencyEditsConfirmed: false,
})

export const getMissingPermissions = (
  step: OrganizationWizardStep,
  can: (permission?: string) => boolean
): string[] => step.requiredPermissions.filter(permission => !can(permission))

export const getEffectiveOutcome = (
  step: OrganizationWizardStep,
  state: WizardRunState,
  can: (permission?: string) => boolean
): EffectiveStepOutcome => {
  const missing = getMissingPermissions(step, can)
  if (missing.length > 0) {
    return {
      status: 'unavailable',
      reason: 'missingPermissions',
      missingPermissions: missing,
    }
  }
  return state.outcomes[step.id]
}

export interface WizardProgressOptions {
  blockForwardFromStepId?: WizardStepId
}

export const getFirstUnresolvedIndex = (
  state: WizardRunState,
  can: (permission?: string) => boolean,
  options?: WizardProgressOptions
): number => {
  const unresolvedIndex = ORGANIZATION_WIZARD_STEPS.findIndex(
    step => getEffectiveOutcome(step, state, can).status === 'unresolved'
  )
  const blockedStepId = options?.blockForwardFromStepId
  if (!blockedStepId) return unresolvedIndex

  const blockedIndex = ORGANIZATION_WIZARD_STEPS.findIndex(
    step => step.id === blockedStepId
  )
  if (
    blockedIndex === -1 ||
    getEffectiveOutcome(ORGANIZATION_WIZARD_STEPS[blockedIndex], state, can)
      .status === 'unavailable'
  ) {
    return unresolvedIndex
  }

  return unresolvedIndex === -1
    ? blockedIndex
    : Math.min(unresolvedIndex, blockedIndex)
}

export const isStepEligibleToOpen = (
  stepIndex: number,
  state: WizardRunState,
  can: (permission?: string) => boolean,
  options?: WizardProgressOptions
): boolean => {
  const step = ORGANIZATION_WIZARD_STEPS[stepIndex]
  if (!step) return false
  if (getMissingPermissions(step, can).length > 0) return false
  if (state.outcomes[step.id].status === 'unavailable') return false

  const activeIndex = getFirstUnresolvedIndex(state, can, options)
  return activeIndex === -1 || stepIndex <= activeIndex
}

export const isAllStepsResolved = (
  state: WizardRunState,
  can: (permission?: string) => boolean,
  options?: WizardProgressOptions
): boolean => getFirstUnresolvedIndex(state, can, options) === -1

export const recordAcceptedMutation = (
  state: WizardRunState,
  stepId: WizardStepId,
  result: WizardMutationResult
): WizardRunState => {
  const current = state.outcomes[stepId]
  const priorSaved = current.status === 'recorded' ? current.savedCount : 0
  const priorPending = current.status === 'recorded' ? current.pendingCount : 0
  const priorCommandId =
    current.status === 'recorded' ? current.commandId : undefined

  if (result.pendingApproval) {
    return {
      ...state,
      currenciesLocked: stepId === 'currencies' ? true : state.currenciesLocked,
      outcomes: {
        ...state.outcomes,
        [stepId]: {
          status: 'recorded',
          savedCount: priorSaved,
          pendingCount: priorPending + 1,
          commandId: result.commandId ?? priorCommandId,
        },
      },
    }
  }

  return {
    ...state,
    currencyEditsConfirmed:
      stepId === 'currencies' ? true : state.currencyEditsConfirmed,
    outcomes: {
      ...state.outcomes,
      [stepId]: {
        status: 'recorded',
        savedCount: priorSaved + 1,
        pendingCount: priorPending,
        commandId: priorCommandId,
      },
    },
  }
}

export const recordKeepExisting = (
  state: WizardRunState,
  stepId: WizardStepId
): WizardRunState => {
  const current = state.outcomes[stepId]
  // Revisiting a recorded step and choosing Keep preserves accepted saves and approvals.
  if (current.status === 'recorded') {
    return state
  }
  return {
    ...state,
    outcomes: {
      ...state.outcomes,
      [stepId]: { status: 'kept' },
    },
  }
}

export const recordNoUsableOffices = (
  state: WizardRunState,
  stepId: WizardStepId
): WizardRunState => {
  // Keep an already-recorded save/pending outcome when a later Create-another
  // office lookup comes back empty; the form stays blocked via officeLoadStatus.
  if (state.outcomes[stepId].status === 'recorded') {
    return state
  }
  return {
    ...state,
    outcomes: {
      ...state.outcomes,
      [stepId]: { status: 'unavailable', reason: 'noUsableOffices' },
    },
  }
}

export const clearNoUsableOffices = (
  state: WizardRunState,
  stepId: WizardStepId
): WizardRunState => {
  if (state.outcomes[stepId].status !== 'unavailable') return state
  return {
    ...state,
    outcomes: {
      ...state.outcomes,
      [stepId]: { status: 'unresolved' },
    },
  }
}
