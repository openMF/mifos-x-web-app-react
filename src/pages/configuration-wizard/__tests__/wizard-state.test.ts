/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'

import { ORGANIZATION_WIZARD_STEPS } from '../organization-steps'
import {
  clearNoUsableOffices,
  createInitialWizardState,
  getEffectiveOutcome,
  getFirstUnresolvedIndex,
  isAllStepsResolved,
  isStepEligibleToOpen,
  recordAcceptedMutation,
  recordKeepExisting,
  recordNoUsableOffices,
} from '../wizard-state'

const allAllowed = () => true

describe('wizard-state', () => {
  it('enforces sequential step eligibility and allows reopening earlier resolved steps without unlocking later unresolved steps', () => {
    let state = createInitialWizardState()
    expect(getFirstUnresolvedIndex(state, allAllowed)).toBe(0)
    expect(isStepEligibleToOpen(0, state, allAllowed)).toBe(true)
    expect(isStepEligibleToOpen(1, state, allAllowed)).toBe(false)

    state = recordKeepExisting(state, 'offices')
    expect(getFirstUnresolvedIndex(state, allAllowed)).toBe(1)
    expect(isStepEligibleToOpen(0, state, allAllowed)).toBe(true)
    expect(isStepEligibleToOpen(1, state, allAllowed)).toBe(true)
    expect(isStepEligibleToOpen(2, state, allAllowed)).toBe(false)

    expect(isAllStepsResolved(state, allAllowed)).toBe(false)
  })

  it('tracks saved and pending counts independently regardless of order and preserves currency lock on queued PUT /currencies', () => {
    let state = createInitialWizardState()
    state = recordAcceptedMutation(state, 'offices', { pendingApproval: false })
    state = recordAcceptedMutation(state, 'offices', { pendingApproval: false })
    expect(state.outcomes.offices).toEqual({
      status: 'recorded',
      savedCount: 2,
      pendingCount: 0,
      commandId: undefined,
    })

    state = recordAcceptedMutation(state, 'offices', {
      pendingApproval: true,
      commandId: 42,
    })
    expect(state.outcomes.offices).toEqual({
      status: 'recorded',
      savedCount: 2,
      pendingCount: 1,
      commandId: 42,
    })

    // Queue first on a new step, then record immediate save -> pending stays preserved.
    state = recordAcceptedMutation(state, 'holidays', {
      pendingApproval: true,
      commandId: 61,
    })
    state = recordAcceptedMutation(state, 'holidays', {
      pendingApproval: false,
    })
    expect(state.outcomes.holidays).toEqual({
      status: 'recorded',
      savedCount: 1,
      pendingCount: 1,
      commandId: 61,
    })

    state = recordAcceptedMutation(state, 'currencies', {
      pendingApproval: true,
      commandId: 77,
    })
    expect(state.currenciesLocked).toBe(true)
    expect(state.outcomes.currencies).toEqual({
      status: 'recorded',
      savedCount: 0,
      pendingCount: 1,
      commandId: 77,
    })
  })

  it('marks denied or noUsableOffices steps unavailable so subsequent eligible steps advance cleanly', () => {
    const canWithoutOffices = (perm?: string) =>
      perm !== 'CREATE_OFFICE' && perm !== 'READ_OFFICE'

    const state = createInitialWizardState()
    expect(
      getEffectiveOutcome(
        ORGANIZATION_WIZARD_STEPS[0],
        state,
        canWithoutOffices
      )
    ).toEqual({
      status: 'unavailable',
      reason: 'missingPermissions',
      missingPermissions: ['READ_OFFICE', 'CREATE_OFFICE'],
    })
    expect(getFirstUnresolvedIndex(state, canWithoutOffices)).toBe(1)

    let officeEmpty = createInitialWizardState()
    officeEmpty = recordNoUsableOffices(officeEmpty, 'offices')
    expect(isStepEligibleToOpen(0, officeEmpty, allAllowed)).toBe(false)
    expect(getFirstUnresolvedIndex(officeEmpty, allAllowed)).toBe(1)
    officeEmpty = clearNoUsableOffices(officeEmpty, 'offices')
    expect(officeEmpty.outcomes.offices).toEqual({ status: 'unresolved' })

    // A later empty office lookup during Create another must preserve an already-recorded outcome.
    let recorded = createInitialWizardState()
    recorded = recordAcceptedMutation(recorded, 'offices', {
      pendingApproval: true,
      commandId: 77,
    })
    recorded = recordNoUsableOffices(recorded, 'offices')
    expect(recorded.outcomes.offices).toEqual({
      status: 'recorded',
      savedCount: 0,
      pendingCount: 1,
      commandId: 77,
    })
  })

  it('blocks forward steps and summary completion while currencies gate forward progress without locking earlier steps', () => {
    let state = createInitialWizardState()
    state = recordKeepExisting(state, 'offices')
    state = recordAcceptedMutation(state, 'currencies', {
      pendingApproval: false,
    })
    state = recordKeepExisting(state, 'holidays')
    state = recordKeepExisting(state, 'employees')
    state = recordKeepExisting(state, 'working-days')

    expect(isAllStepsResolved(state, allAllowed)).toBe(true)

    const blocked = { blockForwardFromStepId: 'currencies' as const }
    expect(getFirstUnresolvedIndex(state, allAllowed, blocked)).toBe(1)
    expect(isAllStepsResolved(state, allAllowed, blocked)).toBe(false)
    expect(isStepEligibleToOpen(0, state, allAllowed, blocked)).toBe(true)
    expect(isStepEligibleToOpen(1, state, allAllowed, blocked)).toBe(true)
    expect(isStepEligibleToOpen(2, state, allAllowed, blocked)).toBe(false)
    expect(isStepEligibleToOpen(3, state, allAllowed, blocked)).toBe(false)
    expect(isStepEligibleToOpen(4, state, allAllowed, blocked)).toBe(false)
  })
})
