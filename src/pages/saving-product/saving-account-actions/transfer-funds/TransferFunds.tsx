/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { useAccountBreadcrumbs } from '@/components/custom/breadcrumbs/accountBreadcrumbs'
import AppSelect from '@/components/custom/select/AppSelect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  AccountTransfersApi,
  type AccountTransferRequest,
} from '@/fineract-api'
import { useBusinessDateState } from '@/lib/business-date'
import { datatableErrorMessage } from '@/lib/datatables-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { getTenantId } from '@/lib/http-client'

const accountTransfersApi = new AccountTransfersApi(getConfiguration())

// Fineract's account type ids for a loan and a savings account
const LOAN_ACCOUNT_TYPE = 1
const SAVINGS_ACCOUNT_TYPE = 2

type TransferTemplate = {
  fromClient?: { id?: number; displayName?: string; officeId?: number }
  fromAccount?: { accountNo?: string; productName?: string }
  currency?: { code?: string }
  transferAmount?: number
  toOfficeOptions?: Array<{ id: number; name: string }>
  toClientOptions?: Array<{ id: number; displayName: string }>
  toAccountTypeOptions?: Array<{ id: number; value: string }>
  toAccountOptions?: Array<{
    id: number
    accountNo: string
    productName?: string
  }>
}

const toNumber = (value: string) => (value ? Number(value) : undefined)

