/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'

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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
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
import { useBusinessDateState } from '@/lib/business-date'
import { formatDate, inputToFineractDate } from '@/lib/date-utils'
import { datatableErrorMessage } from '@/lib/datatables-api'
import {
  ErrorMessage,
  TabMessage,
} from '@/pages/loans/loans-view/loan-view-components'
import {
  formatAmount,
  useLoanView,
  useLoanViewPath,
  type LoanCharge,
} from '@/pages/loans/loans-view/loan-view-shared'
import { MoreHorizontal } from 'lucide-react'

/** Sorts newest due date first, charges without one last */
const dueTime = (c: LoanCharge) =>
  c.dueDate
    ? new Date(c.dueDate[0], c.dueDate[1] - 1, c.dueDate[2]).getTime()
    : 0

const isPercentage = (c: LoanCharge) =>
  (c.chargeCalculationType?.code ?? '').includes('.percent.')

type PendingAction =
  | { kind: 'pay'; charge: LoanCharge }
  | { kind: 'edit'; charge: LoanCharge }
  | { kind: 'waive'; charges: LoanCharge[] }
  | { kind: 'delete'; charge: LoanCharge }

/** Loan account > Charges tab, as in the Angular web app */
const LoansChargesTab = () => {
  const navigate = useNavigate()
  const { loan, reload } = useLoanView()
  const loanViewPath = useLoanViewPath()

  const status = loan?.status
  const isActive = Boolean(status?.active)
  const isPending = Boolean(status?.pendingApproval)

  const charges = useMemo(
    () => [...(loan?.charges ?? [])].sort((a, b) => dueTime(b) - dueTime(a)),
    [loan?.charges]
  )

  // a charge can be waived while the loan is active and it is not settled or a disbursement fee
  const canWaive = (c: LoanCharge) =>
    isActive &&
    !c.paid &&
    !c.waived &&
    c.chargeTimeType?.value !== 'Disbursement'
  const waivable = charges.filter(canWaive)
  const showSelection = waivable.length > 1

  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [pending, setPending] = useState<PendingAction | null>(null)
  const [payDate, setPayDate] = useBusinessDateState()
  const [editAmount, setEditAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dialogError, setDialogError] = useState<string | null>(null)

  const toggle = (id: number) =>
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const allSelected =
    waivable.length > 0 && waivable.every(c => selected.has(c.id))

  const open = (action: PendingAction) => {
    setDialogError(null)
    setError(null)
    if (action.kind === 'edit') {
      const c = action.charge
      setEditAmount(
        String((isPercentage(c) ? c.amountOrPercentage : c.amount) ?? '')
      )
    }
    setPending(action)
  }

  const chargeUrl = (c: LoanCharge) => `v1/loans/${loan?.id}/charges/${c.id}`

  const run = async () => {
    if (!pending || !loan?.id) return
    setBusy(true)
    setDialogError(null)
    try {
      switch (pending.kind) {
        case 'pay':
          await fineract.post(
            chargeUrl(pending.charge),
            {
              transactionDate: inputToFineractDate(payDate),
              dateFormat: 'dd MMMM yyyy',
              locale: 'en',
            },
            { params: { command: 'pay' } }
          )
          break
        case 'edit':
          await fineract.put(chargeUrl(pending.charge), {
            amount: Number(editAmount),
            dateFormat: 'dd MMMM yyyy',
            locale: 'en',
          })
          break
        case 'delete':
          await fineract.delete(chargeUrl(pending.charge))
          break
        case 'waive': {
          // waive one by one, so one charge Fineract refuses does not stop the others
          const results = await Promise.allSettled(
            pending.charges.map(c =>
              fineract.post(chargeUrl(c), {}, { params: { command: 'waive' } })
            )
          )
          const failed = results.filter(r => r.status === 'rejected')
          setSelected(new Set())
          if (failed.length) {
            const reason = (failed[0] as PromiseRejectedResult).reason
            setError(
              `${failed.length} of ${results.length} charges could not be waived. ${
                datatableErrorMessage(reason) ?? ''
              }`.trim()
            )
          }
          break
        }
      }
      setPending(null)
      reload?.()
    } catch (e) {
      console.error(`charge ${pending.kind} failed`, e)
      setDialogError(
        datatableErrorMessage(e) ?? 'The request failed. Please try again.'
      )
    } finally {
      setBusy(false)
    }
  }

  if (!loan) return <TabMessage>Loading...</TabMessage>
  if (!charges.length) return <TabMessage>This loan has no charges.</TabMessage>

  const currency = loan.currency?.code ?? charges[0]?.currency?.code ?? ''
  const total = (pick: (c: LoanCharge) => number | undefined) =>
    charges.reduce((sum, c) => sum + (pick(c) ?? 0), 0)

  const hasActions = (c: LoanCharge) => isActive || (isPending && !c.paid)

  return (
    <div className="space-y-4">
      {error && <ErrorMessage>{error}</ErrorMessage>}

      {selected.size > 0 && (
        <div className="flex items-center justify-between rounded-md border border-zinc-200 dark:border-zinc-700 px-4 py-2">
          <span className="text-sm">
            {selected.size} charge{selected.size === 1 ? '' : 's'} selected
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={() =>
                open({
                  kind: 'waive',
                  charges: waivable.filter(c => selected.has(c.id)),
                })
              }
            >
              Waive selected
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setSelected(new Set())}
            >
              Clear
            </Button>
          </div>
        </div>
      )}

      <Table>
        <TableHeader>
          <TableRow>
            {showSelection && (
              <TableHead className="w-8">
                <input
                  type="checkbox"
                  aria-label="Select all charges that can be waived"
                  checked={allSelected}
                  onChange={() =>
                    setSelected(
                      allSelected ? new Set() : new Set(waivable.map(c => c.id))
                    )
                  }
                />
              </TableHead>
            )}
            <TableHead>Name</TableHead>
            <TableHead>Fee/Penalty</TableHead>
            <TableHead>Payment due at</TableHead>
            <TableHead>Due as of</TableHead>
            <TableHead className="text-right">Due</TableHead>
            <TableHead className="text-right">Paid</TableHead>
            <TableHead className="text-right">Waived</TableHead>
            <TableHead className="text-right">Outstanding</TableHead>
            <TableHead className="text-center">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {charges.map(c => (
            <TableRow
              key={c.id}
              className={
                c.waived || c.paid ? 'text-zinc-500 dark:text-zinc-400' : ''
              }
            >
              {showSelection && (
                <TableCell>
                  {canWaive(c) && (
                    <input
                      type="checkbox"
                      aria-label={`Select ${c.name}`}
                      checked={selected.has(c.id)}
                      onChange={() => toggle(c.id)}
                    />
                  )}
                </TableCell>
              )}
              <TableCell>
                <div className="font-medium">{c.name}</div>
                <div className="text-xs text-zinc-500">
                  {c.chargeCalculationType?.value}
                  {isPercentage(c) && c.percentage != null
                    ? ` (${c.percentage}%)`
                    : ''}
                  {c.waived ? ' · Waived' : c.paid ? ' · Paid' : ''}
                </div>
              </TableCell>
              <TableCell>{c.penalty ? 'Penalty' : 'Fee'}</TableCell>
              <TableCell>{c.chargeTimeType?.value ?? '—'}</TableCell>
              <TableCell>{formatDate(c.dueDate)}</TableCell>
              <TableCell className="text-right">
                {formatAmount(c.amount)}
              </TableCell>
              <TableCell className="text-right">
                {formatAmount(c.amountPaid)}
              </TableCell>
              <TableCell className="text-right">
                {formatAmount(c.amountWaived)}
              </TableCell>
              <TableCell className="text-right">
                {formatAmount(c.amountOutstanding)}
              </TableCell>
              <TableCell className="text-center">
                {/* the menu is not modal: a modal menu that opens a dialog
                    leaves the page unclickable once the dialog closes */}
                {hasActions(c) && (
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Actions for ${c.name}`}
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {isActive && (
                        <DropdownMenuItem
                          onSelect={() =>
                            navigate(loanViewPath(`charges/${c.id}/adjustment`))
                          }
                        >
                          Adjustment
                        </DropdownMenuItem>
                      )}
                      {isPending && (
                        <>
                          <DropdownMenuItem
                            onSelect={() => open({ kind: 'edit', charge: c })}
                          >
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-red-600"
                            onSelect={() => open({ kind: 'delete', charge: c })}
                          >
                            Delete
                          </DropdownMenuItem>
                        </>
                      )}
                      {isActive && c.chargePayable && !c.paid && (
                        <DropdownMenuItem
                          onSelect={() => open({ kind: 'pay', charge: c })}
                        >
                          Pay
                        </DropdownMenuItem>
                      )}
                      {canWaive(c) && (
                        <DropdownMenuItem
                          onSelect={() => open({ kind: 'waive', charges: [c] })}
                        >
                          Waive
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </TableCell>
            </TableRow>
          ))}
          <TableRow className="font-semibold">
            {showSelection && <TableCell />}
            <TableCell colSpan={4}>Total ({currency})</TableCell>
            <TableCell className="text-right">
              {formatAmount(total(c => c.amount))}
            </TableCell>
            <TableCell className="text-right">
              {formatAmount(total(c => c.amountPaid))}
            </TableCell>
            <TableCell className="text-right">
              {formatAmount(total(c => c.amountWaived))}
            </TableCell>
            <TableCell className="text-right">
              {formatAmount(total(c => c.amountOutstanding))}
            </TableCell>
            <TableCell />
          </TableRow>
        </TableBody>
      </Table>

      {/* pay and edit ask for a value */}
      <Dialog
        open={pending?.kind === 'pay' || pending?.kind === 'edit'}
        onOpenChange={o => !o && !busy && setPending(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {pending?.kind === 'pay' ? 'Pay Charge' : 'Edit Charge'}
              {pending && 'charge' in pending ? `: ${pending.charge.name}` : ''}
            </DialogTitle>
          </DialogHeader>
          {pending?.kind === 'pay' && (
            <div className="space-y-2">
              <Label htmlFor="pay-charge-date">Payment Date*</Label>
              <Input
                id="pay-charge-date"
                type="date"
                value={payDate}
                onChange={e => setPayDate(e.target.value)}
              />
            </div>
          )}
          {pending?.kind === 'edit' && (
            <div className="space-y-2">
              <Label htmlFor="edit-charge-amount">
                {isPercentage(pending.charge) ? 'Percentage*' : 'Amount*'}
              </Label>
              <Input
                id="edit-charge-amount"
                type="number"
                min="0"
                step="0.01"
                value={editAmount}
                onChange={e => setEditAmount(e.target.value)}
              />
            </div>
          )}
          {dialogError && <ErrorMessage>{dialogError}</ErrorMessage>}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setPending(null)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button
              onClick={run}
              disabled={
                busy ||
                (pending?.kind === 'pay' && !payDate) ||
                (pending?.kind === 'edit' && !(Number(editAmount) > 0))
              }
            >
              {busy ? 'Saving...' : 'Confirm'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* waive and delete only ask to confirm */}
      <AlertDialog
        open={pending?.kind === 'waive' || pending?.kind === 'delete'}
        onOpenChange={o => !o && !busy && setPending(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pending?.kind === 'delete' ? 'Delete Charge' : 'Waive Charge'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pending?.kind === 'delete' &&
                `Are you sure you want to delete the charge ${pending.charge.name}?`}
              {pending?.kind === 'waive' &&
                (pending.charges.length === 1
                  ? `Are you sure you want to waive the charge ${pending.charges[0].name}?`
                  : `Are you sure you want to waive ${pending.charges.length} charges?`)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {dialogError && <ErrorMessage>{dialogError}</ErrorMessage>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={e => {
                // keep the dialog open until the request is done
                e.preventDefault()
                run()
              }}
            >
              {busy ? 'Working...' : 'Confirm'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default LoansChargesTab
