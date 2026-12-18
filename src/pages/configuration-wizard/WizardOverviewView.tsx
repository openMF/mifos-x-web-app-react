/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { RotateCcw } from 'lucide-react'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import {
  ORGANIZATION_WIZARD_STEPS,
  type OrganizationWizardStep,
} from './organization-steps'
import type { WizardStepId } from './types'
import {
  getEffectiveOutcome,
  isStepEligibleToOpen,
  type WizardProgressOptions,
  type WizardRunState,
} from './wizard-state'
import { WizardStepBadge, WizardUnavailableReason } from './WizardStatusBadge'

interface WizardOverviewViewProps {
  headingRef: RefObject<HTMLHeadingElement | null>
  wizardState: WizardRunState
  can: (permission?: string) => boolean
  firstUnresolvedIndex: number
  allResolved: boolean
  progressOptions?: WizardProgressOptions
  inFlightSteps: Record<WizardStepId, boolean>
  anyWriteInFlight: boolean
  stepErrors: Partial<Record<WizardStepId, string>>
  currencyNeedsErrorAck: boolean
  currencyNeedsReload: boolean
  currencyWriteInFlight: boolean
  sessionResetNotice: boolean
  onOpenStep: (step: OrganizationWizardStep) => void
  onKeepExisting: (step: OrganizationWizardStep) => void
  onRecheckOffices: (step: OrganizationWizardStep) => void
  onViewSummary: () => void
}

