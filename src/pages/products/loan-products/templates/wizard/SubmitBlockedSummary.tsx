/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import type { StepId } from '../config/steps'

interface SubmitBlockedSummaryProps {
  /** The steps stopping Create, in order, with their titles. */
  steps: readonly { id: StepId; title: string }[]
  onGoTo: (id: StepId) => void
}

/** Why Create did nothing, with a way to each step to fix. */
const SubmitBlockedSummary = ({ steps, onGoTo }: SubmitBlockedSummaryProps) => {
  const { t } = useTranslation('products')

  return (
    <div
      role="alert"
      className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
    >
      <p className="font-medium">
        {t('loanProductTemplates.wizard.blocked.title')}
      </p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {steps.map(step => (
          <li key={step.id}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onGoTo(step.id)}
            >
              {t('loanProductTemplates.wizard.blocked.goTo', {
                step: step.title,
              })}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default SubmitBlockedSummary
