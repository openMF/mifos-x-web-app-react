/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import AppSelect from '@/components/custom/select/AppSelect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import fineract from '@/lib/axios'
import { datatableErrorMessage } from '@/lib/datatables-api'
import {
  ErrorMessage,
  LoanActionLayout,
} from '@/pages/loans/loans-view/loan-view-components'
import {
  formatAmount,
  useLoanViewPath,
  type LoanCharge,
} from '@/pages/loans/loans-view/loan-view-shared'

type PaymentType = { id: number; name: string }

/**
 * Adjust Loan Charge: posts a charge adjustment, which pays back part or all
 * of a charge on an active loan, like the Angular web app.
 */
const AdjustLoanCharge = () => {
  const navigate = useNavigate()
  const { loanId, chargeId } = useParams()
  const loanViewPath = useLoanViewPath()

  const [charge, setCharge] = useState<LoanCharge | null>(null)
  const [paymentTypes, setPaymentTypes] = useState<PaymentType[]>([])

  const [amount, setAmount] = useState('')
  const [externalId, setExternalId] = useState('')
  const [paymentTypeId, setPaymentTypeId] = useState('')
  const [note, setNote] = useState('')
  const [showPaymentDetails, setShowPaymentDetails] = useState(false)
  const [accountNumber, setAccountNumber] = useState('')
  const [checkNumber, setCheckNumber] = useState('')
  const [routingCode, setRoutingCode] = useState('')
  const [receiptNumber, setReceiptNumber] = useState('')
  const [bankNumber, setBankNumber] = useState('')

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!loanId || !chargeId) return
    let cancelled = false
    Promise.all([
      fineract.get<LoanCharge>(`v1/loans/${loanId}/charges/${chargeId}`),
      fineract.get<PaymentType[]>('v1/paymenttypes'),
    ])
      .then(([chargeRes, typesRes]) => {
        if (cancelled) return
        setCharge(chargeRes.data)
        setAmount(prev => prev || String(chargeRes.data.amount ?? ''))
        setPaymentTypes(
          (typesRes.data ?? []).map(p => ({ id: p.id, name: p.name }))
        )
      })
      .catch(e => {
        if (cancelled) return
        console.error('charge load failed', e)
        setError(datatableErrorMessage(e) ?? 'Could not load the charge.')
      })
    return () => {
      cancelled = true
    }
  }, [loanId, chargeId])

  const canSubmit = Boolean(charge && Number(amount) > 0)

  const onSubmit = async () => {
    if (!loanId || !chargeId || !canSubmit) return
    setSaving(true)
    setError(null)
    const detail = (value: string) =>
      showPaymentDetails ? value.trim() || undefined : undefined
    try {
      await fineract.post(
        `v1/loans/${loanId}/charges/${chargeId}`,
        {
          amount: Number(amount),
          externalId: externalId.trim() || undefined,
          paymentTypeId: paymentTypeId ? Number(paymentTypeId) : undefined,
          note: note.trim() || undefined,
          accountNumber: detail(accountNumber),
          checkNumber: detail(checkNumber),
          routingCode: detail(routingCode),
          receiptNumber: detail(receiptNumber),
          bankNumber: detail(bankNumber),
          locale: 'en',
        },
        { params: { command: 'adjustment' } }
      )
      navigate(loanViewPath('charges'))
    } catch (e) {
      console.error('charge adjustment failed', e)
      setError(
        datatableErrorMessage(e) ??
          'Could not adjust the charge. Please try again.'
      )
    } finally {
      setSaving(false)
    }
  }

  const currency = charge?.currency?.code ?? ''

  return (
    <LoanActionLayout title="Adjust Loan Charge">
      {charge && (
        <div className="grid grid-cols-2 gap-y-2 rounded-md border border-zinc-200 dark:border-zinc-700 p-4">
          <div className="font-medium">Charge</div>
          <div className="text-right">{charge.name}</div>
          <div className="font-medium">Amount</div>
          <div className="text-right">
            {currency} {formatAmount(charge.amount)}
          </div>
          <div className="font-medium">Paid</div>
          <div className="text-right">
            {currency} {formatAmount(charge.amountPaid)}
          </div>
          <div className="font-medium">Outstanding</div>
          <div className="text-right">
            {currency} {formatAmount(charge.amountOutstanding)}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="adjust-amount">Amount*</Label>
        <Input
          id="adjust-amount"
          type="number"
          min="0"
          step="0.01"
          value={amount}
          onChange={e => setAmount(e.target.value)}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="adjust-external-id">External Id</Label>
        <Input
          id="adjust-external-id"
          value={externalId}
          onChange={e => setExternalId(e.target.value)}
        />
      </div>

      <div className="space-y-2">
        <Label>Payment Type</Label>
        <AppSelect
          selectLabel=""
          selectValue={paymentTypeId}
          selectOnChange={setPaymentTypeId}
          selectPlaceholder="Select payment type"
          selectOptions={paymentTypes}
          selectClassname="w-full"
        />
      </div>

      <div className="flex items-center gap-3">
        <input
          id="adjust-payment-details"
          type="checkbox"
          checked={showPaymentDetails}
          onChange={e => setShowPaymentDetails(e.target.checked)}
        />
        <Label htmlFor="adjust-payment-details">Show Payment Details</Label>
      </div>

      {showPaymentDetails && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(
            [
              ['Account #', accountNumber, setAccountNumber],
              ['Cheque #', checkNumber, setCheckNumber],
              ['Routing Code', routingCode, setRoutingCode],
              ['Receipt #', receiptNumber, setReceiptNumber],
              ['Bank #', bankNumber, setBankNumber],
            ] as const
          ).map(([label, value, setValue]) => (
            <div key={label} className="space-y-2">
              <Label>{label}</Label>
              <Input value={value} onChange={e => setValue(e.target.value)} />
            </div>
          ))}
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="adjust-note">Note</Label>
        <Textarea
          id="adjust-note"
          rows={3}
          value={note}
          onChange={e => setNote(e.target.value)}
        />
      </div>

      {error && <ErrorMessage>{error}</ErrorMessage>}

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
          type="button"
          className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
          onClick={onSubmit}
          disabled={!canSubmit || saving}
        >
          {saving ? 'Submitting...' : 'Submit'}
        </Button>
      </div>
    </LoanActionLayout>
  )
}

export default AdjustLoanCharge
