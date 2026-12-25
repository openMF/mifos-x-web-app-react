/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { AxiosError } from 'axios'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import MultiStepForm from '@/components/custom/multi-step-form/MultiStepForm'
import type { RouteSuccessState } from '@/components/custom/route-success-message/RouteSuccessMessage'
import { LoansApi, type PostLoansRequest } from '@/fineract-api'
import { useBusinessDateState } from '@/lib/business-date'
import { getConfiguration } from '@/lib/fineract-openapi'
import { getTenantId } from '@/lib/http-client'
import LoanAccountDetailsStep from './loan-account-stepper/LoanAccountDetailsStep'
import LoanAccountTermsStep from './loan-account-stepper/LoanAccountTermsStep'
import LoanAccountChargesStep from './loan-account-stepper/LoanAccountChargesStep'
import LoanAccountPreviewStep from './loan-account-stepper/LoanAccountPreviewStep'
import {
  applyProductTemplate,
  buildLoanAccountRequest,
  chargeNeedsDate,
  createInitialForm,
  isPendingApproval,
  type FieldLabelKey,
  type LoanAccountForm,
  type LoanAccountTemplate,
} from './loan-account-form'

const loansApi = new LoansApi(getConfiguration())

type FineractErrorResponse = {
  defaultUserMessage?: string
  errors?: { defaultUserMessage?: string }[]
}

const isMissing = (value: unknown) =>
  value === undefined || value === null || value === ''

