/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

import { OfficesApi, type GetOfficesResponse } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'

import type { WizardFormCallbacks } from './types'

/**
 * Loads offices on mount and reports wizard prerequisite status (`loading`,
 * `empty`, `error`, `ready`) while guarding against stale responses.
 */
export const useWizardOffices = (
  wizard: WizardFormCallbacks | undefined,
  defaultApi: OfficesApi
) => {
  const isEmbedded = Boolean(wizard?.embedded)
  const [offices, setOffices] = useState<GetOfficesResponse[]>([])
  const [loadingOffices, setLoadingOffices] = useState(isEmbedded)
  const mountedRef = useRef(true)
  const loadRequestIdRef = useRef(0)
  const wizardRef = useRef(wizard)
  wizardRef.current = wizard

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const loadOffices = useCallback(async () => {
    const requestId = ++loadRequestIdRef.current
    const callbacks = wizardRef.current
    if (callbacks?.embedded) {
      setLoadingOffices(true)
      callbacks.onOfficesStatus?.('loading')
    }
    try {
      const api = callbacks?.embedded
        ? new OfficesApi(callbacks.getApiConfig?.() ?? getConfiguration())
        : defaultApi
      const response = await api.retrieveOffices()
      if (!mountedRef.current || requestId !== loadRequestIdRef.current) return
      const rawOffices = response.data || []
      const selectable = rawOffices.filter(o => o.id != null)
      setOffices(callbacks?.embedded ? selectable : rawOffices)
      if (callbacks?.embedded) {
        setLoadingOffices(false)
        callbacks.onOfficesStatus?.(
          selectable.length === 0 ? 'empty' : 'ready',
          loadOffices
        )
      }
    } catch (err) {
      console.error('Failed to fetch offices', err)
      if (!mountedRef.current || requestId !== loadRequestIdRef.current) return
      if (callbacks?.embedded) {
        setLoadingOffices(false)
        callbacks.onOfficesStatus?.('error', loadOffices)
      }
    }
  }, [defaultApi])

  useEffect(() => {
    loadOffices()
  }, [loadOffices])

  return {
    offices,
    loadingOffices,
    mountedRef,
  }
}
