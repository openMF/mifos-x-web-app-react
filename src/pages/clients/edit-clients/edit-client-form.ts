/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { dateArrayToInputValue } from '@/lib/date-utils'
import { COUNTRY_CODES } from '@/lib/oidc-user-constants'
import type { ClientCodeValueOption } from '@/pages/clients/types'

/** Fineract legal form id of an entity, from the clientLegalFormOptions */
export const LEGAL_FORM_ENTITY = 2

/** A client loaded with template=true, so it also has the dropdown options */
export interface EditClientData {
  id?: number
  accountNo?: string
  displayName?: string
  officeName?: string
  legalForm?: { id?: number; value?: string }
  externalId?: string
  firstname?: string
  middlename?: string
  lastname?: string
  fullname?: string
  dateOfBirth?: number[]
  gender?: { id?: number }
  staffId?: number
  isStaff?: boolean
  mobileNo?: string
  emailAddress?: string
  clientType?: { id?: number }
  clientClassification?: { id?: number }
  active?: boolean
  timeline?: { submittedOnDate?: number[]; activatedOnDate?: number[] }
  staffOptions?: Array<{ id?: number; displayName?: string }>
  genderOptions?: ClientCodeValueOption[]
  clientTypeOptions?: ClientCodeValueOption[]
  clientClassificationOptions?: ClientCodeValueOption[]
}

/** The form keeps every value as text, as the inputs and selects give it */
export interface EditClientForm {
  externalId: string
  firstname: string
  middlename: string
  lastname: string
  fullname: string
  dateOfBirth: string
  genderId: string
  staffId: string
  mobileCountry: string
  mobileNo: string
  emailAddress: string
  clientTypeId: string
  clientClassificationId: string
  submittedOnDate: string
  activationDate: string
}

// Like the Angular web app, a leading trunk prefix is dropped when the
// country code is added, so 09876 in India becomes +919876. Italy is left
// out: it has no trunk prefix, the 0 is part of the number (+39 06...)
const TRUNK_PREFIXES: Record<string, string> = {
  AU: '0',
  BR: '0',
  CA: '1',
  CN: '0',
  DE: '0',
  FR: '0',
  GB: '0',
  IN: '0',
  JP: '0',
  MX: '0',
  NG: '0',
  RU: '8',
  US: '1',
  ZA: '0',
}

/**
 * Splits a stored mobile number into its country and local number.
 * A number without + is kept as it is with no country, so saving the form
 * never changes it. A code shared by countries (+1) cannot pick one country.
 */
export const splitMobileNo = (mobileNo?: string) => {
  const number = (mobileNo ?? '').trim()
  if (!number.startsWith('+')) return { country: '', number }

  // longest code first, so +1242 wins over +1
  const code = COUNTRY_CODES.map(c => c.code)
    .filter(c => number.startsWith(c))
    .sort((a, b) => b.length - a.length)[0]
  const countries = COUNTRY_CODES.filter(c => c.code === code)
  const local = code ? number.slice(code.length).trim() : ''
  if (countries.length !== 1 || !local) return { country: '', number }
  return { country: countries[0].key, number: local }
}

/**
 * Joins the picked country code and the local number back together.
 * keepAllDigits is for a saved number that itself starts with the trunk
 * digit, like +39 06..., so that digit is not dropped.
 */
export const composeMobileNo = (
  country: string,
  number: string,
  keepAllDigits = false
) => {
  const local = number.trim()
  const code = COUNTRY_CODES.find(c => c.key === country)?.code
  if (!local || !code || local.startsWith('+')) return local
  const prefix = keepAllDigits ? undefined : TRUNK_PREFIXES[country]
  return code + (prefix && local.startsWith(prefix) ? local.slice(1) : local)
}

const idText = (id?: number) => (id === undefined ? '' : String(id))

/** Fills the form with the client's saved values */
export const createEditClientForm = (
  client: EditClientData
): EditClientForm => {
  const mobile = splitMobileNo(client.mobileNo)
  return {
    externalId: client.externalId ?? '',
    firstname: client.firstname ?? '',
    middlename: client.middlename ?? '',
    lastname: client.lastname ?? '',
    fullname: client.fullname ?? '',
    dateOfBirth: dateArrayToInputValue(client.dateOfBirth),
    genderId: idText(client.gender?.id),
    staffId: idText(client.staffId),
    mobileCountry: mobile.country,
    mobileNo: mobile.number,
    emailAddress: client.emailAddress ?? '',
    clientTypeId: idText(client.clientType?.id),
    clientClassificationId: idText(client.clientClassification?.id),
    submittedOnDate: dateArrayToInputValue(client.timeline?.submittedOnDate),
    activationDate: dateArrayToInputValue(client.timeline?.activatedOnDate),
  }
}

// an empty field is sent as null, which clears it in Fineract
const textOrNull = (value: string) => value.trim() || null
const idOrNull = (value: string) => (value ? Number(value) : null)

/**
 * Builds the PUT /clients/{id} request.
 * Fineract refuses a request with both a person's names and an entity's
 * fullname, and an empty date of birth, so those are only sent when they apply.
 * Is staff is not sent: Fineract does not change it on update.
 */
export const buildClientUpdateRequest = (
  form: EditClientForm,
  isEntity: boolean,
  isActive: boolean,
  savedMobileNo?: string
) => {
  // an untouched mobile number is sent as it was saved, and when the saved
  // number itself starts with the trunk digit (+39 06...), an edit keeps it
  const saved = splitMobileNo(savedMobileNo)
  const sameCountry =
    saved.country !== '' && form.mobileCountry === saved.country
  const prefix = TRUNK_PREFIXES[form.mobileCountry]
  const keepAllDigits =
    sameCountry && Boolean(prefix) && saved.number.startsWith(prefix)
  const mobileNo =
    sameCountry && form.mobileNo === saved.number
      ? (savedMobileNo ?? '').trim()
      : composeMobileNo(form.mobileCountry, form.mobileNo, keepAllDigits)

  const names = isEntity
    ? { fullname: form.fullname.trim() }
    : {
        firstname: form.firstname.trim(),
        middlename: textOrNull(form.middlename),
        lastname: form.lastname.trim(),
        genderId: idOrNull(form.genderId),
      }
  return {
    ...names,
    externalId: textOrNull(form.externalId),
    staffId: idOrNull(form.staffId),
    mobileNo: mobileNo || null,
    emailAddress: textOrNull(form.emailAddress),
    clientTypeId: idOrNull(form.clientTypeId),
    clientClassificationId: idOrNull(form.clientClassificationId),
    submittedOnDate: form.submittedOnDate,
    ...(form.dateOfBirth && { dateOfBirth: form.dateOfBirth }),
    ...(isActive && { activationDate: form.activationDate }),
    locale: 'en',
    dateFormat: 'yyyy-MM-dd',
  }
}
