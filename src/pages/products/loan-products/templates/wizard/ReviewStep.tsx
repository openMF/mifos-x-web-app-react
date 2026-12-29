/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Pencil } from 'lucide-react'

import { Button } from '@/components/ui/button'
import type { GetLoanProductsTemplateResponse } from '@/fineract-api'
import { ruleLabel } from '../../loanProductAccounting'
import { useCycleLabels } from '../../shared-steps/borrower-cycle/cycleLabels'
import { CYCLE_TERMS } from '../../shared-steps/borrower-cycle/cycleModel'
import { useAllocationLabels } from '../../shared-steps/payment-allocation/allocationLabels'
import type { FormValue } from '../config/formState'
import type { StepId, TemplateField, TemplateStep } from '../config/steps'
import { fieldOptions, visibleFields, type WizardValues } from './selectors'
import { useWizardText } from './useWizardText'
import { stepTitleKey } from './wizardText'

interface ReviewStepProps {
  steps: readonly TemplateStep[]
  values: WizardValues
  template: GetLoanProductsTemplateResponse
  onEdit: (id: StepId) => void
}

interface GroupProps {
  id: StepId
  onEdit: (id: StepId) => void
  children: ReactNode
}

const ReviewGroup = ({ id, onEdit, children }: GroupProps) => {
  const { t } = useTranslation('products')
  const title = t(stepTitleKey(id))
  return (
    <section className="rounded-md border px-4 py-3">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">{title}</h3>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onEdit(id)}
          aria-label={t('loanProductTemplates.wizard.review.edit', {
            step: title,
          })}
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
        {children}
      </dl>
    </section>
  )
}

const Entry = ({ label, value }: { label: string; value: string }) => (
  <div className="flex justify-between gap-3 sm:block">
    <dt className="text-zinc-500 dark:text-zinc-400">{label}</dt>
    <dd className="font-medium">{value}</dd>
  </div>
)

/** Everything the product will be created with, step by step. */
const ReviewStep = ({ steps, values, template, onEdit }: ReviewStepProps) => {
  const { t } = useTranslation('products')
  const { t: tc } = useTranslation('common')
  const text = useWizardText(template)
  const allocationLabels = useAllocationLabels(template)
  const cycleLabels = useCycleLabels()
  const { profile, form, allocations, cycles, shared } = values
  const empty = t('loanProductTemplates.wizard.review.empty')
  const none = t('loanProductTemplates.wizard.review.none')

  const display = (field: TemplateField, value: FormValue) => {
    if (field.type === 'checkbox') {
      return value === true ? tc('actions.yes') : tc('actions.no')
    }
    if (value === null || value === '') {
      // A select whose empty option has a name ("None") shows it
      return fieldOptions(field, form, template).includes('')
        ? text.optionLabel(field, '')
        : empty
    }
    return field.type === 'select'
      ? text.optionLabel(field, value as string | number)
      : String(value)
  }

  const chargeIds = new Set((shared.charges ?? []).map(charge => charge.id))
  const chargeNames = Array.from(template.chargeOptions ?? [])
    .filter(charge => chargeIds.has(charge.id))
    .map(charge => charge.name)
  const rule = ruleLabel(shared.accountingRule)

  return (
    <div className="space-y-4">
      {steps.map(step => {
        switch (step.kind) {
          case 'fields':
            return (
              <ReviewGroup key={step.id} id={step.id} onEdit={onEdit}>
                {visibleFields(step, form, profile).map(field => (
                  <Entry
                    key={field.key}
                    label={text.label(field)}
                    value={display(field, form[field.key])}
                  />
                ))}
              </ReviewGroup>
            )
          case 'borrowerCycle':
            return (
              <ReviewGroup key={step.id} id={step.id} onEdit={onEdit}>
                {CYCLE_TERMS.map(term => (
                  <Entry
                    key={term}
                    label={cycleLabels.list(term)}
                    value={cycleLabels.summary(cycles.rows[term])}
                  />
                ))}
              </ReviewGroup>
            )
          case 'paymentAllocation':
            return (
              <ReviewGroup key={step.id} id={step.id} onEdit={onEdit}>
                <Entry
                  label={t('loanProductTemplates.wizard.review.allocation')}
                  value={
                    allocations
                      .map(tab =>
                        allocationLabels.transactionType(tab.transactionType)
                      )
                      .join(', ') || none
                  }
                />
              </ReviewGroup>
            )
          case 'charges':
            return (
              <ReviewGroup key={step.id} id={step.id} onEdit={onEdit}>
                <Entry
                  label={t('loanProductTemplates.wizard.review.charges')}
                  value={chargeNames.join(', ') || none}
                />
              </ReviewGroup>
            )
          case 'accounting':
            return (
              <ReviewGroup key={step.id} id={step.id} onEdit={onEdit}>
                <Entry
                  label={t('loanProductTemplates.wizard.review.accountingRule')}
                  value={
                    rule ? t(`loanProductAccounting.rules.${rule}`) : empty
                  }
                />
              </ReviewGroup>
            )
          case 'review':
            return null
        }
      })}
    </div>
  )
}

export default ReviewStep
