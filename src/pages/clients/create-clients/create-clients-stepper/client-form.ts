/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { TFunction } from 'i18next'
import { composeMobileNumber } from '@/lib/country-calling-codes'
import { runRegexInWorker, type RegexRunner } from '@/lib/regex-check'
import { todayInputValue } from '@/lib/date-utils'
import {
  buildDatatablePayload,
  invalidJsonColumns,
  missingRequiredColumns,
  type DatatableValues,
} from '@/lib/datatable-entry-values'
import { editableColumns, formatDatatableLabel } from '@/lib/datatables-api'
import {
  ResultsetColumnHeaderDataColumnDisplayTypeEnum as DisplayType,
  type ResultsetColumnHeaderData,
} from '@/fineract-api'
import type {
  AddressFieldConfiguration,
  ClientAddressInput,
  ClientAddressTemplate,
  ClientCodeValueOption,
  ClientFamilyMemberInput,
  ClientFormState,
  ClientTemplateDatatable,
  ExtendedPostClientsRequest,
} from '@/pages/clients/types'

/** Fineract legal form ids, from the clientLegalFormOptions template */
export const LEGAL_FORM_PERSON = 1
export const LEGAL_FORM_ENTITY = 2

/** The date format every date in the create request is written in */
export const CLIENT_DATE_FORMAT = 'yyyy-MM-dd'
export const CLIENT_LOCALE = 'en'

/** Drops the keys whose value is blank, so Fineract gets no empty strings */
const withoutBlanks = <T extends object>(value: T): T =>
  Object.fromEntries(
    Object.entries(value).filter(
      ([, v]) => v !== undefined && v !== null && v !== ''
    )
  ) as T

/**
 * The client data tables to fill in for the legal form. A table set up for a
 * Person or an Entity applies to that legal form only; one with no subtype
 * applies to every client, as on the client's page.
 */
export const datatablesForLegalForm = (
  datatables: ClientTemplateDatatable[] | undefined,
  legalFormId: number | undefined
): ClientTemplateDatatable[] => {
  const subType = legalFormId === LEGAL_FORM_ENTITY ? 'entity' : 'person'
  return (datatables ?? []).filter(
    datatable =>
      !datatable.entitySubType ||
      datatable.entitySubType.toLowerCase() === subType
  )
}

/** Age in whole years on `today` (both yyyy-MM-dd), as the Angular app shows it */
export const ageFromDateOfBirth = (
  dateOfBirth: string,
  today = todayInputValue()
): number | undefined => {
  const [by, bm, bd] = dateOfBirth.split('-').map(Number)
  const [ty, tm, td] = today.split('-').map(Number)
  if (!by || !bm || !bd) return undefined
  let age = ty - by
  if (tm < bm || (tm === bm && td < bd)) age--
  return Math.max(age, 0)
}

export interface ClientCreateParts {
  form: ClientFormState
  familyMembers: ClientFamilyMemberInput[]
  /** Sent only when addresses are turned on */
  addresses?: ClientAddressInput[]
  datatables: ClientTemplateDatatable[]
  datatableValues: Record<string, DatatableValues>
}

/**
 * The `POST /clients` body. Fineract stores an entity's name in fullname and a
 * person's in firstname/middlename/lastname, and rejects a request that
 * carries both, so only the fields of the picked legal form are sent.
 */
export const buildClientRequest = ({
  form,
  familyMembers,
  addresses,
  datatables,
  datatableValues,
}: ClientCreateParts): ExtendedPostClientsRequest => {
  const {
    mobileNoCountryCode,
    addSavings,
    savingsProductId,
    firstname,
    middlename,
    lastname,
    fullname,
    genderId,
    isStaff,
    clientNonPersonDetails,
    mobileNo,
    ...rest
  } = form

  const request: ExtendedPostClientsRequest = {
    ...rest,
    locale: CLIENT_LOCALE,
    dateFormat: CLIENT_DATE_FORMAT,
    mobileNo: composeMobileNumber(mobileNoCountryCode, mobileNo) || undefined,
  }

  if (addSavings && savingsProductId) {
    request.savingsProductId = savingsProductId
  }

  if (form.legalFormId === LEGAL_FORM_ENTITY) {
    request.fullname = fullname?.trim() || undefined
    const details = withoutBlanks({
      ...clientNonPersonDetails,
      incorpNumber: clientNonPersonDetails?.incorpNumber?.trim(),
      remarks: clientNonPersonDetails?.remarks?.trim(),
    })
    if (Object.keys(details).length > 0) {
      request.clientNonPersonDetails = {
        ...details,
        locale: CLIENT_LOCALE,
        dateFormat: CLIENT_DATE_FORMAT,
      }
    }
  } else {
    request.firstname = firstname?.trim() || undefined
    request.middlename = middlename?.trim() || undefined
    request.lastname = lastname?.trim() || undefined
    request.genderId = genderId
    request.isStaff = isStaff
  }

  if (familyMembers.length > 0) {
    request.familyMembers = familyMembers.map(member => ({
      ...withoutBlanks(member),
      locale: CLIENT_LOCALE,
      dateFormat: CLIENT_DATE_FORMAT,
    }))
  }

  if (addresses) {
    request.address = addresses.map(address => withoutBlanks(address))
  }

  if (datatables.length > 0) {
    request.datatables = datatables.map(datatable => ({
      registeredTableName: datatable.registeredTableName,
      data: buildDatatablePayload(
        datatable.columnHeaderData ?? [],
        datatableValues[datatable.registeredTableName ?? ''] ?? {}
      ) as { [key: string]: object },
    }))
  }

  return withoutBlanks(request)
}

