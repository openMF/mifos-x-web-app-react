/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { AxiosError } from 'axios'
import { Plus, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  FloatingRatesApi,
  type FloatingRateData,
  type FloatingRateRequest,
} from '@/fineract-api'
import {
  businessDateInputValue,
  currentBusinessDate,
} from '@/lib/business-date'
import { dateArrayToInputValue, todayInputValue } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'
import { hasOtherActiveBaseRate } from './base-lending-rate'

const floatingRateApi = new FloatingRatesApi(getConfiguration())

type ApiErrorResponse = {
  defaultUserMessage?: string
  errors?: Array<{ defaultUserMessage?: string }>
}

/** One rate period row; inputs are kept as strings until submit */
type PeriodRow = {
  key: number
  fromDate: string
  interestRate: string
  isDifferential: boolean
  /** For a period loaded from Fineract: the date it was saved with */
  savedFromDate?: string
}

/** The day after a yyyy-MM-dd date, in the same format */
const nextDay = (date: string) => {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

// With business dates off, Fineract uses the tenant's local day. The API
// doesn't tell us its time zone. Compare the earliest and latest possible
// dates at the same instant, using the original rows even after removal.
const uncertainStartDate = (saved: PeriodRow[]) => {
  const now = Date.now()
  const dayAt = (hours: number) =>
    new Date(now + hours * 3_600_000).toISOString().slice(0, 10)
  const earliest = dayAt(-12)
  const latest = dayAt(14)
  return saved.find(p => p.fromDate > earliest && p.fromDate <= latest)
    ?.fromDate
}

/** A period's from date as yyyy-MM-dd: Fineract sends [y, m, d] or a string */
const fromDateInputValue = (date: unknown): string =>
  Array.isArray(date)
    ? dateArrayToInputValue(date as number[])
    : typeof date === 'string'
      ? date.slice(0, 10)
      : ''

/** Every message Fineract sent back, or the fallback when there is none */
const apiErrorMessages = (err: unknown, fallback: string) => {
  const data = (err as AxiosError<ApiErrorResponse>).response?.data
  const messages = (data?.errors ?? [])
    .map(e => e.defaultUserMessage)
    .filter((m): m is string => !!m)
  if (messages.length) return messages
  return [data?.defaultUserMessage || fallback]
}

// Create has no saved periods to protect, so it falls back to today for users
// who may not read the setting. An edit must know which periods have started.
const readBusinessDate = (editing: boolean) =>
  editing ? currentBusinessDate() : businessDateInputValue()

type FloatingRateFormProps = {
  /** The rate to edit; leave out to create one */
  initial?: FloatingRateData
  /** Saves the rate; throws the API error when Fineract refuses it */
  onSubmit: (request: FloatingRateRequest) => Promise<void>
  /** Shown when the API error has no message of its own */
  saveFailedMessage: string
}

/**
 * The floating rate form of the Create and Edit pages, as in the Angular web
 * app: a name, the Base Lending Rate and Active flags, and the rate periods,
 * each with the date it takes effect, its interest rate and whether that rate
 * is added to the base lending rate.
 */
const FloatingRateForm = ({
  initial,
  onSubmit,
  saveFailedMessage,
}: FloatingRateFormProps) => {
  const navigate = useNavigate()
  const { t } = useTranslation(['products', 'common'])

  const initialPeriods = initial?.ratePeriods ?? []
  const [name, setName] = useState(initial?.name ?? '')
  const [isBaseLendingRate, setIsBaseLendingRate] = useState(
    !!initial?.isBaseLendingRate
  )
  const [isActive, setIsActive] = useState(!!initial?.isActive)
  const [savedPeriods] = useState<PeriodRow[]>(() =>
    initialPeriods.map((p, key) => ({
      key,
      fromDate: fromDateInputValue(p.fromDate),
      interestRate: p.interestRate == null ? '' : String(p.interestRate),
      isDifferential: !!p.isDifferentialToBaseLendingRate,
      savedFromDate: fromDateInputValue(p.fromDate),
    }))
  )
  const [periods, setPeriods] = useState(savedPeriods)
  // Fineract replaces the entire upcoming schedule if a list is supplied.
  // Omit it on metadata-only edits, including after reverting a change.
  const replacePeriods =
    !initial ||
    periods.length !== savedPeriods.length ||
    periods.some((p, i) => {
      const saved = savedPeriods[i]
      return (
        p.fromDate !== saved.fromDate ||
        p.interestRate !== saved.interestRate ||
        p.isDifferential !== saved.isDifferential
      )
    })
  const [nextKey, setNextKey] = useState(initialPeriods.length)
  const [errors, setErrors] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [baseRateAvailable, setBaseRateAvailable] = useState(false)
  const [baseRateFailed, setBaseRateFailed] = useState(false)

  // undefined while loading, null when business dates are disabled.
  const [businessDate, setBusinessDate] = useState<string | null>()
  const [businessDateFailed, setBusinessDateFailed] = useState(false)
  // Used while business dates are off. Kept in state so the inputs stay stable
  // if the browser crosses midnight during editing, and refreshed on submit.
  const [today, setToday] = useState(todayInputValue)
  const minDate = nextDay(businessDate ?? today)
  // Which saved periods have started depends on the business date, so the
  // periods cannot be edited until it is known.
  const periodsLocked = businessDate === undefined

  useEffect(() => {
    let active = true
    readBusinessDate(!!initial)
      .then(date => {
        if (active) setBusinessDate(date)
      })
      .catch(() => {
        if (active) setBusinessDateFailed(true)
      })
    floatingRateApi
      .retrieveAll22()
      .then(res => {
        if (active)
          setBaseRateAvailable(hasOtherActiveBaseRate(res.data, initial?.id))
      })
      .catch(() => {
        // Unknown: keep differential periods off rather than offer one
        // Fineract may refuse, and say so instead of "no base rate".
        if (active) setBaseRateFailed(true)
      })
    return () => {
      active = false
    }
  }, [initial])

  // Fineract refuses a differential period on a base lending rate, and on any
  // rate while no other active base lending rate exists
  const canBeDifferential = baseRateAvailable && !isBaseLendingRate

  // A saved period that has already started stays as it is: Fineract keeps
  // it on an update and refuses it in a request, so it is shown but not sent
  const startedBefore = (date: string) => (p: PeriodRow) =>
    !!p.savedFromDate && p.savedFromDate < date
  const isStarted = startedBefore(minDate)

  const addPeriod = () => {
    setPeriods(prev => [
      ...prev,
      { key: nextKey, fromDate: '', interestRate: '', isDifferential: false },
    ])
    setNextKey(k => k + 1)
    setErrors([])
  }

  const removePeriod = (key: number) => {
    setPeriods(prev => prev.filter(p => p.key !== key))
    setErrors([])
  }

  const updatePeriod = (key: number, changes: Partial<PeriodRow>) => {
    setPeriods(prev =>
      prev.map(p => (p.key === key ? { ...p, ...changes } : p))
    )
    setErrors([])
  }

  const handleBaseLendingRateChange = (checked: boolean) => {
    setIsBaseLendingRate(checked)
    // A base lending rate cannot have periods that are differential to itself
    if (checked)
      setPeriods(prev =>
        prev.map(p => (isStarted(p) ? p : { ...p, isDifferential: false }))
      )
    setErrors([])
  }

  const messages = [
    ...(businessDateFailed
      ? [t('floatingRate.errors.businessDateFailed')]
      : []),
    ...(baseRateFailed ? [t('floatingRate.errors.baseRateFailed')] : []),
    ...errors,
  ]

  /** Returns the first problem with the form, or null when it can be sent */
  const formProblem = (
    firstAllowed: string,
    editable: PeriodRow[]
  ): string | null => {
    if (!name.trim()) return t('floatingRate.validation.nameRequired')
    if (periods.length === 0) return t('floatingRate.validation.periodRequired')
    // Omitting periods leaves the schedule intact, so deleting all upcoming
    // periods would silently do nothing.
    if (
      editable.length === 0 &&
      savedPeriods.some(p => p.fromDate >= firstAllowed)
    )
      return t('floatingRate.validation.upcomingPeriodRequired')
    for (const [i, p] of periods.entries()) {
      if (!editable.includes(p)) continue
      const row = i + 1
      if (!p.fromDate || p.interestRate.trim() === '')
        return t('floatingRate.validation.fillEveryField', { row })
      if (p.fromDate < firstAllowed)
        return t('floatingRate.validation.fromDateInFuture', { row })
      const rate = Number(p.interestRate)
      if (!Number.isFinite(rate))
        return t('floatingRate.validation.rateNotNumber', { row })
      if (rate < 0) return t('floatingRate.validation.rateNegative', { row })
      // A metadata-only edit leaves the saved periods as they are, and
      // Fineract accepts it, so only a replacement schedule is checked
      if (replacePeriods && p.isDifferential && !canBeDifferential)
        return baseRateFailed
          ? t('floatingRate.errors.baseRateFailed')
          : t('floatingRate.validation.differentialNotAllowed', { row })
    }
    const dates = editable.map(p => p.fromDate)
    if (new Set(dates).size !== dates.length)
      return t('floatingRate.validation.duplicateFromDate')
    return null
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const form = e.currentTarget
    if (submitting || businessDate === undefined) return
    setSubmitting(true)
    setErrors([])

    // A saved period may have started while the editor was open. Use the
    // same fresh date for validation and the PUT, without waiting for React.
    let date: string | null
    try {
      date = await readBusinessDate(!!initial)
    } catch {
      setErrors([t('floatingRate.errors.businessDateFailed')])
      setSubmitting(false)
      return
    }
    if (!form.isConnected) return
    setBusinessDate(date)
    // Checked before any period is locked or restored: the tenant may still be
    // on the previous day, so the user's edits have to stay as they are.
    if (
      date === null &&
      initial &&
      (replacePeriods || isBaseLendingRate !== !!initial.isBaseLendingRate)
    ) {
      const uncertain = uncertainStartDate(savedPeriods)
      if (uncertain) {
        setErrors([
          t('floatingRate.validation.uncertainPeriod', { date: uncertain }),
        ])
        setSubmitting(false)
        return
      }
    }
    const submittedOn = todayInputValue()
    setToday(submittedOn)
    const firstAllowed = nextDay(date ?? submittedOn)
    const started = startedBefore(firstAllowed)
    const editable = periods.filter(p => !started(p))

    // Never report a successful edit if a changed or removed row just locked.
    const locked = savedPeriods.filter(started)
    if (
      locked.some(saved => {
        const row = periods.find(p => p.key === saved.key)
        return (
          !row ||
          row.fromDate !== saved.fromDate ||
          row.interestRate !== saved.interestRate ||
          row.isDifferential !== saved.isDifferential
        )
      })
    ) {
      setPeriods([...locked, ...editable].sort((a, b) => a.key - b.key))
      setErrors([t('floatingRate.errors.periodStarted')])
      setSubmitting(false)
      return
    }
    const problem = formProblem(firstAllowed, editable)
    if (problem) {
      setErrors([problem])
      setSubmitting(false)
      return
    }

    try {
      const request: FloatingRateRequest = {
        name: name.trim(),
        isActive,
      }
      // Fineract refuses isBaseLendingRate: true while another base lending
      // rate is active, even on a rate that stays inactive. Reactivating the
      // rate still sends the flag, so Fineract can refuse a second active one.
      const staysInactive = !!initial && !initial.isActive && !isActive
      if (!staysInactive || isBaseLendingRate !== !!initial.isBaseLendingRate)
        request.isBaseLendingRate = isBaseLendingRate
      if (replacePeriods) {
        request.ratePeriods = editable.map(p => ({
          fromDate: p.fromDate,
          interestRate: Number(p.interestRate),
          isDifferentialToBaseLendingRate: p.isDifferential,
          locale: 'en',
          dateFormat: 'yyyy-MM-dd',
        }))
      }
      await onSubmit(request)
    } catch (err) {
      setErrors(apiErrorMessages(err, saveFailedMessage))
      setSubmitting(false)
    }
  }

  return (
    <form className="space-y-6" noValidate onSubmit={handleSubmit}>
      <fieldset disabled={submitting} className="min-w-0 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end gap-6">
          <div className="w-full md:w-[48%] space-y-2">
            <Label htmlFor="floatingRateName">
              {t('floatingRate.fields.nameRequired')}
            </Label>
            <Input
              id="floatingRateName"
              value={name}
              onChange={e => {
                setName(e.target.value)
                setErrors([])
              }}
            />
          </div>
          <div className="flex items-center gap-2 md:h-9">
            <Checkbox
              id="isBaseLendingRate"
              checked={isBaseLendingRate}
              disabled={periodsLocked}
              onCheckedChange={v => handleBaseLendingRateChange(!!v)}
            />
            <Label htmlFor="isBaseLendingRate">
              {t('floatingRate.fields.isBaseLendingRate')}
            </Label>
          </div>
          <div className="flex items-center gap-2 md:h-9">
            <Checkbox
              id="isActive"
              checked={isActive}
              onCheckedChange={v => {
                setIsActive(!!v)
                setErrors([])
              }}
            />
            <Label htmlFor="isActive">{t('floatingRate.fields.active')}</Label>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">
              {t('floatingRate.periods.title')}
            </h3>
            <Button type="button" variant="outline" onClick={addPeriod}>
              <Plus className="mr-1 h-4 w-4" />
              {t('floatingRate.periods.add')}
            </Button>
          </div>

          <div className="rounded-lg border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-4 py-3">
                    {t('floatingRate.periods.fromDateRequired')}
                  </TableHead>
                  <TableHead className="px-4 py-3">
                    {t('floatingRate.periods.interestRateRequired')}
                  </TableHead>
                  <TableHead className="px-4 py-3">
                    {t('floatingRate.periods.isDifferential')}
                  </TableHead>
                  <TableHead className="px-4 py-3 w-16">
                    <span className="sr-only">
                      {t('common:actions.delete')}
                    </span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {periods.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="px-4 py-6 text-center text-zinc-500 dark:text-zinc-400"
                    >
                      {t('floatingRate.periods.empty')}
                    </TableCell>
                  </TableRow>
                )}
                {periods.map((p, i) => (
                  <TableRow key={p.key}>
                    <TableCell className="px-4 py-3">
                      <Input
                        type="date"
                        min={minDate}
                        disabled={periodsLocked || isStarted(p)}
                        className="w-44"
                        aria-label={t('floatingRate.periods.fieldForRow', {
                          field: t('floatingRate.periods.fromDate'),
                          row: i + 1,
                        })}
                        value={p.fromDate}
                        onChange={e =>
                          updatePeriod(p.key, { fromDate: e.target.value })
                        }
                      />
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <Input
                        type="number"
                        min="0"
                        step="any"
                        disabled={periodsLocked || isStarted(p)}
                        className="w-32"
                        aria-label={t('floatingRate.periods.fieldForRow', {
                          field: t('floatingRate.periods.interestRate'),
                          row: i + 1,
                        })}
                        value={p.interestRate}
                        onChange={e =>
                          updatePeriod(p.key, { interestRate: e.target.value })
                        }
                      />
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <Checkbox
                        checked={p.isDifferential}
                        // Left enabled while ticked, so a period that is no
                        // longer allowed can still be unticked
                        disabled={
                          periodsLocked ||
                          isStarted(p) ||
                          (!canBeDifferential && !p.isDifferential)
                        }
                        aria-label={t('floatingRate.periods.fieldForRow', {
                          field: t('floatingRate.periods.isDifferential'),
                          row: i + 1,
                        })}
                        onCheckedChange={v =>
                          updatePeriod(p.key, { isDifferential: !!v })
                        }
                      />
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      {!isStarted(p) && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={periodsLocked}
                          aria-label={t('floatingRate.periods.remove', {
                            row: i + 1,
                          })}
                          onClick={() => removePeriod(p.key)}
                        >
                          <Trash2 className="h-4 w-4 text-red-600" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {periods.some(isStarted) && (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {t('floatingRate.periods.startedNote')}
            </p>
          )}
          {isBaseLendingRate ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {t('floatingRate.periods.baseRateNote')}
            </p>
          ) : (
            !baseRateAvailable &&
            !baseRateFailed && (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                {t('floatingRate.periods.noBaseRateNote')}
              </p>
            )
          )}
        </div>

        {messages.length > 0 && (
          <div
            role="alert"
            className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
          >
            {messages.length === 1 ? (
              messages[0]
            ) : (
              <ul className="list-disc pl-5 space-y-1">
                {messages.map((message, index) => (
                  <li key={index}>{message}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              navigate(
                initial?.id
                  ? `/products/floating-rates/${initial.id}`
                  : '/products/floating-rates'
              )
            }
          >
            {t('common:actions.cancel')}
          </Button>
          <Button
            type="submit"
            className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
            disabled={submitting || businessDate === undefined}
          >
            {submitting
              ? t('common:actions.saving')
              : t('common:actions.submit')}
          </Button>
        </div>
      </fieldset>
    </form>
  )
}

export default FloatingRateForm
