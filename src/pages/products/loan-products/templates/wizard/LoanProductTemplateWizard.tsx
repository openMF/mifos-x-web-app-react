/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  useCallback,
  useEffect,
  useReducer,
  useState,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom'
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { Button } from '@/components/ui/button'
import { datatableErrorMessage } from '@/lib/datatables-api'
import { LoanProductsApi, type PostLoanProductsRequest } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import LoanProductAccountingStep from '../../create-loan-products/create-loan-products-stepper/LoanProductAccountingStep'
import LoanProductChargesStep from '../../create-loan-products/create-loan-products-stepper/LoanProductChargesStep'
import { ACCOUNTING_RULE } from '../../loanProductAccounting'
import BorrowerCycleStep from '../../shared-steps/borrower-cycle/BorrowerCycleStep'
import {
  cycleReducer,
  NO_CYCLES,
} from '../../shared-steps/borrower-cycle/cycleModel'
import PaymentAllocationStep from '../../shared-steps/payment-allocation/PaymentAllocationStep'
import { allocationReducer } from '../../shared-steps/payment-allocation/allocationModel'
import { toCreateRequest } from '../config/createRequest'
import { buildPayload } from '../config/payload'
import { cardTextKey } from '../config/productCards'
import {
  initialStateFor,
  profileForRoute,
  type TemplateProfile,
} from '../config/profiles'
import { processingTypeCode } from '../config/scheduleType'
import { TEMPLATE_STEPS, type StepId, type TemplateStep } from '../config/steps'
import FieldsStep from './FieldsStep'
import ReviewStep from './ReviewStep'
import {
  showsStepErrors,
  shownStep,
  stepIsValid,
  stepStatus,
  submitBlockers,
  visibleSteps,
  type WizardValues,
} from './selectors'
import SubmitBlockedSummary from './SubmitBlockedSummary'
import WizardStepper, { type WizardStepView } from './WizardStepper'
import {
  initialWizardState,
  wizardReducer,
  type WizardTemplate,
} from './wizardReducer'
import { stepTitleKey } from './wizardText'

const LANDING_PATH = '/products/loan-products/create'

const loanProductApi = new LoanProductsApi(getConfiguration())

/**
 * The guided wizard of a loan product template, at
 * `/products/loan-products/create/:template`. A path no template has goes
 * back to the template cards.
 */
const LoanProductTemplateWizard = () => {
  const { template } = useParams()
  const profile = profileForRoute(template)
  return profile ? (
    <TemplateWizard key={profile} profile={profile} />
  ) : (
    <Navigate to={LANDING_PATH} replace />
  )
}

