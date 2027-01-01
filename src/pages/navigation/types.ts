/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/** The meeting of a center or group; the generated types leave it out. */
export interface MeetingCalendar {
  humanReadable?: string
  nextTenRecurringDates?: number[][]
}
