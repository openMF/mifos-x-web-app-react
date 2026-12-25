/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Lock,
  MinusCircle,
} from 'lucide-react'

import type { OrganizationWizardStep } from './organization-steps'
import type { EffectiveStepOutcome } from './wizard-state'

interface WizardStepStatusProps {
  step: OrganizationWizardStep
  outcome: EffectiveStepOutcome
  isCurrent: boolean
  isLocked: boolean
}

/** Displays the resolved or pending status badge for a wizard step. */
export const WizardStepBadge = ({
  step,
  outcome,
  isCurrent,
  isLocked,
}: WizardStepStatusProps) => {
  const { t } = useTranslation(['organization'])

  if (outcome.status === 'recorded') {
    const savedText =
      outcome.savedCount > 0
        ? step.supportsCreateAnother && outcome.savedCount > 1
          ? t('configurationWizard.statuses.savedCount', {
              count: outcome.savedCount,
            })
          : t('configurationWizard.statuses.saved')
        : null
    const pendingText =
      outcome.pendingCount > 0
        ? outcome.pendingCount > 1
          ? t('configurationWizard.statuses.pendingApprovalCount', {
              count: outcome.pendingCount,
            })
          : t('configurationWizard.statuses.pendingApproval')
        : null

    if (savedText && pendingText) {
      return (
        <span className="inline-flex items-center gap-2 text-sm font-medium text-amber-700 dark:text-amber-400">
          <Clock className="size-4 shrink-0" aria-hidden="true" />
          {t('configurationWizard.statuses.savedAndPendingCombined', {
            saved: savedText,
            pending: pendingText,
          })}
        </span>
      )
    }
    if (pendingText) {
      return (
        <span className="inline-flex items-center gap-2 text-sm font-medium text-amber-700 dark:text-amber-400">
          <Clock className="size-4 shrink-0" aria-hidden="true" />
          {pendingText}
        </span>
      )
    }
    if (savedText) {
      return (
        <span className="inline-flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          {savedText}
        </span>
      )
    }
  }

  if (outcome.status === 'kept') {
    return (
      <span className="inline-flex items-center gap-2 text-sm font-medium text-zinc-700 dark:text-zinc-300">
        <MinusCircle className="size-4 shrink-0" aria-hidden="true" />
        {t('configurationWizard.statuses.kept')}
      </span>
    )
  }

  if (outcome.status === 'unavailable') {
    return (
      <span className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 dark:text-zinc-400">
        <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
        {t('configurationWizard.statuses.unavailable')}
      </span>
    )
  }

  if (isCurrent) {
    return (
      <span className="inline-flex items-center gap-2 text-sm font-medium text-[#1074b9] dark:text-sky-400">
        <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
        {t('configurationWizard.statuses.current')}
      </span>
    )
  }

  if (isLocked) {
    return (
      <span className="inline-flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
        <Lock className="size-4 shrink-0" aria-hidden="true" />
        {t('configurationWizard.statuses.locked')}
      </span>
    )
  }

  return (
    <span className="text-sm text-zinc-500 dark:text-zinc-400">
      {t('configurationWizard.statuses.notStarted')}
    </span>
  )
}

/** Renders the explanation line when a step cannot be completed yet. */
export const WizardUnavailableReason = ({
  outcome,
}: {
  outcome: EffectiveStepOutcome
}) => {
  const { t } = useTranslation(['organization'])
  if (outcome.status !== 'unavailable') return null

  return (
    <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
      {outcome.reason === 'missingPermissions'
        ? t('configurationWizard.reasons.missingPermissions', {
            permissions: outcome.missingPermissions.join(', '),
          })
        : t('configurationWizard.reasons.noUsableOffices')}
    </p>
  )
}
