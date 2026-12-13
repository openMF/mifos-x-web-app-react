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
import { CalendarClock } from 'lucide-react'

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
import { todayInputValue } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'
import type {
  CalendarOptionItem,
  CenterCollectionMeetingCalendar,
} from '@/pages/centers/center-types'
import {
  buildEditMeetingPayload,
  DEFAULT_DAY_OPTIONS,
  DEFAULT_FREQUENCY_OPTIONS,
  getCalendarDayLabel,
  getCalendarErrorMessage,
  getCalendarFrequencyLabel,
  getMeetingIntervals,
  maxFutureDateInputValue,
  MIN_MEETING_EFFECTIVE_DATE,
  toCalendarDateInput,
} from './center-meeting-utils'

const calendarApi = new CalendarApi(getConfiguration())
const centersApi = new CentersApi(getConfiguration())

type FieldErrors = {
  frequency?: string
  interval?: string
  repeatsOnDay?: string
  startDate?: string
}

const EditCenterMeeting = () => {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { t } = useTranslation('centers')
  const { t: tc } = useTranslation('common')

  const centerId = Number(id)
  const calendarId = Number(searchParams.get('calendarId'))
  const hasValidParams =
    Number.isInteger(centerId) &&
    centerId > 0 &&
    Number.isInteger(calendarId) &&
    calendarId > 0

  const [centerName, setCenterName] = useState('')
  const [frequency, setFrequency] = useState('')
  const [interval, setInterval] = useState('1')
  const [repeatsOnDay, setRepeatsOnDay] = useState('')
  const [repeatsOnDayOfMonth, setRepeatsOnDayOfMonth] = useState<
    number | undefined
  >(undefined)
  const [repeatsOnNthDayOfMonth, setRepeatsOnNthDayOfMonth] = useState<
    number | undefined
  >(undefined)
  const [monthlyRepeatsOnDay, setMonthlyRepeatsOnDay] = useState<
    number | undefined
  >(undefined)
  const [startDate, setStartDate] = useState('')
  const [initialStartDate, setInitialStartDate] = useState('')
  const [tenantDate, setTenantDate] = useState('')

  const [frequencyOptions, setFrequencyOptions] = useState<
    CalendarOptionItem[]
  >(DEFAULT_FREQUENCY_OPTIONS)
  const [dayOptions, setDayOptions] =
    useState<CalendarOptionItem[]>(DEFAULT_DAY_OPTIONS)

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const submittingRef = useRef(false)
  const submissionTokenRef = useRef(0)
  const tRef = useRef(t)
  tRef.current = t

  const maxFutureDate = maxFutureDateInputValue(tenantDate)
  const isWeekly = Number(frequency) === 2
  const intervalOptions = getMeetingIntervals(frequency)

  useEffect(() => {
    setSubmitting(false)
    submittingRef.current = false
    setSubmitError(null)
    return () => {
      submissionTokenRef.current += 1
    }
  }, [centerId, calendarId])

  useEffect(() => {
    if (!hasValidParams) {
      setLoading(false)
      setLoadError(tRef.current('editMeeting.errors.missingParams'))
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
          setTenantDate(businessDateResult.value || todayInputValue())
        } else {
          setTenantDate('')
          setSubmitError(
            tRef.current('editMeeting.errors.failedRefreshBusinessDate')
          )
        }
        setCenterName(centerRes?.data?.name ?? '')

        const template =
          calendarRes.data as unknown as CenterCollectionMeetingCalendar

        setFrequencyOptions(
          Array.isArray(template?.frequencyOptions) &&
            template.frequencyOptions.length > 0
            ? template.frequencyOptions
            : DEFAULT_FREQUENCY_OPTIONS
        )
        setDayOptions(
          Array.isArray(template?.repeatsOnDayOptions) &&
            template.repeatsOnDayOptions.length > 0
            ? template.repeatsOnDayOptions
            : DEFAULT_DAY_OPTIONS
        )

        setFrequency(
          template?.frequency?.id != null ? String(template.frequency.id) : ''
        )
        const resolvedInterval =
          template?.interval && template.interval > 0 ? template.interval : 1
        setInterval(String(resolvedInterval))
        setRepeatsOnDay(
          template?.repeatsOnDay?.id != null
            ? String(template.repeatsOnDay.id)
            : ''
        )
        setRepeatsOnDayOfMonth(template?.repeatsOnDayOfMonth)
        setRepeatsOnNthDayOfMonth(template?.repeatsOnNthDayOfMonth?.id)
        setMonthlyRepeatsOnDay(
          template?.frequency?.id === 3 ? template?.repeatsOnDay?.id : undefined
        )
        const loadedStartDate = toCalendarDateInput(template?.startDate)
        setStartDate(loadedStartDate)
        setInitialStartDate(loadedStartDate)
      } catch (err) {
        if (ignore) return
        setLoadError(
          getCalendarErrorMessage(
            err,
            tRef.current('editMeeting.errors.failedFetchMeeting')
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

  const validate = (currentTenantDate = tenantDate): FieldErrors => {
    const currentMaxFutureDate = maxFutureDateInputValue(
      currentTenantDate || undefined
    )
    const errors: FieldErrors = {}
    if (!frequency) {
      errors.frequency = t('editMeeting.errors.frequencyRequired')
    }
    if (!interval) {
      errors.interval = t('editMeeting.errors.intervalRequired')
    }
    if (isWeekly && !repeatsOnDay) {
      errors.repeatsOnDay = t('editMeeting.errors.dayRequired')
    }
    if (!startDate) {
      errors.startDate = t('editMeeting.errors.dateRequired')
    } else if (startDate < MIN_MEETING_EFFECTIVE_DATE) {
      errors.startDate = t('editMeeting.errors.dateBeforeMin')
    } else if (
      startDate !== initialStartDate &&
      currentTenantDate &&
      startDate < currentTenantDate
    ) {
      errors.startDate = t('editMeeting.errors.dateInPast')
    } else if (startDate > currentMaxFutureDate) {
      errors.startDate = t('editMeeting.errors.dateAfterMax')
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

    const initialErrors = validate()
    if (Object.keys(initialErrors).length > 0) {
      setFieldErrors(initialErrors)
      return
    }

    const token = ++submissionTokenRef.current
    submittingRef.current = true
    setSubmitting(true)
    setSubmitError(null)

    try {
      if (startDate !== initialStartDate) {
        let refreshedTenantDate: string
        try {
          const fetchedBusinessDate = await currentBusinessDate()
          if (submissionTokenRef.current !== token) return
          refreshedTenantDate = fetchedBusinessDate || todayInputValue()
        } catch {
          if (submissionTokenRef.current !== token) return
          setSubmitError(t('editMeeting.errors.failedRefreshBusinessDate'))
          return
        }

        setTenantDate(refreshedTenantDate)
        const refreshedErrors = validate(refreshedTenantDate)
        if (Object.keys(refreshedErrors).length > 0) {
          setFieldErrors(refreshedErrors)
          return
        }
      }

      const payload = buildEditMeetingPayload({
        startDate,
        frequency,
        interval,
        repeatsOnDay: isWeekly ? repeatsOnDay : undefined,
        repeatsOnDayOfMonth,
        repeatsOnNthDayOfMonth,
        monthlyRepeatsOnDay,
      })
      await calendarApi.updateCalendar(
        'centers',
        centerId,
        calendarId,
        JSON.stringify(payload)
      )
      if (submissionTokenRef.current !== token) return

      const state: RouteSuccessState = {
        successMessage: t('success.meetingUpdated'),
      }
      navigate(`/centers/${centerId}/general`, { state })
    } catch (err) {
      if (submissionTokenRef.current !== token) return
      setSubmitError(
        getCalendarErrorMessage(
          err,
          t('editMeeting.errors.failedUpdateMeeting')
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
          { label: t('editMeeting.heading'), current: true },
        ]}
      />

      <div className="max-w-2xl mx-auto mt-6">
        <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
              {t('editMeeting.heading')}
            </h1>
            <Button
              type="button"
              className="bg-[#0e77b7] hover:bg-[#0662a3] text-white"
              disabled={!hasValidParams || loading || submitting}
              onClick={() =>
                navigate(
                  `/centers/${centerId}/actions/edit-meeting-schedule?calendarId=${calendarId}`
                )
              }
            >
              <CalendarClock className="w-4 h-4 mr-2" />
              {t('editMeeting.editSchedule')}
            </Button>
          </div>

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
                  htmlFor="edit-meeting-frequency"
                  className="text-sm font-medium"
                >
                  {t('editMeeting.labelFrequency')}
                </Label>
                <Select
                  value={frequency}
                  disabled={formDisabled}
                  onValueChange={val => {
                    setFrequency(val)
                    setInterval('1')
                    setFieldErrors(prev => ({
                      ...prev,
                      frequency: undefined,
                      interval: undefined,
                      repeatsOnDay: undefined,
                    }))
                    setSubmitError(null)
                  }}
                >
                  <SelectTrigger
                    id="edit-meeting-frequency"
                    className="w-full bg-zinc-50 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700"
                  >
                    <SelectValue
                      placeholder={t('editMeeting.placeholderFrequency')}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {frequencyOptions.map(opt => (
                      <SelectItem key={opt.id} value={String(opt.id)}>
                        {getCalendarFrequencyLabel(opt, t)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fieldErrors.frequency && (
                  <p className="text-sm text-red-600 dark:text-red-400">
                    {fieldErrors.frequency}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label
                  htmlFor="edit-meeting-interval"
                  className="text-sm font-medium"
                >
                  {t('editMeeting.labelInterval')}
                </Label>
                <Select
                  value={interval}
                  disabled={formDisabled}
                  onValueChange={val => {
                    setInterval(val)
                    setFieldErrors(prev => ({ ...prev, interval: undefined }))
                    setSubmitError(null)
                  }}
                >
                  <SelectTrigger
                    id="edit-meeting-interval"
                    className="w-full bg-zinc-50 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700"
                  >
                    <SelectValue
                      placeholder={t('editMeeting.placeholderInterval')}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {intervalOptions.map(val => (
                      <SelectItem key={val} value={val}>
                        {val}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fieldErrors.interval && (
                  <p className="text-sm text-red-600 dark:text-red-400">
                    {fieldErrors.interval}
                  </p>
                )}
              </div>

              {isWeekly && (
                <div className="space-y-2">
                  <Label
                    htmlFor="edit-meeting-repeats-on-day"
                    className="text-sm font-medium"
                  >
                    {t('editMeeting.labelRepeatsOnDay')}
                  </Label>
                  <Select
                    value={repeatsOnDay}
                    disabled={formDisabled}
                    onValueChange={val => {
                      setRepeatsOnDay(val)
                      setFieldErrors(prev => ({
                        ...prev,
                        repeatsOnDay: undefined,
                      }))
                      setSubmitError(null)
                    }}
                  >
                    <SelectTrigger
                      id="edit-meeting-repeats-on-day"
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700"
                    >
                      <SelectValue
                        placeholder={t('editMeeting.placeholderRepeatsOnDay')}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {dayOptions.map(day => (
                        <SelectItem key={day.id} value={String(day.id)}>
                          {getCalendarDayLabel(day, t)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {fieldErrors.repeatsOnDay && (
                    <p className="text-sm text-red-600 dark:text-red-400">
                      {fieldErrors.repeatsOnDay}
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <Label
                  htmlFor="edit-meeting-effective-from"
                  className="text-sm font-medium"
                >
                  {t('editMeeting.labelEffectiveFrom')}
                </Label>
                <Input
                  id="edit-meeting-effective-from"
                  type="date"
                  required
                  min={MIN_MEETING_EFFECTIVE_DATE}
                  max={maxFutureDate}
                  value={startDate}
                  disabled={formDisabled}
                  onChange={e => {
                    setStartDate(e.target.value)
                    setFieldErrors(prev => ({ ...prev, startDate: undefined }))
                    setSubmitError(null)
                  }}
                  className="bg-zinc-50 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700"
                />
                {fieldErrors.startDate && (
                  <p className="text-sm text-red-600 dark:text-red-400">
                    {fieldErrors.startDate}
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

export default EditCenterMeeting