const TransferFunds = () => {
  const { accountId, loanId, clientId } = useParams()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  // the money goes out of a savings account, or out of an overpaid loan
  const fromLoan = loanId !== undefined
  const fromAccountId = loanId ?? accountId
  const fromAccountType = fromLoan ? LOAN_ACCOUNT_TYPE : SAVINGS_ACCOUNT_TYPE

  // who the money goes to
  const [toOfficeId, setToOfficeId] = useState('')
  const [toClientId, setToClientId] = useState('')
  const [clientSearch, setClientSearch] = useState('')
  const [toAccountType, setToAccountType] = useState('')
  const [toAccountId, setToAccountId] = useState('')

  // transfer details, the date starts as the business date
  const [transferDate, setTransferDate] = useBusinessDateState()
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')

  const [template, setTemplate] = useState<TransferTemplate>({})
  const [loadError, setLoadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // set once the tenant is not the one the form was loaded in, even if it
  // changes back, because the lists may then belong to the other tenant
  const [tenantChanged, setTenantChanged] = useState(false)

  // the tenant the form was loaded in; both requests are sent to it, so a
  // sign in to another tenant in another tab cannot get these ids
  const loadedTenant = useRef(getTenantId())
  // one key for each transfer, so sending it again after a lost answer
  // does not post the transfer twice (the Angular loan form does the same),
  // with the request it was made for
  const idempotencyKey = useRef<string | undefined>(undefined)
  const keyRequest = useRef<string | undefined>(undefined)
  // false once the officer has left the page
  const onPage = useRef(true)
  // the overpaid amount of a loan is filled in only once, and never over an
  // amount the officer already typed
  const amountFilled = useRef(false)

  useEffect(() => {
    onPage.current = true
    return () => {
      onPage.current = false
    }
  }, [])

  // the old error goes away when the form is changed
  useEffect(() => {
    setError(null)
  }, [
    toOfficeId,
    toClientId,
    toAccountType,
    toAccountId,
    transferDate,
    amount,
    description,
  ])

  const breadcrumbs = useAccountBreadcrumbs({
    ownerLabel: template.fromClient?.displayName,
    accountLabel: template.fromAccount?.accountNo,
    actionLabel: 'Transfer Funds',
  })

  // Like the Angular web app, the template is loaded again after every choice,
  // so it gives the clients of the office and the accounts of the client
  useEffect(() => {
    if (!fromAccountId) return
    if (getTenantId() !== loadedTenant.current) {
      setTenantChanged(true)
      return
    }
    let cancelled = false
    accountTransfersApi
      .template5(
        undefined,
        undefined,
        Number(fromAccountId),
        fromAccountType,
        toNumber(toOfficeId),
        toNumber(toClientId),
        undefined,
        toNumber(toAccountType),
        { headers: { 'Fineract-Platform-TenantId': loadedTenant.current } }
      )
      .then(res => {
        if (cancelled) return
        const data = res.data as unknown as TransferTemplate
        setTemplate(data)
        setLoadError(false)
        // for an overpaid loan Fineract gives the overpaid amount, which is
        // filled in once, like the Angular web app
        if (fromLoan && data.transferAmount && !amountFilled.current) {
          amountFilled.current = true
          setAmount(String(data.transferAmount))
        }
      })
      .catch(e => {
        console.error('account transfer template failed', e)
        if (!cancelled) setLoadError(true)
      })
    return () => {
      cancelled = true
    }
  }, [
    fromAccountId,
    fromAccountType,
    fromLoan,
    toOfficeId,
    toClientId,
    toAccountType,
    reloadKey,
  ])

  // first 8 clients of the office that match the search
  const matchingClients = (template.toClientOptions ?? [])
    .filter(c =>
      c.displayName.toLowerCase().includes(clientSearch.trim().toLowerCase())
    )
    .slice(0, 8)
  const selectedClient = template.toClientOptions?.find(
    c => String(c.id) === toClientId
  )

  // old lists belong to the old choice, so hide them until the new ones load
  const clearAccountList = () =>
    setTemplate(t => ({ ...t, toAccountOptions: undefined }))

  // a loan transfer starts from the client page, which has the loan
  const backToAccount = () =>
    navigate(
      fromLoan
        ? `/clients/${clientId}/general`
        : `${pathname.split('/actions/')[0]}/general`
    )

  // the picked account must be in the list for the current client and type
  const accountInList = Boolean(
    template.toAccountOptions?.some(a => String(a.id) === toAccountId)
  )

  const canSubmit =
    Boolean(toOfficeId && toClientId && toAccountType && accountInList) &&
    Boolean(transferDate && description.trim()) &&
    Number(amount) > 0 &&
    !tenantChanged &&
    !saving

  const onSubmit = async () => {
    if (!fromAccountId || !canSubmit) return
    if (getTenantId() !== loadedTenant.current) {
      setTenantChanged(true)
      return
    }

    const request = {
      fromOfficeId: template.fromClient?.officeId,
      fromClientId: template.fromClient?.id,
      fromAccountType,
      fromAccountId: Number(fromAccountId),
      toOfficeId: Number(toOfficeId),
      toClientId: Number(toClientId),
      toAccountType: Number(toAccountType),
      toAccountId: Number(toAccountId),
      transferDate,
      transferAmount: Number(amount),
      transferDescription: description.trim(),
      locale: 'en',
      dateFormat: 'yyyy-MM-dd',
    }

    setSaving(true)
    setError(null)
    try {
      // the same request keeps its key, even if it was typed a bit
      // differently (5 or 5.00), and a different request gets a new key
      const requestText = JSON.stringify(request)
      if (!idempotencyKey.current || keyRequest.current !== requestText) {
        // randomUUID only works on https or localhost, so plain http gets a
        // simple key instead, like the Angular loan form
        idempotencyKey.current =
          globalThis.crypto?.randomUUID?.() ??
          `transfer-${Date.now()}-${Math.random().toString(36).slice(2)}`
        keyRequest.current = requestText
      }
      await accountTransfersApi.create4(
        request as unknown as AccountTransferRequest,
        {
          headers: {
            'Fineract-Platform-TenantId': loadedTenant.current,
            'Idempotency-Key': idempotencyKey.current,
          },
        }
      )
      idempotencyKey.current = undefined
      // do not take the officer away if they already went to another page
      if (onPage.current) backToAccount()
    } catch (e) {
      console.error('account transfer failed', e)
      // a 4xx answer (but not 409) means Fineract refused the transfer and
      // posted nothing, so the next try is a new transfer; with no answer or
      // a 5xx answer the key is kept, so the transfer is not posted twice
      const status = (e as { response?: { status?: number } } | undefined)
        ?.response?.status
      if (status && status >= 400 && status < 500 && status !== 409) {
        idempotencyKey.current = undefined
      }
      setError(datatableErrorMessage(e) ?? 'Transfer failed. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen px-6 py-10">
      <AppBreadCrumbs items={breadcrumbs} />

      <div className="max-w-3xl mx-auto">
        <div className="mt-6 bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm p-8">
          <h2 className="text-2xl font-semibold mb-6">Account Transfer</h2>

          {/* From account */}
          <div className="grid grid-cols-2 gap-2 text-sm mb-6">
            <div className="font-medium">Applicant</div>
            <div>{template.fromClient?.displayName}</div>
            <div className="font-medium">From Account</div>
            <div>
              {template.fromAccount?.productName}{' '}
              {template.fromAccount?.accountNo &&
                `- ${template.fromAccount.accountNo}`}
            </div>
            <div className="font-medium">Currency</div>
            <div>{template.currency?.code}</div>
          </div>

          <div className="space-y-6">
            {loadError && (
              <div className="flex items-center justify-between gap-3 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300">
                Could not load the transfer details.
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setReloadKey(key => key + 1)}
                >
                  Retry
                </Button>
              </div>
            )}

            <AppSelect
              selectLabel="Office*"
              selectValue={toOfficeId}
              selectOnChange={value => {
                setToOfficeId(value)
                setToClientId('')
                setClientSearch('')
                setToAccountId('')
                setTemplate(t => ({
                  ...t,
                  toClientOptions: undefined,
                  toAccountOptions: undefined,
                }))
              }}
              selectPlaceholder="Select office"
              selectOptions={template.toOfficeOptions ?? []}
              selectClassname="w-full space-y-2"
            />

            {/* Client search inside the chosen office */}
            <div className="relative space-y-2">
              <Label htmlFor="transfer-client">Client*</Label>
              <Input
                id="transfer-client"
                placeholder="Search client by name"
                disabled={!toOfficeId}
                value={
                  selectedClient ? selectedClient.displayName : clientSearch
                }
                onChange={e => {
                  setToClientId('')
                  setToAccountId('')
                  clearAccountList()
                  setClientSearch(e.target.value)
                }}
              />
              {!toClientId && clientSearch.trim() && (
                <div className="absolute z-10 mt-1 w-full rounded-md border bg-white dark:bg-zinc-800 shadow">
                  {matchingClients.length === 0 ? (
                    <p className="px-3 py-2 text-sm text-zinc-500">
                      No client found
                    </p>
                  ) : (
                    matchingClients.map(c => (
                      <button
                        key={c.id}
                        type="button"
                        className="w-full text-left px-3 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-700"
                        onClick={() => setToClientId(String(c.id))}
                      >
                        {c.displayName}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <AppSelect
              selectLabel="Account Type*"
              selectValue={toAccountType}
              selectOnChange={value => {
                setToAccountType(value)
                setToAccountId('')
                clearAccountList()
              }}
              selectPlaceholder="Select account type"
              selectOptions={(template.toAccountTypeOptions ?? []).map(t => ({
                id: t.id,
                name: t.value,
              }))}
              selectClassname="w-full space-y-2"
            />

            <AppSelect
              selectLabel="Account*"
              selectValue={toAccountId}
              selectOnChange={setToAccountId}
              selectPlaceholder="Select account"
              selectOptions={(template.toAccountOptions ?? []).map(a => ({
                id: a.id,
                name: `${a.productName ?? ''} - ${a.accountNo}`,
              }))}
              selectEmptyMessage="Pick the client and account type first"
              selectClassname="w-full space-y-2"
              disabled={!toClientId || !toAccountType}
            />

            <div className="space-y-2">
              <Label htmlFor="transfer-date">Transaction Date*</Label>
              <Input
                id="transfer-date"
                type="date"
                value={transferDate}
                onChange={e => setTransferDate(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="transfer-amount">Transfer Amount*</Label>
              <div className="flex items-center gap-2">
                <div className="px-3 py-2 rounded-md bg-zinc-100 dark:bg-zinc-700 text-sm">
                  {template.currency?.code}
                </div>
                <Input
                  id="transfer-amount"
                  type="number"
                  placeholder="0.00"
                  value={amount}
                  onChange={e => {
                    amountFilled.current = true
                    setAmount(e.target.value)
                  }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="transfer-description">Description*</Label>
              <textarea
                id="transfer-description"
                rows={3}
                className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2"
                value={description}
                onChange={e => setDescription(e.target.value)}
              />
            </div>

            {tenantChanged && (
              <div className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300">
                You signed in to another tenant in another tab. Please open this
                page again.
              </div>
            )}

            {error && (
              <div className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300">
                {error}
              </div>
            )}

            <div className="flex justify-end gap-3">
              <Button
                variant="outline"
                onClick={backToAccount}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button
                className="bg-[#0e77b7] hover:bg-[#0662a3]"
                onClick={onSubmit}
                disabled={!canSubmit}
              >
                Submit
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default TransferFunds