const TemplateWizard = ({ profile }: { profile: TemplateProfile }) => {
  const { t } = useTranslation('products')
  const { t: tc } = useTranslation('common')
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const [state, dispatch] = useReducer(
    wizardReducer,
    {
      profile,
      step: shownStep(
        searchParams.get('step'),
        TEMPLATE_STEPS,
        visibleSteps(TEMPLATE_STEPS, initialStateFor(profile))
      ),
    },
    initialWizardState
  )
  const [allocations, dispatchAllocation] = useReducer(allocationReducer, [])
  const [cycles, dispatchCycles] = useReducer(cycleReducer, NO_CYCLES)
  // What the Classic Charges and Accounting steps set, kept as they keep it
  const [shared, setShared] = useState<PostLoanProductsRequest>({
    accountingRule: ACCOUNTING_RULE.none,
    charges: [],
  })
  const [template, setTemplate] = useState<WizardTemplate>()
  const [loadFailed, setLoadFailed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  // A refusal takes focus when it appears: the form was inert while Create
  // was pending, so focus has nowhere else to be
  const focusWhenShown = useCallback(
    (node: HTMLDivElement | null) => node?.focus(),
    []
  )
  // Fineract's refusal, with the values it refused
  const [refusal, setRefusal] = useState<{
    message: string
    values: WizardValues
  } | null>(null)

  // Each attempt loads the template once; Try again starts the next one
  const [loadAttempt, setLoadAttempt] = useState(0)

  useEffect(() => {
    // A load the page stopped waiting for (StrictMode's first mount, or one
    // a retry replaced) must not overwrite what was typed since
    let current = true
    loanProductApi.retrieveTemplate11().then(
      ({ data }) => {
        if (!current) return
        setTemplate(data)
        dispatch({ type: 'templateLoaded', template: data })
        dispatchAllocation({ type: 'reset', template: data })
      },
      () => {
        if (current) setLoadFailed(true)
      }
    )
    return () => {
      current = false
    }
  }, [loadAttempt])

  const retryLoad = () => {
    setLoadFailed(false)
    setLoadAttempt(attempt => attempt + 1)
  }

  const templateName = t(cardTextKey(profile, 'name'))
  const title = t('loanProductTemplates.wizard.title', {
    template: templateName,
  })

  // The open step lives in the reducer; the URL only remembers it, without a
  // history entry per step
  const openStep = useCallback(
    (id: StepId) => {
      dispatch({ type: 'openStep', step: id })
      const params = new URLSearchParams(searchParams)
      params.set('step', id)
      setSearchParams(params, { replace: true })
    },
    [searchParams, setSearchParams]
  )

  // Payment Allocation shows only with the advanced strategy, and the loan
  // cycle step only while the terms vary by loan cycle
  const steps = visibleSteps(TEMPLATE_STEPS, state.form)
  // A step that stopped showing gives way to the nearest one before it
  const currentStep = shownStep(state.currentStep, TEMPLATE_STEPS, steps)
  useEffect(() => {
    if (currentStep !== state.currentStep) openStep(currentStep)
  }, [currentStep, state.currentStep, openStep])

  const values: WizardValues = {
    profile,
    form: state.form,
    allocations,
    cycles,
    shared,
  }
  // Shown until the user changes what was refused. Every edit gives the form,
  // the allocations, the loan cycles or the shared steps' values a new object;
  // opening another step does not, so the message survives a look around.
  const submitError =
    refusal &&
    refusal.values.form === state.form &&
    refusal.values.allocations === allocations &&
    refusal.values.cycles === cycles &&
    refusal.values.shared === shared
      ? refusal.message
      : null
  const blockers = submitBlockers(steps, values)
  const stepTitle = (id: StepId) => t(stepTitleKey(id))

  const create = async () => {
    dispatch({ type: 'attemptSubmit' })
    setRefusal(null)
    if (blockers.length || !template) return
    const { charges = [], ...accounting } = shared
    const chargeIds = charges.flatMap(charge =>
      charge.id === undefined ? [] : [charge.id]
    )
    setSubmitting(true)
    try {
      await loanProductApi.createLoanProduct(
        toCreateRequest(
          buildPayload(state.form, profile, template, chargeIds),
          { allocations, cycles, accounting }
        )
      )
      navigate('/products/loan-products')
    } catch (error) {
      setRefusal({
        message:
          datatableErrorMessage(error) ??
          t('loanProductTemplates.wizard.saveFailed'),
        values,
      })
      setSubmitting(false)
    }
  }

  const header = (
    <>
      <AppBreadCrumbs
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/products' },
          { label: t('loanProducts'), href: '/products/loan-products' },
          { label: tc('actions.create'), href: LANDING_PATH },
          { label: templateName, current: true },
        ]}
      />
      <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <Link
          to={`${LANDING_PATH}/classic`}
          className="text-sm font-medium text-[#2081C3] underline-offset-4 hover:underline"
        >
          {t('loanProductTemplates.classicLink')}
        </Link>
      </div>
    </>
  )

  const page = (body: ReactNode) => (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px] text-zinc-800 dark:text-zinc-200">
      {header}
      {body}
    </div>
  )

  if (!template) {
    return page(
      loadFailed ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          {t('loanProductTemplates.wizard.loadFailed')}
          <Button variant="outline" size="sm" onClick={retryLoad}>
            {t('loanProductTemplates.wizard.retry')}
          </Button>
        </div>
      ) : (
        <p role="status" className="flex items-center gap-2 py-10">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          {t('loanProductTemplates.wizard.loading')}
        </p>
      )
    )
  }

  const content = (step: TemplateStep) => {
    switch (step.kind) {
      case 'fields':
        return (
          <FieldsStep
            profile={profile}
            step={step}
            form={state.form}
            dispatch={dispatch}
            template={template}
            showErrors={showsStepErrors(step.id, state)}
          />
        )
      case 'borrowerCycle':
        return (
          <BorrowerCycleStep
            cycles={cycles}
            dispatch={dispatchCycles}
            showErrors={showsStepErrors(step.id, state)}
          />
        )
      case 'paymentAllocation':
        return (
          <PaymentAllocationStep
            template={template}
            allocations={allocations}
            dispatch={dispatchAllocation}
            processingType={processingTypeCode(state.form)}
          />
        )
      case 'charges':
        return (
          <LoanProductChargesStep
            formData={shared}
            onChange={setShared}
            template={template}
          />
        )
      case 'accounting':
        return (
          <LoanProductAccountingStep
            formData={shared}
            onChange={setShared}
            template={template}
          />
        )
      case 'review':
        return (
          <div className="space-y-4">
            <ReviewStep
              steps={steps}
              values={values}
              template={template}
              onEdit={openStep}
            />
            {state.submitAttempted && blockers.length > 0 && (
              <SubmitBlockedSummary
                steps={blockers.map(id => ({ id, title: stepTitle(id) }))}
                onGoTo={openStep}
              />
            )}
            {submitError && (
              <div
                ref={focusWhenShown}
                tabIndex={-1}
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-600 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
              >
                {submitError}
              </div>
            )}
          </div>
        )
    }
  }

  const stepViews: WizardStepView[] = steps.map(step => ({
    id: step.id,
    title: stepTitle(step.id),
    status: stepStatus(
      step.id,
      { ...state, currentStep },
      stepIsValid(step, values)
    ),
    content: content(step),
  }))

  const footer = (index: number) => {
    const last = index === steps.length - 1
    return (
      <div className="mt-8 flex items-center justify-center gap-3">
        {index === 0 ? (
          <Button
            type="button"
            variant="outline"
            className="min-w-[100px]"
            onClick={() => navigate(LANDING_PATH)}
          >
            {tc('actions.cancel')}
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            className="min-w-[100px] border-[#2081C3] text-[#2081C3]"
            onClick={() => openStep(steps[index - 1].id)}
          >
            <ArrowLeft className="mr-1 h-4 w-4" aria-hidden="true" />
            {tc('actions.previous')}
          </Button>
        )}
        {last ? (
          <Button
            type="button"
            className="min-w-[100px] bg-[#2081C3] text-white hover:bg-[#2081C3]/90"
            onClick={create}
            disabled={submitting}
          >
            {submitting && (
              <Loader2
                className="mr-2 h-4 w-4 animate-spin"
                aria-hidden="true"
              />
            )}
            {t('loanProductTemplates.wizard.create')}
          </Button>
        ) : (
          <Button
            type="button"
            className="min-w-[100px] bg-[#2081C3] text-white hover:bg-[#2081C3]/90"
            onClick={() => openStep(steps[index + 1].id)}
          >
            {tc('actions.next')}
            <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>
    )
  }

  return page(
    <div
      className="bg-white dark:bg-zinc-900 border rounded-md shadow-sm p-6"
      // Nothing changes under a pending Create: the request carries the
      // values of the moment it was sent, and so does its refusal
      inert={submitting}
      aria-busy={submitting}
    >
      <WizardStepper
        steps={stepViews}
        currentStepId={currentStep}
        onSelect={openStep}
        footer={footer}
      />
    </div>
  )
}

export default LoanProductTemplateWizard
