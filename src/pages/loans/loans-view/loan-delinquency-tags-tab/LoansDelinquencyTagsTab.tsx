/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import fineract from '@/lib/axios'
import { currentBusinessDate } from '@/lib/business-date'
import { datatableErrorMessage } from '@/lib/datatables-api'
import {
  formatDate,
  inputToFineractDate,
  todayInputValue,
} from '@/lib/date-utils'
import {
  ErrorMessage,
  TabMessage,
} from '@/pages/loans/loans-view/loan-view-components'
import {
  formatAmount,
  useLoanView,
} from '@/pages/loans/loans-view/loan-view-shared'

import {
  faChevronLeft,
  faChevronRight,
  faPause,
  faPlay,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

import {
  actionLabel,
  dayAfter,
  actionRows,
  delinquencyKpis,
  isCurrentPause,
  monthStarts,
  resumablePause,
  parseInputDate,
  sortActions,
  TIMELINE_PADDING_LEFT,
  defaultTimelineYear,
  timelineBars,
  timelineYears,
  todayMarker,
  type DelinquencyActionFilter,
  type DelinquencyActionStatus,
  type InstallmentLevelDelinquency,
  type LoanDelinquencyAction,
  type LoanDelinquencyTag,
} from './delinquency'

type DelinquencyData = {
  tags: LoanDelinquencyTag[]
  actions: LoanDelinquencyAction[]
  installments: InstallmentLevelDelinquency[]
  currencySymbol: string
  decimalPlaces: number
}

const FILTERS: DelinquencyActionFilter[] = [
  'all',
  'active',
  'scheduled',
  'expired',
]

const STATUS_KEY = {
  active: 'delinquencyTags.statusActive',
  scheduled: 'delinquencyTags.statusScheduled',
  expired: 'delinquencyTags.statusExpired',
  unknown: 'delinquencyTags.statusUnknown',
} as const

/** The theme's chart colours, so the statuses follow light and dark mode */
const STATUS_COLOR: Record<DelinquencyActionStatus, string> = {
  active: 'var(--chart-2)',
  scheduled: 'var(--chart-1)',
  expired: 'var(--muted-foreground)',
  unknown: 'var(--muted-foreground)',
}

const DATE_FORMAT = 'dd MMMM yyyy'
/** The range the pause date inputs accept, as yyyy-MM-dd */
const MIN_DATE = '2000-01-01'
const MAX_DATE = '2100-01-01'

/** createdOn is a date-time: [y, m, d, h, min, s] or an ISO string */
const formatDateTime = (value: unknown, locale: string) => {
  if (Array.isArray(value) && value.length >= 3) {
    const [y, m, d, h = 0, min = 0, s = 0] = value as number[]
    return new Date(y, m - 1, d, h, min, s).toLocaleString(locale)
  }
  if (typeof value === 'string' && value) {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString(locale)
  }
  return '—'
}

/**
 * Loan account > Delinquency Tags tab, as in the Angular web app: the loan's
 * delinquency actions (pauses and resumes) with a timeline of the pauses,
 * the delinquency classifications the loan went through, and the
 * installment-level delinquency. A pause can be added, and resumed early.
 */
const LoansDelinquencyTagsTab = () => {
  const { t, i18n } = useTranslation('loans')
  const { loanId } = useParams()
  const { canCreateDelinquencyAction } = useLoanView()

  const [data, setData] = useState<DelinquencyData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [businessDateValue, setBusinessDateValue] = useState<string | null>(
    null
  )
  const [filter, setFilter] = useState<DelinquencyActionFilter>('all')
  const [selectedYear, setSelectedYear] = useState<number | null>(null)
  const [tagsError, setTagsError] = useState<string | null>(null)
  // the pause the open Resume dialog is about
  const [resumeTargetId, setResumeTargetId] = useState<number | null>(null)

  const [pauseOpen, setPauseOpen] = useState(false)
  const [pauseStart, setPauseStart] = useState('')
  const [pauseEnd, setPauseEnd] = useState('')
  const [resumeOpen, setResumeOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  // set when an action was saved but the list could not be reloaded
  const [refreshError, setRefreshError] = useState<string | null>(null)
  const [reloading, setReloading] = useState(false)
  // while the list is stale after a failed or running reload, a saved action
  // could be sent again, so Pause and Resume wait for a successful reload
  const listStale = !!refreshError || reloading

  // set when the business date could not be read: Pause and Resume stay off,
  // since Fineract only accepts a resume dated on the business date
  // 'forbidden' when the user may not read the global configuration, which
  // the business date check needs: retrying cannot help then
  const [businessDateFailed, setBusinessDateFailed] = useState<
    'failed' | 'forbidden' | null
  >(null)
  const loadBusinessDate = useCallback(async () => {
    setBusinessDateFailed(null)
    try {
      // null means business dates are turned off, so today is the business date
      const value = await currentBusinessDate()
      return value ?? todayInputValue()
    } catch (e) {
      const status = (e as { response?: { status?: number } }).response?.status
      setBusinessDateFailed(status === 403 ? 'forbidden' : 'failed')
      return null
    }
  }, [])

  useEffect(() => {
    let active = true
    loadBusinessDate().then(value => {
      if (active && value) setBusinessDateValue(value)
    })
    return () => {
      active = false
    }
  }, [loadBusinessDate])

  const retryBusinessDate = async () => {
    const value = await loadBusinessDate()
    if (value) setBusinessDateValue(value)
  }

  const fetchActions = useCallback(
    () =>
      fineract
        .get<LoanDelinquencyAction[]>(`v1/loans/${loanId}/delinquency-actions`)
        .then(res => sortActions(res.data ?? [])),
    [loanId]
  )

  const fetchTags = useCallback(
    () =>
      fineract
        .get<LoanDelinquencyTag[]>(`v1/loans/${loanId}/delinquencytags`)
        .then(res => res.data ?? []),
    [loanId]
  )

  // the delinquency figures of the loan, as the Angular web app reads them
  const fetchLoanFigures = useCallback(
    () =>
      fineract
        .get<{
          currency?: { displaySymbol?: string; decimalPlaces?: number }
          delinquent?: {
            installmentLevelDelinquency?: InstallmentLevelDelinquency[]
          }
        }>(`v1/loans/${loanId}`, {
          params: {
            associations: 'collection',
            exclude: 'guarantors,futureSchedule',
          },
        })
        .then(res => ({
          installments: res.data.delinquent?.installmentLevelDelinquency ?? [],
          currencySymbol: res.data.currency?.displaySymbol ?? '',
          decimalPlaces: res.data.currency?.decimalPlaces ?? 2,
        })),
    [loanId]
  )

  useEffect(() => {
    if (!loanId) return
    let cancelled = false
    setData(null)
    setError(null)
    setTagsError(null)
    Promise.all([
      // the classification history needs its own permission, so a failure
      // there only hides that section
      fetchTags().catch(e => {
        if (!cancelled)
          // '' when the server gave no message: translated below
          setTagsError(datatableErrorMessage(e) ?? '')
        return [] as LoanDelinquencyTag[]
      }),
      fetchLoanFigures(),
      fetchActions(),
    ])
      .then(([tags, figures, actions]) => {
        if (cancelled) return
        setData({ tags, actions, ...figures })
      })
      .catch(e => {
        if (cancelled) return
        // '' when the server gave no message: the fallback is translated below
        setError(datatableErrorMessage(e) ?? '')
      })
    return () => {
      cancelled = true
    }
  }, [loanId, fetchActions, fetchTags, fetchLoanFigures])

  const businessDate = useMemo(
    () => parseInputDate(businessDateValue),
    [businessDateValue]
  )
  const rows = useMemo(
    () => actionRows(data?.actions ?? [], businessDate),
    [data, businessDate]
  )
  const filteredRows =
    filter === 'all' ? rows : rows.filter(row => row.status === filter)
  const kpis = delinquencyKpis(rows, businessDate)
  const years = timelineYears(rows, businessDate)
  // the year picked with the arrows, while the loan still has pauses in it
  const year =
    selectedYear !== null && years.includes(selectedYear)
      ? selectedYear
      : defaultTimelineYear(years, businessDate)
  const yearIndex = years.indexOf(year)
  const bars = timelineBars(rows, businessDate, year)
  const today = todayMarker(year, businessDate)
  const maxDuration = Math.max(1, ...rows.map(row => row.durationDays))
  const pauseInForce = rows.some(row => isCurrentPause(row, businessDate))
  const currentPause = resumablePause(rows, businessDate)
  const pauseActiveToday = rows.some(
    row => row.action === 'PAUSE' && row.status === 'active'
  )

  // the error stays until the new list is in, so the stale rows never
  // offer Pause or Resume while the reload runs
  // A pause or resume can make Fineract recalculate the loan's
  // classification and installment delinquency, so those are read again too.
  // The classification history keeps its own error, apart from the actions.
  const reloadActions = async () => {
    setReloading(true)
    const tagsRequest = fetchTags()
      .then(tags => {
        setData(prev => (prev ? { ...prev, tags } : prev))
        setTagsError(null)
      })
      .catch(e => setTagsError(datatableErrorMessage(e) ?? ''))
    try {
      const [actions, figures] = await Promise.all([
        fetchActions(),
        fetchLoanFigures(),
      ])
      setData(prev => (prev ? { ...prev, actions, ...figures } : prev))
      setRefreshError(null)
    } catch (e) {
      setRefreshError(
        datatableErrorMessage(e) ?? t('delinquencyTags.refreshFailed')
      )
    } finally {
      await tagsRequest
      setReloading(false)
    }
  }

  const sendAction = async (payload: Record<string, unknown>) => {
    setSubmitting(true)
    setActionError(null)
    try {
      await fineract.post(`v1/loans/${loanId}/delinquency-actions`, {
        locale: 'en',
        dateFormat: DATE_FORMAT,
        ...payload,
      })
    } catch (e) {
      setActionError(
        datatableErrorMessage(e) ?? t('delinquencyTags.actionFailed')
      )
      setSubmitting(false)
      return false
    }
    // the action is saved: a failed reload must not offer to send it again
    await reloadActions()
    setSubmitting(false)
    return true
  }

  const openPause = () => {
    setActionError(null)
    setPauseStart(businessDateValue ?? '')
    setPauseEnd('')
    setPauseOpen(true)
  }

  // the same limits as the date inputs, which a typed date can get past
  const pauseOutOfRange =
    (!!pauseStart && (pauseStart < MIN_DATE || pauseStart > MAX_DATE)) ||
    (!!pauseEnd && (pauseEnd < MIN_DATE || pauseEnd > MAX_DATE))

  // a failed attempt's error goes away with the dialog
  const setPauseDialogOpen = (open: boolean) => {
    if (!open) setActionError(null)
    setPauseOpen(open)
  }

  const submitPause = async () => {
    if (listStale || pauseOutOfRange) return
    const ok = await sendAction({
      action: 'pause',
      startDate: inputToFineractDate(pauseStart),
      endDate: inputToFineractDate(pauseEnd),
    })
    if (ok) setPauseOpen(false)
  }

  // Fineract only takes a resume on the current business date, and ends every
  // pause in force on it. The date and the list are read again first, since
  // either may have moved on while the dialog was open.
  const submitResume = async () => {
    if (listStale) return
    setSubmitting(true)
    setActionError(null)
    const date = await loadBusinessDate()
    if (!date) {
      // the stored date may be stale too: Pause and Resume wait for a retry
      setBusinessDateValue(null)
      setActionError(t('delinquencyTags.businessDateFailed'))
      setSubmitting(false)
      return
    }
    setBusinessDateValue(date)
    let target: number | undefined
    try {
      const actions = await fetchActions()
      setData(prev => (prev ? { ...prev, actions } : prev))
      target = resumablePause(
        actionRows(actions, parseInputDate(date)),
        parseInputDate(date)
      )?.id
    } catch (e) {
      setActionError(
        datatableErrorMessage(e) ?? t('delinquencyTags.refreshFailed')
      )
      setSubmitting(false)
      return
    }
    if (target === undefined || target !== resumeTargetId) {
      setActionError(t('delinquencyTags.resumeChanged'))
      setSubmitting(false)
      return
    }
    const ok = await sendAction({
      action: 'resume',
      startDate: inputToFineractDate(date),
    })
    if (ok) setResumeOpen(false)
  }

  if (error !== null)
    return (
      <ErrorMessage>{error || t('delinquencyTags.loadFailed')}</ErrorMessage>
    )
  // the statuses depend on the business date, so wait for it too
  if (!data || (businessDateValue === null && businessDateFailed === null))
    return <TabMessage>{t('delinquencyTags.loading')}</TabMessage>

  const days = (count: number, ongoing = false) =>
    t(
      ongoing ? 'delinquencyTags.dayCountOngoing' : 'delinquencyTags.dayCount',
      {
        count,
      }
    )
  const actionName = (action: string) =>
    action === 'PAUSE'
      ? t('delinquencyTags.actionPause')
      : action === 'RESUME'
        ? t('delinquencyTags.actionResume')
        : actionLabel(action)
  const shortDate = (date: Date) =>
    date.toLocaleDateString(i18n.language, { month: 'short', day: '2-digit' })
  // month lines on the same day scale as the bars and today's marker
  const gridLines = monthStarts(year)
  const months = Array.from({ length: 12 }, (_, i) =>
    new Date(2000, i, 1).toLocaleDateString(i18n.language, { month: 'short' })
  )

  // both actions are dated from the business date, so wait until it is known
  const canPause =
    canCreateDelinquencyAction &&
    !!businessDateValue &&
    !pauseInForce &&
    !listStale
  const canResume =
    canCreateDelinquencyAction && !!businessDateValue && !listStale

  return (
    <div className="space-y-8">
      {/* key figures */}
      <div className="flex flex-wrap items-center gap-x-10 gap-y-4 rounded-lg border p-4">
        {(
          [
            [t('delinquencyTags.totalActions'), String(kpis.total)],
            [t('delinquencyTags.activePause'), String(kpis.activePauses)],
            [
              t('delinquencyTags.totalDaysPaused'),
              kpis.totalDaysPaused === null ? '—' : days(kpis.totalDaysPaused),
            ],
            [
              t('delinquencyTags.lastAction'),
              kpis.lastActionDate ? formatDate(kpis.lastActionDate) : '—',
            ],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="space-y-1">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">
              {label}
            </div>
            <div className="text-lg font-semibold tabular-nums">{value}</div>
          </div>
        ))}
        {pauseActiveToday && (
          <span className="ml-auto inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1 text-sm font-medium">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: STATUS_COLOR.active }}
            />
            {t('delinquencyTags.pauseActive')}
          </span>
        )}
      </div>

      {/* pause timeline */}
      {years.length > 0 && (
        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                disabled={yearIndex <= 0}
                aria-label={t('delinquencyTags.previousYear')}
                title={t('delinquencyTags.previousYear')}
                onClick={() => setSelectedYear(years[yearIndex - 1])}
              >
                <FontAwesomeIcon icon={faChevronLeft} />
              </Button>
              <h3 className="text-base font-semibold">
                {t('delinquencyTags.timelineTitle', { year })}
              </h3>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                disabled={yearIndex >= years.length - 1}
                aria-label={t('delinquencyTags.nextYear')}
                title={t('delinquencyTags.nextYear')}
                onClick={() => setSelectedYear(years[yearIndex + 1])}
              >
                <FontAwesomeIcon icon={faChevronRight} />
              </Button>
            </div>
            <div className="flex gap-4 text-xs text-muted-foreground">
              {(['active', 'scheduled', 'expired'] as const).map(status => (
                <span key={status} className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-sm"
                    style={{ backgroundColor: STATUS_COLOR[status] }}
                  />
                  {t(STATUS_KEY[status])}
                </span>
              ))}
            </div>
          </div>
          <svg
            viewBox="0 0 1200 170"
            preserveAspectRatio="none"
            className="h-40 w-full text-muted-foreground"
            role="img"
            aria-label={t('delinquencyTags.timelineLabel', { year })}
          >
            <text x="6" y="92" className="fill-current text-[13px]">
              {t('delinquencyTags.pauses')}
            </text>
            {gridLines.map((x, i) => {
              return (
                <line
                  key={i}
                  x1={x}
                  x2={x}
                  y1={28}
                  y2={130}
                  className="stroke-border"
                />
              )
            })}
            <line
              x1={TIMELINE_PADDING_LEFT}
              x2={1200}
              y1={130}
              y2={130}
              className="stroke-border"
            />
            {months.map((name, i) => (
              <text
                key={name}
                x={(gridLines[i] + gridLines[i + 1]) / 2}
                y={152}
                textAnchor="middle"
                className="fill-current text-[12px]"
              >
                {name}
              </text>
            ))}
            {bars.map(bar => (
              <g key={bar.label}>
                <rect
                  x={bar.x}
                  y={68}
                  width={bar.width}
                  height={40}
                  rx={4}
                  fill={STATUS_COLOR[bar.status]}
                >
                  <title>
                    {t('delinquencyTags.barTooltip', {
                      label: bar.label,
                      start: shortDate(bar.start),
                      end: bar.end
                        ? shortDate(bar.end)
                        : t('delinquencyTags.ongoing'),
                      days: days(bar.durationDays),
                    })}
                  </title>
                </rect>
                <text
                  x={bar.midX}
                  y={92}
                  textAnchor="middle"
                  className="fill-white text-[12px] font-semibold"
                >
                  {bar.label}
                </text>
              </g>
            ))}
            {today !== null && (
              <>
                <line
                  x1={today}
                  x2={today}
                  y1={28}
                  y2={140}
                  strokeDasharray="4 3"
                  stroke="var(--destructive)"
                />
                <text
                  x={today}
                  y={22}
                  textAnchor="middle"
                  fill="var(--destructive)"
                  className="text-[12px]"
                >
                  {t('delinquencyTags.today')}
                </text>
              </>
            )}
          </svg>
        </section>
      )}

      {/* delinquency actions */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-muted-foreground">
              {t('delinquencyTags.totalRecords')}{' '}
              <strong>{filteredRows.length}</strong>
            </span>
            {rows.length > 0 && (
              <div
                className="flex gap-1"
                role="group"
                aria-label={t('delinquencyTags.filterByStatus')}
              >
                {FILTERS.map(option => (
                  <Button
                    key={option}
                    type="button"
                    size="sm"
                    variant={filter === option ? 'default' : 'outline'}
                    aria-pressed={filter === option}
                    onClick={() => setFilter(option)}
                  >
                    {option === 'all'
                      ? t('delinquencyTags.filterAll')
                      : t(STATUS_KEY[option])}
                  </Button>
                ))}
              </div>
            )}
          </div>
          {canPause && (
            <Button type="button" onClick={openPause}>
              <FontAwesomeIcon icon={faPause} />
              {t('delinquencyTags.pauseButton')}
            </Button>
          )}
        </div>

        {businessDateFailed === 'forbidden' && (
          <ErrorMessage>
            {t('delinquencyTags.businessDateForbidden')}
          </ErrorMessage>
        )}
        {businessDateFailed === 'failed' && (
          <div className="flex flex-wrap items-center gap-3">
            <ErrorMessage>
              {t('delinquencyTags.businessDateFailed')}
            </ErrorMessage>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={retryBusinessDate}
            >
              {t('delinquencyTags.retry')}
            </Button>
          </div>
        )}

        {refreshError && (
          <div className="flex flex-wrap items-center gap-3">
            <ErrorMessage>{refreshError}</ErrorMessage>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={reloading}
              onClick={reloadActions}
            >
              {t('delinquencyTags.reload')}
            </Button>
          </div>
        )}

        {rows.length === 0 ? (
          <div className="rounded-lg border border-dashed py-10 text-center">
            <FontAwesomeIcon
              icon={faPause}
              className="text-2xl text-muted-foreground"
            />
            <h4 className="mt-3 font-semibold">
              {t('delinquencyTags.noActions')}
            </h4>
            <p className="text-sm text-muted-foreground">
              {t('delinquencyTags.noActionsHint')}
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('delinquencyTags.id')}</TableHead>
                <TableHead>{t('delinquencyTags.action')}</TableHead>
                <TableHead>{t('delinquencyTags.status')}</TableHead>
                <TableHead>{t('delinquencyTags.startDate')}</TableHead>
                <TableHead>{t('delinquencyTags.endDate')}</TableHead>
                <TableHead>{t('delinquencyTags.duration')}</TableHead>
                <TableHead>{t('delinquencyTags.createdOn')}</TableHead>
                <TableHead>{t('delinquencyTags.actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRows.map(row => (
                <TableRow key={row.id}>
                  <TableCell className="text-muted-foreground">
                    #{row.id}
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 text-sm font-medium">
                      <FontAwesomeIcon
                        icon={row.action === 'RESUME' ? faPlay : faPause}
                        className="text-xs"
                      />
                      {actionName(row.action)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: STATUS_COLOR[row.status] }}
                      />
                      {t(STATUS_KEY[row.status])}
                    </span>
                  </TableCell>
                  <TableCell>{formatDate(row.start)}</TableCell>
                  <TableCell>
                    {!row.hasEndDate ? (
                      '—'
                    ) : row.end ? (
                      formatDate(row.end)
                    ) : (
                      <span className="text-muted-foreground">
                        {t('delinquencyTags.ongoing')}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    {row.hasEndDate ? (
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums">
                          {days(row.durationDays, row.isOngoing)}
                        </span>
                        <span className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                          <span
                            className="block h-full rounded-full"
                            style={{
                              width: `${Math.round((row.durationDays / maxDuration) * 100)}%`,
                              backgroundColor: STATUS_COLOR[row.status],
                            }}
                          />
                        </span>
                      </div>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                  <TableCell>
                    {formatDateTime(row.raw.createdOn, i18n.language)}
                  </TableCell>
                  <TableCell>
                    {canResume && currentPause?.id === row.id && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        title={t('delinquencyTags.resumeButton')}
                        aria-label={t('delinquencyTags.resumeButton')}
                        onClick={() => {
                          setActionError(null)
                          setResumeTargetId(row.id)
                          setResumeOpen(true)
                        }}
                      >
                        <FontAwesomeIcon icon={faPlay} />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {filteredRows.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="py-6 text-center text-muted-foreground"
                  >
                    {t('delinquencyTags.noMatch')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </section>

      {/* delinquency classifications */}
      {tagsError !== null && (
        <ErrorMessage>
          {tagsError || t('delinquencyTags.tagsLoadFailed')}
        </ErrorMessage>
      )}
      {data.tags.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-base font-semibold">
            {t('delinquencyTags.tagsTitle')}
          </h3>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('delinquencyTags.classification')}</TableHead>
                <TableHead>{t('delinquencyTags.addedOn')}</TableHead>
                <TableHead>{t('delinquencyTags.liftedOn')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.tags.map(tag => {
                const range = tag.delinquencyRange
                return (
                  <TableRow key={tag.id}>
                    <TableCell>
                      {range?.classification}{' '}
                      <span className="text-muted-foreground">
                        (
                        {range?.maximumAgeDays
                          ? `${range.minimumAgeDays} - ${range.maximumAgeDays}`
                          : range?.minimumAgeDays}
                        )
                      </span>
                    </TableCell>
                    <TableCell>{formatDate(tag.addedOnDate)}</TableCell>
                    <TableCell>{formatDate(tag.liftedOnDate)}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </section>
      )}

      {/* installment-level delinquency */}
      {data.installments.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-base font-semibold">
            {t('delinquencyTags.installmentsTitle')}
          </h3>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('delinquencyTags.classification')}</TableHead>
                <TableHead className="text-right">
                  {t('delinquencyTags.days')}
                </TableHead>
                <TableHead className="text-right">
                  {t('delinquencyTags.amount')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.installments.map((item, index) => (
                <TableRow key={item.rangeId ?? index}>
                  <TableCell>{item.classification}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {item.minimumAgeDays}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {data.currencySymbol}
                    {formatAmount(item.delinquentAmount, data.decimalPlaces)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      )}

      {/* pause dialog */}
      <Dialog
        open={pauseOpen}
        onOpenChange={open => !submitting && setPauseDialogOpen(open)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('delinquencyTags.pauseDialogTitle')}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="delinquency-pause-start">
                {t('delinquencyTags.startDateRequired')}
              </Label>
              <Input
                id="delinquency-pause-start"
                type="date"
                min={MIN_DATE}
                max={MAX_DATE}
                value={pauseStart}
                onChange={e => {
                  setActionError(null)
                  setPauseStart(e.target.value)
                }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="delinquency-pause-end">
                {t('delinquencyTags.endDateRequired')}
              </Label>
              <Input
                id="delinquency-pause-end"
                type="date"
                min={dayAfter(pauseStart) || MIN_DATE}
                max={MAX_DATE}
                value={pauseEnd}
                onChange={e => {
                  setActionError(null)
                  setPauseEnd(e.target.value)
                }}
              />
            </div>
          </div>
          {pauseOutOfRange && (
            <p className="text-sm text-destructive">
              {t('delinquencyTags.dateOutOfRange')}
            </p>
          )}
          {pauseStart && pauseEnd && pauseEnd <= pauseStart && (
            <p className="text-sm text-destructive">
              {t('delinquencyTags.endAfterStart')}
            </p>
          )}
          {actionError && <ErrorMessage>{actionError}</ErrorMessage>}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setPauseDialogOpen(false)}
            >
              {t('delinquencyTags.cancel')}
            </Button>
            <Button
              type="button"
              disabled={
                submitting ||
                listStale ||
                !pauseStart ||
                !pauseEnd ||
                pauseOutOfRange ||
                pauseEnd <= pauseStart
              }
              onClick={submitPause}
            >
              {submitting
                ? t('delinquencyTags.submitting')
                : t('delinquencyTags.submit')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* resume confirmation */}
      <AlertDialog
        open={resumeOpen}
        onOpenChange={open => {
          if (submitting) return
          // a failed attempt's error goes away with the dialog
          if (!open) setActionError(null)
          setResumeOpen(open)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('delinquencyTags.resumeTitle')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('delinquencyTags.resumeConfirm', { loanId })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {actionError && <ErrorMessage>{actionError}</ErrorMessage>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitting}>
              {t('delinquencyTags.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={submitting || listStale}
              onClick={e => {
                // keep the dialog open until the request finishes
                e.preventDefault()
                submitResume()
              }}
            >
              {submitting
                ? t('delinquencyTags.resuming')
                : t('delinquencyTags.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

/**
 * A new tab for each loan, so moving between loans on this route never
 * carries one loan's dialogs, dates or pending requests into another
 */
const LoansDelinquencyTagsTabForLoan = () => {
  const { loanId } = useParams()
  return <LoansDelinquencyTagsTab key={loanId} />
}

export default LoansDelinquencyTagsTabForLoan