/** Fineract rejects these outright, so catch them before the request goes out */
export const validateGeneral = (
  form: ClientFormState,
  t: TFunction<'clients'>
): string | null => {
  if (!form.officeId) {
    return t('form.errors.officeRequired')
  }
  if (form.legalFormId === LEGAL_FORM_ENTITY) {
    // Fineract treats a name of only spaces as blank
    if (!form.fullname?.trim()) {
      return t('form.errors.entityNameRequired')
    }
    if (!form.clientNonPersonDetails?.constitutionId) {
      return t('form.errors.constitutionRequired')
    }
  } else if (!form.firstname?.trim() || !form.lastname?.trim()) {
    return t('form.errors.namesRequired')
  }
  if (!form.submittedOnDate) {
    return t('form.errors.submittedOnRequired')
  }
  if (form.submittedOnDate > todayInputValue()) {
    return t('form.errors.submittedOnInFuture')
  }
  if (form.active && !form.activationDate) {
    return t('form.errors.activationDateRequired')
  }
  // The date input's max is not enforced: the stepper submits with a button
  if (
    form.active &&
    form.activationDate &&
    form.activationDate > todayInputValue()
  ) {
    return t('form.errors.activationDateInFuture')
  }
  // Fineract rejects an activation date before the submitted on date
  if (
    form.active &&
    form.activationDate &&
    form.activationDate < form.submittedOnDate
  ) {
    return t('form.errors.activationDateBeforeSubmitted')
  }
  if (form.addSavings && !form.savingsProductId) {
    return t('form.errors.savingsProductRequired')
  }
  return null
}

/** Where loading the address field configuration stands */
export type AddressFieldConfigStatus = 'loading' | 'loaded' | 'error'

/**
 * The Angular app asks for at least one address when addresses are on. No
 * address can be added before the address fields load, so say that instead.
 */
export const validateAddresses = (
  addresses: ClientAddressInput[],
  fieldConfigStatus: AddressFieldConfigStatus,
  t: TFunction<'clients'>
): string | null => {
  if (addresses.length > 0) return null
  if (fieldConfigStatus === 'error') return t('form.errors.addressFieldsFailed')
  if (fieldConfigStatus === 'loading') return t('form.loadingAddressFields')
  return t('form.errors.addressRequired')
}

/** Whether the address has no field filled in */
export const isAddressEmpty = (address: ClientAddressInput) =>
  Object.entries(address).every(
    ([key, value]) =>
      key === 'isActive' ||
      value === undefined ||
      value === null ||
      String(value).trim() === ''
  )

/** Required columns and malformed JSON block the step */
export const validateDatatable = (
  datatable: ClientTemplateDatatable,
  values: DatatableValues,
  t: TFunction<'clients'>
): string | null => {
  const headers = datatable.columnHeaderData ?? []
  const missing = missingRequiredColumns(headers, values)
  if (missing.length > 0) {
    return t('form.errors.datatableRequired', {
      columns: missing.map(formatDatatableLabel).join(', '),
    })
  }
  const invalid = invalidJsonColumns(headers, values)
  if (invalid.length > 0) {
    return t('form.errors.datatableInvalidJson', {
      columns: invalid.map(formatDatatableLabel).join(', '),
    })
  }
  const notWhole = invalidNumberColumns(headers, values, true)
  if (notWhole.length > 0) {
    return t('form.errors.datatableNotWholeNumber', {
      columns: notWhole.map(formatDatatableLabel).join(', '),
    })
  }
  const notNumber = invalidNumberColumns(headers, values, false)
  if (notNumber.length > 0) {
    return t('form.errors.datatableNotNumber', {
      columns: notNumber.map(formatDatatableLabel).join(', '),
    })
  }
  return null
}

/**
 * The number columns whose text is not a number (for Integer, not a whole
 * number that JavaScript holds exactly). The step is not a form, so
 * the input's own `step` and `type` checks never run before Next.
 */
const invalidNumberColumns = (
  headers: ResultsetColumnHeaderData[],
  values: DatatableValues,
  integer: boolean
): string[] =>
  editableColumns(headers)
    .filter(header => {
      const type = header.columnDisplayType
      return integer
        ? type === DisplayType.Integer
        : type === DisplayType.Decimal || type === DisplayType.Float
    })
    .filter(header => {
      const raw = (values[header.columnName ?? ''] ?? '').trim()
      if (!raw) return false
      const value = Number(raw)
      // A whole number past 2^53 - 1 is rounded on the way to JSON, so the
      // request would carry a different number than the one typed
      return integer ? !Number.isSafeInteger(value) : !Number.isFinite(value)
    })
    .map(header => header.columnName as string)

