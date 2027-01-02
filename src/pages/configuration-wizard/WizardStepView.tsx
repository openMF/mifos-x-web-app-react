/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, Clock, RotateCcw } from 'lucide-react'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { Button } from '@/components/ui/button'
import CreateEmployees from '@/pages/organization/employees/CreateEmployees'
import ManageCurrencies from '@/pages/organization/currencies/ManageCurrencies'
import ManageHolidays from '@/pages/organization/holidays/ManageHolidays'
import CreateOffices from '@/pages/organization/offices/CreateOffices'
import WorkingDays from '@/pages/organization/working-days/WorkingDays'

import {
  ORGANIZATION_WIZARD_STEPS,
  type OrganizationWizardStep,
} from './organization-steps'
import type {
  OfficeLoaderStatus,
  WizardCurrenciesCallbacks,
  WizardFormCallbacks,
} from './types'
import type { PostSaveState } from './use-wizard-run'
import { getEffectiveOutcome, type WizardRunState } from './wizard-state'

interface WizardStepViewProps {
  step: OrganizationWizardStep
  headingRef: RefObject<HTMLHeadingElement | null>
  wizardState: WizardRunState
  can: (permission?: string) => boolean
  isSavedView: boolean
  postSave: PostSaveState | null
  visitKey: number
  officeLoadStatus: OfficeLoaderStatus
  hasOfficeRetry: boolean
  formCallbacks: WizardFormCallbacks
  currencyCallbacks: WizardCurrenciesCallbacks
  onRetryOfficeLoad: () => void
  onRecheckOffices: (step: OrganizationWizardStep) => void
  onOpenStep: (
    step: OrganizationWizardStep,
    options?: { replace?: boolean }
  ) => void
  onReturnToOverview: (options?: { replace?: boolean }) => void
}

/** Hosts the active wizard form, prerequisite alerts, or post-save step choice. */
export const WizardStepView = ({
  step,
  headingRef,
  wizardState,
  can,
  isSavedView,
  postSave,
  visitKey,
  officeLoadStatus,
  hasOfficeRetry,
  formCallbacks,
  currencyCallbacks,
  onRetryOfficeLoad,
  onRecheckOffices,
  onOpenStep,
  onReturnToOverview,
}: WizardStepViewProps) => {
  const { t } = useTranslation(['organization', 'common'])
  const stepOutcome = getEffectiveOutcome(step, wizardState, can)
  const showPostSave = isSavedView && postSave?.stepId === step.id
  const isStepPrerequisiteBlocked =
    step.requiresOffices &&
    (officeLoadStatus === 'empty' ||
      officeLoadStatus === 'error' ||
      (stepOutcome.status === 'unavailable' && officeLoadStatus !== 'loading'))

  return (
    <div className="mx-auto max-w-5xl px-4 py-4 sm:px-6">
      <AppBreadCrumbs
        items={[
          { label: t('common:nav.home'), href: '/home', literal: true },
          {
            label: t('configurationWizard.title'),
            href: '/configuration-wizard',
            literal: true,
          },
          { label: t(step.formTitleKey), current: true, literal: true },
        ]}
      />

      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-[#1074b9] dark:text-sky-400">
            {t('configurationWizard.stepLabel', {
              number: step.order,
              total: ORGANIZATION_WIZARD_STEPS.length,
            })}
          </p>
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 outline-none"
          >
            {t(step.formTitleKey)}
          </h1>
        </div>
        {!showPostSave && !isStepPrerequisiteBlocked && (
          <Button
            type="button"
            variant="outline"
            onClick={() => onReturnToOverview()}
          >
            {t('configurationWizard.actions.backToOverview')}
          </Button>
        )}
      </div>

      {showPostSave ? (
        <div className="rounded-lg border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
          <div
            role="status"
            className="flex items-start gap-4 rounded-md border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-700 dark:bg-zinc-800/60"
          >
            {postSave.pendingApproval ? (
              <Clock
                className="size-5 shrink-0 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2
                className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
            )}
            <p className="text-sm text-zinc-800 dark:text-zinc-100">
              {postSave.pendingApproval
                ? postSave.commandId != null
                  ? t('configurationWizard.reasons.pendingStepNotice', {
                      commandId: postSave.commandId,
                    })
                  : t('configurationWizard.reasons.pendingStepNoticeNoId')
                : t('configurationWizard.reasons.createdSuccess')}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap gap-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenStep(step, { replace: true })}
            >
              {t('configurationWizard.actions.createAnother')}
            </Button>
            <Button
              type="button"
              className="bg-[#1074b9] text-white hover:bg-[#0e6aa5]"
              onClick={() => onReturnToOverview({ replace: true })}
            >
              {t('configurationWizard.actions.nextStep')}
            </Button>
          </div>
        </div>
      ) : (
        <div>
          {isStepPrerequisiteBlocked && (
            <div className="mb-4 space-y-4 rounded-lg border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
              <p
                role="alert"
                className="text-sm text-zinc-800 dark:text-zinc-100"
              >
                {officeLoadStatus === 'error'
                  ? t('configurationWizard.reasons.officeLoadFailed')
                  : t('configurationWizard.reasons.noUsableOffices')}
              </p>
              <div className="flex flex-wrap gap-4">
                {officeLoadStatus === 'error' && hasOfficeRetry && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onRetryOfficeLoad}
                  >
                    <RotateCcw className="size-4" aria-hidden="true" />
                    {t('configurationWizard.actions.retry')}
                  </Button>
                )}
                {officeLoadStatus === 'empty' && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onRecheckOffices(step)}
                  >
                    <RotateCcw className="size-4" aria-hidden="true" />
                    {t('configurationWizard.actions.recheck')}
                  </Button>
                )}
                <Button
                  type="button"
                  className="bg-[#1074b9] text-white hover:bg-[#0e6aa5]"
                  onClick={() => onReturnToOverview({ replace: true })}
                >
                  {t('configurationWizard.actions.backToOverview')}
                </Button>
              </div>
            </div>
          )}

          <div
            className={isStepPrerequisiteBlocked ? 'hidden' : undefined}
            aria-hidden={isStepPrerequisiteBlocked ? true : undefined}
          >
            {step.id === 'offices' && (
              <CreateOffices key={visitKey} wizard={formCallbacks} />
            )}
            {step.id === 'currencies' && (
              <ManageCurrencies key={visitKey} wizard={currencyCallbacks} />
            )}
            {step.id === 'holidays' && (
              <ManageHolidays key={visitKey} wizard={formCallbacks} />
            )}
            {step.id === 'employees' && (
              <CreateEmployees key={visitKey} wizard={formCallbacks} />
            )}
            {step.id === 'working-days' && (
              <WorkingDays key={visitKey} wizard={formCallbacks} />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
