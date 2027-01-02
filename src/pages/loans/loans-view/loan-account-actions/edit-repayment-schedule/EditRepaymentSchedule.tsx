/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import i18next from 'i18next'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { useAccountBreadcrumbs } from '@/components/custom/breadcrumbs/accountBreadcrumbs'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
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
import fineract from '@/lib/axios'
import {
  dateArrayToInputValue,
  formatDate,
  inputToFineractDate,
} from '@/lib/date-utils'
import { datatableErrorMessage } from '@/lib/datatables-api'
import { ErrorMessage } from '@/pages/loans/loans-view/loan-view-components'
import {
  formatAmount,
  useLoanViewPath,
} from '@/pages/loans/loans-view/loan-view-shared'

/** A schedule period as GET /loans/{id}?associations=repaymentSchedule returns it */
type SchedulePeriod = {
  period?: number
  dueDate?: number[]
  principalDue?: number
  interestDue?: number
  feeChargesDue?: number
  penaltyChargesDue?: number
  totalDueForPeriod?: number
  totalInstallmentAmountForPeriod?: number
  principalLoanBalanceOutstanding?: number
}

type Schedule = {
  currency?: { code?: string }
  periods?: SchedulePeriod[]
}

/** What the user changed on one installment, keyed by its original due date */
type InstallmentChange = {
  /** yyyy-MM-dd */
  modifiedDueDate?: string
  installmentAmount?: string
  deleted?: boolean
}

const DATE_FORMAT = 'dd MMMM yyyy'

/**
 * Edit Repayment Schedule for a pending loan whose product allows variable
 * installments: change an installment's due date or amount, or delete it,
 * check the result, then save it, like the Angular web app.
 */
