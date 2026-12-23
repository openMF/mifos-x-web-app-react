/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { Button } from '@/components/ui/button'

import { ORGANIZATION_WIZARD_STEPS } from './organization-steps'
import type { WizardStepId } from './types'
import { getEffectiveOutcome, type WizardRunState } from './wizard-state'
import { WizardStepBadge, WizardUnavailableReason } from './WizardStatusBadge'

interface WizardSummaryViewProps {
  headingRef: RefObject<HTMLHeadingElement | null>
  wizardState: WizardRunState
  stepErrors: Partial<Record<WizardStepId, string>>
  can: (permission?: string) => boolean
  onBackToOverview: () => void
}

/** Final summary listing every step outcome before exiting the wizard. */
export const WizardSummaryView = ({
  headingRef,
  wizardState,
  stepErrors,
  can,
  onBackToOverview,
}: WizardSummaryViewProps) => {
  const { t } = useTranslation(['organization', 'common'])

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
          {
            label: t('configurationWizard.summaryTitle'),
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
          {t('configurationWizard.summaryTitle')}
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {t('configurationWizard.summaryDescription')}
        </p>
      </div>

      <ol className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white shadow-sm dark:divide-zinc-700 dark:border-zinc-700 dark:bg-zinc-800">
        {ORGANIZATION_WIZARD_STEPS.map(step => {
          const outcome = getEffectiveOutcome(step, wizardState, can)
          const stepError = stepErrors[step.id]
          return (
            <li
              key={step.id}
              className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
            >
              <div>
                <div className="font-medium text-zinc-900 dark:text-zinc-100">
                  {step.order}. {t(step.titleKey)}
                </div>
                {stepError && (
                  <p
                    role="alert"
                    className="mt-2 text-sm text-red-700 dark:text-red-300"
                  >
                    {t('configurationWizard.reasons.unconfirmedAttempt', {
                      error: stepError,
                    })}
                  </p>
                )}
                <WizardUnavailableReason outcome={outcome} />
              </div>
              <WizardStepBadge
                step={step}
                outcome={outcome}
                isCurrent={false}
                isLocked={false}
              />
            </li>
          )
        })}
      </ol>

      <div className="mt-6 flex flex-wrap gap-4">
        <Button type="button" variant="outline" onClick={onBackToOverview}>
          {t('configurationWizard.actions.backToOverview')}
        </Button>
        <Button asChild className="bg-[#1074b9] text-white hover:bg-[#0e6aa5]">
          <Link to="/organization">
            {t('configurationWizard.actions.finish')}
          </Link>
        </Button>
      </div>
    </div>
  )
}
