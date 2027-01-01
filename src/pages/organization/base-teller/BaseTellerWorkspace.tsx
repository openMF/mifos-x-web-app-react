/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import axios from 'axios'
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowRightLeft,
  ArrowUpFromLine,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Coins,
  CreditCard,
  FileWarning,
  History,
  Info,
  Landmark,
  Lock,
  LockOpen,
  Moon,
  MoveUp,
  PiggyBank,
  PlusCircle,
  Receipt,
  RefreshCw,
  Repeat,
  ScrollText,
  Search,
  SearchX,
  Shield,
  Store,
  Truck,
  Undo2,
  Wallet,
  X,
} from 'lucide-react'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { currentBusinessDate } from '@/lib/business-date'
import { todayInputValue } from '@/lib/date-utils'
import { absDecimal, isZeroDecimal, toDecimal } from '@/lib/decimal'
import { getTenantId } from '@/lib/http-client'
import { getStoredUserDetails } from '@/lib/user-details'

import {
  loadHistory,
  loadHoldings,
  loadRegisters,
  resolveAssignments,
} from './baseTellerApi'
import {
  DEFAULT_TELLER_CASH_POLICY,
  evaluateCashLimit,
  findCashLimit,
  resolveThresholds,
} from './baseTellerCashPolicy'
import {
  frequentShortcutOf,
  hasOpenOverlay,
  isEditableTarget,
  isMacPlatform,
  isSearchShortcut,
} from './baseTellerKeyboard'
import { parseSearchTerms, searchOperations } from './baseTellerSearch'
import {
  type MovementSummary,
  buildIdentityKey,
  buildMovement,
  deriveHistoryFacts,
  formatBusinessDate,
  formatClock,
  formatMoney,
  formatSignedMoney,
  matchingHoldings,
  recentOperations,
  resolveLocale,
  summarizeRegister,
} from './baseTellerView'
import {
  BASE_TELLER_CATEGORIES,
  DEFAULT_FREQUENT_OPERATIONS,
  authorizedWorkflows,
  isWorkflowAuthorized,
  resolveFrequentOperations,
  workflowAvailability,
  workflowById,
  workflowsInCategory,
} from './baseTellerWorkflows'
import { ClosingConfirmDialog } from './ClosingConfirmDialog'
import {
  type AssignmentResolution,
  type BaseTellerWorkflow,
  type CashHolding,
  type ClosingOutcome,
  LOADING,
  type RegisterSnapshot,
  type Section,
  type SessionResolution,
  type TellerAssignment,
  type TransactionHistorySearch,
  type WorkspaceIdentity,
} from './types'

const FOCUS_REFRESH_MIN_INTERVAL_MS = 60_000
const ASSIGNMENT_CACHE_MS = 10 * 60_000

function renderWorkflowIcon(iconName: string, className = 'w-4 h-4') {
  switch (iconName) {
    case 'payments':
    case 'creditCard':
      return <CreditCard className={className} aria-hidden="true" />
    case 'download':
      return <ArrowDownToLine className={className} aria-hidden="true" />
    case 'upload':
      return <ArrowUpFromLine className={className} aria-hidden="true" />
    case 'receipt':
      return <Receipt className={className} aria-hidden="true" />
    case 'piggyBank':
      return <PiggyBank className={className} aria-hidden="true" />
    case 'arrowLeftRight':
      return <ArrowLeftRight className={className} aria-hidden="true" />
    case 'arrowRightLeft':
      return <ArrowRightLeft className={className} aria-hidden="true" />
    case 'fileWarning':
      return <FileWarning className={className} aria-hidden="true" />
    case 'currencyExchange':
    case 'repeat':
      return <Repeat className={className} aria-hidden="true" />
    case 'plusCircle':
      return <PlusCircle className={className} aria-hidden="true" />
    case 'moveUp':
      return <MoveUp className={className} aria-hidden="true" />
    case 'wallet':
      return <Wallet className={className} aria-hidden="true" />
    case 'barChart':
      return <BarChart3 className={className} aria-hidden="true" />
    case 'clipboardCheck':
      return <ClipboardCheck className={className} aria-hidden="true" />
    case 'shield':
      return <Shield className={className} aria-hidden="true" />
    case 'history':
      return <History className={className} aria-hidden="true" />
    case 'landmark':
      return <Landmark className={className} aria-hidden="true" />
    case 'truck':
      return <Truck className={className} aria-hidden="true" />
    case 'scrollText':
      return <ScrollText className={className} aria-hidden="true" />
    case 'undo':
      return <Undo2 className={className} aria-hidden="true" />
    case 'coins':
      return <Coins className={className} aria-hidden="true" />
    case 'lock':
      return <Lock className={className} aria-hidden="true" />
    case 'moon':
      return <Moon className={className} aria-hidden="true" />
    default:
      return <Store className={className} aria-hidden="true" />
  }
}

function readStoredChoice(key: string): string | null {
  try {
    return sessionStorage.getItem(`mifosx.baseTeller.cashier.${key}`)
  } catch {
    return null
  }
}

function storeChoice(key: string, cashierId: string): void {
  try {
    sessionStorage.setItem(`mifosx.baseTeller.cashier.${key}`, cashierId)
  } catch {
    // Storage may be unavailable; selection remains in memory.
  }
}

function readIdentitySnapshot(businessDate: string): WorkspaceIdentity {
  const details = getStoredUserDetails()
  const staffId =
    typeof details?.staffId === 'number' && Number.isFinite(details.staffId)
      ? details.staffId
      : null
  const parts = {
    tenant: getTenantId(),
    userId: details?.userId ?? null,
    officeId: details?.officeId ?? null,
    staffId,
    businessDate,
  }
  return { ...parts, key: buildIdentityKey(parts) }
}

