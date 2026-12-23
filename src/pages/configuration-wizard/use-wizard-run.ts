/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

import { usePermissions } from '@/hooks/use-permissions'

import {
  hasPendingCurrencyWrite,
  subscribeCurrencyWrites,
  trackCurrencyWrite,
} from './currency-write-lock'
import {
  findWizardStepBySegment,
  ORGANIZATION_WIZARD_STEPS,
  type OrganizationWizardStep,
} from './organization-steps'
import type {
  OfficeLoaderStatus,
  WizardConfirmedCurrenciesUpdate,
  WizardCurrenciesCallbacks,
  WizardFormCallbacks,
  WizardMutationAttempt,
  WizardMutationResult,
  WizardStepId,
} from './types'
import {
  captureWizardSession,
  getWizardConfiguration,
  hasWizardSessionChanged,
  isRelevantSessionStorageEvent,
  type WizardSessionSnapshot,
} from './wizard-session'
import {
  clearNoUsableOffices,
  createInitialWizardState,
  getFirstUnresolvedIndex,
  isAllStepsResolved,
  isStepEligibleToOpen,
  recordAcceptedMutation,
  recordKeepExisting,
  recordNoUsableOffices,
} from './wizard-state'

export interface PostSaveState {
  stepId: WizardStepId
  pendingApproval: boolean
  commandId?: number
}

interface CurrencyErrorState {
  message: 'currenciesSaveError' | null
  needsAck: boolean
  needsReload: boolean
}

const STEP_ERROR_KEYS = {
  offices: 'configurationWizard.forms.officeCreateError',
  holidays: 'configurationWizard.forms.holidayCreateError',
  employees: 'configurationWizard.forms.employeeCreateError',
  'working-days': 'configurationWizard.forms.workingDaysSaveError',
} as const

const createInitialInFlight = (): Record<WizardStepId, boolean> => ({
  offices: false,
  currencies: false,
  holidays: false,
  employees: false,
  'working-days': false,
})

/**
 * Owns configuration wizard run state, route guards, session invalidation,
 * cross-visit write coordination, and committed-route heading focus.
 */
