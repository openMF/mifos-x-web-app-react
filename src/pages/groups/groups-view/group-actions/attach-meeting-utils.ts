/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { AxiosError } from 'axios'
import type { CalendarRequest } from '@/fineract-api'

export type CalendarOptionItem = {
  id?: number
  code?: string
  value?: string
}

type FineractErrorResponse = {
  defaultUserMessage?: string
  errors?: Array<{ defaultUserMessage?: string }>
}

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

/** Frequency keys in the groups translation files. */
export type FrequencyTranslationKey =
  | 'attachMeeting.frequency.daily'
  | 'attachMeeting.frequency.weekly'
  | 'attachMeeting.frequency.monthly'
  | 'attachMeeting.frequency.yearly'

/**
 * Translation key for a Fineract calendar frequency, or undefined when there
 * is no translation for it.
 */
export function getFrequencyTranslationKey(
  frequency?: CalendarOptionItem
): FrequencyTranslationKey | undefined {
  const value = (frequency?.value ?? frequency?.code ?? '').toUpperCase()
  const id = frequency?.id
  if (id === 1 || value.includes('DAILY'))
    return 'attachMeeting.frequency.daily'
  if (id === 2 || value.includes('WEEKLY'))
    return 'attachMeeting.frequency.weekly'
  if (id === 3 || value.includes('MONTHLY'))
    return 'attachMeeting.frequency.monthly'
  if (id === 4 || value.includes('YEARLY'))
    return 'attachMeeting.frequency.yearly'
  return undefined
}

/** Keys for a meeting held every few days, weeks, months or years. */
export type FrequencyIntervalKey =
  | 'view.meetingEvery.daily'
  | 'view.meetingEvery.weekly'
  | 'view.meetingEvery.monthly'
  | 'view.meetingEvery.yearly'

/**
 * Translation key for how often a meeting repeats: Weekly for every week,
 * Every {{count}} weeks when the interval is more than one.
 */
export function getMeetingFrequencyKey(
  frequency?: CalendarOptionItem,
  interval?: number
): FrequencyTranslationKey | FrequencyIntervalKey | undefined {
  const key = getFrequencyTranslationKey(frequency)
  if (!key || !interval || interval <= 1) return key
  return key.replace(
    'attachMeeting.frequency',
    'view.meetingEvery'
  ) as FrequencyIntervalKey
}

/**
 * Return valid repetition interval options for the given Fineract calendar frequency ID.
 */
export function getRepetitionIntervals(frequency: string | number): string[] {
  switch (Number(frequency)) {
    case 1:
      return ['1', '2', '3']
    case 2:
      return ['1', '2', '3', '4']
    case 3:
      return ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']
    case 4:
      return ['1', '2', '3', '4', '5']
    default:
      return ['1', '2', '3']
  }
}

/**
 * Build the Fineract CalendarRequest payload for attaching a meeting to a group.
 */
export function buildGroupCalendarPayload(params: {
  groupId: number
  startDate: string
  frequency: string
  interval: string
  repeatsOnDay: string
}): CalendarRequest {
  const { groupId, startDate, frequency, interval, repeatsOnDay } = params

  const payload: CalendarRequest = {
    title: `groups_${groupId}_CollectionMeeting`,
    startDate,
    typeId: '1',
    repeating: 'true',
    dateFormat: 'yyyy-MM-dd',
    locale: 'en',
    frequency: String(frequency),
    interval: String(interval),
  }

  if (Number(frequency) === 2) {
    payload.repeatsOnDay = String(repeatsOnDay)
  }

  return payload
}

/**
 * Extract Fineract's user-facing error message from a calendar API error.
 */
export function getAttachMeetingErrorMessage(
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