/**
 * Escapes Java reads differently from JavaScript (without flags): `\p{L}`
 * is a letter in Java and a literal "p{L}" here, `\A`, `\Z`, `\z` and `\G`
 * are anchors, `\Q...\E` quotes, `\h`, `\v`, `\R` and `\X` are whitespace and
 * grapheme classes, `\e` and `\a` are control characters, `\0` starts an
 * octal escape and `\x{...}` a code point. `\s` and `\S` are ASCII
 * whitespace in Java but Unicode whitespace here (a non-breaking space
 * included), and Java's `\b` and `\B` follow Unicode letters in some
 * versions, so those are left to Fineract too.
 */
const JAVA_ONLY_ESCAPES = new Set([
  'p',
  'P',
  'A',
  'Z',
  'z',
  'G',
  'Q',
  'E',
  'h',
  'H',
  'v',
  'V',
  'R',
  'X',
  'e',
  'a',
  '0',
  's',
  'S',
  'b',
  'B',
])

/**
 * Whether Java and JavaScript read the pattern the same way, so checking it
 * here gives Fineract's answer. Besides the escapes above, Java has inline
 * flags such as `(?i)`, possessive quantifiers such as `a++`, and class
 * union and intersection (`[a-z[0-9]]`, `[a-z&&[^b]]`), which JavaScript
 * reads differently or not at all.
 */
const isPortablePattern = (pattern: string): boolean => {
  let inClass = false
  let afterQuantifier = false
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i]
    if (char === '\\') {
      const next = pattern[i + 1]
      if (next === undefined || JAVA_ONLY_ESCAPES.has(next)) return false
      if (next === 'x' && pattern[i + 2] === '{') return false
      i++
      afterQuantifier = false
      continue
    }
    if (inClass) {
      if (char === '[' || (char === '&' && pattern[i + 1] === '&')) return false
      if (char === ']') inClass = false
      continue
    }
    if (char === '[') {
      inClass = true
      // A leading ] or ^] is a literal in Java but ends the class here
      if (pattern[i + 1] === ']') return false
      if (pattern[i + 1] === '^' && pattern[i + 2] === ']') return false
      afterQuantifier = false
      continue
    }
    // Only groups, lookaheads and lookbehinds mean the same in both
    if (char === '(' && pattern[i + 1] === '?') {
      const kind = pattern.slice(i + 2, i + 4)
      if (!/^[:=!]|^<[=!]/.test(kind)) return false
    }
    // A + right after a quantifier makes it possessive in Java
    if (char === '+' && afterQuantifier) return false
    afterQuantifier =
      char === '*' || char === '+' || char === '?' || char === '}'
    // A lazy ? after a quantifier is not itself one
    if (char === '?' && i > 0 && '*+?}'.includes(pattern[i - 1])) {
      afterQuantifier = false
    }
  }
  return !inClass
}

/**
 * Whether a value fails a field's `validationRegex`. Fineract checks it with
 * Java's `String.matches`, which has to match the whole value, so the pattern
 * is anchored the same way. A pattern that uses Java-only syntax, that
 * JavaScript cannot read, or that does not finish within the deadline is
 * left to Fineract, so a valid value is never blocked here. The test runs in
 * a worker (`runRegexInWorker`) so a slow pattern cannot freeze the page.
 */
export const failsValidationRegex = async (
  value: string,
  validationRegex?: string,
  run: RegexRunner = runRegexInWorker
): Promise<boolean> => {
  if (!validationRegex || !isPortablePattern(validationRegex)) return false
  const anchored = `^(?:${validationRegex})$`
  try {
    // Compiling cannot hang; only testing can, and that runs in the worker
    new RegExp(anchored)
  } catch {
    return false
  }
  return (await run(anchored, value)) === false
}

/** Whether an address field is turned on in the address field configuration */
export const isAddressFieldEnabled = (
  config: AddressFieldConfiguration[],
  field: string
) => config.some(c => c.field === field && c.isEnabled === true)

/** Whether an address field must be filled in */
export const isAddressFieldMandatory = (
  config: AddressFieldConfiguration[],
  field: string
) =>
  // The Angular app always asks for these two
  field === 'addressType' ||
  field === 'street' ||
  config.some(c => c.field === field && c.isMandatory === true)

/** A code value's name, for the lists and the preview */
export const codeValueName = (
  options: ClientCodeValueOption[] | undefined,
  id: number | undefined
) => (id === undefined ? '' : (options?.find(o => o.id === id)?.name ?? ''))

/** An address as its type and one line of the parts that are filled in */
export const describeAddress = (
  address: ClientAddressInput,
  template?: ClientAddressTemplate | null
) => ({
  type: codeValueName(template?.addressTypeIdOptions, address.addressTypeId),
  text: [
    address.street,
    address.addressLine1,
    address.addressLine2,
    address.addressLine3,
    address.townVillage,
    address.city,
    address.countyDistrict,
    codeValueName(template?.stateProvinceIdOptions, address.stateProvinceId),
    codeValueName(template?.countryIdOptions, address.countryId),
    address.postalCode,
  ]
    .filter(Boolean)
    .join(', '),
})
