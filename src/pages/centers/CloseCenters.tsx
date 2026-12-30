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
import { Calendar } from 'lucide-react'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import type { RouteSuccessState } from '@/components/custom/route-success-message/RouteSuccessMessage'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { CentersApi, type PostCentersCenterIdRequest } from '@/fineract-api'
import { todayInputValue } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  type ExtendedCenterResponse,
  type NarrationOption,
  type CenterApiErrorResponse,
  isCenterClosed,
  isCenterPending,
  toDateInput,
} from './center-types'

const centersApi = new CentersApi(getConfiguration())

/**
 * Closes an active or pending center (POST /centers/{id}?command=close),
 * matching the "Close" action in Mifos X.
 */
const CloseCenters = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const { t } = useTranslation('centers')
  const { t: tc } = useTranslation('common')

  const [center, setCenter] = useState<ExtendedCenterResponse>()
  const [reasons, setReasons] = useState<NarrationOption[]>([])
  const [loadingReasons, setLoadingReasons] = useState(true)
  const [reasonsError, setReasonsError] = useState<string | null>(null)
  const [closureDate, setClosureDate] = useState('')
  const [dateFocused, setDateFocused] = useState(false)
  const dateInputRef = useRef<HTMLInputElement>(null)
  const [closureReasonId, setClosureReasonId] = useState<string>('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const fetchCenter = async () => {
      try {
        const res = await centersApi.retrieveOne14(Number(id))
        setCenter(res.data as ExtendedCenterResponse)
      } catch (err) {
        console.error('Failed to fetch center', err)
        setError(t('errors.failedFetchCenter'))
      }
    }
    if (id) {
      fetchCenter()
    }
  }, [id, t])

  // Guard: already-closed centers cannot be closed again.
  useEffect(() => {
    if (center && isCenterClosed(center)) {
      navigate(`/centers/${id}/general`, { replace: true })
    }
  }, [center, id, navigate])

  useEffect(() => {
    const fetchReasons = async () => {
      try {
        setLoadingReasons(true)
        setReasonsError(null)
        const res = await centersApi.retrieveTemplate6('close')
        const data = res.data as {
          closureReasons?: NarrationOption[]
          narrations?: NarrationOption[]
        }
        const reasonList = data?.closureReasons ?? data?.narrations ?? []
        setReasons(reasonList)
      } catch (err) {
        console.error('Failed to fetch closure reasons', err)
        setReasonsError(t('close.errors.failedFetchReasons'))
      } finally {
        setLoadingReasons(false)
      }
    }
    fetchReasons()
  }, [t])

  const today = todayInputValue()
  // Fineract rejects a closure date before the center's submission (Pending)
  // or activation (Active) date. Choose by status first so a Pending center
  // that happens to carry an activation date still validates against submission.
  const isPending = isCenterPending(center)
  const activatedOnDate =
    toDateInput(center?.timeline?.activatedOnDate) ||
    toDateInput(center?.activationDate)
  const submittedOnDate = toDateInput(center?.timeline?.submittedOnDate)
  const useSubmittedOnDate = isPending || !activatedOnDate
  const minDate = useSubmittedOnDate ? submittedOnDate : activatedOnDate

  const backToCenter = () => navigate(`/centers/${id}/general`)

  const validate = (): string | null => {
    if (!closureDate) return t('close.errors.dateRequired')
    if (closureDate > today) return t('close.errors.dateInFuture')
    if (minDate && closureDate < minDate) {
      return useSubmittedOnDate
        ? t('close.errors.dateBeforeSubmitted')
        : t('close.errors.dateBeforeActivated')
    }
    if (!closureReasonId) {
      return t('close.errors.reasonRequired')
    }
    return null
  }

  const onSubmit = async () => {
    const message = validate()
    if (message) {
      setError(message)
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const payload: PostCentersCenterIdRequest = {
        closureDate,
        closureReasonId: Number(closureReasonId),
        dateFormat: 'yyyy-MM-dd',
        locale: 'en',
      }
      await centersApi.activate2(Number(id), payload, 'close')
      const state: RouteSuccessState = {
        successMessage: t('success.centerClosed'),
      }
      navigate(`/centers/${id}/general`, { state })
    } catch (err) {
      const data = (err as AxiosError<CenterApiErrorResponse>).response?.data
      setError(
        data?.errors?.[0]?.defaultUserMessage ||
          data?.defaultUserMessage ||
          t('errors.failedCloseCenter')
      )
    } finally {
      setSubmitting(false)
    }
  }

  const showDateFloating = dateFocused || Boolean(closureDate)
  const showReasonFloating = Boolean(closureReasonId)
  const showNoReasons = !loadingReasons && !reasonsError && reasons.length === 0

  return (
    <div className="min-h-screen px-6 py-10">
      <AppBreadCrumbs
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/centers' },
          {
            label: center?.name ?? '',
            href: `/centers/${id}/general`,
          },
          { label: t('close.breadcrumb'), current: true },
        ]}
      />

      <div className="max-w-3xl mx-auto">
        <div className="mt-6 bg-white dark:bg-zinc-900 rounded border border-zinc-200 dark:border-zinc-700 shadow-[0_1px_4px_rgba(0,0,0,0.12)] px-5 py-4">
          <div className="space-y-6">
            <div>
              <div
                onClick={() => dateInputRef.current?.focus()}
                className="relative h-14 rounded-t-sm bg-[#f5f5f5] hover:bg-[#ededed] dark:bg-zinc-800 dark:hover:bg-zinc-700/80 border-b border-neutral-500 dark:border-zinc-400 transition-colors focus-within:border-b-2 focus-within:border-[#0e77b7]"
              >
                <Label
                  htmlFor="closureDate"
                  className={`pointer-events-none absolute left-4 font-normal text-neutral-600 dark:text-zinc-300 transition-all duration-150 ${
                    showDateFloating
                      ? 'top-1.5 text-xs'
                      : 'top-1/2 -translate-y-1/2 text-[15px]'
                  }`}
                >
                  {t('close.labelClosedOnDate')}
                </Label>
                <Input
                  ref={dateInputRef}
                  id="closureDate"
                  type="date"
                  required
                  min={minDate || undefined}
                  max={today}
                  value={closureDate}
                  onFocus={() => setDateFocused(true)}
                  onBlur={() => setDateFocused(false)}
                  onChange={e => {
                    setClosureDate(e.target.value)
                    setError(null)
                  }}
                  className={`h-full w-full rounded-none border-0 bg-transparent pl-4 pr-11 pt-5 pb-1 text-[15px] shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 dark:bg-transparent [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:right-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-11 [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0 ${
                    showDateFloating
                      ? 'text-neutral-900 dark:text-zinc-100'
                      : 'text-transparent'
                  }`}
                />
                <Calendar
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-neutral-600 dark:text-zinc-300"
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="relative h-14 rounded-t-sm bg-[#f5f5f5] hover:bg-[#ededed] dark:bg-zinc-800 dark:hover:bg-zinc-700/80 border-b border-neutral-500 dark:border-zinc-400 transition-colors focus-within:border-b-2 focus-within:border-[#0e77b7]">
                <Label
                  htmlFor="closureReason"
                  className={`pointer-events-none absolute left-4 font-normal text-neutral-600 dark:text-zinc-300 transition-all duration-150 ${
                    showReasonFloating
                      ? 'top-1.5 text-xs'
                      : 'top-1/2 -translate-y-1/2 text-[15px]'
                  }`}
                >
                  {t('close.labelClosureReason')}
                </Label>
                <Select
                  value={closureReasonId}
                  disabled={
                    loadingReasons ||
                    reasons.length === 0 ||
                    Boolean(reasonsError)
                  }
                  onValueChange={val => {
                    setClosureReasonId(val)
                    setError(null)
                  }}
                >
                  <SelectTrigger
                    id="closureReason"
                    className="h-full w-full rounded-none border-0 bg-transparent pl-4 pr-3.5 pt-5 pb-1 text-[15px] text-neutral-900 dark:text-zinc-100 shadow-none focus:ring-0 focus-visible:ring-0 focus-visible:ring-offset-0 dark:bg-transparent [&_svg]:text-neutral-600 dark:[&_svg]:text-zinc-300"
                  >
                    <SelectValue placeholder="" />
                  </SelectTrigger>
                  <SelectContent>
                    {reasons.map(reason => (
                      <SelectItem key={reason.id} value={String(reason.id)}>
                        {reason.name || reason.value || reason.description}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {showNoReasons && (
                <p className="px-4 text-xs text-amber-600 dark:text-amber-400">
                  {t('close.noReasonsAvailable')}
                </p>
              )}
            </div>

            {(error || reasonsError) && (
              <div className="rounded border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300">
                {error || reasonsError}
              </div>
            )}

            <div className="flex justify-center gap-2 pt-2 pb-1">
              <Button
                variant="outline"
                onClick={backToCenter}
                disabled={submitting}
                className="h-9 rounded-[4px] border-zinc-200/80 bg-white px-5 text-sm font-medium text-neutral-900 shadow-[0_2px_4px_rgba(0,0,0,0.16)] hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
              >
                {t('close.cancel')}
              </Button>
              <Button
                variant="destructive"
                onClick={onSubmit}
                disabled={
                  !center ||
                  !closureDate ||
                  !closureReasonId ||
                  reasons.length === 0 ||
                  submitting ||
                  Boolean(reasonsError)
                }
                className="h-9 rounded-[4px] px-5 text-sm font-medium shadow-[0_2px_4px_rgba(0,0,0,0.16)] disabled:bg-[#e0e0e0] disabled:text-neutral-500/80 disabled:opacity-100 disabled:shadow-none dark:disabled:bg-zinc-700 dark:disabled:text-zinc-400"
              >
                {t('close.confirm')}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default CloseCenters
