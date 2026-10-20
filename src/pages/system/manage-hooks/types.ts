/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { AxiosError } from 'axios'

export type HookEvent = { entityName: string; actionName: string }

/** GET /hooks and GET /hooks/{id} */
export type Hook = {
  id?: number
  /** The template, e.g. Web or SMS Bridge */
  name?: string
  displayName?: string
  isActive?: boolean
  events?: HookEvent[]
  config?: Array<{ fieldName: string; fieldValue?: string }>
}

export type SchemaField = {
  fieldName: string
  fieldType?: string
  optional?: boolean
  placeholder?: string
}

/** GET /hooks/template */
export type HooksTemplate = {
  templates?: Array<{ id?: number; name: string; schema: SchemaField[] }>
  groupings?: Array<{
    name: string
    entities: Array<{ name: string; actions: string[] }>
  }>
}

/** The body of POST /hooks and PUT /hooks/{id} */
export type HookPayload = {
  name: string
  displayName: string
  isActive: boolean
  events: HookEvent[]
  config: Record<string, string>
}

type ApiErrorResponse = {
  defaultUserMessage?: string
  errors?: Array<{
    defaultUserMessage?: string
    args?: Array<{ value?: unknown }>
    userMessageGlobalisationCode?: string
  }>
}

/** The server's message for a failed request, if it sent one */
export const apiErrorMessage = (err: unknown): string | undefined => {
  const data = (err as AxiosError<ApiErrorResponse>).response?.data
  const first = data?.errors?.[0]
  // e.g. "required.config.field.not.provided" names the field in args
  if (first?.userMessageGlobalisationCode?.includes('config.field')) {
    const base = first.defaultUserMessage || data?.defaultUserMessage
    if (base) {
      const field = first.args?.[0]?.value
      return field ? `${base} (${field})` : base
    }
  }
  return first?.defaultUserMessage || data?.defaultUserMessage || undefined
}

/**
 * A failed request: the server's message, or the key of the translated
 * fallback (organization:hooks.errors.*), so effects need not depend on t.
 */
export type HookRequestError = {
  message?: string
  fallback:
    | 'create'
    | 'delete'
    | 'loadHook'
    | 'loadHooks'
    | 'loadTemplates'
    | 'update'
}

/** SHAREACCOUNT -> Shareaccount, loan_reschedule -> Loan Reschedule */
export const humanize = (code?: string) =>
  (code ?? '')
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')

/** Config fields that hold a credential (e.g. SMS Provider Token): never shown */
export const isSecretField = (fieldName: string) =>
  /token|password|secret|api key/i.test(fieldName)

/** The setting that says how Fineract sends the event */
export const CONTENT_TYPE_FIELD = 'Content Type'

/** The only content types Fineract accepts (HookWritePlatformServiceImpl) */
export const CONTENT_TYPES = ['json', 'form']

/**
 * The form's starting settings for a hook. Fineract takes the content type in
 * any case and does not check it on update, so it is matched to one of
 * CONTENT_TYPES, or left empty for the user to choose.
 */
export const initialConfig = (hook?: Hook): Record<string, string> =>
  Object.fromEntries(
    (hook?.config ?? []).map(({ fieldName, fieldValue = '' }) => {
      if (fieldName !== CONTENT_TYPE_FIELD) return [fieldName, fieldValue]
      const type = fieldValue.trim().toLowerCase()
      return [fieldName, CONTENT_TYPES.includes(type) ? type : '']
    })
  )

/** The first required setting of the template's schema that is still empty */
export const firstMissingField = (
  schema: SchemaField[],
  config: Record<string, string>
) => schema.find(f => !f.optional && !(config[f.fieldName] ?? '').trim())

/** The Message Gateway setting that Fineract reads as an integer */
export const PROVIDER_ID_FIELD = 'SMS Provider Id'

const MAX_JAVA_INT = 2147483647

/**
 * The provider id setting when it is not a positive integer. Fineract saves
 * any text and only parses it when the hook fires (MessageGatewayHookProcessor),
 * so a bad id would fail then, not on save.
 */
export const invalidProviderId = (
  schema: SchemaField[],
  config: Record<string, string>
) =>
  schema.find(f => {
    if (f.fieldName !== PROVIDER_ID_FIELD) return false
    const value = (config[f.fieldName] ?? '').trim()
    if (!value) return false
    return (
      !/^\d+$/.test(value) || Number(value) < 1 || Number(value) > MAX_JAVA_INT
    )
  })

/**
 * The config sent to Fineract: only the chosen template's fields (values
 * kept from another template are dropped), trimmed, empty optional ones
 * left out.
 */
export const hookConfigPayload = (
  schema: SchemaField[],
  config: Record<string, string>
): Record<string, string> =>
  Object.fromEntries(
    schema
      .map(f => [f.fieldName, (config[f.fieldName] ?? '').trim()])
      .filter(([, v]) => v !== '')
  )

/** True when the event is already in the list */
export const hasEvent = (events: HookEvent[], event: HookEvent) =>
  events.some(
    e => e.entityName === event.entityName && e.actionName === event.actionName
  )
