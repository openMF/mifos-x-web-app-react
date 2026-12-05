/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'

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
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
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
import {
  ErrorMessage,
  TabMessage,
} from '@/pages/loans/loans-view/loan-view-components'
import {
  formatAmount,
  useLoanView,
  type LoanDetails,
} from '@/pages/loans/loans-view/loan-view-shared'

/** A tranche being edited: dates as yyyy-MM-dd */
type Tranche = {
  id?: number
  expectedDisbursementDate: string
  actualDisbursementDate?: string
  principal: number
}

type TrancheLoan = LoanDetails & {
  approvedPrincipal?: number
  disallowExpectedDisbursements?: boolean
}

const toTranches = (loan?: TrancheLoan): Tranche[] =>
  (loan?.disbursementDetails ?? []).map(d => ({
    id: d.id,
    expectedDisbursementDate: dateArrayToInputValue(d.expectedDisbursementDate),
    actualDisbursementDate:
      dateArrayToInputValue(d.actualDisbursementDate) || undefined,
    principal: d.principal ?? 0,
  }))

/**
 * Loan account > Loan Tranche Details tab of a multi-disbursement loan: the
 * tranches, and adding, changing or removing the ones not yet disbursed, as
 * in the Angular web app.
 */
const LoansTrancheDetailsTab = () => {
  const { loan: baseLoan, reload } = useLoanView()
  const loan = baseLoan as TrancheLoan | undefined

  const [tranches, setTranches] = useState<Tranche[]>([])
  const [dirty, setDirty] = useState(false)
  const [editing, setEditing] = useState<{ index: number | null } | null>(null)
  const [formDate, setFormDate] = useState('')
  const [formPrincipal, setFormPrincipal] = useState('')
  const [removing, setRemoving] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  // a save stays in progress until the refreshed loan arrives, so no edit
  // can be made in between and then lost to the refresh
  useEffect(() => {
    setTranches(toTranches(loan))
    setDirty(false)
    setSaving(false)
  }, [loan])

  if (!loan) return <TabMessage>Loading...</TabMessage>

  const status = loan.status ?? {}
  // tranches change only while the loan is approved or active
  const canChange =
    !loan.disallowExpectedDisbursements &&
    !status.pendingApproval &&
    !status.closed &&
    !status.overpaid &&
    Boolean(status.active || status.waitingForDisbursal)
  const approvedPrincipal = loan.approvedPrincipal ?? loan.principal ?? 0
  // amounts are compared in minor units, so 1.10 + 2.20 equals 3.30
  const decimals = loan.currency?.decimalPlaces ?? 2
  const toMinor = (amount: number) => Math.round(amount * 10 ** decimals)
  const totalTranches = tranches.reduce((sum, t) => sum + t.principal, 0)
  const totalMinor = tranches.reduce((sum, t) => sum + toMinor(t.principal), 0)

  const openForm = (index: number | null) => {
    const tranche = index == null ? null : tranches[index]
    setFormError(null)
    setFormDate(tranche?.expectedDisbursementDate ?? '')
    setFormPrincipal(
      String(
        tranche?.principal ??
          Math.max(toMinor(approvedPrincipal) - totalMinor, 0) / 10 ** decimals
      )
    )
    setEditing({ index })
  }

  const saveForm = () => {
    if (!editing) return
    const principal = Number(formPrincipal)
    const others =
      editing.index == null
        ? totalMinor
        : totalMinor - toMinor(tranches[editing.index].principal)
    if (!formDate || !(principal > 0)) {
      setFormError('Enter the expected disbursement date and the principal.')
      return
    }
    if (others + toMinor(principal) > toMinor(approvedPrincipal)) {
      setFormError(
        `The tranches can add up to at most the approved principal (${formatAmount(approvedPrincipal)}).`
      )
      return
    }
    const tranche: Tranche = {
      ...(editing.index == null ? {} : tranches[editing.index]),
      expectedDisbursementDate: formDate,
      principal,
    }
    setTranches(prev =>
      editing.index == null
        ? [...prev, tranche]
        : prev.map((t, i) => (i === editing.index ? tranche : t))
    )
    setDirty(true)
    setEditing(null)
  }

  const onSave = async () => {
    setSaving(true)
    setError(null)
    try {
      await fineract.put(
        `v1/loans/${loan.id}/disbursements/editDisbursements`,
        {
          disbursementData: tranches.map(t => ({
            id: t.id,
            expectedDisbursementDate: inputToFineractDate(
              t.expectedDisbursementDate
            ),
            principal: t.principal,
          })),
          dateFormat: 'dd MMMM yyyy',
          locale: 'en',
        }
      )
      if (reload) reload()
      else {
        setDirty(false)
        setSaving(false)
      }
    } catch (e) {
      console.error('tranche update failed', e)
      setError(
        datatableErrorMessage(e) ??
          'Could not save the tranches. Please try again.'
      )
      setSaving(false)
    }
  }

  const variations = loan.emiAmountVariations ?? []

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        <div>
          <span className="font-medium">
            Maximum Allowed Outstanding Balance:{' '}
          </span>
          {formatAmount(loan.maxOutstandingLoanBalance)}
        </div>
        <div>
          <span className="font-medium">
            Allow Full Term for Each Tranche:{' '}
          </span>
          {loan.allowFullTermForTranche ? 'Yes' : 'No'}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold">Tranches</h3>
          <div className="flex gap-2">
            {canChange && totalMinor < toMinor(approvedPrincipal) && (
              <Button
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={() => openForm(null)}
              >
                Add Tranche
              </Button>
            )}
            {dirty && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={saving}
                  onClick={() => {
                    setTranches(toTranches(loan))
                    setDirty(false)
                    setError(null)
                  }}
                >
                  Discard
                </Button>
                <Button size="sm" onClick={onSave} disabled={saving}>
                  {saving ? 'Saving...' : 'Save Changes'}
                </Button>
              </>
            )}
          </div>
        </div>

        {error && <ErrorMessage>{error}</ErrorMessage>}

        {!tranches.length ? (
          <TabMessage>This loan has no tranches.</TabMessage>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Expected Disbursement On</TableHead>
                <TableHead>Disbursed On</TableHead>
                <TableHead className="text-right">Principal</TableHead>
                {canChange && (
                  <TableHead className="text-center">Actions</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {tranches.map((t, index) => (
                <TableRow key={t.id ?? `new-${index}`}>
                  <TableCell>
                    {formatDate(t.expectedDisbursementDate)}
                  </TableCell>
                  <TableCell>
                    {t.actualDisbursementDate
                      ? formatDate(t.actualDisbursementDate)
                      : 'Not disbursed'}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatAmount(t.principal)}
                  </TableCell>
                  {canChange && (
                    <TableCell className="text-center space-x-1">
                      {!t.actualDisbursementDate && (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={saving}
                            onClick={() => openForm(index)}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-600"
                            disabled={saving}
                            onClick={() => setRemoving(index)}
                          >
                            Remove
                          </Button>
                        </>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
              <TableRow className="font-semibold">
                <TableCell colSpan={2}>
                  Total (approved principal {formatAmount(approvedPrincipal)})
                </TableCell>
                <TableCell className="text-right">
                  {formatAmount(totalTranches)}
                </TableCell>
                {canChange && <TableCell />}
              </TableRow>
            </TableBody>
          </Table>
        )}
      </div>

      {variations.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-lg font-semibold">EMI Amount Variations</h3>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>EMI Amount Variation From</TableHead>
                <TableHead className="text-right">Fixed EMI Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {variations.map((v, index) => (
                <TableRow key={index}>
                  <TableCell>
                    {formatDate(v.termVariationApplicableFrom)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatAmount(v.termValue)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog
        open={Boolean(editing)}
        onOpenChange={o => !o && setEditing(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing?.index == null ? 'Add Tranche' : 'Edit Tranche'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="tranche-date">Expected Disbursement Date*</Label>
              <Input
                id="tranche-date"
                type="date"
                value={formDate}
                onChange={e => setFormDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="tranche-principal">Principal*</Label>
              <Input
                id="tranche-principal"
                type="number"
                min="0"
                step="0.01"
                value={formPrincipal}
                onChange={e => setFormPrincipal(e.target.value)}
              />
            </div>
            {formError && <ErrorMessage>{formError}</ErrorMessage>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button onClick={saveForm}>
              {editing?.index == null ? 'Add' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={removing != null}
        onOpenChange={o => !o && setRemoving(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Tranche</AlertDialogTitle>
            <AlertDialogDescription>
              Remove this tranche? The change is saved when you click Save
              Changes.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setTranches(prev => prev.filter((_, i) => i !== removing))
                setDirty(true)
                setRemoving(null)
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default LoansTrancheDetailsTab
