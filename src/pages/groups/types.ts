/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type {
  CalendarData,
  GetGroupsGroupIdResponse,
  PostGroupsGroupIdRequest,
} from '@/fineract-api'

/**
 * Request payload for activating a group via POST /groups/{groupId}?command=activate.
 * The OpenAPI spec only defines `clients` and `destinationGroupId` on `PostGroupsGroupIdRequest`,
 * omitting command-specific parameters such as `activationDate`.
 */
export interface ActivateGroupRequest extends PostGroupsGroupIdRequest {
  activationDate: string
  dateFormat: string
  locale: string
}

/**
 * The generated `GetGroupsGroupIdResponse` is incomplete — the real API
 * returns extra fields when `associations=all` is requested. This interface
 * extends the generated type with those additional runtime fields so that
 * downstream code can access them without double-casting through `unknown`.
 */
export interface ExtendedGroupResponse extends Omit<
  GetGroupsGroupIdResponse,
  'timeline'
> {
  active?: boolean
  accountNo?: string
  staffId?: number
  staffName?: string
  staffOptions?: StaffOption[]
  clientMembers?: ClientMember[]
  collectionMeetingCalendar?: CalendarData
  centerId?: number
  centerName?: string
  status?: GroupStatus
  staff?: { displayName?: string }
  timeline?: ExtendedGroupTimeline
}

export interface ExtendedGroupTimeline {
  activatedOnDate?: string | number[]
  submittedOnDate?: string | number[]
}

export interface GroupStatus {
  id?: number
  code?: string
  value?: string
}

export interface StaffOption {
  id?: number
  displayName?: string
  name?: string
}

/**
 * The GroupSummaryCounts report is run with `genericResultSet` false, so it
 * returns a plain list of rows. The column names are lower case on PostgreSQL
 * and camel case on MySQL, so they are read here in lower case.
 */
export interface GroupSummaryRow {
  activeclients?: number
  activeclientloans?: number
  activeclientborrowers?: number
  overdueclientloans?: number
  activegrouploans?: number
  activegroupborrowers?: number
  overduegrouploans?: number
}

export interface ClientMember {
  id?: number
  displayName?: string
  officeName?: string
  accountNo?: string
  status?: { code?: string; value?: string }
}
