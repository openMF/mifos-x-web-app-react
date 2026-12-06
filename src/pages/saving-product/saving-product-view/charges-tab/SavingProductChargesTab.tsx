/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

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
import { useBusinessDateState } from '@/lib/business-date'
import { formatDayMonthYear, inputToFineractDate } from '@/lib/date-utils'
import { datatableErrorMessage } from '@/lib/datatables-api'
import {
  ErrorMessage,
  TabMessage,
} from '@/pages/loans/loans-view/loan-view-components'

import { Ban, DollarSign, Flag, Pencil, Trash2 } from 'lucide-react'

import {
  formatMoney,
  useSavingsView,
  type SavingsCharge,
} from '../savings-view-shared'

type PendingAction =
  | { kind: 'pay'; charge: SavingsCharge }
  | { kind: 'edit'; charge: SavingsCharge }
  | { kind: 'waive'; charge: SavingsCharge }
  | { kind: 'inactivate'; charge: SavingsCharge }
  | { kind: 'delete'; charge: SavingsCharge }

/** The actions that only ask to confirm */
type ConfirmKind = 'waive' | 'inactivate' | 'delete'

/** Monthly, annual and weekly fees recur, and can be inactivated */
const RECURRING = ['Monthly Fee', 'Annual Fee', 'Weekly Fee']
const isRecurring = (c: SavingsCharge) =>
  RECURRING.includes(c.chargeTimeType?.value ?? '')

/** A percentage charge: Fineract reads its amount as the rate */
const isPercentage = (c: SavingsCharge) =>
  (c.chargeCalculationType?.code ?? '').includes('.percent.')

const ActionButton = ({
  label,
  onClick,
  destructive,
  disabled,
  children,
}: {
  label: string
  onClick: () => void
  destructive?: boolean
  disabled?: boolean
  children: ReactNode
}) => (
  <Button
    size="icon"
    variant={destructive ? 'destructive' : 'default'}
    className={
      destructive ? 'h-8 w-8' : 'h-8 w-8 bg-[#0e77b7] hover:bg-[#0d6aa4]'
    }
    aria-label={label}
    title={label}
    disabled={disabled}
    onClick={onClick}
  >
    {children}
  </Button>
)

/**
 * Savings account > Charges tab, as in the Angular web app: pay, waive and
 * inactivate a charge on an active account, edit and delete one on a pending
 * application.
 */
