/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { useAccountBreadcrumbs } from '@/components/custom/breadcrumbs/accountBreadcrumbs'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import AppSelect from '@/components/custom/select/AppSelect'
import { RescheduleLoansApi } from '@/fineract-api'
import fineract from '@/lib/axios'
import { useBusinessDateState } from '@/lib/business-date'
import {
  dateArrayToInputValue,
  formatDate,
  inputToFineractDate,
} from '@/lib/date-utils'
import { datatableErrorMessage } from '@/lib/datatables-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { ErrorMessage } from '@/pages/loans/loans-view/loan-view-components'
import { useLoanViewPath } from '@/pages/loans/loans-view/loan-view-shared'

const rescheduleLoansApi = new RescheduleLoansApi(getConfiguration())

/** A repayment schedule period as GET /loans/{id}?associations=repaymentSchedule returns it */
type Period = { period?: number; dueDate?: number[]; complete?: boolean }

/** A whole number of at least 1, as Fineract takes for grace periods and extra terms */
const isCount = (value: string) => /^[1-9]\d*$/.test(value)

const LoanReschedule = () => {
  const breadcrumbs = useAccountBreadcrumbs({ actionLabel: 'Reschedule' })
  const navigate = useNavigate()
  const { loanId } = useParams()
  const loanViewPath = useLoanViewPath()

  // what the form offers, as the Angular web app reads it
  const [reasons, setReasons] = useState<{ id: number; name: string }[]>([])
  const [installments, setInstallments] = useState<
    { id: string; name: string }[]
  >([])

  // form state
  const [fromInstallmentOn, setFromInstallmentOn] = useState('')
  const [reasonId, setReasonId] = useState('')
  const [submittedOn, setSubmittedOn] = useBusinessDateState()
  const [comments, setComments] = useState('')

  // each box opens the change it stands for
  const [chgRepaymentDate, setChgRepaymentDate] = useState(false)
  const [adjustedDueDate, setAdjustedDueDate] = useState('')
  const [midTermGrace, setMidTermGrace] = useState(false)
  const [graceOnPrincipal, setGraceOnPrincipal] = useState('')
  const [graceOnInterest, setGraceOnInterest] = useState('')
  const [extendPeriod, setExtendPeriod] = useState(false)
  const [extraTerms, setExtraTerms] = useState('')
  const [adjustRates, setAdjustRates] = useState(false)
  const [newInterestRate, setNewInterestRate] = useState('')

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!loanId) return
    let active = true
    fineract
      .get<{ rescheduleReasons?: { id: number; name: string }[] }>(
        'v1/rescheduleloans/template'
      )
      .then(res => {
        if (active) setReasons(res.data.rescheduleReasons ?? [])
      })
      .catch(e => {
        console.error('reschedule template failed', e)
        if (active)
          setError(
            datatableErrorMessage(e) ?? 'Could not load the reschedule reasons.'
          )
      })
    // A request starts from the due date of an installment still unpaid
    fineract
      .get<{ repaymentSchedule?: { periods?: Period[] } }>(
        `v1/loans/${loanId}`,
        { params: { associations: 'repaymentSchedule' } }
      )
      .then(res => {
        if (!active) return
        setInstallments(
          (res.data.repaymentSchedule?.periods ?? [])
            .filter(p => p.period != null && !p.complete && p.dueDate)
            .map(p => ({
              id: dateArrayToInputValue(p.dueDate),
              name: `${formatDate(p.dueDate)} (installment ${p.period})`,
            }))
        )
      })
      .catch(e => {
        console.error('repayment schedule failed', e)
        if (active)
          setError(
            datatableErrorMessage(e) ?? 'Could not load the repayment schedule.'
          )
      })
    return () => {
      active = false
    }
  }, [loanId])

  // validation: the base fields, and a value for every change that is ticked
  const canSubmit = Boolean(
    fromInstallmentOn &&
    submittedOn &&
    reasonId &&
    (!chgRepaymentDate || adjustedDueDate) &&
    (!midTermGrace ||
      ((graceOnPrincipal || graceOnInterest) &&
        (!graceOnPrincipal || isCount(graceOnPrincipal)) &&
        (!graceOnInterest || isCount(graceOnInterest)))) &&
    (!extendPeriod || isCount(extraTerms)) &&
    (!adjustRates || (newInterestRate !== '' && Number(newInterestRate) >= 0))
  )

  // handle submit
  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit || !loanId) return
    setSaving(true)
    setError(null)
    try {
      await rescheduleLoansApi.createLoanRescheduleRequest({
        loanId: Number(loanId),
        rescheduleFromDate: inputToFineractDate(fromInstallmentOn),
        rescheduleReasonId: Number(reasonId),
        submittedOnDate: inputToFineractDate(submittedOn),
        rescheduleReasonComment: comments.trim() || undefined,
        // only the changes that are ticked
        ...(chgRepaymentDate && {
          adjustedDueDate: inputToFineractDate(adjustedDueDate),
        }),
        ...(midTermGrace &&
          graceOnPrincipal && { graceOnPrincipal: Number(graceOnPrincipal) }),
        ...(midTermGrace &&
          graceOnInterest && { graceOnInterest: Number(graceOnInterest) }),
        ...(extendPeriod && { extraTerms: Number(extraTerms) }),
        ...(adjustRates && { newInterestRate: Number(newInterestRate) }),
        dateFormat: 'dd MMMM yyyy',
        locale: 'en',
      })
      navigate(loanViewPath())
    } catch (err) {
      console.error('reschedule request failed', err)
      setError(
        datatableErrorMessage(err) ??
          'Could not create the reschedule request. Please try again.'
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen px-6 py-10 bg-gray-50 dark:bg-zinc-900">
      {/* breadcrumbs */}
      <AppBreadCrumbs items={breadcrumbs} />

      {/* form card */}
      <div className="bg-white dark:bg-zinc-800 shadow-md rounded-lg p-8 max-w-2xl mx-auto">
        <h2 className="text-2xl font-semibold mb-6">Reschedule</h2>

        <form onSubmit={onSubmit} className="space-y-6">
          {/* the unpaid installment the request starts from */}
          <AppSelect
            selectLabel="Reschedule from Installment On*"
            selectPlaceholder="Select installment"
            selectValue={fromInstallmentOn}
            selectOnChange={setFromInstallmentOn}
            selectOptions={installments}
            selectEmptyMessage="No unpaid installments"
            selectClassname="w-full space-y-2"
          />

          {/* reason dropdown */}
          <AppSelect
            selectLabel="Reason for Rescheduling*"
            selectPlaceholder="Select reason"
            selectValue={reasonId}
            selectOnChange={setReasonId}
            selectOptions={reasons}
            selectEmptyMessage="No reschedule reasons are set up"
            selectClassname="w-full space-y-2"
          />

          {/* submitted on */}
          <div className="space-y-2">
            <Label htmlFor="reschedule-submitted-on">Submitted On*</Label>
            <Input
              id="reschedule-submitted-on"
              type="date"
              value={submittedOn}
              onChange={e => setSubmittedOn(e.target.value)}
            />
          </div>

          {/* comments */}
          <div className="space-y-2">
            <Label htmlFor="reschedule-comments">Comments</Label>
            <Input
              id="reschedule-comments"
              value={comments}
              onChange={e => setComments(e.target.value)}
            />
          </div>

          {/* the changes, each with its own field */}
          <div className="space-y-4">
            <label className="flex items-center gap-3">
              <Checkbox
                checked={chgRepaymentDate}
                onCheckedChange={v => setChgRepaymentDate(Boolean(v))}
              />
              <span>Change Repayment Date</span>
            </label>
            {chgRepaymentDate && (
              <div className="space-y-2 pl-8">
                <Label htmlFor="reschedule-adjusted-due-date">
                  Installment Rescheduled to*
                </Label>
                <Input
                  id="reschedule-adjusted-due-date"
                  type="date"
                  value={adjustedDueDate}
                  onChange={e => setAdjustedDueDate(e.target.value)}
                />
              </div>
            )}

            <label className="flex items-center gap-3">
              <Checkbox
                checked={midTermGrace}
                onCheckedChange={v => setMidTermGrace(Boolean(v))}
              />
              <span>Introduce Mid-term grace periods</span>
            </label>
            {midTermGrace && (
              <div className="flex gap-4 pl-8">
                <div className="flex-1 space-y-2">
                  <Label htmlFor="reschedule-grace-principal">
                    Principal Grace Periods
                  </Label>
                  <Input
                    id="reschedule-grace-principal"
                    inputMode="numeric"
                    value={graceOnPrincipal}
                    onChange={e => setGraceOnPrincipal(e.target.value)}
                  />
                </div>
                <div className="flex-1 space-y-2">
                  <Label htmlFor="reschedule-grace-interest">
                    Interest Grace Periods
                  </Label>
                  <Input
                    id="reschedule-grace-interest"
                    inputMode="numeric"
                    value={graceOnInterest}
                    onChange={e => setGraceOnInterest(e.target.value)}
                  />
                </div>
              </div>
            )}

            <label className="flex items-center gap-3">
              <Checkbox
                checked={extendPeriod}
                onCheckedChange={v => setExtendPeriod(Boolean(v))}
              />
              <span>Extend Repayment Period</span>
            </label>
            {extendPeriod && (
              <div className="space-y-2 pl-8">
                <Label htmlFor="reschedule-extra-terms">
                  Number Of new Repayments*
                </Label>
                <Input
                  id="reschedule-extra-terms"
                  inputMode="numeric"
                  value={extraTerms}
                  onChange={e => setExtraTerms(e.target.value)}
                />
              </div>
            )}

            <label className="flex items-center gap-3">
              <Checkbox
                checked={adjustRates}
                onCheckedChange={v => setAdjustRates(Boolean(v))}
              />
              <span>Adjust interest rates for remainder of loan</span>
            </label>
            {adjustRates && (
              <div className="space-y-2 pl-8">
                <Label htmlFor="reschedule-new-rate">New Interest Rate*</Label>
                <Input
                  id="reschedule-new-rate"
                  type="number"
                  min={0}
                  step="any"
                  value={newInterestRate}
                  onChange={e => setNewInterestRate(e.target.value)}
                />
              </div>
            )}
          </div>

          {error && <ErrorMessage>{error}</ErrorMessage>}

          {/* actions */}
          <div className="flex gap-4 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate(-1)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!canSubmit || saving}
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
            >
              {saving ? 'Submitting...' : 'Submit'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default LoanReschedule
