/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/** A date as Fineract sends it: [year, month, day] or yyyy-MM-dd */
export type FineractDate = number[] | string | null | undefined

/** One entry of GET /loans/{loanId}/delinquency-actions */
export type LoanDelinquencyAction = {
  id: number
  action: string
  startDate?: FineractDate
  endDate?: FineractDate
  /** Set when a pause was ended early by a RESUME */
  effectiveEndDate?: FineractDate
  createdOn?: FineractDate | string
  createdById?: number
}

/** One entry of GET /loans/{loanId}/delinquencytags */
export type LoanDelinquencyTag = {
  id: number
  delinquencyRange?: {
    classification?: string
    minimumAgeDays?: number
    maximumAgeDays?: number
  }
  addedOnDate?: FineractDate
  liftedOnDate?: FineractDate
}

/** One entry of delinquent.installmentLevelDelinquency on the loan */
export type InstallmentLevelDelinquency = {
  rangeId?: number
  classification?: string
  minimumAgeDays?: number
  maximumAgeDays?: number
  delinquentAmount?: number
}

/** 'unknown' while the business date could not be read */
export type DelinquencyActionStatus =
  | 'active'
  | 'scheduled'
  | 'expired'
  | 'unknown'
export type DelinquencyActionFilter = 'all' | 'active' | 'scheduled' | 'expired'

export type DelinquencyActionRow = {
  raw: LoanDelinquencyAction
  id: number
  action: string
  start: Date
  /** The end date the action was recorded with, as the table shows it */
  end: Date | null
  /** Whether a RESUME has already ended this pause early */
  resumed: boolean
  /**
   * When the action stopped applying: the end date, or for a pause ended
   * early, the date it was resumed
   */
  effectiveEnd: Date | null
  /** Whether the action type has an end date at all */
  hasEndDate: boolean
  status: DelinquencyActionStatus
  isOngoing: boolean
  durationDays: number
}

export type DelinquencyTimelineBar = {
  label: string
  status: DelinquencyActionStatus
  x: number
  width: number
  midX: number
  start: Date
  /** When the pause stops: the resume date for one ended early */
  end: Date | null
  durationDays: number
}

const MS_PER_DAY = 86_400_000
export const TIMELINE_PADDING_LEFT = 60
export const TIMELINE_INNER_WIDTH = 1140

/** Actions that record a moment rather than a window, so they have no end date */
const POINT_IN_TIME_ACTIONS = ['RESUME', 'ENABLE', 'UNDO_RESET']

/** A Fineract date as a local Date at midnight, or null */
export const parseFineractDate = (value: unknown): Date | null => {
  if (Array.isArray(value) && value.length >= 3) {
    return new Date(Number(value[0]), Number(value[1]) - 1, Number(value[2]))
  }
  if (typeof value === 'string') {
    const ymd = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
    if (ymd) return new Date(+ymd[1], +ymd[2] - 1, +ymd[3])
    const parsed = new Date(value)
    if (!Number.isNaN(parsed.getTime())) {
      return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate())
    }
  }
  return null
}

/** A yyyy-MM-dd value as a local Date at midnight, or null */
export const parseInputDate = (value?: string | null): Date | null =>
  value ? parseFineractDate(value) : null

const sameOrBefore = (a: Date, b: Date) => a.getTime() <= b.getTime()

export const actionStatus = (
  start: Date,
  end: Date | null,
  businessDate: Date | null
): DelinquencyActionStatus => {
  // without the business date there is no telling which actions apply
  if (!businessDate) return 'unknown'
  if (businessDate.getTime() < start.getTime()) return 'scheduled'
  if (end && businessDate.getTime() > end.getTime()) return 'expired'
  return 'active'
}

/** Sorts the actions oldest first, as the Angular web app does */
export const sortActions = (actions: LoanDelinquencyAction[]) =>
  [...actions].sort(
    (a, b) =>
      (parseFineractDate(a.startDate)?.getTime() ?? 0) -
      (parseFineractDate(b.startDate)?.getTime() ?? 0)
  )

/**
 * The date a RESUME ended this pause early, if one did. Fineract does not
 * always send effectiveEndDate, so the resume actions are read instead and,
 * as Fineract does, matched by date alone: a resume dated within the pause
 * window ends it, even one recorded before the pause.
 */
const resumeDateOf = (
  pause: LoanDelinquencyAction,
  start: Date,
  end: Date | null,
  actions: LoanDelinquencyAction[]
): Date | null => {
  if (pause.action !== 'PAUSE') return null
  const resumes = actions
    .filter(item => item.action === 'RESUME')
    .map(item => parseFineractDate(item.startDate))
    .filter(
      (date): date is Date =>
        !!date && sameOrBefore(start, date) && (!end || sameOrBefore(date, end))
    )
    .sort((a, b) => a.getTime() - b.getTime())
  return resumes[0] ?? null
}

