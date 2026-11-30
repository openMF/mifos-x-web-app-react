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
  repeats: boolean
  frequency: string
  interval: string
  repeatsOnDay: string
}): CalendarRequest {
  const { groupId, startDate, repeats, frequency, interval, repeatsOnDay } =
    params

  const payload: CalendarRequest = {
    title: `groups_${groupId}_CollectionMeeting`,
    startDate,
    typeId: '1',
    repeating: (repeats ? 'true' : 'false') as unknown as string,
    dateFormat: 'yyyy-MM-dd',
    locale: 'en',
  }

  if (repeats) {
    payload.frequency = String(frequency)
    payload.interval = String(interval)
    if (Number(frequency) === 2) {
      payload.repeatsOnDay = String(repeatsOnDay)
    }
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
