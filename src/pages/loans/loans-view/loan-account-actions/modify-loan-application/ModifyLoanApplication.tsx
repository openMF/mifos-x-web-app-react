/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import i18next from 'i18next'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'

import AppSelect from '@/components/custom/select/AppSelect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import fineract from '@/lib/axios'
import { dateArrayToInputValue, inputToFineractDate } from '@/lib/date-utils'
import { datatableErrorMessage } from '@/lib/datatables-api'
import {
  ErrorMessage,
  LoanActionLayout,
} from '@/pages/loans/loans-view/loan-view-components'
import {
  useLoanViewPath,
  type LoanCharge,
  type LoanDetails,
} from '@/pages/loans/loans-view/loan-view-shared'

/** The loan fields this page reads on top of LoanDetails */
type ModifiableLoan = LoanDetails & {
  loanProductId?: number
  loanProductName?: string
}

/** accountType.individual → individual, the value POST/PUT /loans takes */
const loanTypeValue = (code?: string) => code?.split('.').pop() ?? 'individual'

/**
 * Fineract replaces the loan's charges with the `charges` sent on a modify,
 * and drops them all when none are sent, so the current ones go back as they are.
 */
const chargesPayload = (charges: LoanCharge[] = []) =>
  charges.map(charge => ({
    id: charge.id,
    chargeId: charge.chargeId,
    amount: charge.amountOrPercentage ?? charge.amount,
    dueDate: charge.dueDate
      ? inputToFineractDate(dateArrayToInputValue(charge.dueDate))
      : undefined,
  }))

/**
 * Modify Application for a loan that is submitted and pending approval: the
 * amount, term, repayments, interest rate and dates.
 */