/**
 * The actions with what the tab shows for each: dates, status, and duration.
 * Both boundary days count (a pause from Jul 1st to Jul 16th lasts 16 days).
 * As in Fineract, a pause resumed early is still in force on the resume date
 * and ends the day after.
 */
export const actionRows = (
  actions: LoanDelinquencyAction[],
  businessDate: Date | null
): DelinquencyActionRow[] =>
  actions.map(item => {
    const isPointInTime = POINT_IN_TIME_ACTIONS.includes(item.action)
    const isReschedule = item.action === 'RESCHEDULE'
    const start =
      parseFineractDate(item.startDate) ?? businessDate ?? new Date()
    // the End Date column always shows the recorded end date; an early
    // resume shows up only in effectiveEnd
    const end = isPointInTime ? null : parseFineractDate(item.endDate)
    const resumedOn = isPointInTime
      ? null
      : (parseFineractDate(item.effectiveEndDate) ??
        resumeDateOf(item, start, end, actions))
    const isResumedPause = item.action === 'PAUSE' && !!resumedOn
    const effectiveEnd = resumedOn ?? end
    const reference = effectiveEnd ?? businessDate ?? start
    const elapsed = Math.round(
      (reference.getTime() - start.getTime()) / MS_PER_DAY
    )
    const status = actionStatus(start, effectiveEnd, businessDate)
    return {
      raw: item,
      id: item.id,
      action: item.action,
      start,
      end,
      effectiveEnd,
      resumed: isResumedPause,
      hasEndDate: !isPointInTime && !isReschedule,
      status,
      isOngoing: !effectiveEnd && status === 'active',
      durationDays: Math.max(1, elapsed + 1),
    }
  })

/**
 * The days a pause has really been in force up to the business date: none
 * for one that has not started, the days so far for one that is running
 */
const daysPausedSoFar = (row: DelinquencyActionRow, today: Date) => {
  if (row.status === 'scheduled') return 0
  if (row.status !== 'active') return row.durationDays
  const soFar =
    Math.round((today.getTime() - row.start.getTime()) / MS_PER_DAY) + 1
  return clamp(soFar, 0, row.durationDays)
}

/**
 * The figures above the table. They only count what has already happened,
 * so a pause set for a later date adds no days and is not the last action.
 */
export const delinquencyKpis = (
  rows: DelinquencyActionRow[],
  businessDate: Date | null
) => {
  const pauses = rows.filter(row => row.action === 'PAUSE')
  // without the business date there is no telling what has happened yet
  const last = businessDate
    ? rows
        .filter(row => sameOrBefore(row.start, businessDate))
        .reduce<DelinquencyActionRow | null>(
          (latest, row) =>
            !latest || row.start.getTime() > latest.start.getTime()
              ? row
              : latest,
          null
        )
    : null
  return {
    total: rows.length,
    activePauses: pauses.filter(row => row.status === 'active').length,
    totalDaysPaused: businessDate
      ? pauses.reduce((sum, row) => sum + daysPausedSoFar(row, businessDate), 0)
      : null,
    lastActionDate: last?.start ?? null,
  }
}

/** Whether a pause's window takes in the date */
const pauseCovers = (row: DelinquencyActionRow, date: Date) =>
  row.action === 'PAUSE' &&
  sameOrBefore(row.start, date) &&
  (!row.effectiveEnd || sameOrBefore(date, row.effectiveEnd))

/**
 * Whether a pause is in force on the business date: then the tab offers no
 * new pause.
 */
export const isCurrentPause = (
  row: DelinquencyActionRow,
  businessDate: Date | null
) => !!businessDate && row.status === 'active' && pauseCovers(row, businessDate)

/**
 * The pause a Resume on the business date would end, if there is exactly
 * one. A RESUME names only the date, and Fineract ends every pause whose
 * window takes it in, so two pauses that touch (Jul 1st to 10th and Jul 10th
 * to 20th) on that date offer no Resume. A pause already resumed is not
 * offered again: Fineract rejects a second resume.
 */
export const resumablePause = (
  rows: DelinquencyActionRow[],
  businessDate: Date | null
) => {
  if (!businessDate) return undefined
  const covering = rows.filter(row => pauseCovers(row, businessDate))
  const [only] = covering
  return covering.length === 1 && !only.resumed && only.status === 'active'
    ? only
    : undefined
}

