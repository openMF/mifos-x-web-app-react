/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AxiosError } from 'axios'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import AppSelect from '@/components/custom/select/AppSelect'
import { Button } from '@/components/ui/button'
import { Plus } from 'lucide-react'
import { CurrencyApi, type CurrencyData } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { captureTarget } from '@/lib/http-client'
import {
  hasPendingCurrencyWrite,
  subscribeCurrencyWrites,
  trackCurrencyWrite,
} from '@/pages/configuration-wizard/currency-write-lock'
import {
  extractCommandId,
  isPendingApprovalResponse,
} from '@/pages/configuration-wizard/maker-checker'
import type { WizardCurrenciesCallbacks } from '@/pages/configuration-wizard/types'

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTrigger,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faTrash } from '@fortawesome/free-solid-svg-icons'

const currenciesApi = new CurrencyApi(getConfiguration())

// Fineract leaves active currencies out of currencyOptions, so keep both lists
// and work out what to offer from what is active now.
const mergeCurrencies = (
  options: CurrencyData[],
  selected: CurrencyData[]
): CurrencyData[] =>
  Array.from(
    new Map(
      [...options, ...selected].map(currency => [currency.code, currency])
    ).values()
  ).sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''))

interface ManageCurrenciesProps {
  wizard?: WizardCurrenciesCallbacks
}