const ModifyLoanApplication = () => {
  const { t } = useTranslation(['loans', 'common'])
  const navigate = useNavigate()

  const frequencyOptions = [
    { id: 0, name: t('loans:actionPages.frequency.days') },
    { id: 1, name: t('loans:actionPages.frequency.weeks') },
    { id: 2, name: t('loans:actionPages.frequency.months') },
    { id: 3, name: t('loans:actionPages.frequency.years') },
  ]
  const { loanId } = useParams()
  const loanViewPath = useLoanViewPath()

  const [loan, setLoan] = useState<ModifiableLoan | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [principal, setPrincipal] = useState('')
  const [termFrequency, setTermFrequency] = useState('')
  const [termFrequencyType, setTermFrequencyType] = useState('')
  const [numberOfRepayments, setNumberOfRepayments] = useState('')
  const [repaymentEvery, setRepaymentEvery] = useState('')
  const [repaymentFrequencyType, setRepaymentFrequencyType] = useState('')
  const [interestRate, setInterestRate] = useState('')
  const [submittedOnDate, setSubmittedOnDate] = useState('')
  const [expectedDisbursementDate, setExpectedDisbursementDate] = useState('')
  const [externalId, setExternalId] = useState('')

  useEffect(() => {
    if (!loanId) return
    let cancelled = false
    setLoading(true)
    fineract
      .get<ModifiableLoan>(`v1/loans/${loanId}`, {
        params: { associations: 'charges' },
      })
      .then(res => {
        if (cancelled) return
        const l = res.data
        setLoan(l)
        setPrincipal(String(l.principal ?? ''))
        setTermFrequency(String(l.termFrequency ?? ''))
        setTermFrequencyType(String(l.termPeriodFrequencyType?.id ?? ''))
        setNumberOfRepayments(String(l.numberOfRepayments ?? ''))
        setRepaymentEvery(String(l.repaymentEvery ?? ''))
        setRepaymentFrequencyType(String(l.repaymentFrequencyType?.id ?? ''))
        setInterestRate(String(l.interestRatePerPeriod ?? ''))
        setSubmittedOnDate(dateArrayToInputValue(l.timeline?.submittedOnDate))
        setExpectedDisbursementDate(
          dateArrayToInputValue(l.timeline?.expectedDisbursementDate)
        )
        setExternalId(l.externalId ?? '')
      })
      .catch(e => {
        if (cancelled) return
        console.error('loan load failed', e)
        setError(
          datatableErrorMessage(e) ??
            i18next.t('loans:actionPages.errors.loadLoan')
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [loanId])

  const isPending = Boolean(loan?.status?.pendingApproval)
  const required = [
    principal,
    termFrequency,
    termFrequencyType,
    numberOfRepayments,
    repaymentEvery,
    repaymentFrequencyType,
    interestRate,
    submittedOnDate,
    expectedDisbursementDate,
  ]
  const canSubmit =
    Boolean(loan && isPending) &&
    required.every(value => value !== '') &&
    Number(principal) > 0 &&
    Number(numberOfRepayments) > 0 &&
    Number(repaymentEvery) > 0 &&
    Number(termFrequency) > 0

  const onSubmit = async () => {
    if (!loanId || !loan || !canSubmit) return
    setSaving(true)
    setError(null)
    try {
      await fineract.put(`v1/loans/${loanId}`, {
        loanType: loanTypeValue(loan.loanType?.code),
        clientId: loan.clientId,
        groupId: loan.group?.id,
        productId: loan.loanProductId,
        principal: Number(principal),
        loanTermFrequency: Number(termFrequency),
        loanTermFrequencyType: Number(termFrequencyType),
        numberOfRepayments: Number(numberOfRepayments),
        repaymentEvery: Number(repaymentEvery),
        repaymentFrequencyType: Number(repaymentFrequencyType),
        interestRatePerPeriod: Number(interestRate),
        submittedOnDate: inputToFineractDate(submittedOnDate),
        expectedDisbursementDate: inputToFineractDate(expectedDisbursementDate),
        externalId: externalId.trim() || undefined,
        charges: chargesPayload(loan.charges),
        dateFormat: 'dd MMMM yyyy',
        locale: 'en',
      })
      navigate(loanViewPath())
    } catch (e) {
      console.error('modify application failed', e)
      setError(datatableErrorMessage(e) ?? t('loans:actionPages.errors.modify'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <LoanActionLayout title={t('loans:modifyApplication')}>
      {loading && (
        <p className="text-sm text-zinc-500">{t('common:ui.loading')}</p>
      )}

      {loan && !isPending && (
        <ErrorMessage>
          {t('loans:actionPages.messages.modifyOnlyPending')}
        </ErrorMessage>
      )}

      {loan && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <Label>{t('loans:actionPages.fields.product')}</Label>
              <p className="py-2">{loan.loanProductName ?? '—'}</p>
            </div>
            <div className="space-y-1">
              <Label>{t('loans:list.fields.currency')}</Label>
              <p className="py-2">{loan.currency?.code ?? '—'}</p>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="modify-principal">
              {t('loans:list.principal')}*
            </Label>
            <Input
              id="modify-principal"
              type="number"
              min="0"
              step="0.01"
              value={principal}
              onChange={e => setPrincipal(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="modify-term">
                {t('loans:actionPages.fields.loanTerm')}*
              </Label>
              <Input
                id="modify-term"
                type="number"
                min="1"
                value={termFrequency}
                onChange={e => setTermFrequency(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>{t('loans:actionPages.fields.termFrequency')}*</Label>
              <AppSelect
                selectLabel=""
                selectValue={termFrequencyType}
                selectOnChange={setTermFrequencyType}
                selectPlaceholder={t(
                  'loans:actionPages.placeholders.selectFrequency'
                )}
                selectOptions={frequencyOptions}
                selectClassname="w-full"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="modify-repayments">
              {t('loans:list.fields.numberOfRepayments')}*
            </Label>
            <Input
              id="modify-repayments"
              type="number"
              min="1"
              value={numberOfRepayments}
              onChange={e => setNumberOfRepayments(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="modify-repay-every">
                {t('loans:actionPages.fields.repaidEvery')}*
              </Label>
              <Input
                id="modify-repay-every"
                type="number"
                min="1"
                value={repaymentEvery}
                onChange={e => setRepaymentEvery(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>{t('loans:actionPages.fields.repaymentFrequency')}*</Label>
              <AppSelect
                selectLabel=""
                selectValue={repaymentFrequencyType}
                selectOnChange={setRepaymentFrequencyType}
                selectPlaceholder={t(
                  'loans:actionPages.placeholders.selectFrequency'
                )}
                selectOptions={frequencyOptions.slice(0, 3)}
                selectClassname="w-full"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="modify-interest">
              {t('loans:actionPages.fields.nominalInterestRate')}*
            </Label>
            <Input
              id="modify-interest"
              type="number"
              min="0"
              step="0.01"
              value={interestRate}
              onChange={e => setInterestRate(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="modify-submitted">
                {t('loans:actionPages.fields.submittedOn')}*
              </Label>
              <Input
                id="modify-submitted"
                type="date"
                value={submittedOnDate}
                onChange={e => setSubmittedOnDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="modify-disbursement">
                {t('loans:actionPages.fields.expectedDisbursementOn')}*
              </Label>
              <Input
                id="modify-disbursement"
                type="date"
                min={submittedOnDate || undefined}
                value={expectedDisbursementDate}
                onChange={e => setExpectedDisbursementDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="modify-external-id">
              {t('loans:list.fields.externalId')}
            </Label>
            <Input
              id="modify-external-id"
              value={externalId}
              onChange={e => setExternalId(e.target.value)}
            />
          </div>
        </>
      )}

      {error && <ErrorMessage>{error}</ErrorMessage>}

      <div className="flex gap-4 pt-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => navigate(-1)}
          disabled={saving}
        >
          {t('common:actions.cancel')}
        </Button>
        <Button
          type="button"
          className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
          onClick={onSubmit}
          disabled={!canSubmit || saving}
        >
          {saving
            ? t('loans:delinquencyTags.submitting')
            : t('common:actions.submit')}
        </Button>
      </div>
    </LoanActionLayout>
  )
}

export default ModifyLoanApplication
