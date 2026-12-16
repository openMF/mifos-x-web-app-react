/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { AxiosError } from 'axios'
import type { TFunction } from 'i18next'

import type { CalendarOptionItem } from '@/pages/centers/center-types'
import { dateArrayToInputValue, inputToFineractDate } from '@/lib/date-utils'

export const MIN_MEETING_EFFECTIVE_DATE = '2000-01-01'

export const DEFAULT_FREQUENCY_OPTIONS: CalendarOptionItem[] = [
  { id: 1, value: 'DAILY' },
  { id: 2, value: 'WEEKLY' },
  { id: 3, value: 'MONTHLY' },
  { id: 4, value: 'YEARLY' },
]

export const DEFAULT_DAY_OPTIONS: CalendarOptionItem[] = [
  { id: 1, value: 'MO' },
  { id: 2, value: 'TU' },
  { id: 3, value: 'WE' },
  { id: 4, value: 'TH' },
  { id: 5, value: 'FR' },
  { id: 6, value: 'SA' },
  { id: 7, value: 'SU' },
]

type FineractErrorResponse = {
  defaultUserMessage?: string
  errors?: Array<{ defaultUserMessage?: string }>
}

export function maxFutureDateInputValue(baseDate?: string): string {
  const base =
    baseDate && /^\d{4}-\d{2}-\d{2}$/.test(baseDate)
      ? new Date(`${baseDate}T00:00:00`)
      : new Date()
  const target = new Date(
    base.getFullYear() + 10,
    base.getMonth(),
    base.getDate()
  )
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}`
}

export function toCalendarDateInput(val?: number[] | string | null): string {
  if (Array.isArray(val)) return dateArrayToInputValue(val)
  if (typeof val !== 'string') return ''
  const trimmed = val.trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10)
  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`
}

export function getMeetingIntervals(frequency: string | number): string[] {
  switch (Number(frequency)) {
    case 1:
    case 2:
      return ['1', '2', '3']
    case 3:
      return ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']
    case 4:
      return ['1', '2', '3', '4', '5']
    default:
      return ['1', '2', '3']
  }
}

export function getCalendarFrequencyLabel(
  opt: CalendarOptionItem,
  t: TFunction<'centers'>
): string {
  const val = (opt.value || opt.code || '').toUpperCase()
  const optId = opt.id
  if (optId === 1 || val.includes('DAILY'))
    return t('attachMeeting.frequency.daily')
  if (optId === 2 || val.includes('WEEKLY'))
    return t('attachMeeting.frequency.weekly')
  if (optId === 3 || val.includes('MONTHLY'))
    return t('attachMeeting.frequency.monthly')
  if (optId === 4 || val.includes('YEARLY'))
    return t('attachMeeting.frequency.yearly')
  return opt.value || String(optId ?? '')
}

export function getCalendarDayLabel(
  opt: CalendarOptionItem,
  t: TFunction<'centers'>
): string {
  const val = (opt.value || opt.code || '').toUpperCase()
  const optId = opt.id
  if (optId === 1 || val === 'MO' || val.includes('MON'))
    return t('attachMeeting.weekdays.monday')
  if (optId === 2 || val === 'TU' || val.includes('TUE'))
    return t('attachMeeting.weekdays.tuesday')
  if (optId === 3 || val === 'WE' || val.includes('WED'))
    return t('attachMeeting.weekdays.wednesday')
  if (optId === 4 || val === 'TH' || val.includes('THU'))
    return t('attachMeeting.weekdays.thursday')
  if (optId === 5 || val === 'FR' || val.includes('FRI'))
    return t('attachMeeting.weekdays.friday')
  if (optId === 6 || val === 'SA' || val.includes('SAT'))
    return t('attachMeeting.weekdays.saturday')
  if (optId === 7 || val === 'SU' || val.includes('SUN'))
    return t('attachMeeting.weekdays.sunday')
  return opt.value || String(optId ?? '')
}

export type EditCenterMeetingPayload = {
  startDate: string
  frequency: number
  interval: string
  repeatsOnDay?: number
  repeatsOnDayOfMonth?: number
  repeatsOnNthDayOfMonth?: number
  repeating: boolean
  typeId: string
  dateFormat: string
  locale: string
}

export function buildEditMeetingPayload(params: {
  startDate: string
  frequency: string | number
  interval: string
  repeatsOnDay?: string | number
  repeatsOnDayOfMonth?: number
  repeatsOnNthDayOfMonth?: number
  monthlyRepeatsOnDay?: string | number
}): EditCenterMeetingPayload {
  const frequencyNum = Number(params.frequency)
  const payload: EditCenterMeetingPayload = {
    startDate: inputToFineractDate(params.startDate) ?? params.startDate,
    frequency: frequencyNum,
    interval: String(params.interval),
    repeating: true,
    typeId: '1',
    dateFormat: 'dd MMMM yyyy',
    locale: 'en',
  }

  if (frequencyNum === 2 && params.repeatsOnDay !== undefined) {
    payload.repeatsOnDay = Number(params.repeatsOnDay)
  } else if (frequencyNum === 3) {
    if (params.repeatsOnDayOfMonth != null) {
      payload.repeatsOnDayOfMonth = params.repeatsOnDayOfMonth
    }
    if (params.repeatsOnNthDayOfMonth != null) {
      payload.repeatsOnNthDayOfMonth = params.repeatsOnNthDayOfMonth
      if (params.monthlyRepeatsOnDay !== undefined) {
        payload.repeatsOnDay = Number(params.monthlyRepeatsOnDay)
      }
    }
  }

  return payload
}

export type EditCenterMeetingSchedulePayload = {
  presentMeetingDate: string
  newMeetingDate: string
  reschedulebasedOnMeetingDates: boolean
  dateFormat: string
  locale: string
}

export function buildEditMeetingSchedulePayload(params: {
  presentMeetingDate: string
  newMeetingDate: string
}): EditCenterMeetingSchedulePayload {
  return {
    presentMeetingDate:
      inputToFineractDate(params.presentMeetingDate) ??
      params.presentMeetingDate,
    newMeetingDate:
      inputToFineractDate(params.newMeetingDate) ?? params.newMeetingDate,
    reschedulebasedOnMeetingDates: true,
    dateFormat: 'dd MMMM yyyy',
    locale: 'en',
  }
}

export function getCalendarErrorMessage(
  err: unknown,
  fallback: string
): string {
  const data = (err as AxiosError<FineractErrorResponse> | undefined)?.response
    ?.data
  const nested = data?.errors?.[0]?.defaultUserMessage?.trim()
  if (nested) return nested
  const top = data?.defaultUserMessage?.trim()
  return top || fallback
}