const CreateLoanAccount = () => {
  const navigate = useNavigate()
  const { clientId } = useParams()
  const { t } = useTranslation('clients')
  const { t: tc } = useTranslation('common')
  const [template, setTemplate] = useState<LoanAccountTemplate>()
  const [templateError, setTemplateError] = useState(false)
  const [productTemplate, setProductTemplate] = useState<LoanAccountTemplate>()
  const [loadingProduct, setLoadingProduct] = useState(false)
  const [productError, setProductError] = useState<string | null>(null)
  const [businessDate] = useBusinessDateState()
  const [formData, setFormData] = useState<LoanAccountForm>(() =>
    createInitialForm('')
  )
  // counts the product picks, so only the answer to the latest pick is used,
  // even when the same product is picked twice
  const productRequest = useRef(0)
  // all requests go to the tenant the form was loaded in
  const loadedTenant = useRef(getTenantId())
  // one key for each loan request, so sending the same request again after
  // a lost answer does not create the loan twice (the Angular form does too)
  const idempotencyKeys = useRef(new Map<string, string>())
  // requests whose answer never arrived, so Fineract may hold the loan
  const unansweredRequests = useRef(new Set<string>())
  // false once the officer has left the page
  const onPage = useRef(true)

  const clientPath = `/clients/${clientId}/general`
  const tenantHeader = () => ({
    headers: { 'Fineract-Platform-TenantId': loadedTenant.current },
  })

  useEffect(() => {
    onPage.current = true
    return () => {
      onPage.current = false
    }
  }, [])

  useEffect(() => {
    // the business date can arrive after the officer has typed one of these
    setFormData(form =>
      form.submittedOnDate && form.expectedDisbursementDate
        ? form
        : {
            ...form,
            submittedOnDate: form.submittedOnDate || businessDate,
            expectedDisbursementDate:
              form.expectedDisbursementDate || businessDate,
          }
    )
  }, [businessDate])

  useEffect(() => {
    let stale = false
    loansApi
      .template10(
        Number(clientId),
        undefined,
        undefined,
        'individual',
        true,
        true,
        {
          headers: { 'Fineract-Platform-TenantId': loadedTenant.current },
        }
      )
      .then(response => {
        if (!stale) setTemplate(response.data as unknown as LoanAccountTemplate)
      })
      .catch(err => {
        console.error('Failed to fetch loan account template', err)
        if (!stale) setTemplateError(true)
      })
    return () => {
      stale = true
    }
  }, [clientId])

  const handleProductChange = async (productId: number) => {
    const request = ++productRequest.current
    setFormData(form => ({ ...form, productId }))
    setProductTemplate(undefined)
    setProductError(null)
    setLoadingProduct(true)
    try {
      const response = await loansApi.template10(
        Number(clientId),
        undefined,
        productId,
        'individual',
        true,
        true,
        tenantHeader()
      )
      if (productRequest.current !== request) return
      const data = response.data as unknown as LoanAccountTemplate
      setProductTemplate(data)
      setFormData(form => applyProductTemplate(form, data))
    } catch (err) {
      console.error('Failed to fetch loan product template', err)
      if (productRequest.current === request) {
        setProductError(t('loanApplication.errors.productFailed'))
      }
    } finally {
      if (productRequest.current === request) setLoadingProduct(false)
    }
  }

  const field = (name: FieldLabelKey) => t(`loanApplication.fields.${name}`)
  const required = (name: FieldLabelKey) =>
    t('loanApplication.validation.required', { field: field(name) })

  /** Returns the first required field, keyed by its label, that is empty */
  const firstMissing = (fields: [unknown, FieldLabelKey][]) => {
    const missing = fields.find(([value]) => isMissing(value))
    return missing ? required(missing[1]) : null
  }

  /** Checks a number against the product's limits */
  const outsideLimits = (
    value: number,
    name: FieldLabelKey,
    min?: number,
    max?: number
  ) => {
    if (min !== undefined && value < min) {
      return t('loanApplication.validation.belowMin', {
        field: field(name),
        min,
      })
    }
    if (max !== undefined && value > max) {
      return t('loanApplication.validation.aboveMax', {
        field: field(name),
        max,
      })
    }
    return null
  }

  const validateDetails = () => {
    const missing = firstMissing([
      [formData.productId, 'product'],
      [formData.submittedOnDate, 'submittedOn'],
      [formData.expectedDisbursementDate, 'expectedDisbursement'],
    ])
    if (missing) return missing
    if (productError) return productError
    if (!productTemplate) return t('loanApplication.loadingProduct')
    // Fineract checks the date against the business date, not the computer's,
    // so the check waits until that date has been read
    if (businessDate && formData.submittedOnDate > businessDate) {
      return t('loanApplication.validation.submittedInFuture')
    }
    if (formData.expectedDisbursementDate < formData.submittedOnDate) {
      return t('loanApplication.validation.disbursementBeforeSubmitted')
    }
    return null
  }

  const validateTerms = () => {
    // a product on a floating rate has a differential and no rate of its own
    const rate: [number | undefined, FieldLabelKey] =
      formData.isLoanProductLinkedToFloatingRate
        ? [formData.interestRateDifferential, 'interestRateDifferential']
        : [formData.interestRatePerPeriod, 'interestRate']
    const missing = firstMissing([
      [formData.principal, 'principal'],
      [formData.numberOfRepayments, 'numberOfRepayments'],
      [formData.repaymentEvery, 'repaidEvery'],
      [formData.repaymentFrequencyType, 'frequency'],
      rate,
      [formData.amortizationType, 'amortization'],
      [formData.interestType, 'interestType'],
      [formData.interestCalculationPeriodType, 'interestCalculationPeriod'],
      [formData.transactionProcessingStrategyCode, 'repaymentStrategy'],
    ])
    if (missing) return missing
    // Fineract takes a rate of zero, but not a negative one
    if ((rate[0] ?? 0) < 0) {
      return t('loanApplication.validation.notNegative', {
        field: field(rate[1]),
      })
    }
    const positive: [number | undefined, FieldLabelKey][] = [
      [formData.principal, 'principal'],
      [formData.numberOfRepayments, 'numberOfRepayments'],
      [formData.repaymentEvery, 'repaidEvery'],
    ]
    const notPositive = positive.find(([value]) => (value ?? 0) <= 0)
    if (notPositive) {
      return t('loanApplication.validation.positive', {
        field: field(notPositive[1]),
      })
    }
    // Fineract takes these two as whole numbers only
    const whole: [number | undefined, FieldLabelKey][] = [
      [formData.numberOfRepayments, 'numberOfRepayments'],
      [formData.repaymentEvery, 'repaidEvery'],
    ]
    const notWhole = whole.find(([value]) => !Number.isInteger(value))
    if (notWhole) {
      return t('loanApplication.validation.wholeNumber', {
        field: field(notWhole[1]),
      })
    }
    const product = productTemplate?.product
    return (
      outsideLimits(
        formData.principal ?? 0,
        'principal',
        product?.minPrincipal,
        product?.maxPrincipal
      ) ??
      outsideLimits(
        formData.numberOfRepayments ?? 0,
        'numberOfRepayments',
        product?.minNumberOfRepayments,
        product?.maxNumberOfRepayments
      ) ??
      // a floating product has its own limits for the differential
      (formData.isLoanProductLinkedToFloatingRate
        ? outsideLimits(
            formData.interestRateDifferential ?? 0,
            'interestRateDifferential',
            product?.minDifferentialLendingRate,
            product?.maxDifferentialLendingRate
          )
        : outsideLimits(
            formData.interestRatePerPeriod ?? 0,
            'interestRate',
            product?.minInterestRatePerPeriod,
            product?.maxInterestRatePerPeriod
          ))
    )
  }

  const validateCharges = () => {
    const charge = formData.charges.find(charge => {
      if (isMissing(charge.amount) || (charge.amount ?? 0) <= 0) return true
      if (!chargeNeedsDate(charge)) return false
      // Fineract keeps the charge inside the schedule, so its date cannot
      // come before the expected disbursement date
      return (
        !charge.dueDate || charge.dueDate < formData.expectedDisbursementDate
      )
    })
    if (!charge) return null
    if (isMissing(charge.amount)) {
      return t('loanApplication.validation.chargeAmount', {
        charge: charge.name,
      })
    }
    // Fineract refuses a charge of zero as well as a negative one
    if ((charge.amount ?? 0) <= 0) {
      return t('loanApplication.validation.chargePositive', {
        charge: charge.name,
      })
    }
    if (!charge.dueDate) {
      return t('loanApplication.validation.chargeDate', { charge: charge.name })
    }
    return t('loanApplication.validation.chargeDateBeforeDisbursement', {
      charge: charge.name,
    })
  }

  const handleSubmit = async () => {
    // the stepper checks only the open step, and an earlier step can be
    // changed after it, so every step is checked again before sending
    for (const step of steps) {
      const error = step.validate?.()
      if (error) {
        throw new Error(
          t('loanApplication.validation.stepInvalid', {
            step: step.title,
            error,
          })
        )
      }
    }
    const request = buildLoanAccountRequest(formData, Number(clientId))
    // each request keeps its own key, even if another one is sent in between
    const requestText = JSON.stringify(request)
    let key = idempotencyKeys.current.get(requestText)
    if (!key) {
      // randomUUID only works on https or localhost, so plain http gets a
      // simple key instead, like the Angular loan form
      key =
        globalThis.crypto?.randomUUID?.() ??
        `loan-${Date.now()}-${Math.random().toString(36).slice(2)}`
      idempotencyKeys.current.set(requestText, key)
    }
    try {
      const response =
        await loansApi.calculateLoanScheduleOrSubmitLoanApplication(
          request as unknown as PostLoansRequest,
          undefined,
          {
            headers: {
              'Fineract-Platform-TenantId': loadedTenant.current,
              'Idempotency-Key': key,
            },
          }
        )
      idempotencyKeys.current.delete(requestText)
      unansweredRequests.current.delete(requestText)
      // with maker checker on the loan is only queued, not created yet
      const state: RouteSuccessState = {
        successMessage: isPendingApproval(response.data)
          ? t('success.loanAccountSentForApproval')
          : t('success.loanAccountCreated'),
      }
      // do not take the officer away if they already went to another page
      if (onPage.current) navigate(clientPath, { state })
    } catch (error) {
      // a 4xx answer (but not 409) means Fineract refused it and created
      // nothing, so the next try is a new request. Once an answer has been
      // lost, Fineract may already hold the loan, so the key is kept from
      // then on whatever a later try says
      const response = (error as AxiosError<FineractErrorResponse>).response
      const status = response?.status
      const refused =
        status !== undefined && status >= 400 && status < 500 && status !== 409
      if (!refused) {
        unansweredRequests.current.add(requestText)
      } else if (!unansweredRequests.current.has(requestText)) {
        idempotencyKeys.current.delete(requestText)
      }
      const messages = (response?.data?.errors ?? [])
        .map(err => err.defaultUserMessage)
        .filter(Boolean)
      // thrown back to the stepper, which shows it above the buttons
      throw new Error(
        messages.length > 0
          ? messages.join(' ')
          : response?.data?.defaultUserMessage ||
              t('loanApplication.errors.createFailed')
      )
    }
  }

  const stepProps = { formData, onChange: setFormData, productTemplate }
  const steps = template
    ? [
        {
          title: t('loanApplication.steps.details'),
          component: (
            <LoanAccountDetailsStep
              {...stepProps}
              template={template}
              onProductChange={handleProductChange}
              loadingProduct={loadingProduct}
            />
          ),
          validate: validateDetails,
        },
        {
          title: t('loanApplication.steps.terms'),
          component: <LoanAccountTermsStep {...stepProps} />,
          validate: validateTerms,
        },
        {
          title: t('loanApplication.steps.charges'),
          component: <LoanAccountChargesStep {...stepProps} />,
          validate: validateCharges,
        },
        {
          title: t('loanApplication.steps.preview'),
          component: (
            <LoanAccountPreviewStep {...stepProps} template={template} />
          ),
        },
      ]
    : []

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px] text-zinc-800 dark:text-zinc-200">
      <div className="mb-8">
        <AppBreadCrumbs
          items={[
            { label: tc('nav.home'), href: '/home' },
            { label: t('title'), href: '/clients' },
            { label: template?.clientName || t('client'), href: clientPath },
            { label: t('loanApplication.title'), current: true },
          ]}
        />
      </div>

      <div className="bg-white dark:bg-zinc-900 border rounded-md shadow-sm p-6">
        <h1 className="text-2xl font-semibold mb-10">
          {t('loanApplication.title')}
        </h1>
        {templateError ? (
          <p role="alert" className="text-sm text-red-600">
            {t('loanApplication.errors.templateFailed')}
          </p>
        ) : !template ? (
          <p className="text-sm text-muted-foreground">
            {tc('actions.loading')}
          </p>
        ) : (
          <MultiStepForm
            prefix={t('loanApplication.stepPrefix')}
            steps={steps}
            onSubmit={handleSubmit}
            onCancel={() => navigate(clientPath)}
            submitLabel={tc('actions.submit')}
          />
        )}
      </div>
    </div>
  )
}

export default CreateLoanAccount