const SavingProductChargesTab = () => {
  const { t } = useTranslation('savings')
  const {
    account,
    reload,
    markOutOfDate,
    outOfDate,
    beginCharge,
    endCharge,
    isChargeBusy,
    loadFailed,
    isSameTarget,
  } = useSavingsView()
  const [showInactive, setShowInactive] = useState(false)
  const [pending, setPending] = useState<PendingAction | null>(null)
  const [amount, setAmount] = useState('')
  const [payDate, setPayDate] = useBusinessDateState()
  const [busy, setBusy] = useState(false)
  const [dialogError, setDialogError] = useState<string | null>(null)

  if (!account)
    return loadFailed ? null : <TabMessage>{t('view.loading')}</TabMessage>

  const charges = account.charges ?? []
  const status = account.status?.value
  const isPendingApproval = status === 'Submitted and pending approval'
  const isActive = status === 'Active'
  const shown = charges.filter(c =>
    showInactive ? c.isActive === false : c.isActive !== false
  )

  const money = (c: SavingsCharge, value?: number) =>
    formatMoney(value, c.currency ?? account.currency)
  const title = (kind: PendingAction['kind']) => t(`charges.titles.${kind}`)

  const blocked = (c: SavingsCharge) =>
    outOfDate || Boolean(isChargeBusy?.(c.id))

  const open = (action: PendingAction) => {
    setDialogError(null)
    if (action.kind === 'pay') {
      setAmount(String(action.charge.amountOutstanding ?? ''))
    }
    if (action.kind === 'edit') {
      // a percentage charge is edited as its rate, as in the loan Charges tab
      const c = action.charge
      setAmount(
        String((isPercentage(c) ? c.amountOrPercentage : c.amount) ?? '')
      )
    }
    setPending(action)
  }

  const run = async () => {
    if (!pending || !account.id || isSameTarget?.() === false) return
    const url = `v1/savingsaccounts/${account.id}/charges/${pending.charge.id}`
    // already sent, for example before the user left this tab and came back
    if (beginCharge?.(pending.charge.id) === false) return
    setBusy(true)
    setDialogError(null)
    try {
      switch (pending.kind) {
        case 'pay':
          await fineract.post(
            url,
            {
              amount: Number(amount),
              dueDate: inputToFineractDate(payDate),
              dateFormat: 'dd MMMM yyyy',
              locale: 'en',
            },
            { params: { command: 'paycharge' } }
          )
          break
        case 'waive':
        case 'inactivate':
          await fineract.post(url, {}, { params: { command: pending.kind } })
          break
        case 'edit':
          await fineract.put(url, {
            amount: Number(amount),
            dateFormat: 'dd MMMM yyyy',
            locale: 'en',
          })
          break
        case 'delete':
          await fineract.delete(url)
          break
      }
      setPending(null)
      // no other action starts from these amounts until a reload
      markOutOfDate?.()
      // the action is done; if the refresh fails the view says so
      reload?.()
    } catch (e) {
      console.error(`savings charge ${pending.kind} failed`, e)
      setDialogError(datatableErrorMessage(e) ?? t('errors.failed'))
    } finally {
      endCharge?.(pending.charge.id)
      setBusy(false)
    }
  }

  const needsValue = pending?.kind === 'pay' || pending?.kind === 'edit'
  const close = (o: boolean) => !o && !busy && setPending(null)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <h3 className="text-lg font-semibold">{t('tabs.charges')}</h3>
        {charges.length > 0 && (
          <Button
            onClick={() => setShowInactive(v => !v)}
            className="bg-[#0e77b7] hover:bg-[#0d6aa4]"
          >
            {showInactive ? t('charges.viewActive') : t('charges.viewInactive')}
          </Button>
        )}
      </div>

      <div className="overflow-x-auto rounded border">
        <Table className="[&_td]:whitespace-normal [&_th]:whitespace-normal">
          <TableHeader>
            <TableRow>
              <TableHead>{t('charges.columns.name')}</TableHead>
              <TableHead>{t('charges.columns.chargeType')}</TableHead>
              <TableHead>{t('charges.columns.paymentDueAt')}</TableHead>
              <TableHead>{t('charges.columns.dueAsOf')}</TableHead>
              <TableHead>{t('charges.columns.repeatsOn')}</TableHead>
              <TableHead>{t('charges.columns.calculationType')}</TableHead>
              <TableHead className="text-right">
                {t('charges.columns.due')}
              </TableHead>
              <TableHead className="text-right">
                {t('charges.columns.paid')}
              </TableHead>
              <TableHead className="text-right">
                {t('charges.columns.waived')}
              </TableHead>
              <TableHead className="text-right">
                {t('charges.columns.outstanding')}
              </TableHead>
              <TableHead className="text-center">
                {t('charges.columns.actions')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="text-center">
                  {showInactive
                    ? t('charges.noInactiveCharges')
                    : t('charges.noCharges')}
                </TableCell>
              </TableRow>
            ) : (
              shown.map(c => (
                <TableRow key={c.id}>
                  <TableCell>{c.name}</TableCell>
                  <TableCell>
                    {c.penalty ? t('charges.penalty') : t('charges.fee')}
                  </TableCell>
                  <TableCell>{c.chargeTimeType?.value ?? '—'}</TableCell>
                  <TableCell>{formatDayMonthYear(c.dueDate)}</TableCell>
                  <TableCell>{c.feeOnMonthDay?.join('/') ?? ''}</TableCell>
                  <TableCell>{c.chargeCalculationType?.value ?? '—'}</TableCell>
                  <TableCell className="text-right">
                    {money(c, c.amount)}
                  </TableCell>
                  <TableCell className="text-right">
                    {money(c, c.amountPaid)}
                  </TableCell>
                  <TableCell className="text-right">
                    {money(c, c.amountWaived)}
                  </TableCell>
                  <TableCell className="text-right">
                    {money(c, c.amountOutstanding)}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-center gap-2">
                      {isPendingApproval && (
                        <>
                          <ActionButton
                            label={title('edit')}
                            disabled={blocked(c)}
                            onClick={() => open({ kind: 'edit', charge: c })}
                          >
                            <Pencil className="h-4 w-4" />
                          </ActionButton>
                          <ActionButton
                            label={title('delete')}
                            disabled={blocked(c)}
                            destructive
                            onClick={() => open({ kind: 'delete', charge: c })}
                          >
                            <Trash2 className="h-4 w-4" />
                          </ActionButton>
                        </>
                      )}
                      {isActive && c.amountOutstanding !== 0 && (
                        <>
                          <ActionButton
                            label={title('pay')}
                            disabled={blocked(c)}
                            onClick={() => open({ kind: 'pay', charge: c })}
                          >
                            <DollarSign className="h-4 w-4" />
                          </ActionButton>
                          <ActionButton
                            label={title('waive')}
                            disabled={blocked(c)}
                            onClick={() => open({ kind: 'waive', charge: c })}
                          >
                            <Flag className="h-4 w-4" />
                          </ActionButton>
                        </>
                      )}
                      {/* a recurring fee can be stopped even when nothing is due */}
                      {isActive && isRecurring(c) && c.isActive !== false && (
                        <ActionButton
                          label={title('inactivate')}
                          disabled={blocked(c)}
                          onClick={() =>
                            open({ kind: 'inactivate', charge: c })
                          }
                        >
                          <Ban className="h-4 w-4" />
                        </ActionButton>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* pay and edit ask for an amount */}
      <Dialog open={needsValue} onOpenChange={close}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {pending &&
                t('charges.dialogTitle', {
                  action: title(pending.kind),
                  name: pending.charge.name,
                })}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="savings-charge-amount">
              {pending?.kind === 'edit' && isPercentage(pending.charge)
                ? t('charges.percentage')
                : t('charges.amount')}
            </Label>
            <Input
              id="savings-charge-amount"
              type="number"
              min="0"
              step="0.01"
              value={amount}
              onChange={e => {
                setAmount(e.target.value)
                setDialogError(null)
              }}
            />
          </div>
          {pending?.kind === 'pay' && (
            <div className="space-y-2">
              <Label htmlFor="savings-charge-date">
                {t('charges.paymentDate')}
              </Label>
              <Input
                id="savings-charge-date"
                type="date"
                value={payDate}
                onChange={e => {
                  setPayDate(e.target.value)
                  setDialogError(null)
                }}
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
              {t('buttons.cancel')}
            </Button>
            <Button
              onClick={run}
              disabled={
                busy ||
                !(Number(amount) > 0) ||
                (pending?.kind === 'pay' && !payDate)
              }
            >
              {busy ? t('buttons.saving') : t('buttons.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* waive, inactivate and delete only ask to confirm */}
      <AlertDialog open={Boolean(pending) && !needsValue} onOpenChange={close}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pending && title(pending.kind)}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pending &&
                t(`charges.confirm.${pending.kind as ConfirmKind}`, {
                  name: pending.charge.name,
                })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {dialogError && <ErrorMessage>{dialogError}</ErrorMessage>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>
              {t('buttons.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              className={
                pending?.kind === 'delete'
                  ? 'bg-red-600 hover:bg-red-700'
                  : undefined
              }
              onClick={e => {
                // keep the dialog open until the request is done
                e.preventDefault()
                run()
              }}
            >
              {busy ? t('buttons.working') : t('buttons.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default SavingProductChargesTab
