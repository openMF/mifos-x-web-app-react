/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type {
  GetClientsTemplateResponse,
  PostClientsRequest,
  ResultsetColumnHeaderData,
} from '@/fineract-api'

/** A code value (Admin > System > Manage Codes) as the template returns it */
export interface ClientCodeValueOption {
  id?: number
  name?: string
  active?: boolean
}

/**
 * The generated `GetClientsTemplateResponse` is incomplete (see ISSUES.md):
 * the real `/clients/template` also returns the code value option lists for
 * the Gender, Client Type and Client Classification dropdowns, and sends
 * the data tables and savings products as arrays.
 */
export interface ExtendedClientTemplate extends Omit<
  GetClientsTemplateResponse,
  'datatables' | 'savingProductOptions'
> {
  genderOptions?: ClientCodeValueOption[]
  clientTypeOptions?: ClientCodeValueOption[]
  clientClassificationOptions?: ClientCodeValueOption[]
  clientNonPersonConstitutionOptions?: ClientCodeValueOption[]
  clientNonPersonMainBusinessLineOptions?: ClientCodeValueOption[]
  savingProductOptions?: { id?: number; name?: string }[]
  familyMemberOptions?: ClientFamilyMemberOptions
  /** Fineract sends one entry, or [null] when addresses are turned off */
  address?: (ClientAddressTemplate | null)[]
  isAddressEnabled?: boolean
  /** The client data tables, to fill in with the client */
  datatables?: ClientTemplateDatatable[]
}

/** The code value lists for a family member's dropdowns */
export interface ClientFamilyMemberOptions {
  relationshipIdOptions?: ClientCodeValueOption[]
  genderIdOptions?: ClientCodeValueOption[]
  maritalStatusIdOptions?: ClientCodeValueOption[]
  professionIdOptions?: ClientCodeValueOption[]
}

/** The code value lists for an address's dropdowns */
export interface ClientAddressTemplate {
  addressTypeIdOptions?: ClientCodeValueOption[]
  countryIdOptions?: ClientCodeValueOption[]
  stateProvinceIdOptions?: ClientCodeValueOption[]
}

/** A client data table, with the columns its entry form shows */
export interface ClientTemplateDatatable {
  registeredTableName?: string
  /** 'Person' or 'Entity': the legal form the table applies to */
  entitySubType?: string
  columnHeaderData?: ResultsetColumnHeaderData[]
}

/** One address field's setup, from Admin > System > Address field configuration */
export interface AddressFieldConfiguration {
  field?: string
  isEnabled?: boolean
  isMandatory?: boolean
  validationRegex?: string
}

/** A family member as `POST /clients` takes it */
export interface ClientFamilyMemberInput {
  firstName?: string
  middleName?: string
  lastName?: string
  qualification?: string
  age?: number
  isDependent?: boolean
  relationshipId?: number
  genderId?: number
  professionId?: number
  maritalStatusId?: number
  /** yyyy-MM-dd, the format the create request declares */
  dateOfBirth?: string
  locale?: string
  dateFormat?: string
}

/** An address as `POST /clients` takes it */
export interface ClientAddressInput {
  addressTypeId?: number
  street?: string
  addressLine1?: string
  addressLine2?: string
  addressLine3?: string
  townVillage?: string
  city?: string
  countyDistrict?: string
  stateProvinceId?: number
  countryId?: number
  postalCode?: string
  isActive?: boolean
}

/** An entity's details (legal form Entity) */
export interface ClientNonPersonDetailsRequest {
  constitutionId?: number
  mainBusinessLineId?: number
  incorpValidityTillDate?: string
  incorpNumber?: string
  remarks?: string
  locale?: string
  dateFormat?: string
}

/**
 * The generated `PostClientsRequest` is incomplete (see ISSUES.md): the real
 * `POST /clients` also accepts these fields, which the Angular web app sends.
 */
export interface ExtendedPostClientsRequest extends PostClientsRequest {
  submittedOnDate?: string
  genderId?: number
  clientTypeId?: number
  clientClassificationId?: number
  staffId?: number
  isStaff?: boolean
  savingsProductId?: number
  clientNonPersonDetails?: ClientNonPersonDetailsRequest
  familyMembers?: ClientFamilyMemberInput[]
}

/**
 * The Create Client form's state: the request plus the controls that only
 * shape it. The Code dropdown is joined into `mobileNo`, and the Open Savings
 * Account checkbox decides whether `savingsProductId` is sent.
 */
export interface ClientFormState extends ExtendedPostClientsRequest {
  mobileNoCountryCode?: string
  addSavings?: boolean
}
