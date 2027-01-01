/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AxiosError } from 'axios'
import { CalendarDays, Clock, Pencil } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { HasPermission } from '@/components/custom/permissions/PermissionGuard'
import {
  BusinessDateManagementApi,
  GlobalConfigurationApi,
} from '@/fineract-api'
import { formatDate } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  BUSINESS_DATE_CONFIG,
  DATE_TYPES,
  buildBusinessDateRequest,
  toBusinessDates,
  type BusinessDateType,
  type BusinessDates,
} from './business-dates'

type ApiErrorBody = {
  defaultUserMessage?: string
  errors?: Array<{ defaultUserMessage?: string }>
}

const apiErrorMessage = (err: unknown, fallback: string) => {
  const data = (err as AxiosError<ApiErrorBody>)?.response?.data
  return (
    data?.errors?.[0]?.defaultUserMessage ||
    data?.defaultUserMessage ||
    fallback
  )
}

type Status = 'loading' | 'error' | 'disabled' | 'ready'

/**
 * The Business Date tab of System > Configurations: shows the business date
 * and the COB date, and lets the user change either one while the
 * enable-business-date configuration is on, like the Angular web app.
 */
const BusinessDateTab = () => {
  const { t } = useTranslation(['organization', 'common'])
  const [status, setStatus] = useState<Status>('loading')
  const [dates, setDates] = useState<BusinessDates>({})
  const [editing, setEditing] = useState<BusinessDateType | null>(null)
  const [editValue, setEditValue] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const load = useCallback(async () => {
    setStatus('loading')
    setError(null)
    try {
      const configuration = getConfiguration()
      const setting = await new GlobalConfigurationApi(
        configuration
      ).retrieveOneByName(BUSINESS_DATE_CONFIG)
      if (!mounted.current) return
      if (!setting.data?.enabled) {
        setStatus('disabled')
        return
      }
      const res = await new BusinessDateManagementApi(
        configuration
      ).getBusinessDates()
      if (!mounted.current) return
      setDates(
        toBusinessDates(
          res.data as unknown as Array<{ type?: string; date?: unknown }>
        )
      )
      setStatus('ready')
    } catch (err) {
      console.error('Failed to load the business dates', err)
      if (!mounted.current) return
      setError(apiErrorMessage(err, t('businessDateTab.loadFailed')))
      setStatus('error')
    }
  }, [t])

  useEffect(() => {
    load()
  }, [load])

  const startEdit = (type: BusinessDateType) => {
    setEditing(type)
    setEditValue(dates[type] ?? '')
    setError(null)
  }

  const cancelEdit = () => {
    setEditing(null)
    setError(null)
  }

  const save = async () => {
    if (!editing || !editValue) return
    setSaving(true)
    setError(null)
    try {
      await new BusinessDateManagementApi(
        getConfiguration()
      ).updateBusinessDate(buildBusinessDateRequest(editing, editValue))
      if (!mounted.current) return
      setEditing(null)
      // Setting the business date also moves the COB date, so both are reloaded
      await load()
    } catch (err) {
      console.error('Failed to update the business date', err)
      if (mounted.current)
        setError(apiErrorMessage(err, t('businessDateTab.updateFailed')))
    } finally {
      if (mounted.current) setSaving(false)
    }
  }

  if (status === 'loading') {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        {t('common:actions.loading')}
      </p>
    )
  }

  if (status === 'error') {
    return (
      <div
        role="alert"
        className="flex flex-col items-start gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
      >
        {error}
        <Button variant="outline" size="sm" onClick={load}>
          {t('businessDateTab.retry')}
        </Button>
      </div>
    )
  }

  if (status === 'disabled') {
    return (
      <div className="flex flex-col items-center gap-3 rounded-md border px-6 py-12 text-center text-sm text-muted-foreground">
        <CalendarDays className="h-8 w-8" aria-hidden />
        <p>{t('businessDateTab.disabled')}</p>
        <code className="rounded bg-muted px-2 py-1 text-xs">
          {BUSINESS_DATE_CONFIG}
        </code>
      </div>
    )
  }

  return (
    <div className="rounded-md border">
      {error && (
        <div
          role="alert"
          className="m-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {DATE_TYPES.map(type => {
        const label =
          type === 'BUSINESS_DATE'
            ? t('businessDateTab.businessDate')
            : t('businessDateTab.cobDate')
        const Icon = type === 'BUSINESS_DATE' ? CalendarDays : Clock
        const inputId = `business-date-${type}`
        return (
          <div
            key={type}
            className="flex flex-col gap-3 border-b px-6 py-4 last:border-b-0 md:flex-row md:items-center"
          >
            <div className="flex items-center gap-2 font-medium md:w-64">
              <Icon className="h-4 w-4 text-[#1074b9]" aria-hidden />
              {editing === type ? (
                <Label htmlFor={inputId}>{label}</Label>
              ) : (
                <span>{label}</span>
              )}
            </div>

            <div className="flex-1">
              {editing === type ? (
                <Input
                  id={inputId}
                  type="date"
                  value={editValue}
                  onChange={e => setEditValue(e.target.value)}
                  className="max-w-xs"
                />
              ) : (
                <span data-testid={`${inputId}-value`}>
                  {dates[type]
                    ? formatDate(dates[type])
                    : t('businessDateTab.notSet')}
                </span>
              )}
            </div>

            <HasPermission permission="UPDATE_BUSINESS_DATE">
              <div className="flex gap-2">
                {editing === type ? (
                  <>
                    <Button
                      onClick={save}
                      disabled={
                        saving || !editValue || editValue === dates[type]
                      }
                    >
                      {saving
                        ? t('common:actions.saving')
                        : t('common:actions.submit')}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={cancelEdit}
                      disabled={saving}
                    >
                      {t('common:actions.cancel')}
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t('businessDateTab.edit', { name: label })}
                    disabled={editing !== null}
                    onClick={() => startEdit(type)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </HasPermission>
          </div>
        )
      })}

      {editing === 'BUSINESS_DATE' && (
        <p className="px-6 pb-4 text-xs text-muted-foreground">
          {t('businessDateTab.cobNote')}
        </p>
      )}
    </div>
  )
}

export default BusinessDateTab