/** Sequential overview list showing progress and available actions per step. */
export const WizardOverviewView = ({
  headingRef,
  wizardState,
  can,
  firstUnresolvedIndex,
  allResolved,
  progressOptions,
  inFlightSteps,
  anyWriteInFlight,
  stepErrors,
  currencyNeedsErrorAck,
  currencyNeedsReload,
  currencyWriteInFlight,
  sessionResetNotice,
  onOpenStep,
  onKeepExisting,
  onRecheckOffices,
  onViewSummary,
}: WizardOverviewViewProps) => {
  const { t } = useTranslation(['organization', 'common'])

  return (
    <div className="mx-auto max-w-5xl px-4 py-4 sm:px-6">
      <AppBreadCrumbs
        items={[
          { label: t('common:nav.home'), href: '/home', literal: true },
          {
            label: t('configurationWizard.title'),
            current: true,
            literal: true,
          },
        ]}
      />

      <div className="mb-6">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 outline-none"
        >
          {t('configurationWizard.heading')}
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {t('configurationWizard.description')}
        </p>
      </div>

      {sessionResetNotice && (
        <div
          role="alert"
          className="mb-6 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
        >
          {t('configurationWizard.sessionInvalidated')}
        </div>
      )}

      <ol className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white shadow-sm dark:divide-zinc-700 dark:border-zinc-700 dark:bg-zinc-800">
        {ORGANIZATION_WIZARD_STEPS.map((step, index) => {
          const outcome = getEffectiveOutcome(step, wizardState, can)
          const isCurrencyStep = step.id === 'currencies'
          const isStepInFlight = isCurrencyStep
            ? currencyWriteInFlight
            : inFlightSteps[step.id]
          const isCurrencyBlocked =
            isCurrencyStep &&
            (currencyNeedsErrorAck ||
              currencyNeedsReload ||
              currencyWriteInFlight)
          const stepError = stepErrors[step.id]
          const isCurrent = index === firstUnresolvedIndex
          const isLocked =
            firstUnresolvedIndex !== -1 &&
            index > firstUnresolvedIndex &&
            outcome.status === 'unresolved'
          const canReopen =
            isStepEligibleToOpen(index, wizardState, can, progressOptions) &&
            !isCurrent &&
            outcome.status !== 'unresolved'
          const canRecheck =
            outcome.status === 'unavailable' &&
            outcome.reason === 'noUsableOffices' &&
            (firstUnresolvedIndex === -1 || index <= firstUnresolvedIndex)
          const overviewActionClass =
            'h-auto min-h-9 max-w-full whitespace-normal text-center'

          return (
            <li
              key={step.id}
              aria-current={isCurrent ? 'step' : undefined}
              className={cn(
                'flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6',
                isCurrent && 'bg-[#1074b9]/5 dark:bg-sky-950/30'
              )}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    {step.order}. {t(step.titleKey)}
                  </span>
                  <WizardStepBadge
                    step={step}
                    outcome={outcome}
                    isCurrent={isCurrent}
                    isLocked={isLocked}
                  />
                </div>
                <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                  {t(step.descriptionKey)}
                </p>
                {isCurrencyStep && currencyNeedsErrorAck && (
                  <p
                    role="alert"
                    className="mt-2 text-sm text-red-700 dark:text-red-300"
                  >
                    {t(
                      'configurationWizard.forms.currenciesAcknowledgeRequired'
                    )}
                  </p>
                )}
                {isCurrencyStep &&
                  !currencyNeedsErrorAck &&
                  currencyNeedsReload && (
                    <p
                      role="alert"
                      className="mt-2 text-sm text-red-700 dark:text-red-300"
                    >
                      {t('configurationWizard.forms.currenciesLoadError')}
                    </p>
                  )}
                {isStepInFlight &&
                  !(
                    isCurrencyStep &&
                    (currencyNeedsErrorAck || currencyNeedsReload)
                  ) && (
                    <p
                      role="status"
                      className="mt-2 text-sm text-zinc-600 dark:text-zinc-400"
                    >
                      {t('configurationWizard.forms.saving')}
                    </p>
                  )}
                {!isCurrencyStep && stepError && (
                  <p
                    role="alert"
                    className="mt-2 text-sm text-red-700 dark:text-red-300"
                  >
                    {stepError}
                  </p>
                )}
                <WizardUnavailableReason outcome={outcome} />
              </div>

              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 sm:shrink-0">
                {isCurrent && (
                  <>
                    {!isCurrencyBlocked && !isStepInFlight && (
                      <Button
                        type="button"
                        variant="outline"
                        className={overviewActionClass}
                        onClick={() => onKeepExisting(step)}
                      >
                        {t('configurationWizard.actions.keepExisting')}
                      </Button>
                    )}
                    <Button
                      type="button"
                      className={cn(
                        overviewActionClass,
                        'bg-[#1074b9] text-white hover:bg-[#0e6aa5]'
                      )}
                      onClick={() => onOpenStep(step)}
                    >
                      {outcome.status === 'unresolved'
                        ? t('configurationWizard.actions.open')
                        : t('configurationWizard.actions.reopen')}
                    </Button>
                  </>
                )}

                {canReopen && (
                  <Button
                    type="button"
                    variant="outline"
                    className={overviewActionClass}
                    onClick={() => onOpenStep(step)}
                  >
                    {t('configurationWizard.actions.reopen')}
                  </Button>
                )}

                {outcome.status === 'unavailable' && (
                  <>
                    {canRecheck && (
                      <Button
                        type="button"
                        variant="outline"
                        className={overviewActionClass}
                        onClick={() => onRecheckOffices(step)}
                      >
                        <RotateCcw className="size-4" aria-hidden="true" />
                        {t('configurationWizard.actions.recheck')}
                      </Button>
                    )}
                    <Button
                      type="button"
                      disabled
                      className={overviewActionClass}
                    >
                      {t('configurationWizard.actions.open')}
                    </Button>
                  </>
                )}
              </div>
            </li>
          )
        })}
      </ol>

      {allResolved && (
        <div className="mt-6 flex flex-wrap items-center justify-end gap-4">
          {anyWriteInFlight ? (
            <p
              role="status"
              className="text-sm text-zinc-600 dark:text-zinc-400"
            >
              {t('configurationWizard.forms.saving')}
            </p>
          ) : (
            <Button
              type="button"
              className="h-auto min-h-9 max-w-full whitespace-normal bg-[#1074b9] text-center text-white hover:bg-[#0e6aa5]"
              onClick={onViewSummary}
            >
              {t('configurationWizard.actions.viewSummary')}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
