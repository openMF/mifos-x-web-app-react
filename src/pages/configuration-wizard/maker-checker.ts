/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type { AxiosError } from 'axios'

import type { WizardFormCallbacks, WizardMutationResult } from './types'

/**
 * Whether Fineract queued the command for a checker instead of applying it.
 * Matches the `rollbackTransaction` check in System Configurations.
 */
export const isPendingApprovalResponse = (result: unknown): boolean =>
  Boolean(
    result &&
    typeof result === 'object' &&
    'rollbackTransaction' in result &&
    (result as { rollbackTransaction?: boolean }).rollbackTransaction === true
  )

/** Extracts a finite Fineract maker-checker `commandId` when present. */
export const extractCommandId = (result: unknown): number | undefined => {
  if (!result || typeof result !== 'object' || !('commandId' in result)) {
    return undefined
  }
  const commandId = (result as { commandId?: unknown }).commandId
  return typeof commandId === 'number' && Number.isFinite(commandId)
    ? commandId
    : undefined
}

/** Normalizes a Fineract write response into a wizard mutation outcome. */
export const toWizardMutationResult = (response: {
  data?: unknown
}): WizardMutationResult => ({
  pendingApproval: isPendingApprovalResponse(response.data),
  commandId: extractCommandId(response.data),
})

/**
 * Executes a wizard form mutation through the wizard coordinator when present,
 * falling back to direct execution and `onSuccess` for isolated tests.
 */
export const submitWizardMutation = async <T extends { data?: unknown }>(
  wizard: WizardFormCallbacks | undefined,
  sendRequest: () => Promise<T>,
  isMounted: () => boolean
): Promise<void> => {
  if (wizard?.executeMutation) {
    const attempt = await wizard.executeMutation(
      sendRequest,
      toWizardMutationResult
    )
    if (attempt.aborted || !isMounted()) return
    return
  }

  const response = await sendRequest()
  if (!isMounted()) return
  if (wizard?.canSubmit && !wizard.canSubmit()) {
    return
  }
  wizard?.onSuccess?.(toWizardMutationResult(response))
}

export interface EmbeddedSubmitOptions<T extends { data?: unknown }> {
  wizard?: WizardFormCallbacks
  sendRequest: () => Promise<T>
  isMounted: () => boolean
  submittingRef: { current: boolean }
  setSubmitting: (value: boolean) => void
  clearErrors: () => void
  logLabel: string
  onError: (err: unknown) => void
}

/**
 * Runs an embedded wizard entity submission with session validation,
 * synchronous busy state, error clearing, and unmount-safe state cleanup.
 */
export const runWizardEmbeddedSubmit = async <T extends { data?: unknown }>({
  wizard,
  sendRequest,
  isMounted,
  submittingRef,
  setSubmitting,
  clearErrors,
  logLabel,
  onError,
}: EmbeddedSubmitOptions<T>): Promise<void> => {
  if (wizard?.canSubmit && !wizard.canSubmit()) {
    return
  }

  submittingRef.current = true
  setSubmitting(true)
  clearErrors()

  try {
    await submitWizardMutation(wizard, sendRequest, isMounted)
  } catch (err) {
    console.error(logLabel, (err as AxiosError).response?.status)
    if (!isMounted()) return
    onError(err)
  } finally {
    submittingRef.current = false
    if (isMounted()) {
      setSubmitting(false)
    }
  }
}
