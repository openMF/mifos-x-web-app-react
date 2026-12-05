/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import AppSelect from '@/components/custom/select/AppSelect'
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
import { datatableErrorMessage } from '@/lib/datatables-api'
import {
  ErrorMessage,
  TabMessage,
} from '@/pages/loans/loans-view/loan-view-components'
import {
  formatAmount,
  type LoanOption,
} from '@/pages/loans/loans-view/loan-view-shared'

/** A guarantor as GET /loans/{loanId}/guarantors returns it */
type Guarantor = {
  id: number
  firstname?: string
  lastname?: string
  status?: boolean
  guarantorType?: LoanOption
  clientRelationshipType?: LoanOption
  addressLine1?: string
  addressLine2?: string
  city?: string
  state?: string
  zip?: string
  country?: string
  mobileNumber?: string
  housePhoneNumber?: string
  guarantorFundingDetails?: {
    amount?: number
    amountRemaining?: number
    amountReleased?: number
    amountTransfered?: number
    status?: LoanOption
    savingsAccount?: { accountNo?: string }
  }[]
}

type Funding = NonNullable<Guarantor['guarantorFundingDetails']>[number]

/** One line per deposit account that funds the guarantee */
const FundingLines = ({
  fundings,
  value,
}: {
  fundings: Funding[]
  value: (f: Funding) => string
}) =>
  fundings.length ? (
    <>
      {fundings.map((f, i) => (
        <div key={i}>{value(f)}</div>
      ))}
    </>
  ) : (
    '—'
  )

/** The values of every funding entry of a guarantor, comma separated */
const fundingList = (g: Guarantor, value: (f: Funding) => string | undefined) =>
  (g.guarantorFundingDetails ?? []).map(value).filter(Boolean).join(', ') ||
  undefined

/** guarantorType 3: a guarantor who is not a client of the institution */
const EXTERNAL_GUARANTOR = 3

const EDITABLE_FIELDS = [
  ['firstname', 'First Name'],
  ['lastname', 'Last Name'],
  ['addressLine1', 'Address Line 1'],
  ['addressLine2', 'Address Line 2'],
  ['city', 'City'],
  ['zip', 'Zip'],
  ['mobileNumber', 'Mobile Number'],
  ['housePhoneNumber', 'Residence Phone Number'],
] as const

type EditForm = Record<(typeof EDITABLE_FIELDS)[number][0], string> & {
  clientRelationshipTypeId: string
}

const fullName = (g: Guarantor) =>
  [g.firstname, g.lastname].filter(Boolean).join(' ') || '—'

