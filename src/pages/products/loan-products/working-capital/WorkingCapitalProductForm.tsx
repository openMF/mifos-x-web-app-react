/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import MultiStepForm, {
  type MultiStepFormStep,
} from '@/components/custom/multi-step-form/MultiStepForm'
import { datatableErrorMessage } from '@/lib/datatables-api'
import { productTypeQuery } from '../productType'
import { useFormText } from './steps/useFormText'
import {
  buildPayload,
  currencyErrors,
  detailsErrors,
  emptyForm,
  hasErrors,
  incompleteRows,
  missingAccounts,
  settingsErrors,
  termsErrors,
  type Errors,
  type WorkingCapitalFormState,
} from './workingCapitalProductFormUtils'
import {
  createWorkingCapitalProduct,
  updateWorkingCapitalProduct,
  type WorkingCapitalProductTemplate,
} from './workingCapitalProductsApi'
import WcAccountingStep from './steps/WcAccountingStep'
import WcAllocationStep from './steps/WcAllocationStep'
import WcCurrencyStep from './steps/WcCurrencyStep'
import WcDetailsStep from './steps/WcDetailsStep'
import WcPreviewStep from './steps/WcPreviewStep'
import WcSettingsStep from './steps/WcSettingsStep'
import WcTermsStep from './steps/WcTermsStep'

const QUERY = productTypeQuery('working-capital')

type Mode = 'create' | 'edit' | 'clone'

interface Props {
  mode: Mode
  template: WorkingCapitalProductTemplate
  /** The form to start from; blank for a new product */
  initial?: WorkingCapitalFormState
  /** The product being edited */
  productId?: number
  /** Its name, for the breadcrumb of an edit or a clone */
  productName?: string
}

/**
 * Create, edit and clone of a working capital product: the Angular web app's
 * stepper (Details, Currency, Settings, Payment Allocation, Terms, Accounting,
 * Preview), sending the same request to /working-capital-loan-products.
 */
const WorkingCapitalProductForm = ({
  mode,
  template,
  initial,
  productId,
  productName,
}: Props) => {
  const { t } = useTranslation('products')
  const { t: tc } = useTranslation('common')
  const text = useFormText()
  const navigate = useNavigate()
  const [form, setForm] = useState<WorkingCapitalFormState>(
    () => initial ?? emptyForm(template)
  )
  // Messages show once the user tries to leave a step with a problem
  const [shown, setShown] = useState<string[]>([])
  const show = (step: string) =>
    setShown(current => (current.includes(step) ? current : [...current, step]))

  const update = (changes: Partial<WorkingCapitalFormState>) =>
    setForm(current => ({ ...current, ...changes }))

  const blocked = (step: string, errors: Errors) => {
    if (!hasErrors(errors)) return null
    show(step)
    return t('workingCapitalProducts.form.fixErrors')
  }

  const accountingProblem = (): string | null => {
    const missing = missingAccounts(form)
    if (missing.length) {
      show('accounting')
      return t('workingCapitalProducts.form.accounting.missingAccounts', {
        accounts: missing
          .map(key => text(`accounting.fields.${key}`))
          .join(', '),
      })
    }
    const incomplete = incompleteRows(form)
    return incomplete.length
      ? t('workingCapitalProducts.form.accounting.incompleteRows', {
          tables: incomplete
            .map(key => text(`accounting.tables.${key}`))
            .join(', '),
        })
      : null
  }

  const stepProps = (step: string) => ({
    form,
    update,
    template,
    showErrors: shown.includes(step),
  })
  const steps: MultiStepFormStep[] = [
    {
      id: 'details',
      title: t('workingCapitalProducts.form.steps.details'),
      component: <WcDetailsStep {...stepProps('details')} />,
      validate: () => blocked('details', detailsErrors(form)),
    },
    {
      id: 'currency',
      title: t('workingCapitalProducts.form.steps.currency'),
      component: <WcCurrencyStep {...stepProps('currency')} />,
      validate: () => blocked('currency', currencyErrors(form)),
    },
    {
      id: 'settings',
      title: t('workingCapitalProducts.form.steps.settings'),
      component: <WcSettingsStep {...stepProps('settings')} />,
      validate: () => blocked('settings', settingsErrors(form)),
    },
    {
      id: 'paymentAllocation',
      title: t('workingCapitalProducts.form.steps.paymentAllocation'),
      component: <WcAllocationStep {...stepProps('paymentAllocation')} />,
    },
    {
      id: 'terms',
      title: t('workingCapitalProducts.form.steps.terms'),
      component: <WcTermsStep {...stepProps('terms')} />,
      validate: () => blocked('terms', termsErrors(form)),
    },
    {
      id: 'accounting',
      title: t('workingCapitalProducts.form.steps.accounting'),
      component: <WcAccountingStep {...stepProps('accounting')} />,
      validate: accountingProblem,
    },
    {
      id: 'preview',
      title: t('workingCapitalProducts.form.steps.preview'),
      component: <WcPreviewStep {...stepProps('preview')} />,
    },
  ]

  const handleSubmit = async () => {
    // A step the user skipped back over may have been left invalid
    const problem =
      blocked('details', detailsErrors(form)) ??
      blocked('currency', currencyErrors(form)) ??
      blocked('settings', settingsErrors(form)) ??
      blocked('terms', termsErrors(form)) ??
      accountingProblem()
    if (problem) throw new Error(problem)
    try {
      const payload = buildPayload(form, mode === 'edit' ? 'edit' : 'create')
      if (mode === 'edit' && productId !== undefined) {
        await updateWorkingCapitalProduct(productId, payload)
        navigate(`/products/loan-products/${productId}/general${QUERY}`)
        return
      }
      const created = await createWorkingCapitalProduct(payload)
      navigate(
        created?.resourceId !== undefined
          ? `/products/loan-products/${created.resourceId}/general${QUERY}`
          : `/products/loan-products${QUERY}`
      )
    } catch (error) {
      console.error('Failed to save the working capital product', error)
      // MultiStepForm shows a thrown error
      throw new Error(
        datatableErrorMessage(error) ??
          t('workingCapitalProducts.form.saveFailed')
      )
    }
  }

  const back =
    mode === 'edit' && productId !== undefined
      ? `/products/loan-products/${productId}/general${QUERY}`
      : `/products/loan-products${QUERY}`

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px] text-zinc-800 dark:text-zinc-200">
      <div className="mb-8">
        <AppBreadCrumbs
          items={[
            { label: tc('nav.home'), href: '/home' },
            { label: t('title'), href: '/products' },
            {
              label: t('loanProducts'),
              href: `/products/loan-products${QUERY}`,
            },
            ...(productName
              ? [{ label: productName, href: back, literal: true }]
              : []),
            {
              label: text(`crumb.${mode}`),
              current: true,
            },
          ]}
        />
      </div>
      <div className="bg-white dark:bg-zinc-900 border rounded-md shadow-sm p-6">
        <h1 className="text-2xl font-semibold mb-10">
          {text(`heading.${mode}`)}
        </h1>
        <MultiStepForm
          prefix={t('workingCapitalProducts.form.prefix')}
          steps={steps}
          onSubmit={handleSubmit}
          onCancel={() => navigate(back)}
        />
      </div>
    </div>
  )
}

export default WorkingCapitalProductForm