const BaseTellerWorkspace = () => {
  const { t, i18n } = useTranslation(['organization', 'common'])
  const tr = useCallback((key: string): string => String(t(key as never)), [t])
  const navigate = useNavigate()
  const searchInputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const assignmentCacheRef = useRef<{
    key: string
    resolution: AssignmentResolution
    at: number
  } | null>(null)
  const lastLoadedAtRef = useRef(0)

  const locale = resolveLocale(i18n.language)
  const permissions = useMemo(
    () => getStoredUserDetails()?.permissions ?? null,
    []
  )

  const [identity, setIdentity] = useState<WorkspaceIdentity | null>(null)
  const [resolution, setResolution] = useState<SessionResolution>({
    kind: 'loading',
  })
  const [selectedCashierId, setSelectedCashierId] = useState<string | null>(
    null
  )
  const [holdings, setHoldings] = useState<Section<CashHolding[]>>(LOADING)
  const [registers, setRegisters] = useState<Section<RegisterSnapshot>>(LOADING)
  const [history, setHistory] =
    useState<Section<TransactionHistorySearch>>(LOADING)
  const [selectedCurrency, setSelectedCurrency] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [closingTarget, setClosingTarget] = useState<BaseTellerWorkflow | null>(
    null
  )

  const selectedCashierRef = useRef<string | null>(null)
  selectedCashierRef.current = selectedCashierId

  const identityRef = useRef<WorkspaceIdentity | null>(null)
  identityRef.current = identity

  const loadWorkspace = useCallback(
    async (options: { force?: boolean; soft?: boolean } = {}) => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      const { signal } = controller

      const force = options.force ?? false
      const soft = options.soft ?? false

      let businessDate: string
      try {
        businessDate = (await currentBusinessDate()) ?? todayInputValue()
      } catch (error) {
        if (axios.isCancel(error) || signal.aborted) return
        setResolution({ kind: 'error', reason: 'unavailable' })
        setHoldings({ status: 'error' })
        setRegisters({ status: 'error' })
        setHistory({ status: 'error' })
        return
      }
      if (signal.aborted) return

      const nextIdentity = readIdentitySnapshot(businessDate)
      const changed = identityRef.current?.key !== nextIdentity.key
      setIdentity(nextIdentity)

      if (changed) {
        setResolution({ kind: 'loading' })
        setSelectedCashierId(null)
        selectedCashierRef.current = null
        setSelectedCurrency(null)
        assignmentCacheRef.current = null
      }
      if (!soft || changed) {
        setHoldings(LOADING)
        setRegisters(LOADING)
        setHistory(LOADING)
      }
      lastLoadedAtRef.current = Date.now()

      try {
        const cache = assignmentCacheRef.current
        const reuse =
          !force &&
          cache !== null &&
          cache.key === nextIdentity.key &&
          Date.now() - cache.at < ASSIGNMENT_CACHE_MS
        const resolved = reuse
          ? cache.resolution
          : await resolveAssignments(nextIdentity, signal)
        if (signal.aborted) return

        if (!reuse) {
          assignmentCacheRef.current = {
            key: nextIdentity.key,
            resolution: resolved,
            at: Date.now(),
          }
        }

        if (resolved.kind !== 'resolved') {
          setResolution(resolved)
          return
        }

        const findAssignment = (cashierId: string | null) =>
          cashierId === null
            ? undefined
            : resolved.assignments.find(
                candidate => String(candidate.cashierId) === cashierId
              )

        const picked =
          resolved.assignments.length === 1
            ? resolved.assignments[0]
            : (findAssignment(selectedCashierRef.current) ??
              findAssignment(readStoredChoice(nextIdentity.key)) ??
              null)

        if (!picked) {
          setResolution({
            kind: 'selection-required',
            assignments: resolved.assignments,
          })
          return
        }

        const nextCashierId = String(picked.cashierId)
        if (nextCashierId !== selectedCashierRef.current) {
          setHoldings(LOADING)
          setRegisters(LOADING)
          setHistory(LOADING)
        }
        setResolution(resolved)
        setSelectedCashierId(nextCashierId)
        selectedCashierRef.current = nextCashierId

        const holdingsTask = loadHoldings(
          picked.cashierId,
          nextIdentity.businessDate,
          signal
        ).then(async section => {
          if (signal.aborted) return
          const normalized: Section<CashHolding[]> =
            section.status === 'ready' &&
            section.data.length > 0 &&
            matchingHoldings(
              section.data,
              picked.cashierId,
              nextIdentity.businessDate
            ).rows.length === 0
              ? { status: 'error' }
              : section
          setHoldings(normalized)
          if (normalized.status !== 'ready') {
            setRegisters({ status: normalized.status })
            return
          }
          const rows = matchingHoldings(
            normalized.data,
            picked.cashierId,
            nextIdentity.businessDate
          ).rows
          const registerSection = await loadRegisters(
            picked.cashierId,
            rows.map(row => row.currencyCode),
            nextIdentity.businessDate,
            signal
          )
          if (!signal.aborted) {
            setRegisters(registerSection)
          }
        })

        const historyTask = loadHistory(
          picked.cashierId,
          nextIdentity.businessDate,
          signal
        ).then(section => {
          if (!signal.aborted) {
            setHistory(section)
          }
        })

        await Promise.all([holdingsTask, historyTask])
      } catch (error) {
        if (axios.isCancel(error) || signal.aborted) return
        setResolution({ kind: 'error', reason: 'unavailable' })
      }
    },
    []
  )

  useEffect(() => {
    void loadWorkspace({ force: true })
    return () => {
      abortRef.current?.abort()
    }
  }, [loadWorkspace])

  useEffect(() => {
    const onVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastLoadedAtRef.current > FOCUS_REFRESH_MIN_INTERVAL_MS
      ) {
        void loadWorkspace({ soft: true })
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [loadWorkspace])

  const authorized = useMemo(
    () => authorizedWorkflows(permissions),
    [permissions]
  )

  const frequent = useMemo(() => {
    const allowedIds = new Set(authorized.map(workflow => workflow.id))
    return resolveFrequentOperations(DEFAULT_FREQUENT_OPERATIONS).flatMap(
      slot => {
        const workflow = workflowById(slot.operationId)
        return workflow && allowedIds.has(workflow.id)
          ? [{ slot, workflow }]
          : []
      }
    )
  }, [authorized])

  const categories = useMemo(() => {
    const shown = new Set(frequent.map(entry => entry.workflow.id))
    return BASE_TELLER_CATEGORIES.filter(category => category.id !== 'closings')
      .map(category => ({
        ...category,
        items: workflowsInCategory(authorized, category.id).filter(
          workflow => !shown.has(workflow.id)
        ),
      }))
      .filter(category => category.items.length > 0)
  }, [authorized, frequent])

  const closings = useMemo(
    () => workflowsInCategory(authorized, 'closings'),
    [authorized]
  )

  const assignment: TellerAssignment | null = useMemo(() => {
    if (resolution.kind !== 'resolved') return null
    return (
      resolution.assignments.find(
        candidate => String(candidate.cashierId) === selectedCashierId
      ) ??
      (resolution.assignments.length === 1 ? resolution.assignments[0] : null)
    )
  }, [resolution, selectedCashierId])

  const holdingRows = useMemo(() => {
    if (holdings.status !== 'ready' || !assignment || !identity) return null
    return matchingHoldings(
      holdings.data,
      assignment.cashierId,
      identity.businessDate
    )
  }, [holdings, assignment, identity])

  const holdingRowsEmpty = holdingRows?.rows.length === 0

  const currencies = useMemo(
    () => [
      ...new Set(
        (holdingRows?.rows ?? []).map(row =>
          row.currencyCode.trim().toUpperCase()
        )
      ),
    ],
    [holdingRows]
  )

  const activeCurrency = useMemo(() => {
    return selectedCurrency && currencies.includes(selectedCurrency)
      ? selectedCurrency
      : (currencies[0] ?? null)
  }, [currencies, selectedCurrency])

  const activeHolding = useMemo(
    () =>
      holdingRows?.rows.find(
        row => row.currencyCode.trim().toUpperCase() === activeCurrency
      ) ?? null,
    [holdingRows, activeCurrency]
  )

  const cashOnHand = useMemo(() => {
    const value = activeHolding ? toDecimal(activeHolding.currentBalance) : null
    return activeHolding && value
      ? { value, currencyCode: activeHolding.currencyCode.trim().toUpperCase() }
      : null
  }, [activeHolding])

  const movement: MovementSummary | null = useMemo(
    () => (activeHolding ? buildMovement(activeHolding) : null),
    [activeHolding]
  )

  const registerState = useMemo(
    () =>
      registers.status === 'ready'
        ? summarizeRegister(registers.data.registers)
        : summarizeRegister(null),
    [registers]
  )

  const closingOutcome: ClosingOutcome | null = useMemo(
    () =>
      registers.status === 'ready'
        ? (registers.data.outcomes.find(
            outcome => outcome.currencyCode === activeCurrency
          ) ?? null)
        : null,
    [registers, activeCurrency]
  )

  const facts = useMemo(
    () =>
      history.status === 'ready'
        ? deriveHistoryFacts(history.data, activeCurrency)
        : null,
    [history, activeCurrency]
  )

  const recent = useMemo(
    () =>
      history.status === 'ready' ? recentOperations(history.data.items) : [],
    [history]
  )

  const thresholds = useMemo(
    () => resolveThresholds(DEFAULT_TELLER_CASH_POLICY.thresholds),
    []
  )

  const limitStatuses = useMemo(
    () =>
      (holdingRows?.rows ?? []).map(row => ({
        currencyCode: row.currencyCode.trim().toUpperCase(),
        status: evaluateCashLimit(
          toDecimal(row.currentBalance),
          findCashLimit(DEFAULT_TELLER_CASH_POLICY, row.currencyCode),
          thresholds
        ),
      })),
    [holdingRows, thresholds]
  )

  const activeLimit =
    limitStatuses.find(entry => entry.currencyCode === activeCurrency)
      ?.status ?? null

  const alerts = limitStatuses.flatMap(({ currencyCode, status }) =>
    status.state === 'available' && status.alert !== 'none'
      ? [
          {
            currencyCode,
            level: status.alert,
            limitText: formatMoney(status.limit, currencyCode, locale),
          },
        ]
      : []
  )

  const searching = query.trim() !== ''

  const searchable = useMemo(
    () =>
      authorized.map(workflow => ({
        workflow,
        label: tr(workflow.labelKey),
        description: tr(workflow.descriptionKey),
        terms: parseSearchTerms(tr(workflow.termsKey), workflow.termsKey),
      })),
    [authorized, tr]
  )

  const results = useMemo(
    () => searchOperations(searchable, query),
    [searchable, query]
  )

  const openWorkflow = useCallback(
    (workflow: BaseTellerWorkflow) => {
      if (!isWorkflowAuthorized(workflow, permissions)) return
      const availability = workflowAvailability(workflow, registerState)
      if (!availability.enabled) return
      if (workflow.requiresConfirmation) {
        setClosingTarget(workflow)
        return
      }
      navigate(workflow.route)
    },
    [navigate, permissions, registerState]
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      if (isSearchShortcut(event)) {
        const input = searchInputRef.current
        if (
          !input ||
          hasOpenOverlay(document) ||
          (isEditableTarget(event.target) && event.target !== input)
        ) {
          return
        }
        event.preventDefault()
        input.focus()
        input.select()
        return
      }
      const shortcut = frequentShortcutOf(event)
      if (
        !shortcut ||
        isEditableTarget(event.target) ||
        hasOpenOverlay(document)
      ) {
        return
      }
      const entry = frequent.find(
        candidate => candidate.slot.shortcut === shortcut
      )
      if (
        !entry ||
        !workflowAvailability(entry.workflow, registerState).enabled
      ) {
        return
      }
      event.preventDefault()
      openWorkflow(entry.workflow)
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [frequent, openWorkflow, registerState])

  const chooseAssignment = (cashierId: string | number) => {
    const value = String(cashierId)
    if (identity) {
      storeChoice(identity.key, value)
    }
    setSelectedCashierId(value)
    selectedCashierRef.current = value
    void loadWorkspace()
  }

  const focusResult = (from: number, step: 1 | -1): boolean => {
    const cards = document.querySelectorAll<HTMLElement>('[data-result-card]')
    for (
      let index = from + step;
      index >= 0 && index < cards.length;
      index += step
    ) {
      const card = cards.item(index)
      if (
        !card.hasAttribute('disabled') &&
        card.getAttribute('aria-disabled') !== 'true'
      ) {
        card.focus()
        return true
      }
    }
    return false
  }

  const onSearchKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      const first = results.find(
        item => workflowAvailability(item.workflow, registerState).enabled
      )
      if (first) openWorkflow(first.workflow)
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      focusResult(-1, 1)
    } else if (event.key === 'Escape' && searching) {
      event.preventDefault()
      setQuery('')
    }
  }

  const onResultKeyDown = (
    event: ReactKeyboardEvent<HTMLElement>,
    index: number
  ) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      focusResult(index, 1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (!focusResult(index, -1)) {
        searchInputRef.current?.focus()
      }
    }
  }

  const operationLabel = (code: string): string => {
    const key = `baseTeller.operationTypes.${code}`
    const translated = tr(key)
    if (translated !== key) return translated
    return code
      .toLowerCase()
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
  }

  const closingOutcomeText = (outcome: ClosingOutcome): string => {
    const difference = toDecimal(outcome.difference)
    if (difference === null) return t('baseTeller.movement.closingUnknown')
    if (isZeroDecimal(difference))
      return t('baseTeller.movement.closingBalanced')
    const amount = formatMoney(
      absDecimal(difference),
      outcome.currencyCode,
      locale
    )
    return t('baseTeller.movement.closingDifference', {
      amount,
      type: outcome.differenceType ?? '',
    })
  }

  const searchShortcutLabel = isMacPlatform() ? '⌘ K' : 'Ctrl K'
  const businessDateLabel = identity
    ? formatBusinessDate(identity.businessDate, locale)
    : null

  const renderOperationCard = (
    workflow: BaseTellerWorkflow,
    index?: number,
    isResult = false
  ) => {
    const availability = workflowAvailability(workflow, registerState)
    const iconBg =
      workflow.emphasis === 'danger'
        ? 'bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400'
        : 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'

    const badgeText = !workflow.implemented
      ? workflow.trackedBy
        ? workflow.trackedBy
        : t('baseTeller.availability.comingSoonBadge')
      : null

    const description = availability.enabled
      ? tr(workflow.descriptionKey)
      : tr(availability.reasonKey)

    const content = (
      <>
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${iconBg}`}
        >
          {renderWorkflowIcon(workflow.iconName)}
        </span>
        <span className="min-w-0 flex-1 text-left">
          <span className="flex items-center gap-2">
            <span className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
              {tr(workflow.labelKey)}
            </span>
            {badgeText && (
              <span className="shrink-0 rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300">
                {badgeText}
              </span>
            )}
          </span>
          <span className="mt-1 block text-xs text-zinc-500 dark:text-zinc-400">
            {description}
          </span>
        </span>
        {availability.enabled && (
          <ChevronRight
            className="h-4 w-4 shrink-0 text-zinc-400"
            aria-hidden="true"
          />
        )}
      </>
    )

    const baseClasses =
      'flex w-full items-center gap-4 rounded-lg border border-zinc-200 bg-white p-4 transition-colors dark:border-zinc-700 dark:bg-zinc-800'

    if (workflow.requiresConfirmation || !availability.enabled) {
      return (
        <button
          type="button"
          data-operation={workflow.id}
          data-result-card={isResult ? '' : undefined}
          disabled={!availability.enabled}
          onClick={() => openWorkflow(workflow)}
          onKeyDown={
            isResult && index !== undefined
              ? event => onResultKeyDown(event, index)
              : undefined
          }
          className={`${baseClasses} ${
            availability.enabled
              ? 'cursor-pointer hover:border-blue-300 hover:bg-zinc-50 dark:hover:border-blue-700 dark:hover:bg-zinc-700/60'
              : 'cursor-not-allowed opacity-75'
          }`}
        >
          {content}
        </button>
      )
    }

    return (
      <Link
        to={workflow.route}
        data-operation={workflow.id}
        data-result-card={isResult ? '' : undefined}
        onKeyDown={
          isResult && index !== undefined
            ? event => onResultKeyDown(event, index)
            : undefined
        }
        className={`${baseClasses} hover:border-blue-300 hover:bg-zinc-50 dark:hover:border-blue-700 dark:hover:bg-zinc-700/60`}
      >
        {content}
      </Link>
    )
  }

  return (
    <div
      className="mx-auto min-h-screen max-w-7xl px-6 py-8"
      aria-busy={resolution.kind === 'loading'}
    >
      <AppBreadCrumbs
        showTitle
        title={t('baseTeller.title')}
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('title'), href: '/organization' },
          { label: t('baseTeller.title'), current: true },
        ]}
      />

      {/* Session header banner */}
      <section
        aria-label={t('baseTeller.session.region')}
        className="mb-6 rounded-lg border border-blue-900/20 bg-blue-950 p-6 text-white shadow-sm dark:border-blue-800/40 dark:bg-blue-950"
      >
        {resolution.kind === 'loading' ? (
          <div className="flex items-center gap-4" role="status">
            <RefreshCw className="h-5 w-5 animate-spin" aria-hidden="true" />
            <h2 className="text-base font-semibold">
              {t('baseTeller.states.loading')}
            </h2>
          </div>
        ) : resolution.kind === 'none' ? (
          <div className="flex items-start gap-4" role="status">
            <Info className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold">
                {t(
                  resolution.reason === 'no-staff'
                    ? 'baseTeller.states.noStaff.title'
                    : 'baseTeller.states.noAssignment.title'
                )}
              </h2>
              <p className="mt-1 text-sm text-blue-100">
                {t(
                  resolution.reason === 'no-staff'
                    ? 'baseTeller.states.noStaff.text'
                    : 'baseTeller.states.noAssignment.text'
                )}
              </p>
            </div>
          </div>
        ) : resolution.kind === 'error' ? (
          <div
            className="flex flex-wrap items-start justify-between gap-4"
            role="alert"
          >
            <div className="flex items-start gap-4">
              <AlertCircle
                className="mt-0.5 h-5 w-5 shrink-0"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-base font-semibold">
                  {t(
                    resolution.reason === 'forbidden'
                      ? 'baseTeller.states.forbidden.title'
                      : 'baseTeller.states.unavailable.title'
                  )}
                </h2>
                <p className="mt-1 text-sm text-blue-100">
                  {t(
                    resolution.reason === 'forbidden'
                      ? 'baseTeller.states.forbidden.text'
                      : 'baseTeller.states.unavailable.text'
                  )}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void loadWorkspace({ force: true })}
            >
              {t('baseTeller.states.retry')}
            </Button>
          </div>
        ) : resolution.kind === 'selection-required' ? (
          <div className="flex items-start gap-4">
            <ArrowLeftRight
              className="mt-0.5 h-5 w-5 shrink-0"
              aria-hidden="true"
            />
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold">
                  {t('baseTeller.states.select.title')}
                </h2>
                <p className="mt-1 text-sm text-blue-100">
                  {t('baseTeller.states.select.text')}
                </p>
              </div>
              <ul className="flex flex-wrap gap-2">
                {resolution.assignments.map(candidate => (
                  <li key={String(candidate.cashierId)}>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => chooseAssignment(candidate.cashierId)}
                    >
                      {candidate.tellerName} · {candidate.cashierName}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : assignment ? (
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-white/10">
                <Store className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold">
                    {assignment.tellerName ||
                      t('baseTeller.session.defaultTitle')}
                  </h2>
                  <span className="rounded-md bg-white/15 px-2 py-0.5 text-xs font-medium">
                    {registerState === 'open'
                      ? facts?.openedAt && formatClock(facts.openedAt, locale)
                        ? t('baseTeller.session.badge.openSince', {
                            time: formatClock(facts.openedAt, locale),
                          })
                        : t('baseTeller.session.badge.open')
                      : registerState === 'not-opened'
                        ? t('baseTeller.session.badge.notOpened')
                        : registerState === 'completed'
                          ? t('baseTeller.session.badge.completed')
                          : t('baseTeller.session.badge.unknown')}
                  </span>
                </div>
                <p className="mt-1 text-sm text-blue-100">
                  {[
                    assignment.cashierName,
                    assignment.officeName,
                    businessDateLabel,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {registerState === 'not-opened' && (
                  <p className="mt-1 text-xs text-blue-200">
                    {t('baseTeller.session.hint.notOpened')}
                  </p>
                )}
                {registerState === 'completed' && (
                  <p className="mt-1 text-xs text-blue-200">
                    {t('baseTeller.session.hint.completed')}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:gap-6">
              <div>
                <span className="block text-xs text-blue-200">
                  {t('baseTeller.session.cashOnHand')}
                </span>
                <strong className="mt-1 block text-base font-semibold">
                  {holdings.status === 'loading'
                    ? '…'
                    : cashOnHand
                      ? `${formatMoney(cashOnHand.value, cashOnHand.currencyCode, locale)} ${cashOnHand.currencyCode}`
                      : holdingRowsEmpty
                        ? t('baseTeller.session.noCash')
                        : t('baseTeller.common.unavailable')}
                </strong>
                {activeLimit?.state === 'available' && cashOnHand ? (
                  <div className="mt-2 space-y-1">
                    <div
                      className="h-1.5 w-full overflow-hidden rounded-full bg-white/20"
                      role="progressbar"
                      aria-valuenow={
                        activeLimit.percent > 100n
                          ? 100
                          : Number(activeLimit.percent)
                      }
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className={`h-full ${
                          activeLimit.barLevel === 'danger'
                            ? 'bg-red-400'
                            : activeLimit.barLevel === 'warning'
                              ? 'bg-amber-400'
                              : 'bg-emerald-400'
                        }`}
                        style={{
                          width: `${
                            activeLimit.percent > 100n
                              ? 100
                              : Number(activeLimit.percent)
                          }%`,
                        }}
                      />
                    </div>
                    <span className="block text-xs text-blue-200">
                      {t('baseTeller.session.limitUsage', {
                        percent: activeLimit.percent.toString(),
                        limit: formatMoney(
                          activeLimit.limit,
                          cashOnHand.currencyCode,
                          locale
                        ),
                      })}
                    </span>
                  </div>
                ) : activeLimit?.state === 'unavailable' &&
                  activeLimit.reason !== 'no-balance' ? (
                  <span className="mt-1 block text-xs text-blue-200">
                    {t(
                      activeLimit.reason === 'invalid-limit'
                        ? 'baseTeller.session.limitInvalid'
                        : 'baseTeller.session.limitMissing'
                    )}
                  </span>
                ) : null}
              </div>

              <div>
                <span className="block text-xs text-blue-200">
                  {t('baseTeller.session.operationsToday')}
                </span>
                <strong className="mt-1 block text-base font-semibold">
                  {history.status === 'loading'
                    ? '…'
                    : facts
                      ? facts.operationsToday
                      : t('baseTeller.common.unavailable')}
                </strong>
              </div>

              <div>
                <span className="block text-xs text-blue-200">
                  {t('baseTeller.session.lastCount')}
                </span>
                <strong className="mt-1 block text-base font-semibold">
                  {history.status === 'loading'
                    ? '…'
                    : (formatClock(facts?.lastCountAt, locale) ??
                      t('baseTeller.common.unavailable'))}
                </strong>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {currencies.length > 1 && (
                <div
                  className="flex rounded-md bg-white/10 p-1"
                  role="group"
                  aria-label={t('baseTeller.session.currency')}
                >
                  {currencies.map(code => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setSelectedCurrency(code)}
                      className={`rounded px-2 py-1 text-xs font-medium transition-colors ${
                        activeCurrency === code
                          ? 'bg-white text-blue-950'
                          : 'text-blue-100 hover:bg-white/10'
                      }`}
                    >
                      {code}
                    </button>
                  ))}
                </div>
              )}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void loadWorkspace({ force: true })}
              >
                <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
                {t('baseTeller.session.refresh')}
              </Button>
              {registerState === 'not-opened' && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled
                  className="border-white/30 bg-transparent text-white hover:bg-white/10"
                >
                  <LockOpen className="mr-2 h-4 w-4" aria-hidden="true" />
                  {t('baseTeller.session.openRegister')}
                </Button>
              )}
            </div>
          </div>
        ) : null}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Main operations area */}
        <div className="space-y-6 lg:col-span-2">
          {/* Operation search */}
          <section aria-label={t('baseTeller.search.label')}>
            <div className="relative flex items-center rounded-lg border border-zinc-200 bg-white px-4 py-2 shadow-sm dark:border-zinc-700 dark:bg-zinc-800">
              <Search
                className="mr-3 h-4 w-4 shrink-0 text-zinc-400"
                aria-hidden="true"
              />
              <Input
                ref={searchInputRef}
                type="text"
                role="searchbox"
                autoComplete="off"
                aria-keyshortcuts="Control+K Meta+K"
                aria-label={t('baseTeller.search.label')}
                placeholder={t('baseTeller.search.placeholder')}
                value={query}
                onChange={event => setQuery(event.target.value)}
                onKeyDown={onSearchKeyDown}
                className="border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
              />
              {searching ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('baseTeller.search.clear')}
                  onClick={() => setQuery('')}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </Button>
              ) : (
                <kbd
                  className="ml-2 shrink-0 rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs text-zinc-500 dark:border-zinc-600 dark:bg-zinc-700 dark:text-zinc-300"
                  aria-hidden="true"
                >
                  {searchShortcutLabel}
                </kbd>
              )}
            </div>
          </section>

          <p className="sr-only" role="status" aria-live="polite">
            {searching
              ? t('baseTeller.search.resultCount', { count: results.length })
              : ''}
          </p>

          {searching ? (
            <section aria-labelledby="bt-results-title" className="space-y-4">
              <h2
                id="bt-results-title"
                className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
              >
                {t('baseTeller.search.results')}
              </h2>
              {results.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-zinc-300 bg-white p-8 text-center dark:border-zinc-700 dark:bg-zinc-800">
                  <SearchX
                    className="mb-2 h-8 w-8 text-zinc-400"
                    aria-hidden="true"
                  />
                  <p className="text-sm text-zinc-600 dark:text-zinc-300">
                    {t('baseTeller.search.empty', { query: query.trim() })}
                  </p>
                </div>
              ) : (
                <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {results.map((result, index) => (
                    <li key={result.workflow.id}>
                      {renderOperationCard(result.workflow, index, true)}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : (
            <>
              {/* Most used F2-F5 */}
              {frequent.length > 0 && (
                <section
                  aria-labelledby="bt-frequent-title"
                  className="space-y-4"
                >
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h2
                      id="bt-frequent-title"
                      className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
                    >
                      {t('baseTeller.frequent.title')}
                    </h2>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      {t('baseTeller.frequent.hint')}
                    </span>
                  </div>
                  <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {frequent.map(({ slot, workflow }) => {
                      const availability = workflowAvailability(
                        workflow,
                        registerState
                      )
                      const iconBg =
                        workflow.emphasis === 'danger'
                          ? 'bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400'
                          : 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'

                      const tileContent = (
                        <>
                          <div className="flex w-full items-start justify-between gap-2">
                            <span
                              className={`flex h-10 w-10 items-center justify-center rounded-lg ${iconBg}`}
                            >
                              {renderWorkflowIcon(workflow.iconName, 'w-5 h-5')}
                            </span>
                            <kbd
                              className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs font-medium text-zinc-500 dark:border-zinc-600 dark:bg-zinc-700 dark:text-zinc-300"
                              aria-hidden="true"
                            >
                              {slot.shortcut}
                            </kbd>
                          </div>
                          <span className="mt-4 block text-left text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {tr(workflow.labelKey)}
                          </span>
                          {!workflow.implemented && (
                            <span className="mt-2 inline-block rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300">
                              {t('baseTeller.availability.comingSoonBadge')}
                            </span>
                          )}
                        </>
                      )

                      const tileClass =
                        'flex h-full w-full flex-col items-start rounded-lg border border-zinc-200 bg-white p-4 shadow-sm transition-colors dark:border-zinc-700 dark:bg-zinc-800'

                      return (
                        <li key={workflow.id}>
                          {availability.enabled ? (
                            <Link
                              to={workflow.route}
                              data-operation={workflow.id}
                              aria-keyshortcuts={slot.shortcut}
                              className={`${tileClass} hover:border-blue-300 hover:bg-zinc-50 dark:hover:border-blue-700 dark:hover:bg-zinc-700/60`}
                            >
                              {tileContent}
                            </Link>
                          ) : (
                            <button
                              type="button"
                              disabled
                              data-operation={workflow.id}
                              aria-label={`${tr(workflow.labelKey)} — ${tr(availability.reasonKey)}`}
                              className={`${tileClass} cursor-not-allowed opacity-75`}
                            >
                              {tileContent}
                            </button>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )}

              {/* Categorized operations */}
              {categories.map(category => (
                <section
                  key={category.id}
                  aria-labelledby={`bt-category-${category.id}`}
                  className="space-y-4"
                >
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h2
                      id={`bt-category-${category.id}`}
                      className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
                    >
                      {tr(category.titleKey)}
                    </h2>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      {tr(category.descriptionKey)}
                    </span>
                  </div>
                  <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {category.items.map(workflow => (
                      <li key={workflow.id}>{renderOperationCard(workflow)}</li>
                    ))}
                  </ul>
                </section>
              ))}

              {/* Closings */}
              {closings.length > 0 && (
                <section
                  aria-labelledby="bt-category-closings"
                  className="space-y-4"
                >
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h2
                      id="bt-category-closings"
                      className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
                    >
                      {t('baseTeller.categories.closings.title')}
                    </h2>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      {t('baseTeller.categories.closings.description')}
                    </span>
                  </div>
                  <ul className="space-y-4">
                    {closings.map(workflow => {
                      const availability = workflowAvailability(
                        workflow,
                        registerState
                      )
                      return (
                        <li
                          key={workflow.id}
                          data-operation={workflow.id}
                          className="flex flex-wrap items-center gap-4 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-800"
                        >
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                            {renderWorkflowIcon(workflow.iconName)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                              {tr(workflow.labelKey)}
                            </p>
                            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                              {availability.enabled
                                ? tr(workflow.descriptionKey)
                                : tr(availability.reasonKey)}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={!availability.enabled}
                            onClick={() => openWorkflow(workflow)}
                          >
                            {t('baseTeller.closings.start')}
                          </Button>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>

        {/* Right sidebar */}
        <aside className="space-y-6">
          {/* Today's movement */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                {t('baseTeller.movement.title')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              {!assignment ? (
                <p className="text-zinc-500 dark:text-zinc-400">
                  {t('baseTeller.common.noSession')}
                </p>
              ) : holdings.status === 'loading' ? (
                <p className="text-zinc-500 dark:text-zinc-400" role="status">
                  {t('baseTeller.common.loading')}
                </p>
              ) : holdings.status !== 'ready' ? (
                <div className="space-y-2">
                  <p className="text-zinc-500 dark:text-zinc-400" role="status">
                    {t(
                      holdings.status === 'forbidden'
                        ? 'baseTeller.common.forbidden'
                        : 'baseTeller.common.failed'
                    )}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void loadWorkspace({ force: true })}
                  >
                    {t('baseTeller.states.retry')}
                  </Button>
                </div>
              ) : holdingRowsEmpty ? (
                <p className="text-zinc-500 dark:text-zinc-400">
                  {t('baseTeller.movement.empty')}
                </p>
              ) : movement ? (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <span className="block text-xs text-zinc-500 dark:text-zinc-400">
                        {t('baseTeller.movement.inflows')}
                      </span>
                      <strong className="mt-1 block text-emerald-600 dark:text-emerald-400">
                        {formatMoney(
                          movement.inflows,
                          movement.currencyCode,
                          locale
                        )}
                      </strong>
                      {facts?.inflowCount ? (
                        <small className="text-xs text-zinc-500">
                          {t(
                            facts.inflowCount === 1
                              ? 'baseTeller.movement.operationCountOne'
                              : 'baseTeller.movement.operationCount',
                            { count: facts.inflowCount }
                          )}
                        </small>
                      ) : null}
                    </div>
                    <div>
                      <span className="block text-xs text-zinc-500 dark:text-zinc-400">
                        {t('baseTeller.movement.outflows')}
                      </span>
                      <strong className="mt-1 block text-red-600 dark:text-red-400">
                        {formatMoney(
                          movement.outflows,
                          movement.currencyCode,
                          locale
                        )}
                      </strong>
                      {facts?.outflowCount ? (
                        <small className="text-xs text-zinc-500">
                          {t(
                            facts.outflowCount === 1
                              ? 'baseTeller.movement.operationCountOne'
                              : 'baseTeller.movement.operationCount',
                            { count: facts.outflowCount }
                          )}
                        </small>
                      ) : null}
                    </div>
                  </div>

                  {movement.inflowShare !== null && (
                    <div
                      className="flex h-2 w-full overflow-hidden rounded-full bg-red-200 dark:bg-red-900/50"
                      role="img"
                      aria-label={t('baseTeller.movement.barLabel', {
                        percent: movement.inflowShare,
                      })}
                    >
                      <span
                        className="h-full bg-emerald-500"
                        style={{ width: `${movement.inflowShare}%` }}
                      />
                    </div>
                  )}

                  <dl className="space-y-2 border-t border-zinc-200 pt-4 text-xs dark:border-zinc-700">
                    <div className="flex justify-between">
                      <dt className="text-zinc-500 dark:text-zinc-400">
                        {t('baseTeller.movement.openingFunds')}
                      </dt>
                      <dd className="font-medium">
                        {formatMoney(
                          movement.openingFunds,
                          movement.currencyCode,
                          locale
                        )}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-zinc-500 dark:text-zinc-400">
                        + {t('baseTeller.movement.inflows')}
                      </dt>
                      <dd className="font-medium">
                        {formatMoney(
                          movement.inflows,
                          movement.currencyCode,
                          locale
                        )}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-zinc-500 dark:text-zinc-400">
                        − {t('baseTeller.movement.outflows')}
                      </dt>
                      <dd className="font-medium">
                        {formatMoney(
                          movement.outflows,
                          movement.currencyCode,
                          locale
                        )}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-zinc-500 dark:text-zinc-400">
                        − {t('baseTeller.movement.settlements')}
                      </dt>
                      <dd className="font-medium">
                        {formatMoney(
                          movement.settlements,
                          movement.currencyCode,
                          locale
                        )}
                      </dd>
                    </div>
                    <div className="flex justify-between border-t border-zinc-200 pt-2 text-sm font-semibold dark:border-zinc-700">
                      <dt>{t('baseTeller.movement.expected')}</dt>
                      <dd>
                        {formatMoney(
                          movement.expectedCash,
                          movement.currencyCode,
                          locale
                        )}
                      </dd>
                    </div>
                  </dl>

                  {!isZeroDecimal(movement.difference) ? (
                    <p
                      className="flex items-center gap-2 text-xs font-medium text-amber-700 dark:text-amber-400"
                      role="status"
                    >
                      <AlertCircle
                        className="h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      {t('baseTeller.movement.difference', {
                        amount: formatMoney(
                          absDecimal(movement.difference),
                          movement.currencyCode,
                          locale
                        ),
                      })}
                    </p>
                  ) : (
                    <p className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2
                        className="h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      {t('baseTeller.movement.balanced')}
                    </p>
                  )}

                  {closingOutcome && (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {closingOutcomeText(closingOutcome)}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-zinc-500 dark:text-zinc-400" role="status">
                  {t('baseTeller.movement.incomplete')}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Cash limit alerts */}
          {alerts.map(alert => (
            <section
              key={alert.currencyCode}
              role="alert"
              className={`flex items-start gap-3 rounded-lg border p-4 ${
                alert.level === 'exceeded'
                  ? 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200'
                  : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200'
              }`}
            >
              {alert.level === 'exceeded' ? (
                <AlertCircle
                  className="mt-0.5 h-5 w-5 shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0"
                  aria-hidden="true"
                />
              )}
              <div className="space-y-1 text-sm">
                <h2 className="font-semibold">
                  {t(`baseTeller.alert.${alert.level}.title`)}
                  {currencies.length > 1 && (
                    <span className="ml-2 text-xs font-normal">
                      {alert.currencyCode}
                    </span>
                  )}
                </h2>
                <p className="text-xs">
                  {t(`baseTeller.alert.${alert.level}.text`, {
                    limit: alert.limitText,
                  })}
                </p>
              </div>
            </section>
          ))}

          {/* Recent operations */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                {t('baseTeller.recent.title')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              {!assignment ? (
                <p className="text-zinc-500 dark:text-zinc-400">
                  {t('baseTeller.common.noSession')}
                </p>
              ) : history.status === 'loading' ? (
                <p className="text-zinc-500 dark:text-zinc-400" role="status">
                  {t('baseTeller.common.loading')}
                </p>
              ) : history.status === 'forbidden' ? (
                <p className="text-zinc-500 dark:text-zinc-400" role="status">
                  {t('baseTeller.common.forbidden')}
                </p>
              ) : history.status !== 'ready' ? (
                <div className="space-y-2">
                  <p className="text-zinc-500 dark:text-zinc-400" role="status">
                    {t('baseTeller.common.failed')}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void loadWorkspace({ force: true })}
                  >
                    {t('baseTeller.states.retry')}
                  </Button>
                </div>
              ) : recent.length === 0 ? (
                <p className="text-zinc-500 dark:text-zinc-400">
                  {t('baseTeller.recent.empty')}
                </p>
              ) : (
                <ul className="divide-y divide-zinc-200 dark:divide-zinc-700">
                  {recent.map(operation => (
                    <li
                      key={operation.historyId}
                      className="flex items-start justify-between gap-2 py-2 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                          {operationLabel(operation.operation)}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {formatClock(operation.transactionDate, locale) ??
                            '—'}
                          {operation.reference
                            ? ` · ${operation.reference}`
                            : ''}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-sm font-medium ${
                          operation.direction === 'in'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : operation.direction === 'out'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-zinc-500'
                        }`}
                      >
                        {operation.amount
                          ? formatSignedMoney(
                              operation.amount,
                              operation.direction,
                              operation.currencyCode,
                              locale,
                              operation.decimalPlaces
                            )
                          : '—'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>

      <ClosingConfirmDialog
        open={closingTarget !== null}
        workflowLabel={closingTarget ? tr(closingTarget.labelKey) : ''}
        kind={
          closingTarget?.id === 'endOfDayClosing'
            ? 'end-of-day'
            : 'cash-register'
        }
        cashierName={assignment?.cashierName ?? null}
        tellerName={assignment?.tellerName ?? null}
        onCancel={() => setClosingTarget(null)}
        onConfirm={() => {
          const target = closingTarget
          setClosingTarget(null)
          if (target) {
            navigate(target.route)
          }
        }}
      />
    </div>
  )
}

export default BaseTellerWorkspace
