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

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import type { RouteSuccessState } from '@/components/custom/route-success-message/RouteSuccessMessage'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { CalendarApi, GroupsApi } from '@/fineract-api'
import { todayInputValue } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  buildGroupCalendarPayload,
  DEFAULT_DAY_OPTIONS,
  DEFAULT_FREQUENCY_OPTIONS,
  getAttachMeetingErrorMessage,
  getRepetitionIntervals,
  type CalendarOptionItem,
} from './attach-meeting-utils'

const calendarApi = new CalendarApi(getConfiguration())
const groupsApi = new GroupsApi(getConfiguration())

type CalendarTemplateResponse = {
  frequencyOptions?: CalendarOptionItem[]
  repeatsOnDayOptions?: CalendarOptionItem[]
}

const AttachMeeting = () => {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const { t } = useTranslation('groups')
  const { t: tc } = useTranslation('common')

  const groupId = Number(id)
  const isValidId = !Number.isNaN(groupId) && groupId > 0

  const [groupName, setGroupName] = useState<string>('')
  const [startDate, setStartDate] = useState<string>(todayInputValue())
  const [repeats, setRepeats] = useState(false)
  const [frequency, setFrequency] = useState<string>('1')
  const [interval, setInterval] = useState<string>('1')
  const [repeatsOnDay, setRepeatsOnDay] = useState<string>('1')

  const [frequencyOptions, setFrequencyOptions] = useState<
    CalendarOptionItem[]
  >(DEFAULT_FREQUENCY_OPTIONS)
  const [dayOptions, setDayOptions] =
    useState<CalendarOptionItem[]>(DEFAULT_DAY_OPTIONS)

  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const submittingRef = useRef(false)
  const mountedRef = useRef(false)
  const currentGroupIdRef = useRef(groupId)
  currentGroupIdRef.current = groupId

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    if (!isValidId) return
    let cancelled = false

    const fetchData = async () => {
      try {
        const gRes = await groupsApi.retrieveOne15(groupId)
        if (!cancelled && gRes.data?.name) {
          setGroupName(gRes.data.name)
        }
      } catch (e) {
        console.warn('Failed to fetch group info', e)
      }

      try {
        const tRes = await calendarApi.retrieveNewCalendarDetails(
          'groups',
          groupId
        )
        if (cancelled) return
        const data = tRes.data as CalendarTemplateResponse
        if (
          Array.isArray(data?.frequencyOptions) &&
          data.frequencyOptions.length > 0
        ) {
          setFrequencyOptions(data.frequencyOptions)
        }
        if (
          Array.isArray(data?.repeatsOnDayOptions) &&
          data.repeatsOnDayOptions.length > 0
        ) {
          setDayOptions(data.repeatsOnDayOptions)
        }
      } catch (e) {
        console.warn('Failed to fetch calendar template', e)
      }
    }

    void fetchData()
    return () => {
      cancelled = true
    }
  }, [groupId, isValidId])

  const getFrequencyLabel = (opt: CalendarOptionItem): string => {
    const val = (opt.value || opt.code || '').toUpperCase()
    const optId = opt.id
    if (optId === 1 || val.includes('DAILY'))
      return t('attachMeeting.frequency.daily')
    if (optId === 2 || val.includes('WEEKLY'))
      return t('attachMeeting.frequency.weekly')
    if (optId === 3 || val.includes('MONTHLY'))
      return t('attachMeeting.frequency.monthly')
    if (optId === 4 || val.includes('YEARLY'))
      return t('attachMeeting.frequency.yearly')
    return opt.value || String(optId ?? '')
  }

  const getDayLabel = (opt: CalendarOptionItem): string => {
    const val = (opt.value || opt.code || '').toUpperCase()
    const optId = opt.id
    if (optId === 1 || val === 'MO' || val.includes('MON'))
      return t('attachMeeting.weekdays.monday')
    if (optId === 2 || val === 'TU' || val.includes('TUE'))
      return t('attachMeeting.weekdays.tuesday')
    if (optId === 3 || val === 'WE' || val.includes('WED'))
      return t('attachMeeting.weekdays.wednesday')
    if (optId === 4 || val === 'TH' || val.includes('THU'))
      return t('attachMeeting.weekdays.thursday')
    if (optId === 5 || val === 'FR' || val.includes('FRI'))
      return t('attachMeeting.weekdays.friday')
    if (optId === 6 || val === 'SA' || val.includes('SAT'))
      return t('attachMeeting.weekdays.saturday')
    if (optId === 7 || val === 'SU' || val.includes('SUN'))
      return t('attachMeeting.weekdays.sunday')
    return opt.value || String(optId ?? '')
  }

  const isWeekly = Number(frequency) === 2

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submittingRef.current || !isValidId) return

    if (!startDate) {
      setError(t('attachMeeting.errors.dateRequired'))
      return
    }
    if (repeats && isWeekly && !repeatsOnDay) {
      setError(t('attachMeeting.errors.dayRequired'))
      return
    }

    const submitGroupId = groupId
    submittingRef.current = true
    setSaving(true)
    setError(null)

    try {
      const payload = buildGroupCalendarPayload({
        groupId: submitGroupId,
        startDate,
        repeats,
        frequency,
        interval,
        repeatsOnDay,
      })
      await calendarApi.createCalendar('groups', submitGroupId, payload)

      if (!mountedRef.current || currentGroupIdRef.current !== submitGroupId) {
        return
      }

      const state: RouteSuccessState = {
        successMessage: t('success.meetingAttached'),
      }
      navigate(`/groups/${submitGroupId}/general`, { state })
    } catch (err) {
      if (mountedRef.current && currentGroupIdRef.current === submitGroupId) {
        setError(
          getAttachMeetingErrorMessage(
            err,
            t('attachMeeting.errors.failedAttachMeeting')
          )
        )
      }
    } finally {
      submittingRef.current = false
      if (mountedRef.current) {
        setSaving(false)
      }
    }
  }

  const canSubmit = Boolean(startDate) && isValidId && !saving

  return (
    <div className="min-h-screen px-6 py-8">
      <AppBreadCrumbs
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/groups' },
          {
            label: groupName || t('addRole.breadcrumbGroup'),
            href: `/groups/${id}/general`,
          },
          { label: t('attachMeeting.breadcrumb'), current: true },
        ]}
      />

      <h1 className="text-2xl font-semibold mt-2 mb-6">
        {t('attachMeeting.heading')}
      </h1>

      <div className="bg-white dark:bg-zinc-800 shadow-md rounded-lg p-6 max-w-xl">
        <form onSubmit={e => void onSubmit(e)} className="space-y-6">
          {/* Meeting Start Date */}
          <div>
            <Label htmlFor="meeting-start">
              {t('attachMeeting.labelStartDate')}
            </Label>
            <Input
              id="meeting-start"
              type="date"
              required
              value={startDate}
              onChange={e => {
                setStartDate(e.target.value)
                setError(null)
              }}
              className="mt-2"
            />
          </div>

          {/* Repeats? */}
          <div className="flex items-center gap-3">
            <Checkbox
              id="repeats"
              checked={repeats}
              onCheckedChange={checked => {
                setRepeats(Boolean(checked))
                setError(null)
              }}
            />
            <Label htmlFor="repeats" className="cursor-pointer">
              {t('attachMeeting.labelRepeats')}
            </Label>
          </div>

          {/* When "Repeats?" checked, show Frequency, Interval, and optional Day */}
          {repeats && (
            <div className="space-y-5">
              <div>
                <Label htmlFor="meeting-frequency">
                  {t('attachMeeting.labelFrequency')}
                </Label>
                <Select
                  value={frequency}
                  onValueChange={val => {
                    setFrequency(val)
                    setInterval('1')
                    setError(null)
                  }}
                >
                  <SelectTrigger id="meeting-frequency" className="mt-2">
                    <SelectValue
                      placeholder={t('attachMeeting.placeholderFrequency')}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {frequencyOptions.map(opt => (
                      <SelectItem
                        key={String(opt.id)}
                        value={String(opt.id ?? '')}
                      >
                        {getFrequencyLabel(opt)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="meeting-interval">
                  {t('attachMeeting.labelInterval')}
                </Label>
                <Select
                  value={interval}
                  onValueChange={val => {
                    setInterval(val)
                    setError(null)
                  }}
                >
                  <SelectTrigger id="meeting-interval" className="mt-2">
                    <SelectValue
                      placeholder={t('attachMeeting.placeholderInterval')}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {getRepetitionIntervals(frequency).map(val => (
                      <SelectItem key={val} value={val}>
                        {val}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {isWeekly && (
                <div>
                  <Label htmlFor="meeting-repeats-on-day">
                    {t('attachMeeting.labelRepeatsOnDay')}
                  </Label>
                  <Select
                    value={repeatsOnDay}
                    onValueChange={val => {
                      setRepeatsOnDay(val)
                      setError(null)
                    }}
                  >
                    <SelectTrigger id="meeting-repeats-on-day" className="mt-2">
                      <SelectValue
                        placeholder={t('attachMeeting.placeholderRepeatsOnDay')}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {dayOptions.map(opt => (
                        <SelectItem
                          key={String(opt.id)}
                          value={String(opt.id ?? '')}
                        >
                          {getDayLabel(opt)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-md text-sm bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-300 border border-red-200 dark:border-red-800"
            >
              {error}
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-3">
            <Button
              variant="outline"
              type="button"
              onClick={() => navigate(`/groups/${id}/general`)}
              disabled={saving}
              className="cursor-pointer"
            >
              {tc('actions.cancel')}
            </Button>
            <Button
              type="submit"
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white cursor-pointer"
              disabled={!canSubmit}
            >
              {saving ? tc('actions.saving') : tc('actions.submit')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default AttachMeeting
