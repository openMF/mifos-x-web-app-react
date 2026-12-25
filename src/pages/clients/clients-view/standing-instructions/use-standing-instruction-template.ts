/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'
import { isAxiosError } from 'axios'

import { StandingInstructionsApi } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  dropMissingSelections,
  isClientId,
  templateParams,
  type StandingInstructionForm,
  type StandingInstructionTemplate,
  type TemplateQuery,
} from './standing-instruction-form'

const standingInstructionsApi = new StandingInstructionsApi(getConfiguration())

export const REQUEST_TIMEOUT = 30_000

type FineractError = {
  defaultUserMessage?: string
  errors?: { defaultUserMessage?: string }[]
}

/** Fineract's own words about a refused request, when it gave any */
export const fineractMessage = (error: unknown): string | undefined => {
  if (!isAxiosError<FineractError>(error)) return undefined
  const { errors, defaultUserMessage } = error.response?.data ?? {}
  return (
    errors
      ?.map(item => item.defaultUserMessage)
      .filter(Boolean)
      .join(' ') || defaultUserMessage
  )
}

type Loaded = {
  template: StandingInstructionTemplate
  /** The choices the account lists were loaded for */
  choices: TemplateQuery
}

/**
 * The choices Fineract offers for the form, loaded again whenever a selection
 * they depend on changes. Selections that are no longer offered are cleared.
 */
export const useStandingInstructionTemplate = (
  clientId: string,
  form: StandingInstructionForm,
  setForm: Dispatch<SetStateAction<StandingInstructionForm>>
) => {
  const {
    fromAccountType,
    fromAccountId,
    toOfficeId,
    toClientId,
    toAccountId,
    toAccountType,
    transferType,
  } = form
  // Changes only when a part of the form the server is asked about changes
  const query = useMemo<TemplateQuery>(
    () => ({
      fromAccountType,
      fromAccountId,
      toOfficeId,
      toClientId,
      toAccountId,
      toAccountType,
      transferType,
    }),
    [
      fromAccountType,
      fromAccountId,
      toOfficeId,
      toClientId,
      toAccountId,
      toAccountType,
      transferType,
    ]
  )

  const [loaded, setLoaded] = useState<Loaded>()
  const [client, setClient] =
    useState<StandingInstructionTemplate['fromClient']>()
  const [settled, setSettled] = useState<{
    query: TemplateQuery
    failed: boolean
    reason?: string
  }>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!isClientId(clientId)) return
    // A reply to choices that have since changed is ignored
    let cancelled = false
    const controller = new AbortController()

    const load = async () => {
      try {
        const res = await standingInstructionsApi.template6(
          ...templateParams(query, clientId),
          { signal: controller.signal, timeout: REQUEST_TIMEOUT }
        )
        if (cancelled) return
        const template = res.data as unknown as StandingInstructionTemplate
        setLoaded({ template, choices: query })
        // A reply asked for without a from account type names no client
        if (template.fromClient) setClient(template.fromClient)
        setForm(current => dropMissingSelections(current, template))
        setSettled({ query, failed: false })
      } catch (err) {
        if (cancelled) return
        // The error is not logged whole: it holds the request's credentials
        console.error('Failed to load the standing instruction choices')
        setSettled({ query, failed: true, reason: fineractMessage(err) })
      }
    }
    void load()

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [query, clientId, attempt, setForm])

  const current = settled?.query === query ? settled : undefined

  return {
    template: loaded?.template,
    choices: loaded?.choices,
    client,
    /** The choices on screen do not yet match the selections */
    stale: !current || current.failed,
    failed: Boolean(current?.failed),
    /** Why Fineract refused the last load, when it said */
    failureReason: current?.reason,
    retry: () => {
      setSettled(undefined)
      setAttempt(n => n + 1)
    },
  }
}
