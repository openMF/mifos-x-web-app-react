/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { dateArrayToInputValue } from '@/lib/date-utils'

export const BUSINESS_DATE_CONFIG = 'enable-business-date'

export type BusinessDateType = 'BUSINESS_DATE' | 'COB_DATE'

export const DATE_TYPES: BusinessDateType[] = ['BUSINESS_DATE', 'COB_DATE']

export type BusinessDates = Partial<Record<BusinessDateType, string>>

/**
 * GET /businessdate lists the dates that have been set, as
 * { type, date: [year, month, day] }. A date that was never set is missing.
 */
export const toBusinessDates = (
  list: Array<{ type?: string; date?: unknown }> = []
): BusinessDates =>
  Object.fromEntries(
    list
      .filter(item => DATE_TYPES.includes(item.type as BusinessDateType))
      .map(item => [item.type, dateArrayToInputValue(item.date as number[])])
  )

/** Body of POST /businessdate for one date */
export const buildBusinessDateRequest = (
  type: BusinessDateType,
  date: string
) => ({ type, date, dateFormat: 'yyyy-MM-dd', locale: 'en' })
