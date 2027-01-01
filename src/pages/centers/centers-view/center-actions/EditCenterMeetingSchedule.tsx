/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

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
import { CalendarApi, CentersApi } from '@/fineract-api'
import { currentBusinessDate } from '@/lib/business-date'
import { formatDate, todayInputValue } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'
import type { CenterCollectionMeetingCalendar } from '@/pages/centers/center-types'
import {
  buildEditMeetingSchedulePayload,
  getCalendarErrorMessage,
  maxFutureDateInputValue,
  toCalendarDateInput,
} from './center-meeting-utils'

const calendarApi = new CalendarApi(getConfiguration())
const centersApi = new CentersApi(getConfiguration())

type FieldErrors = {
  presentMeetingDate?: string
  newMeetingDate?: string
}

const EditCenterMeetingSchedule = () => {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { t, i18n } = useTranslation('centers')
  const { t: tc } = useTranslation('common')

  const centerId = Number(id)
  const calendarId = Number(searchParams.get('calendarId'))
  const hasValidParams =
    Number.isInteger(centerId) &&
    centerId > 0 &&
    Number.isInteger(calendarId) &&
    calendarId > 0

  const [centerName, setCenterName] = useState('')
  const [meetingDateOptions, setMeetingDateOptions] = useState<string[]>([])
  const [presentMeetingDate, setPresentMeetingDate] = useState('')
  const [newMeetingDate, setNewMeetingDate] = useState('')
  const [businessDate, setBusinessDate] = useState('')

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const submittingRef = useRef(false)
  const submissionTokenRef = useRef(0)
  const tRef = useRef(t)
  tRef.current = t

  const maxFutureDate = maxFutureDateInputValue(businessDate)

  useEffect(() => {
    setSubmitting(false)
    submittingRef.current = false
    setSubmitError(null)
    setPresentMeetingDate('')
    setNewMeetingDate('')
    setFieldErrors({})
    return () => {
      submissionTokenRef.current += 1
    }
  }, [centerId, calendarId])

  useEffect(() => {
    if (!hasValidParams) {
      setLoading(false)
      setLoadError(tRef.current('editMeetingSchedule.errors.missingParams'))
      return
    }

    let ignore = false
    setLoading(true)
    setLoadError(null)
    setFieldErrors({})

    const fetchData = async () => {
      try {
        const [calendarRes, businessDateResult, centerRes] = await Promise.all([
          calendarApi.retrieveCalendar(calendarId, 'centers', centerId, {
            params: { template: true },
          }),
          currentBusinessDate().then(
            value => ({ ok: true as const, value }),
            () => ({ ok: false as const })
          ),
          centersApi.retrieveOne14(centerId).catch(() => undefined),
        ])

        if (ignore) return

        if (businessDateResult.ok) {
          setBusinessDate(businessDateResult.value || todayInputValue())
        } else {
          setBusinessDate('')
          setSubmitError(
            tRef.current('editMeetingSchedule.errors.failedRefreshBusinessDate')
          )
        }
        setCenterName(centerRes?.data?.name ?? '')

        const template =
          calendarRes.data as unknown as CenterCollectionMeetingCalendar
        const rawDates = Array.isArray(template?.nextTenRecurringDates)
          ? template.nextTenRecurringDates
          : []
        const normalizedDates = Array.from(
          new Set(rawDates.map(toCalendarDateInput).filter(Boolean))
        )
        setMeetingDateOptions(normalizedDates)
        setPresentMeetingDate(prev =>
          prev && normalizedDates.includes(prev) ? prev : ''
        )
      } catch (err) {
        if (ignore) return
        setLoadError(
          getCalendarErrorMessage(
            err,
            tRef.current('editMeetingSchedule.errors.failedFetchMeeting')
          )
        )
      } finally {
        if (!ignore) setLoading(false)
      }
    }

    void fetchData()
    return () => {
      ignore = true
    }
  }, [calendarId, centerId, hasValidParams])

  const backToCenter = () => navigate(`/centers/${id}/general`)

  const validate = (currentBusinessDate = businessDate): FieldErrors => {
    const currentMaxDate = maxFutureDateInputValue(currentBusinessDate)
    const errors: FieldErrors = {}
    if (
      !presentMeetingDate ||
      !meetingDateOptions.includes(presentMeetingDate)
    ) {
      errors.presentMeetingDate = t(
        'editMeetingSchedule.errors.presentDateRequired'
      )
    }
    if (!newMeetingDate) {
      errors.newMeetingDate = t('editMeetingSchedule.errors.newDateRequired')
    } else if (currentBusinessDate && newMeetingDate < currentBusinessDate) {
      errors.newMeetingDate = t(
        'editMeetingSchedule.errors.dateBeforeBusinessDate'
      )
    } else if (newMeetingDate > currentMaxDate) {
      errors.newMeetingDate = t('editMeetingSchedule.errors.dateAfterMax')
    }
    return errors
  }

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (
      submittingRef.current ||
      loading ||
      Boolean(loadError) ||
      !hasValidParams
    )
      return

    const token = ++submissionTokenRef.current
    submittingRef.current = true
    setSubmitting(true)
    setSubmitError(null)

    try {
      let refreshedBusinessDate: string
      try {
        const fetchedBusinessDate = await currentBusinessDate()
        if (submissionTokenRef.current !== token) return
        refreshedBusinessDate = fetchedBusinessDate || todayInputValue()
      } catch {
        if (submissionTokenRef.current !== token) return
        setSubmitError(
          t('editMeetingSchedule.errors.failedRefreshBusinessDate')
        )
        return
      }

      setBusinessDate(refreshedBusinessDate)
      const errors = validate(refreshedBusinessDate)
      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors)
        return
      }

      const payload = buildEditMeetingSchedulePayload({
        presentMeetingDate,
        newMeetingDate,
      })
      await calendarApi.updateCalendar(
        'centers',
        centerId,
        calendarId,
        JSON.stringify(payload)
      )
      if (submissionTokenRef.current !== token) return

      const state: RouteSuccessState = {
        successMessage: t('success.meetingScheduleUpdated'),
      }
      navigate(`/centers/${centerId}/general`, { state })
    } catch (err) {
      if (submissionTokenRef.current !== token) return
      setSubmitError(
        getCalendarErrorMessage(
          err,
          t('editMeetingSchedule.errors.failedUpdateSchedule')
        )
      )
    } finally {
      if (submissionTokenRef.current === token) {
        submittingRef.current = false
        setSubmitting(false)
      }
    }
  }

  const formDisabled = loading || Boolean(loadError) || submitting

  return (
    <div className="min-h-screen px-6 py-8 max-w-7xl mx-auto">
      <AppBreadCrumbs
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/centers' },
          {
            label: centerName || String(id ?? ''),
            href: `/centers/${id}/general`,
            literal: Boolean(centerName),
          },
          { label: t('editMeetingSchedule.heading'), current: true },
        ]}
      />

      <div className="max-w-2xl mx-auto mt-6">
        <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm p-6 sm:p-8">
          <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100 mb-6">
            {t('editMeetingSchedule.heading')}
          </h1>

          {loadError ? (
            <div className="space-y-4">
              <div
                role="alert"
                className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
              >
                {loadError}
              </div>
              <div className="flex justify-center">
                <Button type="button" variant="outline" onClick={backToCenter}>
                  {tc('actions.cancel')}
                </Button>
              </div>
            </div>
          ) : (
            <form noValidate onSubmit={onSubmit} className="space-y-6">
              <div className="space-y-2">
                <Label
                  htmlFor="edit-schedule-present-date"
                  className="text-sm font-medium"
                >
                  {t('editMeetingSchedule.labelPresentMeetingDate')}
                </Label>
                <Select
                  value={presentMeetingDate}
                  disabled={formDisabled || meetingDateOptions.length === 0}
                  onValueChange={val => {
                    setPresentMeetingDate(val)
                    setFieldErrors(prev => ({
                      ...prev,
                      presentMeetingDate: undefined,
                    }))
                    setSubmitError(null)
                  }}
                >
                  <SelectTrigger
                    id="edit-schedule-present-date"
                    className="w-full bg-zinc-50 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700"
                  >
                    <SelectValue
                      placeholder={t(
                        'editMeetingSchedule.placeholderPresentMeetingDate'
                      )}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {meetingDateOptions.map(dateIso => (
                      <SelectItem key={dateIso} value={dateIso}>
                        {formatDate(dateIso, i18n.language)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {!loading && meetingDateOptions.length === 0 && (
                  <p className="text-sm text-zinc-500">
                    {t('editMeetingSchedule.noUpcomingDates')}
                  </p>
                )}
                {fieldErrors.presentMeetingDate && (
                  <p className="text-sm text-red-600 dark:text-red-400">
                    {fieldErrors.presentMeetingDate}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label
                  htmlFor="edit-schedule-new-date"
                  className="text-sm font-medium"
                >
                  {t('editMeetingSchedule.labelNewMeetingDate')}
                </Label>
                <Input
                  id="edit-schedule-new-date"
                  type="date"
                  required
                  min={businessDate || undefined}
                  max={maxFutureDate}
                  value={newMeetingDate}
                  disabled={formDisabled}
                  onChange={e => {
                    setNewMeetingDate(e.target.value)
                    setFieldErrors(prev => ({
                      ...prev,
                      newMeetingDate: undefined,
                    }))
                    setSubmitError(null)
                  }}
                  className="bg-zinc-50 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700"
                />
                {fieldErrors.newMeetingDate && (
                  <p className="text-sm text-red-600 dark:text-red-400">
                    {fieldErrors.newMeetingDate}
                  </p>
                )}
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
                >
                  {submitError}
                </div>
              )}

              <div className="flex justify-center items-center gap-4 pt-4">
                <Button
                  variant="outline"
                  type="button"
                  onClick={backToCenter}
                  disabled={submitting}
                  className="px-6"
                >
                  {tc('actions.cancel')}
                </Button>
                <Button
                  type="submit"
                  className="bg-[#0e77b7] hover:bg-[#0662a3] text-white px-6"
                  disabled={formDisabled}
                >
                  {tc('actions.submit')}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}

export default EditCenterMeetingSchedule