/** Loan account > Guarantors tab, as in the Angular web app */
const LoansGuarantorsTab = () => {
  const navigate = useNavigate()
  const { clientId, groupId, loanId } = useParams()

  const [guarantors, setGuarantors] = useState<Guarantor[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showDeleted, setShowDeleted] = useState(false)

  const [viewing, setViewing] = useState<Guarantor | null>(null)
  const [editing, setEditing] = useState<Guarantor | null>(null)
  const [editForm, setEditForm] = useState<EditForm | null>(null)
  const [relationTypes, setRelationTypes] = useState<
    { id: number; name: string }[]
  >([])
  const [deleting, setDeleting] = useState<Guarantor | null>(null)
  const [busy, setBusy] = useState(false)
  const [dialogError, setDialogError] = useState<string | null>(null)

  // only the latest request may update the list, so a slow response for
  // another loan never replaces the current one
  const requestRef = useRef(0)

  const load = useCallback(async () => {
    if (!loanId) return
    const request = ++requestRef.current
    setError(null)
    try {
      const res = await fineract.get<Guarantor[]>(
        `v1/loans/${loanId}/guarantors`
      )
      if (request !== requestRef.current) return
      setGuarantors(res.data ?? [])
    } catch (e) {
      if (request !== requestRef.current) return
      setGuarantors([])
      setError(datatableErrorMessage(e) ?? 'Could not load the guarantors.')
    } finally {
      if (request === requestRef.current) setLoading(false)
    }
  }, [loanId])

  useEffect(() => {
    load()
  }, [load])

  const openEdit = async (g: Guarantor) => {
    setDialogError(null)
    setEditing(g)
    setEditForm({
      firstname: g.firstname ?? '',
      lastname: g.lastname ?? '',
      addressLine1: g.addressLine1 ?? '',
      addressLine2: g.addressLine2 ?? '',
      city: g.city ?? '',
      zip: g.zip ?? '',
      mobileNumber: g.mobileNumber ?? '',
      housePhoneNumber: g.housePhoneNumber ?? '',
      clientRelationshipTypeId: String(g.clientRelationshipType?.id ?? ''),
    })
    try {
      const res = await fineract.get<{
        allowedClientRelationshipTypes?: { id: number; name: string }[]
      }>(`v1/loans/${loanId}/guarantors/template`)
      setRelationTypes(
        (res.data.allowedClientRelationshipTypes ?? []).map(r => ({
          id: r.id,
          name: r.name,
        }))
      )
    } catch (e) {
      console.error('guarantor template failed', e)
    }
  }

  const saveEdit = async () => {
    if (!editing || !editForm) return
    setBusy(true)
    setDialogError(null)
    // empty fields are left out, as the Angular web app does
    // Fineract reads the numeric ids with the locale
    const payload: Record<string, string | number> = {
      guarantorTypeId: editing.guarantorType?.id ?? EXTERNAL_GUARANTOR,
      locale: 'en',
    }
    Object.entries(editForm).forEach(([key, value]) => {
      if (value.trim()) payload[key] = value.trim()
    })
    if (payload.clientRelationshipTypeId) {
      payload.clientRelationshipTypeId = Number(
        payload.clientRelationshipTypeId
      )
    }
    try {
      await fineract.put(`v1/loans/${loanId}/guarantors/${editing.id}`, payload)
      setEditing(null)
      await load()
    } catch (e) {
      setDialogError(
        datatableErrorMessage(e) ?? 'Could not save the guarantor.'
      )
    } finally {
      setBusy(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleting) return
    setBusy(true)
    setDialogError(null)
    try {
      await fineract.delete(`v1/loans/${loanId}/guarantors/${deleting.id}`)
      setDeleting(null)
      await load()
    } catch (e) {
      setDialogError(
        datatableErrorMessage(e) ?? 'Could not delete the guarantor.'
      )
    } finally {
      setBusy(false)
    }
  }

  const owner = groupId ? `groups/${groupId}` : `clients/${clientId}`
  const visible = guarantors.filter(g => showDeleted || g.status)
  const deletedCount = guarantors.filter(g => !g.status).length

  if (loading) return <TabMessage>Loading...</TabMessage>

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">Guarantors</h3>
        <div className="flex gap-2">
          {deletedCount > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowDeleted(s => !s)}
            >
              {showDeleted ? 'Hide deleted' : `Show deleted (${deletedCount})`}
            </Button>
          )}
          <Button
            size="sm"
            onClick={() =>
              navigate(
                `/${owner}/loans-accounts/${loanId}/actions/CreateGuarantor`
              )
            }
          >
            Create Guarantor
          </Button>
        </div>
      </div>

      {error && <ErrorMessage>{error}</ErrorMessage>}

      {!error && !visible.length ? (
        <TabMessage>This loan has no guarantors.</TabMessage>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Full Name</TableHead>
              <TableHead>Relationship</TableHead>
              <TableHead>Guarantor Type</TableHead>
              <TableHead>Deposit Account</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="text-right">Remaining Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-center">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map(g => {
              const fundings = g.guarantorFundingDetails ?? []
              return (
                <TableRow
                  key={g.id}
                  className={g.status ? '' : 'text-zinc-500 line-through'}
                >
                  <TableCell>{fullName(g)}</TableCell>
                  <TableCell>{g.clientRelationshipType?.name ?? '—'}</TableCell>
                  <TableCell>{g.guarantorType?.value ?? '—'}</TableCell>
                  <TableCell>
                    <FundingLines
                      fundings={fundings}
                      value={f => f.savingsAccount?.accountNo ?? '—'}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <FundingLines
                      fundings={fundings}
                      value={f => formatAmount(f.amount)}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <FundingLines
                      fundings={fundings}
                      value={f => formatAmount(f.amountRemaining)}
                    />
                  </TableCell>
                  <TableCell>{g.status ? 'Active' : 'Deleted'}</TableCell>
                  <TableCell className="text-center space-x-1 whitespace-nowrap">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setViewing(g)}
                    >
                      View
                    </Button>
                    {g.status && g.guarantorType?.id === EXTERNAL_GUARANTOR && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEdit(g)}
                      >
                        Edit
                      </Button>
                    )}
                    {g.status && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-red-600"
                        onClick={() => {
                          setDialogError(null)
                          setDeleting(g)
                        }}
                      >
                        Delete
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}

      {/* details */}
      <Dialog
        open={Boolean(viewing)}
        onOpenChange={o => !o && setViewing(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Guarantor Details</DialogTitle>
          </DialogHeader>
          {viewing && (
            <dl className="grid grid-cols-2 gap-y-2 text-sm">
              {(
                [
                  ['Name', fullName(viewing)],
                  ['Guarantor Type', viewing.guarantorType?.value],
                  ['Relationship', viewing.clientRelationshipType?.name],
                  [
                    'Address',
                    [
                      viewing.addressLine1,
                      viewing.addressLine2,
                      viewing.city,
                      viewing.state,
                      viewing.zip,
                      viewing.country,
                    ]
                      .filter(Boolean)
                      .join(', '),
                  ],
                  ['Mobile Number', viewing.mobileNumber],
                  ['Residence Phone', viewing.housePhoneNumber],
                  [
                    'Deposit Account',
                    fundingList(viewing, f => f.savingsAccount?.accountNo),
                  ],
                  ['Amount', fundingList(viewing, f => formatAmount(f.amount))],
                  [
                    'Amount Released',
                    fundingList(viewing, f => formatAmount(f.amountReleased)),
                  ],
                  ['Status', viewing.status ? 'Active' : 'Deleted'],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="font-medium">{label}</dt>
                  <dd>{value || '—'}</dd>
                </div>
              ))}
            </dl>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setViewing(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* edit an external guarantor */}
      <Dialog
        open={Boolean(editing)}
        onOpenChange={o => !o && !busy && setEditing(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Guarantor</DialogTitle>
          </DialogHeader>
          {editForm && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2 md:col-span-2">
                <Label>Relationship</Label>
                <AppSelect
                  selectLabel=""
                  selectValue={editForm.clientRelationshipTypeId}
                  selectOnChange={value =>
                    setEditForm({
                      ...editForm,
                      clientRelationshipTypeId: value,
                    })
                  }
                  selectPlaceholder="Select relationship"
                  selectOptions={relationTypes}
                  selectClassname="w-full"
                />
              </div>
              {EDITABLE_FIELDS.map(([key, label]) => (
                <div key={key} className="space-y-2">
                  <Label htmlFor={`guarantor-${key}`}>{label}</Label>
                  <Input
                    id={`guarantor-${key}`}
                    value={editForm[key]}
                    onChange={e =>
                      setEditForm({ ...editForm, [key]: e.target.value })
                    }
                  />
                </div>
              ))}
            </div>
          )}
          {dialogError && <ErrorMessage>{dialogError}</ErrorMessage>}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditing(null)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button onClick={saveEdit} disabled={busy}>
              {busy ? 'Saving...' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* delete */}
      <AlertDialog
        open={Boolean(deleting)}
        onOpenChange={o => !o && !busy && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Guarantor</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete the guarantor{' '}
              {deleting ? fullName(deleting) : ''}?
            </AlertDialogDescription>
          </AlertDialogHeader>
          {dialogError && <ErrorMessage>{dialogError}</ErrorMessage>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              className="bg-red-600 hover:bg-red-700"
              onClick={e => {
                e.preventDefault()
                confirmDelete()
              }}
            >
              {busy ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default LoansGuarantorsTab
