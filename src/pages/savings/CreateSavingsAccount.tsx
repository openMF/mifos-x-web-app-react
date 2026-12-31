/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import MultiStepForm from '@/components/custom/multi-step-form/MultiStepForm'
import {
  SavingsAccountApi,
  type PostSavingsAccountsRequest,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { todayInputValue } from '@/lib/date-utils'
import { getFineractErrorMessage } from '@/lib/password-renewal'
import SavingsAccountDetailsStep from './savings-account-stepper/SavingsAccountDetailsStep'
import SavingsAccountTermsStep from './savings-account-stepper/SavingsAccountTermsStep'
import SavingsAccountChargesStep from './savings-account-stepper/SavingsAccountChargesStep'
import SavingsAccountPreviewStep from './savings-account-stepper/SavingsAccountPreviewStep'
import {
  applyProductTemplate,
  buildSavingsAccountRequest,
  chargesError,
  createInitialForm,
  termsError,
  type SavingsAccountForm,
  type SavingsAccountTemplate,
} from './savings-account-form'

const savingsAccountApi = new SavingsAccountApi(getConfiguration())

const SavingsAccountApplication = () => {
  const navigate = useNavigate()
  const { id } = useParams()
  const { t } = useTranslation('savings')
  const { t: tc } = useTranslation('common')
  const [template, setTemplate] = useState<SavingsAccountTemplate>()
  const [templateError, setTemplateError] = useState(false)
  const [productTemplate, setProductTemplate] =
    useState<SavingsAccountTemplate>()
  const [loadingProduct, setLoadingProduct] = useState(false)
  const [productError, setProductError] = useState(false)
  const [formData, setFormData] = useState<SavingsAccountForm>(() =>
    createInitialForm(todayInputValue())
  )
  // Counts the product requests, so a slow earlier response does not
  // overwrite what came after it
  const latestRequest = useRef(0)

  const location = useLocation()
  const isGroup = location.pathname.includes(`/groups/${id}/savings-accounts/`)
  const ownerPath = isGroup ? `/groups/${id}/general` : `/clients/${id}/general`

  useEffect(() => {
    let stale = false
    const fetchTemplate = async () => {
      try {
        const response = await savingsAccountApi.template14(
          isGroup ? undefined : Number(id),
          isGroup ? Number(id) : undefined
        )
        if (!stale) {
          setTemplate(response.data as unknown as SavingsAccountTemplate)
        }
      } catch (err) {
        console.error('Failed to fetch the savings account template', err)
        if (!stale) setTemplateError(true)
      }
    }
    fetchTemplate()
    return () => {
      stale = true
    }
  }, [id, isGroup])

  const handleProductChange = async (productId: number) => {
    const request = ++latestRequest.current
    setFormData(form => ({ ...form, productId }))
    setProductTemplate(undefined)
    setProductError(false)
    setLoadingProduct(true)
    try {
      const response = await savingsAccountApi.template14(
        isGroup ? undefined : Number(id),
        isGroup ? Number(id) : undefined,
        productId
      )
      if (latestRequest.current !== request) return
      const data = response.data as unknown as SavingsAccountTemplate
      setProductTemplate(data)
      setFormData(form => applyProductTemplate(form, data))
    } catch (err) {
      console.error('Failed to fetch the savings product template', err)
      if (latestRequest.current === request) setProductError(true)
    } finally {
      if (latestRequest.current === request) setLoadingProduct(false)
    }
  }

  const validateDetails = () => {
    const missing = !formData.productId
      ? 'product'
      : !formData.submittedOnDate
        ? 'submittedOn'
        : null
    return missing
      ? t('application.validation.required', {
          field: t(`application.fields.${missing}`),
        })
      : null
  }

  const validateTerms = () => {
    // Without the product's template the account would be saved without its
    // charges
    if (productError) return t('application.errors.productFailed')
    if (!productTemplate) return t('application.loadingProduct')
    const error = termsError(formData)
    return error
      ? t(`application.validation.${error.rule}`, {
          field: t(`application.fields.${error.field}`),
        })
      : null
  }

  const validateCharges = () => {
    const error = chargesError(formData)
    return error
      ? t(`application.validation.${error.rule}`, { charge: error.charge })
      : null
  }

  const handleSubmit = async () => {
    try {
      // The spec leaves out most of the fields this request takes, so it is
      // built to match the live API instead
      await savingsAccountApi.submitApplication2(
        buildSavingsAccountRequest(
          formData,
          isGroup ? { groupId: Number(id) } : { clientId: Number(id) },
          productTemplate ?? {}
        ) as PostSavingsAccountsRequest
      )
      navigate(ownerPath)
    } catch (error) {
      // Thrown back to the step form, which shows it above the buttons
      throw new Error(
        getFineractErrorMessage(error, t('application.errors.createFailed'))
      )
    }
  }

  const stepProps = { formData, onChange: setFormData, productTemplate }
  const steps = template
    ? [
        {
          title: t('application.steps.details'),
          component: (
            <SavingsAccountDetailsStep
              {...stepProps}
              template={template}
              onProductChange={handleProductChange}
              loadingProduct={loadingProduct}
              productError={productError}
            />
          ),
          validate: validateDetails,
        },
        {
          title: t('application.steps.terms'),
          component: <SavingsAccountTermsStep {...stepProps} />,
          validate: validateTerms,
        },
        {
          title: t('application.steps.charges'),
          component: <SavingsAccountChargesStep {...stepProps} />,
          validate: validateCharges,
        },
        {
          title: t('application.steps.preview'),
          component: (
            <SavingsAccountPreviewStep
              formData={formData}
              template={template}
              productTemplate={productTemplate}
            />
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
            {
              label: isGroup ? tc('nav.groups') : tc('nav.clients'),
              href: isGroup ? '/groups' : '/clients',
            },
            {
              label:
                (isGroup ? template?.groupName : template?.clientName) || '—',
              href: ownerPath,
            },
            { label: t('application.title'), current: true },
          ]}
        />
      </div>

      <div className="bg-white dark:bg-zinc-900 border rounded-md shadow-sm p-6">
        <h1 className="text-2xl font-semibold mb-10">
          {t('application.title')}
        </h1>
        {templateError ? (
          <p role="alert" className="text-sm text-red-600">
            {t('application.errors.templateFailed')}
          </p>
        ) : !template ? (
          <p className="text-sm text-muted-foreground">
            {tc('actions.loading')}
          </p>
        ) : (
          <MultiStepForm
            prefix={t('application.stepPrefix')}
            steps={steps}
            onSubmit={handleSubmit}
            onCancel={() => navigate(ownerPath)}
          />
        )}
      </div>
    </div>
  )
}

/** Starts a new form for each client or group, so no draft moves between them */
const CreateSavingsAccount = () => (
  <SavingsAccountApplication key={useLocation().pathname} />
)

export default CreateSavingsAccount
