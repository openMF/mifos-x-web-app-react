/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { AxiosError } from 'axios'

import type { RouteSuccessState } from '@/components/custom/route-success-message/RouteSuccessMessage'
import {
  ClientApi,
  type GetClientsClientIdResponse,
  type PostClientsClientIdRequest,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'

export const clientApi = new ClientApi(getConfiguration())

type ClientApiErrorResponse = {
  defaultUserMessage?: string
  errors?: Array<{ defaultUserMessage?: string }>
}

/** Fineract's reason for refusing a request, or `fallback` */
export const fineractMessage = (err: unknown, fallback: string) => {
  const data = (err as AxiosError<ClientApiErrorResponse>).response?.data
  return (
    data?.errors?.[0]?.defaultUserMessage ||
    data?.defaultUserMessage ||
    fallback
  )
}

/**
 * Fineract sends the office a client is being transferred to and its closing
 * date; the generated type leaves them out (see ISSUES.md).
 */
export type ActionClient = GetClientsClientIdResponse & {
  transferToOfficeId?: number
  timeline?: GetClientsClientIdResponse['timeline'] & {
    closedOnDate?: number[]
  }
}

/**
 * Loads the client of an action page and sends its command. A client that does
 * not have the status the action is for is sent back to its page.
 */
export const useClientAction = (requiredStatus: number) => {
  const { id } = useParams()
  const navigate = useNavigate()
  const { t } = useTranslation('clients')

  const [client, setClient] = useState<ActionClient>()
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const backToClient = () => navigate(`/clients/${id}/general`)

  // A command that ends after the user has left the page must not move them
  const isOpen = useRef(true)
  useEffect(() => {
    isOpen.current = true
    return () => {
      isOpen.current = false
    }
  }, [])

  useEffect(() => {
    let stale = false
    setClient(undefined)
    setError(null)

    const fetchClient = async () => {
      try {
        const res = await clientApi.retrieveOne11(Number(id))
        if (stale) return
        if (res.data.status?.id !== requiredStatus) {
          navigate(`/clients/${id}/general`, { replace: true })
          return
        }
        setClient(res.data as ActionClient)
      } catch (err) {
        if (!stale) {
          console.error('Failed to fetch client', err)
          setError(t('errors.failedFetchClient'))
        }
      }
    }
    fetchClient()

    return () => {
      stale = true
    }
  }, [id, requiredStatus, navigate, t])

  const submit = async (
    command: string,
    payload: object,
    successMessage: string,
    failureMessage: string
  ) => {
    setSubmitting(true)
    setError(null)
    try {
      await clientApi.activate1(
        Number(id),
        payload as PostClientsClientIdRequest,
        command
      )
      if (!isOpen.current) return
      const state: RouteSuccessState = { successMessage }
      navigate(`/clients/${id}/general`, { state })
    } catch (err) {
      if (!isOpen.current) return
      setError(fineractMessage(err, failureMessage))
      setSubmitting(false)
    }
  }

  return { id, client, error, setError, submitting, submit, backToClient }
}
