/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type {
  GetGroupsGroupIdResponse,
  PostGroupsRequest,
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
  staffId?: number
  staffName?: string
  staffOptions?: StaffOption[]
  clientMembers?: ClientMember[]
  collectionMeetingCalendar?: Record<string, unknown>
  centerId?: number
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

export interface ClientMember {
  id?: number
  displayName?: string
  officeName?: string
  accountNo?: string
  status?: { code?: string; value?: string }
}

/**
 * Fields missing from both PostGroupsRequest and PutGroupsGroupIdRequest in
 * the generated OpenAPI types. Extracted here so both extended interfaces stay
 * in sync if more fields are discovered later.
 */
interface GroupRequestExtras {
  staffId?: number
  externalId?: string
  submittedOnDate?: string
  activationDate?: string
  dateFormat?: string
  locale?: string
}

export interface ExtendedPostGroupsRequest
  extends PostGroupsRequest, GroupRequestExtras {}

export interface ExtendedPutGroupsRequest
  extends PutGroupsGroupIdRequest, GroupRequestExtras {}