/** Where each month starts on the timeline, on the same scale as the bars */
export const monthStarts = (year: number) => {
  const daysInYear = isLeapYear(year) ? 366 : 365
  const pxPerDay = TIMELINE_INNER_WIDTH / daysInYear
  return Array.from(
    { length: 13 },
    (_, month) =>
      TIMELINE_PADDING_LEFT +
      dayOfYear(new Date(year, month, 1), year) * pxPerDay
  )
}

const isLeapYear = (year: number) =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max)

/**
 * Calendar days from Jan 1st of the year to the date. Counted on UTC dates, so
 * a daylight-saving change in between does not lose a day.
 */
const dayOfYear = (date: Date, year: number) =>
  Math.round(
    (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) -
      Date.UTC(year, 0, 1)) /
      MS_PER_DAY
  )

const TIMELINE_END = TIMELINE_PADDING_LEFT + TIMELINE_INNER_WIDTH
const MIN_BAR_WIDTH = 8

/** The last day a pause covers on the timeline: a running one reaches today */
const pauseEndRef = (row: DelinquencyActionRow, businessDate: Date | null) =>
  row.effectiveEnd ?? businessDate ?? row.start

/** Every year a pause covers, oldest first: the years the timeline can show */
export const timelineYears = (
  rows: DelinquencyActionRow[],
  businessDate: Date | null
) => {
  const years = new Set<number>()
  rows
    .filter(row => row.action === 'PAUSE')
    .forEach(row => {
      const last = pauseEndRef(row, businessDate).getFullYear()
      for (let year = row.start.getFullYear(); year <= last; year++)
        years.add(year)
    })
  return [...years].sort((a, b) => a - b)
}

/**
 * The year the timeline opens on: that of the business date when a pause
 * falls in it, so today's marker shows, or else the latest year with a pause
 */
export const defaultTimelineYear = (
  years: number[],
  businessDate: Date | null
) => {
  const current = (businessDate ?? new Date()).getFullYear()
  return years.includes(current)
    ? current
    : (years[years.length - 1] ?? current)
}

/** The pauses as bars on the year's timeline, 1200 units wide */
export const timelineBars = (
  rows: DelinquencyActionRow[],
  businessDate: Date | null,
  year: number
): DelinquencyTimelineBar[] => {
  const yearStart = new Date(year, 0, 1).getTime()
  const daysInYear = isLeapYear(year) ? 366 : 365
  const pxPerDay = TIMELINE_INNER_WIDTH / daysInYear
  const yearEnd = new Date(year + 1, 0, 1).getTime()
  return (
    rows
      .filter(row => row.action === 'PAUSE')
      // number every pause, so P1, P2... match the order of the table
      .map((row, index) => ({
        row,
        index,
        endRef: pauseEndRef(row, businessDate),
      }))
      // only the pauses that overlap the year shown
      .filter(
        ({ row, endRef }) =>
          row.start.getTime() < yearEnd && endRef.getTime() >= yearStart
      )
      .map(({ row, index, endRef }) => {
        const startDay = clamp(dayOfYear(row.start, year), 0, daysInYear)
        const endDay = clamp(dayOfYear(endRef, year), 0, daysInYear)
        const width = Math.max(MIN_BAR_WIDTH, (endDay - startDay) * pxPerDay)
        // a short bar at the end of the year moves left to stay in view
        const x = Math.min(
          TIMELINE_PADDING_LEFT + startDay * pxPerDay,
          TIMELINE_END - width
        )
        return {
          label: `P${index + 1}`,
          status: row.status,
          x,
          width,
          midX: x + width / 2,
          start: row.start,
          end: row.effectiveEnd,
          durationDays: row.durationDays,
        }
      })
  )
}

/** Where the business date falls on the timeline, if it is in that year */
export const todayMarker = (year: number, businessDate: Date | null) => {
  if (!businessDate || businessDate.getFullYear() !== year) return null
  const daysInYear = isLeapYear(year) ? 366 : 365
  const day = dayOfYear(businessDate, year)
  return TIMELINE_PADDING_LEFT + day * (TIMELINE_INNER_WIDTH / daysInYear)
}

/** "PAUSE" → "Pause", "UNDO_RESET" → "Undo reset" */
export const actionLabel = (action: string) => {
  const text = action.toLowerCase().replace(/_/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** The yyyy-MM-dd day after a yyyy-MM-dd date, or '' for an empty value */
export const dayAfter = (value: string) => {
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!ymd) return ''
  const next = new Date(Date.UTC(+ymd[1], +ymd[2] - 1, +ymd[3] + 1))
  return next.toISOString().slice(0, 10)
}