const ManageCurrencies = ({ wizard }: ManageCurrenciesProps = {}) => {
  const { t } = useTranslation(['organization', 'common'])
  const isEmbedded = Boolean(wizard?.embedded)
  const lastCurrencyHintId = useId()
  const [currencies, setCurrencies] = useState<CurrencyData[]>([])
  const [selectedCurrency, setSelectedCurrency] = useState<string>('')
  const [activeCurrencies, setActiveCurrencies] = useState<string[]>(
    wizard?.confirmedUpdate?.codes ?? wizard?.confirmedCodes ?? []
  )
  const [loading, setLoading] = useState(isEmbedded)
  const [loadError, setLoadError] = useState(false)
  const [saving, setSaving] = useState(false)
  const [localMutationError, setLocalMutationError] = useState<string | null>(
    null
  )
  const [localNeedsErrorAck, setLocalNeedsErrorAck] = useState(false)
  const [localNeedsStateReload, setLocalNeedsStateReload] = useState(false)
  const initialTargetRef = useRef(wizard?.target ?? captureTarget())
  const lockTarget = wizard?.target ?? initialTargetRef.current
  const [externalWriteInFlight, setExternalWriteInFlight] = useState(() =>
    hasPendingCurrencyWrite(lockTarget)
  )

  const confirmedCodesRef = useRef<string[]>(wizard?.confirmedCodes ?? [])
  const savingRef = useRef(false)
  const mountedRef = useRef(true)
  const loadRequestIdRef = useRef(0)
  const hasLoadedListRef = useRef(false)
  const wizardRef = useRef(wizard)
  wizardRef.current = wizard
  const fetchInFlightRef = useRef(false)
  const anyExternalInFlight =
    Boolean(isEmbedded && wizard?.inFlight) || externalWriteInFlight
  const inFlightRef = useRef(anyExternalInFlight)
  inFlightRef.current = anyExternalInFlight
  const prevInFlightRef = useRef(anyExternalInFlight)
  const readOverlappedWriteRef = useRef(anyExternalInFlight)
  const activeFetchOverlappedRef = useRef(anyExternalInFlight)
  const [awaitingPostWriteRefresh, setAwaitingPostWriteRefresh] =
    useState(anyExternalInFlight)
  const awaitingPostWriteRefreshRef = useRef(awaitingPostWriteRefresh)
  awaitingPostWriteRefreshRef.current = awaitingPostWriteRefresh
  const appliedConfirmSeqRef = useRef(wizard?.confirmedUpdate?.seq ?? 0)

  useEffect(() => {
    const syncLock = () => {
      if (!mountedRef.current) return
      setExternalWriteInFlight(hasPendingCurrencyWrite(lockTarget))
    }
    syncLock()
    return subscribeCurrencyWrites(lockTarget, syncLock)
  }, [lockTarget])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  // During an active write/post-settle transition, display cached updates visually
  // until the non-overlapping post-settle GET governs confirmedCodesRef.
  useEffect(() => {
    if (!isEmbedded) return
    const update = wizard?.confirmedUpdate
    if (update) {
      if (update.seq <= appliedConfirmSeqRef.current) return
      appliedConfirmSeqRef.current = update.seq
      if (awaitingPostWriteRefreshRef.current || inFlightRef.current) {
        setActiveCurrencies(update.codes)
        setSelectedCurrency(prev =>
          prev && update.codes.includes(prev) ? '' : prev
        )
      }
      return
    }
    if (wizard?.confirmedCodes === undefined) return
    confirmedCodesRef.current = wizard.confirmedCodes
    setActiveCurrencies(wizard.confirmedCodes)
    setSelectedCurrency(prev =>
      prev && wizard.confirmedCodes?.includes(prev) ? '' : prev
    )
  }, [isEmbedded, wizard?.confirmedUpdate, wizard?.confirmedCodes])

  const fetchCurrencies = useCallback(
    async (options?: { background?: boolean }) => {
      const requestId = ++loadRequestIdRef.current
      const startedDuringInFlight =
        inFlightRef.current || hasPendingCurrencyWrite(lockTarget)
      fetchInFlightRef.current = true
      activeFetchOverlappedRef.current = startedDuringInFlight
      if (startedDuringInFlight) {
        readOverlappedWriteRef.current = true
        setAwaitingPostWriteRefresh(true)
      }
      if (isEmbedded) {
        setLoadError(false)
        if (!options?.background) {
          setLoading(true)
        }
      } else {
        setLoadError(false)
      }
      try {
        const api = isEmbedded
          ? new CurrencyApi(
              wizardRef.current?.getApiConfig?.() ?? getConfiguration()
            )
          : currenciesApi
        const res = await api.retrieveCurrencies()
        if (!mountedRef.current || requestId !== loadRequestIdRef.current) {
          return
        }
        if (
          !Array.isArray(res.data?.currencyOptions) ||
          !Array.isArray(res.data?.selectedCurrencyOptions)
        ) {
          throw new Error('Invalid currencies response')
        }
        fetchInFlightRef.current = false
        setCurrencies(
          mergeCurrencies(
            res.data.currencyOptions,
            res.data.selectedCurrencyOptions
          )
        )
        const overlapped =
          startedDuringInFlight ||
          activeFetchOverlappedRef.current ||
          inFlightRef.current ||
          hasPendingCurrencyWrite(lockTarget)
        if (overlapped) {
          readOverlappedWriteRef.current = true
          setAwaitingPostWriteRefresh(true)
          if (isEmbedded && !hasLoadedListRef.current) {
            setLoading(true)
          }
        } else {
          const serverActive = res.data.selectedCurrencyOptions
            .map(c => c.code ?? '')
            .filter(Boolean)
          hasLoadedListRef.current = true
          confirmedCodesRef.current = serverActive
          setActiveCurrencies(serverActive)
          readOverlappedWriteRef.current = false
          setAwaitingPostWriteRefresh(false)
          setLocalNeedsStateReload(false)
          wizardRef.current?.onStateReconciled?.()
          if (isEmbedded) {
            setLoading(false)
          }
        }
      } catch (err) {
        console.error('Failed to fetch currencies', err)
        if (!mountedRef.current || requestId !== loadRequestIdRef.current) {
          return
        }
        fetchInFlightRef.current = false
        if (
          isEmbedded &&
          wizardRef.current?.canSubmit &&
          !wizardRef.current.canSubmit()
        ) {
          return
        }
        setLoadError(true)
        if (isEmbedded) {
          setLoading(false)
        }
      }
    },
    [isEmbedded, lockTarget]
  )

  useEffect(() => {
    fetchCurrencies()
  }, [fetchCurrencies])

  useEffect(() => {
    const currentlyInFlight = anyExternalInFlight
    if (currentlyInFlight && fetchInFlightRef.current) {
      readOverlappedWriteRef.current = true
      activeFetchOverlappedRef.current = true
      setAwaitingPostWriteRefresh(true)
    }
    const settledOverlap =
      prevInFlightRef.current &&
      !currentlyInFlight &&
      readOverlappedWriteRef.current
    prevInFlightRef.current = currentlyInFlight

    if (settledOverlap) {
      readOverlappedWriteRef.current = false
      fetchCurrencies({ background: hasLoadedListRef.current })
    }
  }, [anyExternalInFlight, fetchCurrencies])

  // The picker stays usable during a save, so keep a newer pick
  const clearAddedSelection = () =>
    setSelectedCurrency(prev => (prev === selectedCurrency ? '' : prev))

  const commitWizardUpdate = async (
    updatedList: string[],
    clearSelectionOnAccept: boolean
  ) => {
    if (
      savingRef.current ||
      wizard?.inFlight ||
      awaitingPostWriteRefreshRef.current ||
      wizard?.locked ||
      wizard?.needsStateReload ||
      localNeedsStateReload
    ) {
      return
    }
    if (wizard?.canSubmit && !wizard.canSubmit()) {
      return
    }
    savingRef.current = true
    setSaving(true)
    setLocalMutationError(null)
    setLocalNeedsErrorAck(false)
    wizard?.onClearError?.()

    const previousConfirmed = [...confirmedCodesRef.current]
    const sendRequest = () => {
      const api = new CurrencyApi(
        wizard?.getApiConfig?.() ?? getConfiguration()
      )
      return api.updateCurrencies({ currencies: updatedList })
    }
    const toResult = (response: { data?: unknown }) => {
      const pendingApproval = isPendingApprovalResponse(response.data)
      return {
        pendingApproval,
        commandId: extractCommandId(response.data),
        confirmedCodes: pendingApproval ? previousConfirmed : updatedList,
      }
    }

    try {
      if (wizard?.executeMutation) {
        const attempt = await wizard.executeMutation(sendRequest, toResult)
        if (attempt.aborted || !mountedRef.current) return
        const result = toResult(attempt.data as { data?: unknown })
        if (result.pendingApproval) {
          setActiveCurrencies(previousConfirmed)
        } else {
          confirmedCodesRef.current = updatedList
          setActiveCurrencies(updatedList)
          if (clearSelectionOnAccept) {
            clearAddedSelection()
          }
        }
        return
      }

      const response = await sendRequest()
      if (!mountedRef.current) return
      if (wizard?.canSubmit && !wizard.canSubmit()) {
        return
      }

      const result = toResult(response)
      if (result.pendingApproval) {
        // Under Maker-Checker the current confirmed currency list has not changed.
        setActiveCurrencies(previousConfirmed)
        wizard?.onSuccess?.(result)
        return
      }

      confirmedCodesRef.current = updatedList
      setActiveCurrencies(updatedList)
      if (clearSelectionOnAccept) {
        clearAddedSelection()
      }
      wizard?.onSuccess?.(result)
    } catch (err) {
      console.error(
        'Failed to update currencies',
        (err as AxiosError).response?.status
      )
      if (!mountedRef.current) return
      setActiveCurrencies(previousConfirmed)
      setLocalNeedsStateReload(true)
      if (!wizard?.executeMutation) {
        setLocalMutationError(
          t('configurationWizard.forms.currenciesSaveError')
        )
        setLocalNeedsErrorAck(true)
      }
    } finally {
      savingRef.current = false
      if (mountedRef.current) {
        setSaving(false)
      }
    }
  }

  // add selected currency
  const handleAddCurrency = async () => {
    if (!selectedCurrency) return
    if (isEmbedded) {
      if (
        savingRef.current ||
        wizard?.inFlight ||
        awaitingPostWriteRefreshRef.current ||
        wizard?.locked ||
        wizard?.needsStateReload ||
        localNeedsStateReload
      ) {
        return
      }
      if (confirmedCodesRef.current.includes(selectedCurrency)) return
      const updated = [...confirmedCodesRef.current, selectedCurrency]
      await commitWizardUpdate(updated, true)
      return
    }

    if (
      savingRef.current ||
      hasPendingCurrencyWrite(lockTarget) ||
      awaitingPostWriteRefreshRef.current ||
      localNeedsStateReload ||
      activeCurrencies.includes(selectedCurrency)
    ) {
      return
    }
    const prev = [...activeCurrencies]
    const updated = [...activeCurrencies, selectedCurrency]
    savingRef.current = true
    setSaving(true)
    setActiveCurrencies(updated)
    let releaseCurrencyLock: (() => void) | undefined
    try {
      const putPromise = currenciesApi.updateCurrencies({ currencies: updated })
      releaseCurrencyLock = trackCurrencyWrite(lockTarget, putPromise)
      await putPromise
      releaseCurrencyLock()
      confirmedCodesRef.current = updated
      clearAddedSelection()
    } catch (e) {
      releaseCurrencyLock?.()
      console.error('Failed to add currency', e)
      if (!mountedRef.current) return
      inFlightRef.current =
        Boolean(isEmbedded && wizardRef.current?.inFlight) ||
        hasPendingCurrencyWrite(lockTarget)
      setActiveCurrencies(prev)
      setLocalNeedsStateReload(true)
      if (!inFlightRef.current) {
        readOverlappedWriteRef.current = false
        setAwaitingPostWriteRefresh(false)
      }
      void fetchCurrencies({ background: true })
    } finally {
      releaseCurrencyLock?.()
      savingRef.current = false
      if (mountedRef.current) {
        setSaving(false)
      }
    }
  }

  // delete selected currency
  const handleDeleteCurrency = async (code: string) => {
    if (isEmbedded) {
      if (
        savingRef.current ||
        wizard?.inFlight ||
        awaitingPostWriteRefreshRef.current ||
        wizard?.locked ||
        wizard?.needsStateReload ||
        localNeedsStateReload
      ) {
        return
      }
      const updated = confirmedCodesRef.current.filter(c => c !== code)
      await commitWizardUpdate(updated, false)
      return
    }

    if (
      savingRef.current ||
      hasPendingCurrencyWrite(lockTarget) ||
      awaitingPostWriteRefreshRef.current ||
      localNeedsStateReload
    ) {
      return
    }
    const prev = [...activeCurrencies]
    const updated = activeCurrencies.filter(c => c !== code)
    savingRef.current = true
    setSaving(true)
    setActiveCurrencies(updated)
    let releaseCurrencyLock: (() => void) | undefined
    try {
      const putPromise = currenciesApi.updateCurrencies({ currencies: updated })
      releaseCurrencyLock = trackCurrencyWrite(lockTarget, putPromise)
      await putPromise
      releaseCurrencyLock()
      confirmedCodesRef.current = updated
    } catch (e) {
      releaseCurrencyLock?.()
      console.error('Failed to delete currency', e)
      if (!mountedRef.current) return
      inFlightRef.current =
        Boolean(isEmbedded && wizardRef.current?.inFlight) ||
        hasPendingCurrencyWrite(lockTarget)
      setActiveCurrencies(prev)
      setLocalNeedsStateReload(true)
      if (!inFlightRef.current) {
        readOverlappedWriteRef.current = false
        setAwaitingPostWriteRefresh(false)
      }
      void fetchCurrencies({ background: true })
    } finally {
      releaseCurrencyLock?.()
      savingRef.current = false
      if (mountedRef.current) {
        setSaving(false)
      }
    }
  }

  const offeredCurrencies = currencies.filter(
    c => !activeCurrencies.includes(c.code ?? '')
  )
  // An active currency is no longer offered, so it cannot stay picked
  const pickedCurrency = activeCurrencies.includes(selectedCurrency)
    ? ''
    : selectedCurrency
  // Fineract rejects an empty currency list
  const isLastCurrency = activeCurrencies.length === 1
  const isMutating = saving || anyExternalInFlight
  const isRefreshingPostWrite = Boolean(!isMutating && awaitingPostWriteRefresh)
  const isBusy = isMutating || isRefreshingPostWrite
  const mutationError = isEmbedded
    ? (wizard?.pendingError ?? localMutationError)
    : localMutationError
  const needsErrorAck = isEmbedded
    ? Boolean(wizard?.needsErrorAck || localNeedsErrorAck)
    : localNeedsErrorAck
  const needsStateReload = isEmbedded
    ? Boolean(wizard?.needsStateReload || localNeedsStateReload)
    : localNeedsStateReload
  const controlsLocked =
    isBusy || Boolean(isEmbedded && wizard?.locked) || needsStateReload
  const canKeepExisting =
    isEmbedded &&
    !loading &&
    !loadError &&
    !wizard?.hasSavedInRun &&
    !wizard?.locked &&
    !isBusy &&
    !needsErrorAck &&
    !needsStateReload
  const canContinue =
    isEmbedded &&
    !loading &&
    !loadError &&
    !isBusy &&
    !needsErrorAck &&
    !needsStateReload &&
    Boolean(wizard?.hasSavedInRun || wizard?.locked)

  const content =
    isEmbedded && loading ? (
      <div className="rounded-md border bg-white p-6 dark:bg-zinc-900">
        <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">
          {isMutating
            ? t('configurationWizard.forms.saving')
            : t('configurationWizard.forms.loadingCurrencies')}
        </p>
      </div>
    ) : isEmbedded && loadError ? (
      <div className="space-y-4 rounded-md border bg-white p-6 dark:bg-zinc-900">
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {t('configurationWizard.forms.currenciesLoadError')}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              void fetchCurrencies()
            }}
          >
            {t('configurationWizard.actions.retry')}
          </Button>
        </div>
      </div>
    ) : (
      <>
        {isEmbedded && wizard?.locked && (
          <div
            role="status"
            className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
          >
            {t('configurationWizard.reasons.currenciesLocked')}
          </div>
        )}

        {isEmbedded && mutationError && (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
          >
            <span>{mutationError}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setLocalNeedsErrorAck(false)
                setLocalMutationError(null)
                wizard?.onAcknowledgeError?.()
                if (needsStateReload) {
                  void fetchCurrencies()
                }
              }}
            >
              {t('configurationWizard.actions.acknowledgeError')}
            </Button>
          </div>
        )}

        {!isEmbedded && loadError && (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
          >
            <span>{t('configurationWizard.forms.currenciesLoadError')}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void fetchCurrencies()
              }}
            >
              {t('configurationWizard.actions.retry')}
            </Button>
          </div>
        )}

        {isBusy && !loadError && (
          <p
            role="status"
            className="mb-4 text-sm text-zinc-600 dark:text-zinc-400"
          >
            {isRefreshingPostWrite
              ? t('configurationWizard.forms.loadingCurrencies')
              : t('configurationWizard.forms.saving')}
          </p>
        )}

        {/* currency select + add button */}
        <div className="bg-white dark:bg-zinc-900 rounded-md border p-4 mb-6 flex items-end gap-4">
          <div className="flex-1">
            <AppSelect
              selectLabel={
                isEmbedded
                  ? t('configurationWizard.forms.currencyLabel')
                  : 'Currency*'
              }
              selectValue={pickedCurrency}
              selectOnChange={val => setSelectedCurrency(val)}
              selectPlaceholder={
                isEmbedded
                  ? t('configurationWizard.forms.currencyPlaceholder')
                  : 'Select Currency'
              }
              selectOptions={offeredCurrencies.map(c => ({
                id: c.code ?? '',
                name: c.name ?? c.code ?? 'Unknown',
              }))}
            />
          </div>
          <Button
            type="button"
            onClick={handleAddCurrency}
            className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
            disabled={controlsLocked || !pickedCurrency}
            aria-label={
              isEmbedded
                ? t('configurationWizard.forms.addCurrency')
                : 'Add currency'
            }
          >
            <Plus />
          </Button>
        </div>

        {/* active currencies list with delete confirmation */}
        <div className="bg-white dark:bg-zinc-900 rounded-md border">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4">
            {activeCurrencies.map(code => (
              <div key={code} className="flex items-center gap-3">
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      type="button"
                      disabled={controlsLocked || isLastCurrency}
                      aria-describedby={
                        isLastCurrency ? lastCurrencyHintId : undefined
                      }
                      className="bg-red-600 hover:bg-red-700 text-white"
                    >
                      <FontAwesomeIcon icon={faTrash} className="mr-2" />
                      {isEmbedded ? t('common:actions.delete') : 'Delete'}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>
                        {isEmbedded
                          ? t('configurationWizard.forms.deleteCurrencyTitle')
                          : 'Delete Currency'}
                      </AlertDialogTitle>
                      <AlertDialogDescription>
                        {isEmbedded ? (
                          t('configurationWizard.forms.deleteCurrencyConfirm', {
                            code,
                          })
                        ) : (
                          <>
                            Are you sure you want to delete{' '}
                            <strong>{code}</strong>?
                          </>
                        )}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel className="cursor-pointer">
                        {isEmbedded ? t('common:actions.cancel') : 'Cancel'}
                      </AlertDialogCancel>
                      <AlertDialogAction
                        className="bg-red-600 hover:bg-red-700 text-white cursor-pointer"
                        onClick={() => handleDeleteCurrency(code)}
                      >
                        {isEmbedded
                          ? t('configurationWizard.forms.confirmAction')
                          : 'Confirm'}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
                <span className="font-medium">{code}</span>
              </div>
            ))}
          </div>
          {isLastCurrency && (
            <p
              id={lastCurrencyHintId}
              className="px-4 pb-4 text-sm text-zinc-600 dark:text-zinc-400"
            >
              {t('configurationWizard.forms.lastCurrencyHint')}
            </p>
          )}
        </div>

        {isEmbedded && (
          <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => wizard?.onCancel?.()}
            >
              {t('common:actions.cancel')}
            </Button>
            {canKeepExisting && (
              <Button
                type="button"
                variant="outline"
                onClick={() => wizard?.onKeepExisting?.()}
              >
                {t('configurationWizard.actions.keepExisting')}
              </Button>
            )}
            <Button
              type="button"
              disabled={!canContinue}
              className="bg-[#1074b9] text-white hover:bg-[#0e6aa5]"
              onClick={() => wizard?.onContinue?.()}
            >
              {t('configurationWizard.actions.continue')}
            </Button>
          </div>
        )}
      </>
    )

  if (isEmbedded) {
    return content
  }

  return (
    <div className="min-h-screen px-6 py-10 bg-gray-50 dark:bg-zinc-900">
      <AppBreadCrumbs
        items={[
          { label: 'Home', href: '/home' },
          { label: 'Organization', href: '/organization' },
          { label: 'Currency Configuration', href: '/organization/currencies' },
          { label: 'Manage Currencies', current: true },
        ]}
      />

      <h2 className="text-2xl font-semibold mb-6">Manage Currencies</h2>

      {content}
    </div>
  )
}

export default ManageCurrencies