const EditRepaymentSchedule = () => {
  const { t } = useTranslation(['loans', 'common'])
  const navigate = useNavigate()
  const { loanId } = useParams()
  const loanViewPath = useLoanViewPath()
  const breadcrumbs = useAccountBreadcrumbs({
    actionLabel: t('loans:actionPages.titles.editSchedule'),
  })

  const [schedule, setSchedule] = useState<Schedule | null>(null)
  const [preview, setPreview] = useState<Schedule | null>(null)
  const [changes, setChanges] = useState<Record<string, InstallmentChange>>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)

  // pattern update: one amount for a range of installments
  const [patternFrom, setPatternFrom] = useState('')
  const [patternTo, setPatternTo] = useState('')
  const [patternAmount, setPatternAmount] = useState('')

  const loadSchedule = useCallback(async () => {
    if (!loanId) return
    setLoading(true)
    setError(null)
    try {
      const res = await fineract.get<{ repaymentSchedule?: Schedule }>(
        `v1/loans/${loanId}`,
        { params: { associations: 'repaymentSchedule' } }
      )
      setSchedule(res.data.repaymentSchedule ?? null)
    } catch (e) {
      console.error('repayment schedule load failed', e)
      setError(
        datatableErrorMessage(e) ??
          i18next.t('loans:actionPages.errors.loadSchedule')
      )
    } finally {
      setLoading(false)
    }
  }, [loanId])

  useEffect(() => {
    loadSchedule()
  }, [loadSchedule])

  // the installments (period 0 is the disbursement)
  const installments = useMemo(
    () => (schedule?.periods ?? []).filter(p => p.period),
    [schedule]
  )

  const keyOf = (p: SchedulePeriod) => dateArrayToInputValue(p.dueDate)

  const updateChange = (key: string, patch: Partial<InstallmentChange>) => {
    setPreview(null)
    setChanges(prev => {
      const next = { ...prev, [key]: { ...prev[key], ...patch } }
      const c = next[key]
      if (!c.deleted && !c.modifiedDueDate && !c.installmentAmount) {
        delete next[key]
      }
      return next
    })
  }

  const applyPattern = () => {
    const from = Number(patternFrom)
    const to = Number(patternTo)
    if (!from || !to || !patternAmount) return
    setPreview(null)
    setChanges(prev => {
      const next = { ...prev }
      installments.forEach(p => {
        const n = p.period ?? 0
        const key = keyOf(p)
        // an installment marked for deletion stays deleted; its checkbox
        // is the way to bring it back
        if (
          n >= Math.min(from, to) &&
          n <= Math.max(from, to) &&
          !next[key]?.deleted
        ) {
          next[key] = { ...next[key], installmentAmount: patternAmount }
        }
      })
      return next
    })
  }

  const changeCount = Object.keys(changes).length

  const payload = () => {
    const modifiedinstallments: {
      dueDate: string
      modifiedDueDate?: string
      installmentAmount?: number
    }[] = []
    const deletedinstallments: { dueDate: string }[] = []
    Object.entries(changes).forEach(([key, change]) => {
      const dueDate = inputToFineractDate(key) ?? ''
      if (change.deleted) {
        deletedinstallments.push({ dueDate })
        return
      }
      modifiedinstallments.push({
        dueDate,
        modifiedDueDate: change.modifiedDueDate
          ? inputToFineractDate(change.modifiedDueDate)
          : undefined,
        installmentAmount: change.installmentAmount
          ? Number(change.installmentAmount)
          : undefined,
      })
    })
    return {
      exceptions: {
        modifiedinstallments,
        ...(deletedinstallments.length ? { deletedinstallments } : {}),
      },
      dateFormat: DATE_FORMAT,
      locale: 'en',
    }
  }

  const runCommand = async (command: string, body: object) =>
    fineract.post(`v1/loans/${loanId}/schedule`, body, {
      params: { command },
    })

  const onValidate = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await runCommand('calculateLoanSchedule', payload())
      setPreview(res.data as Schedule)
    } catch (e) {
      console.error('schedule calculation failed', e)
      setError(
        datatableErrorMessage(e) ??
          t('loans:actionPages.errors.calculateSchedule')
      )
    } finally {
      setBusy(false)
    }
  }

  const onSubmit = async () => {
    setBusy(true)
    setError(null)
    try {
      await runCommand('addVariations', payload())
      navigate(loanViewPath('repayment-schedule'))
    } catch (e) {
      console.error('schedule variations failed', e)
      setError(
        datatableErrorMessage(e) ?? t('loans:actionPages.errors.saveSchedule')
      )
      setBusy(false)
    }
  }

  const onReset = async () => {
    setConfirmReset(false)
    setBusy(true)
    setError(null)
    try {
      await runCommand('deleteVariations', {})
      setChanges({})
      setPreview(null)
      await loadSchedule()
    } catch (e) {
      console.error('schedule reset failed', e)
      setError(
        datatableErrorMessage(e) ??
          t('loans:actionPages.errors.recoverSchedule')
      )
    } finally {
      setBusy(false)
    }
  }

  const currency = schedule?.currency?.code ?? ''
  const previewPeriods = (preview?.periods ?? []).filter(p => p.period)

  return (
    <div className="min-h-screen px-6 py-10 bg-gray-50 dark:bg-zinc-900">
      <AppBreadCrumbs items={breadcrumbs} />

      <div className="bg-white dark:bg-zinc-800 shadow-md rounded-lg p-8 max-w-6xl mx-auto space-y-6">
        <h2 className="text-2xl font-semibold">
          {t('loans:actionPages.titles.editSchedule')}
        </h2>

        {loading && (
          <p className="text-sm text-zinc-500">{t('common:ui.loading')}</p>
        )}

        {!loading && schedule && (
          <>
            {/* pattern update */}
            <div className="rounded-md border border-zinc-200 dark:border-zinc-700 p-4 space-y-3">
              <h3 className="font-medium">
                {t('loans:actionPages.messages.patternUpdate')}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                <div className="space-y-2">
                  <Label htmlFor="pattern-from">
                    {t('loans:actionPages.fields.fromInstallment')}
                  </Label>
                  <Input
                    id="pattern-from"
                    type="number"
                    min="1"
                    max={installments.length}
                    value={patternFrom}
                    onChange={e => setPatternFrom(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="pattern-to">
                    {t('loans:actionPages.fields.toInstallment')}
                  </Label>
                  <Input
                    id="pattern-to"
                    type="number"
                    min="1"
                    max={installments.length}
                    value={patternTo}
                    onChange={e => setPatternTo(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="pattern-amount">
                    {t('loans:actionPages.fields.installmentAmount')}
                  </Label>
                  <Input
                    id="pattern-amount"
                    type="number"
                    min="0"
                    step="0.01"
                    value={patternAmount}
                    onChange={e => setPatternAmount(e.target.value)}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={applyPattern}
                  disabled={
                    busy || !patternFrom || !patternTo || !patternAmount
                  }
                >
                  {t('loans:actionPages.buttons.apply')}
                </Button>
              </div>
            </div>

            {/* installments */}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>{t('loans:actionPages.fields.dueDate')}</TableHead>
                  <TableHead>
                    {t('loans:actionPages.fields.newDueDate')}
                  </TableHead>
                  <TableHead className="text-right">
                    {t('loans:list.principal')}
                  </TableHead>
                  <TableHead className="text-right">
                    {t('loans:dashboard.interest')}
                  </TableHead>
                  <TableHead className="text-right">
                    {t('loans:actionPages.fields.installment')}
                  </TableHead>
                  <TableHead>
                    {t('loans:actionPages.fields.newInstallmentAmount')}
                  </TableHead>
                  <TableHead className="text-center">
                    {t('common:actions.delete')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {installments.map(p => {
                  const key = keyOf(p)
                  const change = changes[key] ?? {}
                  return (
                    <TableRow
                      key={key}
                      className={
                        change.deleted
                          ? 'opacity-50 line-through'
                          : changes[key]
                            ? 'bg-amber-50 dark:bg-amber-950/30'
                            : undefined
                      }
                    >
                      <TableCell>{p.period}</TableCell>
                      <TableCell>{formatDate(p.dueDate)}</TableCell>
                      <TableCell>
                        <Input
                          type="date"
                          aria-label={t(
                            'loans:actionPages.messages.newDueDateFor',
                            { number: p.period }
                          )}
                          className="w-40"
                          value={change.modifiedDueDate ?? ''}
                          disabled={busy || change.deleted}
                          onChange={e =>
                            updateChange(key, {
                              modifiedDueDate: e.target.value || undefined,
                            })
                          }
                        />
                      </TableCell>
                      <TableCell className="text-right">
                        {formatAmount(p.principalDue)}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatAmount(p.interestDue)}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatAmount(
                          p.totalInstallmentAmountForPeriod ??
                            p.totalDueForPeriod
                        )}
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          aria-label={t(
                            'loans:actionPages.messages.newAmountFor',
                            { number: p.period }
                          )}
                          className="w-36"
                          value={change.installmentAmount ?? ''}
                          disabled={busy || change.deleted}
                          onChange={e =>
                            updateChange(key, {
                              installmentAmount: e.target.value || undefined,
                            })
                          }
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <input
                          type="checkbox"
                          aria-label={t(
                            'loans:actionPages.messages.deleteInstallment',
                            { number: p.period }
                          )}
                          checked={Boolean(change.deleted)}
                          disabled={busy}
                          onChange={e =>
                            updateChange(key, {
                              deleted: e.target.checked || undefined,
                            })
                          }
                        />
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>

            {/* the schedule Fineract calculates from the changes */}
            {preview && (
              <div className="space-y-2">
                <h3 className="font-medium">
                  {t('loans:actionPages.messages.newSchedule')}
                </h3>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>#</TableHead>
                      <TableHead>
                        {t('loans:actionPages.fields.dueDate')}
                      </TableHead>
                      <TableHead className="text-right">
                        {t('loans:list.principal')}
                      </TableHead>
                      <TableHead className="text-right">
                        {t('loans:dashboard.interest')}
                      </TableHead>
                      <TableHead className="text-right">
                        {t('loans:actionPages.fields.fees')}
                      </TableHead>
                      <TableHead className="text-right">
                        {t('loans:actionPages.fields.installment')}
                      </TableHead>
                      <TableHead className="text-right">
                        {t('loans:actionPages.fields.balanceOfLoan')}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {previewPeriods.map(p => (
                      <TableRow key={`${p.period}-${keyOf(p)}`}>
                        <TableCell>{p.period}</TableCell>
                        <TableCell>{formatDate(p.dueDate)}</TableCell>
                        <TableCell className="text-right">
                          {formatAmount(p.principalDue)}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatAmount(p.interestDue)}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatAmount(p.feeChargesDue)}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatAmount(p.totalDueForPeriod)}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatAmount(p.principalLoanBalanceOutstanding)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {changeCount
                ? t('loans:actionPages.messages.changedCount', {
                    count: changeCount,
                  })
                : t('loans:actionPages.messages.changeHint')}
              {currency &&
                ` ${t('loans:actionPages.messages.amountsIn', { currency })}`}
            </p>
          </>
        )}

        {error && <ErrorMessage>{error}</ErrorMessage>}

        <div className="flex flex-wrap gap-4 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate(-1)}
            disabled={busy}
          >
            {t('common:actions.cancel')}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setConfirmReset(true)}
            disabled={busy || loading}
          >
            {t('loans:actionPages.buttons.recoverOriginal')}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={onValidate}
            disabled={busy || !changeCount}
          >
            {t('loans:actionPages.buttons.validate')}
          </Button>
          <Button
            type="button"
            className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
            onClick={onSubmit}
            disabled={busy || !changeCount || !preview}
          >
            {busy
              ? t('loans:actionPages.buttons.working')
              : t('common:actions.submit')}
          </Button>
        </div>
      </div>

      <AlertDialog open={confirmReset} onOpenChange={setConfirmReset}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('loans:actionPages.buttons.recoverOriginal')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('loans:actionPages.messages.recoverOriginalConfirm')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common:actions.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={onReset}>
              {t('loans:delinquencyTags.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default EditRepaymentSchedule