export const useWizardRun = () => {
  const { t } = useTranslation(['organization', 'common'])
  const { can } = usePermissions()
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  // Component-memory run state: ends on refresh, exit, sign-out, or tenant/server switch.
  const [wizardState, setWizardState] = useState(createInitialWizardState)
  const [runStarted, setRunStarted] = useState(
    () => location.pathname.toLowerCase() === '/configuration-wizard'
  )
  const [sessionResetNotice, setSessionResetNotice] = useState(false)
  const [postSave, setPostSave] = useState<PostSaveState | null>(null)
  const [visitKey, setVisitKey] = useState(0)
  const [officeLoadStatus, setOfficeLoadStatus] =
    useState<OfficeLoaderStatus>('loading')
  const [inFlightSteps, setInFlightSteps] = useState<
    Record<WizardStepId, boolean>
  >(createInitialInFlight)
  const [confirmedCurrencyUpdate, setConfirmedCurrencyUpdate] = useState<
    WizardConfirmedCurrenciesUpdate | undefined
  >(undefined)
  const [currencyErrorState, setCurrencyErrorState] =
    useState<CurrencyErrorState>({
      message: null,
      needsAck: false,
      needsReload: false,
    })
  const [stepErrors, setStepErrors] = useState<
    Partial<Record<WizardStepId, string>>
  >({})
  const [externalCurrencyInFlight, setExternalCurrencyInFlight] = useState(() =>
    hasPendingCurrencyWrite(captureWizardSession().target)
  )
  const [sessionVersion, setSessionVersion] = useState(0)
  const [focusTrigger, setFocusTrigger] = useState(0)

  const officeRetryRef = useRef<(() => void) | undefined>(undefined)
  const sessionSnapshotRef = useRef<WizardSessionSnapshot>(
    captureWizardSession()
  )
  const runIdRef = useRef(0)
  const currencyConfirmSeqRef = useRef(0)
  const isUnmountedRef = useRef(false)
  const inFlightRef = useRef<Record<WizardStepId, boolean>>(
    createInitialInFlight()
  )
  const visitTokenRef = useRef(0)
  const headingRef = useRef<HTMLHeadingElement>(null)

  const pathnameLower = location.pathname.toLowerCase()
  const segment = pathnameLower.startsWith('/configuration-wizard/')
    ? pathnameLower.slice('/configuration-wizard/'.length).split('/')[0]
    : undefined
  const activeStep = findWizardStepBySegment(segment)
  const isSummaryRoute = segment === 'summary'
  const isOverviewRoute = !segment
  const isSavedView = searchParams.get('saved') === '1'

  const activeStepIdRef = useRef<WizardStepId | undefined>(activeStep?.id)
  activeStepIdRef.current = activeStep?.id

  const activeStepIndex = activeStep
    ? ORGANIZATION_WIZARD_STEPS.findIndex(step => step.id === activeStep.id)
    : -1
  const currencyWriteInFlight =
    inFlightSteps.currencies || externalCurrencyInFlight
  const anyWriteInFlight =
    Object.values(inFlightSteps).some(Boolean) || externalCurrencyInFlight
  const currencyNeedsErrorAck = currencyErrorState.needsAck
  const currencyNeedsReload = currencyErrorState.needsReload
  const currencyBlocksForward =
    currencyNeedsErrorAck || currencyNeedsReload || currencyWriteInFlight
  const progressOptions = currencyBlocksForward
    ? { blockForwardFromStepId: 'currencies' as const }
    : undefined
  const firstUnresolvedIndex = getFirstUnresolvedIndex(
    wizardState,
    can,
    progressOptions
  )
  const allResolved = isAllStepsResolved(wizardState, can, progressOptions)

  const redirectToOverview = !activeStep
    ? isSummaryRoute
      ? !runStarted || !allResolved || anyWriteInFlight
      : !isOverviewRoute
    : !runStarted ||
      !isStepEligibleToOpen(
        activeStepIndex,
        wizardState,
        can,
        progressOptions
      ) ||
      (isSavedView && postSave?.stepId !== activeStep.id)

  const committedViewKey =
    !redirectToOverview && activeStep
      ? `step:${activeStep.id}:${
          isSavedView && postSave?.stepId === activeStep.id
            ? 'saved'
            : `form:${visitKey}`
        }`
      : !redirectToOverview && isSummaryRoute && allResolved
        ? 'summary'
        : 'overview'

  const prevCommittedViewRef = useRef(committedViewKey)
  const handledFocusTriggerRef = useRef(0)

  const invalidateRun = useCallback(
    (showNotice: boolean) => {
      if (isUnmountedRef.current) return
      runIdRef.current += 1
      visitTokenRef.current += 1
      currencyConfirmSeqRef.current += 1
      inFlightRef.current = createInitialInFlight()
      sessionSnapshotRef.current = captureWizardSession()
      setWizardState(createInitialWizardState())
      setInFlightSteps(createInitialInFlight())
      setExternalCurrencyInFlight(
        hasPendingCurrencyWrite(sessionSnapshotRef.current.target)
      )
      setConfirmedCurrencyUpdate(undefined)
      setCurrencyErrorState({
        message: null,
        needsAck: false,
        needsReload: false,
      })
      setStepErrors({})
      setPostSave(null)
      setOfficeLoadStatus('loading')
      officeRetryRef.current = undefined
      setSessionResetNotice(showNotice)
      setSessionVersion(v => v + 1)
      setRunStarted(true)
      setFocusTrigger(n => n + 1)
      navigate('/configuration-wizard', { replace: true })
    },
    [navigate]
  )

  const ensureSessionIntact = useCallback(() => {
    if (isUnmountedRef.current) return false
    if (hasWizardSessionChanged(sessionSnapshotRef.current)) {
      invalidateRun(true)
      return false
    }
    return true
  }, [invalidateRun])

  useEffect(() => {
    isUnmountedRef.current = false
    return () => {
      isUnmountedRef.current = true
      runIdRef.current += 1
      visitTokenRef.current += 1
      inFlightRef.current = createInitialInFlight()
    }
  }, [])

  useEffect(() => {
    if (isOverviewRoute) {
      if (!runStarted) {
        setRunStarted(true)
      }
      visitTokenRef.current += 1
      setPostSave(null)
      setOfficeLoadStatus('loading')
      officeRetryRef.current = undefined
    }
  }, [isOverviewRoute, runStarted])

  useEffect(() => {
    const syncExternalLock = () => {
      if (isUnmountedRef.current) return
      const pending = hasPendingCurrencyWrite(sessionSnapshotRef.current.target)
      setExternalCurrencyInFlight(pending)
    }
    syncExternalLock()
    const unsubscribe = subscribeCurrencyWrites(
      sessionSnapshotRef.current.target,
      syncExternalLock
    )
    return unsubscribe
  }, [sessionVersion])

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (!isRelevantSessionStorageEvent(event)) return
      if (hasWizardSessionChanged(sessionSnapshotRef.current)) {
        invalidateRun(true)
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [invalidateRun])

  // Tie focus to committed route/view changes so React transitions never lose heading focus.
  useEffect(() => {
    if (redirectToOverview) return
    const viewChanged = prevCommittedViewRef.current !== committedViewKey
    const explicitTrigger = focusTrigger !== handledFocusTriggerRef.current
    if (!viewChanged && !explicitTrigger) {
      return
    }
    prevCommittedViewRef.current = committedViewKey
    handledFocusTriggerRef.current = focusTrigger
    headingRef.current?.focus()
  }, [committedViewKey, focusTrigger, redirectToOverview])

  const openStep = (
    step: OrganizationWizardStep,
    options?: { replace?: boolean }
  ) => {
    if (!ensureSessionIntact()) return
    const stepIndex = ORGANIZATION_WIZARD_STEPS.findIndex(
      item => item.id === step.id
    )
    if (!isStepEligibleToOpen(stepIndex, wizardState, can, progressOptions)) {
      return
    }
    visitTokenRef.current += 1
    setSessionResetNotice(false)
    setOfficeLoadStatus(step.requiresOffices ? 'loading' : 'ready')
    officeRetryRef.current = undefined
    setVisitKey(prev => prev + 1)
    navigate(step.path, { replace: options?.replace })
  }

  const returnToOverview = (options?: { replace?: boolean }) => {
    visitTokenRef.current += 1
    setPostSave(null)
    setOfficeLoadStatus('loading')
    officeRetryRef.current = undefined
    navigate('/configuration-wizard', { replace: options?.replace })
  }

  const goToSummary = () => {
    if (!ensureSessionIntact() || !allResolved || anyWriteInFlight) return
    navigate('/configuration-wizard/summary')
  }

  const handleKeepExisting = (
    step: OrganizationWizardStep,
    options?: { replace?: boolean }
  ) => {
    if (!ensureSessionIntact()) return
    const stepIndex = ORGANIZATION_WIZARD_STEPS.findIndex(
      item => item.id === step.id
    )
    if (!isStepEligibleToOpen(stepIndex, wizardState, can, progressOptions)) {
      return
    }
    if (step.id === 'currencies' && currencyBlocksForward) {
      return
    }
    setSessionResetNotice(false)
    setStepErrors(prev => {
      if (!(step.id in prev)) return prev
      const next = { ...prev }
      delete next[step.id]
      return next
    })
    setWizardState(prev => recordKeepExisting(prev, step.id))
    if (!isOverviewRoute) {
      returnToOverview({ replace: options?.replace ?? true })
    }
  }

  const handleRecheckOffices = (step: OrganizationWizardStep) => {
    if (!ensureSessionIntact()) return
    const nextState = clearNoUsableOffices(wizardState, step.id)
    const idx = ORGANIZATION_WIZARD_STEPS.findIndex(item => item.id === step.id)
    if (!isStepEligibleToOpen(idx, nextState, can, progressOptions)) {
      return
    }
    setWizardState(nextState)
    visitTokenRef.current += 1
    setSessionResetNotice(false)
    setPostSave(null)
    setOfficeLoadStatus('loading')
    officeRetryRef.current = undefined
    setVisitKey(prev => prev + 1)
    navigate(step.path)
  }

  const applyStepOutcome = (
    step: OrganizationWizardStep,
    visitToken: number,
    expectedRunId: number,
    result: WizardMutationResult
  ) => {
    if (isUnmountedRef.current || expectedRunId !== runIdRef.current) {
      return
    }
    setWizardState(prev => recordAcceptedMutation(prev, step.id, result))
    if (
      step.id === 'currencies' &&
      !result.pendingApproval &&
      result.confirmedCodes
    ) {
      const nextSeq = currencyConfirmSeqRef.current + 1
      currencyConfirmSeqRef.current = nextSeq
      setConfirmedCurrencyUpdate({
        codes: result.confirmedCodes,
        seq: nextSeq,
      })
    }

    // Only transition the visible route when the user is still on this step visit.
    if (
      activeStepIdRef.current !== step.id ||
      visitToken !== visitTokenRef.current
    ) {
      return
    }

    if (step.supportsCreateAnother) {
      setPostSave({
        stepId: step.id,
        pendingApproval: result.pendingApproval,
        commandId: result.commandId,
      })
      navigate(`${step.path}?saved=1`, { replace: true })
      return
    }

    if (step.id === 'working-days') {
      returnToOverview({ replace: true })
    }
  }

  const handleStepSuccess = (
    step: OrganizationWizardStep,
    visitToken: number,
    expectedRunId: number,
    result: WizardMutationResult
  ) => {
    if (isUnmountedRef.current || expectedRunId !== runIdRef.current) return
    if (!ensureSessionIntact()) return
    applyStepOutcome(step, visitToken, expectedRunId, result)
  }

  const executeStepMutation = async <T>(
    step: OrganizationWizardStep,
    visitToken: number,
    request: () => Promise<T>,
    toResult: (data: T) => WizardMutationResult
  ): Promise<WizardMutationAttempt<T>> => {
    if (
      isUnmountedRef.current ||
      inFlightRef.current[step.id] ||
      (step.id === 'currencies' &&
        hasPendingCurrencyWrite(sessionSnapshotRef.current.target))
    ) {
      return { aborted: true }
    }
    if (!ensureSessionIntact()) {
      return { aborted: true }
    }

    const startRunId = runIdRef.current
    const startTarget = sessionSnapshotRef.current.target
    inFlightRef.current = { ...inFlightRef.current, [step.id]: true }
    setInFlightSteps(prev => ({ ...prev, [step.id]: true }))
    setStepErrors(prev => {
      if (!(step.id in prev)) return prev
      const next = { ...prev }
      delete next[step.id]
      return next
    })
    if (step.id === 'currencies') {
      setCurrencyErrorState({
        message: null,
        needsAck: false,
        needsReload: false,
      })
    }

    let requestPromise: Promise<T>
    try {
      requestPromise = request()
    } catch (error) {
      inFlightRef.current = { ...inFlightRef.current, [step.id]: false }
      setInFlightSteps(prev => ({ ...prev, [step.id]: false }))
      if (hasWizardSessionChanged(sessionSnapshotRef.current)) {
        invalidateRun(true)
        return { aborted: true }
      }
      if (step.id === 'currencies') {
        setCurrencyErrorState({
          message: 'currenciesSaveError',
          needsAck: true,
          needsReload: true,
        })
      }
      throw error
    }

    const releaseCurrencyLock =
      step.id === 'currencies'
        ? trackCurrencyWrite(startTarget, requestPromise)
        : undefined

    try {
      const data = await requestPromise
      releaseCurrencyLock?.()
      if (isUnmountedRef.current || startRunId !== runIdRef.current) {
        return { aborted: true }
      }
      if (hasWizardSessionChanged(sessionSnapshotRef.current)) {
        invalidateRun(true)
        return { aborted: true }
      }
      const result = toResult(data)
      applyStepOutcome(step, visitToken, startRunId, result)
      return { aborted: false, data }
    } catch (error) {
      releaseCurrencyLock?.()
      if (!isUnmountedRef.current && startRunId === runIdRef.current) {
        if (hasWizardSessionChanged(sessionSnapshotRef.current)) {
          invalidateRun(true)
        } else if (step.id === 'currencies') {
          setCurrencyErrorState({
            message: 'currenciesSaveError',
            needsAck: true,
            needsReload: true,
          })
        } else if (
          activeStepIdRef.current !== step.id ||
          visitToken !== visitTokenRef.current
        ) {
          const errorKey =
            step.id in STEP_ERROR_KEYS
              ? STEP_ERROR_KEYS[step.id as keyof typeof STEP_ERROR_KEYS]
              : undefined
          if (errorKey) {
            setStepErrors(prev => ({
              ...prev,
              [step.id]: t(errorKey),
            }))
          }
        }
      }
      throw error
    } finally {
      if (!isUnmountedRef.current && startRunId === runIdRef.current) {
        inFlightRef.current = { ...inFlightRef.current, [step.id]: false }
        setInFlightSteps(prev => ({ ...prev, [step.id]: false }))
      }
    }
  }

  const handleOfficesStatus = (
    step: OrganizationWizardStep,
    visitToken: number,
    expectedRunId: number,
    status: OfficeLoaderStatus,
    retry?: () => void
  ) => {
    if (
      isUnmountedRef.current ||
      expectedRunId !== runIdRef.current ||
      visitToken !== visitTokenRef.current
    ) {
      return
    }
    if (!ensureSessionIntact()) return
    officeRetryRef.current = retry
    setOfficeLoadStatus(status)
    if (status === 'empty') {
      setWizardState(prev => recordNoUsableOffices(prev, step.id))
    }
  }

  const clearStepError = (stepId: WizardStepId) => {
    setStepErrors(prev => {
      if (!(stepId in prev)) return prev
      const next = { ...prev }
      delete next[stepId]
      return next
    })
  }

  const buildFormCallbacks = (
    step: OrganizationWizardStep
  ): WizardFormCallbacks => {
    const currentVisitToken = visitTokenRef.current
    const currentRunId = runIdRef.current
    const currentSnapshot = sessionSnapshotRef.current
    return {
      embedded: true,
      inFlight:
        step.id === 'currencies'
          ? currencyWriteInFlight
          : inFlightSteps[step.id],
      target: currentSnapshot.target,
      getApiConfig: () => getWizardConfiguration(currentSnapshot),
      initialError: stepErrors[step.id] ?? null,
      onClearStepError: () => clearStepError(step.id),
      canSubmit: ensureSessionIntact,
      executeMutation: <T>(
        request: () => Promise<T>,
        toResult: (data: T) => WizardMutationResult
      ) => executeStepMutation(step, currentVisitToken, request, toResult),
      onOfficesStatus: (status: OfficeLoaderStatus, retry?: () => void) =>
        handleOfficesStatus(
          step,
          currentVisitToken,
          currentRunId,
          status,
          retry
        ),
      onSuccess: (result: WizardMutationResult) =>
        handleStepSuccess(step, currentVisitToken, currentRunId, result),
      onCancel: () => returnToOverview(),
    }
  }

  const buildCurrencyCallbacks = (
    step: OrganizationWizardStep
  ): WizardCurrenciesCallbacks => ({
    ...buildFormCallbacks(step),
    locked: wizardState.currenciesLocked,
    hasSavedInRun: wizardState.currencyEditsConfirmed,
    confirmedUpdate: confirmedCurrencyUpdate,
    pendingError: currencyErrorState.message
      ? t(`configurationWizard.forms.${currencyErrorState.message}`)
      : null,
    needsErrorAck: currencyErrorState.needsAck,
    needsStateReload: currencyErrorState.needsReload,
    onStateReconciled: () =>
      setCurrencyErrorState(prev =>
        prev.needsReload ? { ...prev, needsReload: false } : prev
      ),
    onAcknowledgeError: () =>
      setCurrencyErrorState(prev => ({
        ...prev,
        message: null,
        needsAck: false,
      })),
    onClearError: () =>
      setCurrencyErrorState(prev => ({
        ...prev,
        message: null,
        needsAck: false,
      })),
    onKeepExisting: () => handleKeepExisting(step, { replace: true }),
    onContinue: () => returnToOverview({ replace: true }),
  })

  return {
    can,
    wizardState,
    activeStep,
    isSummaryRoute,
    isSavedView,
    redirectToOverview,
    postSave,
    visitKey,
    officeLoadStatus,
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
    headingRef,
    openStep,
    returnToOverview,
    goToSummary,
    handleKeepExisting,
    handleRecheckOffices,
    retryOfficeLoad: () => {
      officeRetryRef.current?.()
      headingRef.current?.focus()
    },
    hasOfficeRetry: () => Boolean(officeRetryRef.current),
    buildFormCallbacks,
    buildCurrencyCallbacks,
  }
}
