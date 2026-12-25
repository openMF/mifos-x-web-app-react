/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { Configuration } from '@/fineract-api'
import type { RequestTarget } from '@/lib/http-client'

export type WizardStepId =
  | 'offices'
  | 'currencies'
  | 'holidays'
  | 'employees'
  | 'working-days'

export type OfficeLoaderStatus = 'loading' | 'ready' | 'empty' | 'error'

export interface WizardMutationResult {
  pendingApproval: boolean
  commandId?: number
  confirmedCodes?: string[]
}

export interface WizardMutationAttempt<T = unknown> {
  aborted: boolean
  data?: T
}

export interface WizardFormCallbacks {
  embedded?: boolean
  inFlight?: boolean
  target?: RequestTarget
  getApiConfig?: () => Configuration
  initialError?: string | null
  onClearStepError?: () => void
  canSubmit?: () => boolean
  executeMutation?: <T>(
    request: () => Promise<T>,
    toResult: (data: T) => WizardMutationResult
  ) => Promise<WizardMutationAttempt<T>>
  onOfficesStatus?: (status: OfficeLoaderStatus, retry?: () => void) => void
  onSuccess?: (result: WizardMutationResult) => void
  onCancel?: () => void
}

export interface WizardConfirmedCurrenciesUpdate {
  codes: string[]
  seq: number
}

export interface WizardCurrenciesCallbacks extends WizardFormCallbacks {
  locked?: boolean
  hasSavedInRun?: boolean
  confirmedCodes?: string[]
  confirmedUpdate?: WizardConfirmedCurrenciesUpdate
  pendingError?: string | null
  needsErrorAck?: boolean
  needsStateReload?: boolean
  onStateReconciled?: () => void
  onAcknowledgeError?: () => void
  onClearError?: () => void
  onKeepExisting?: () => void
  onContinue?: () => void
}
