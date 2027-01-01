/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { JournalEntriesApi, type JournalEntryData } from '@/fineract-api'
import { datatableErrorMessage } from '@/lib/datatables-api'
import { getConfiguration } from '@/lib/fineract-openapi'

const journalEntriesApi = new JournalEntriesApi(getConfiguration())

// Fineract may send dates as [yyyy, mm, dd] even though the SDK types them as strings
const formatDate = (value: unknown) =>
  Array.isArray(value)
    ? value.map(part => String(part).padStart(2, '0')).join('-')
    : ((value as string) ?? '—')

const formatAmount = (row: JournalEntryData, type: string) =>
  row.entryType?.value === type
    ? `${row.currency?.displaySymbol || row.currency?.code || ''} ${row.amount ?? ''}`.trim()
    : ''

const ViewProvisioningJournalEntries = () => {
  const { id: entryIdParam } = useParams()
  const entryId = Number(entryIdParam)

  const [rows, setRows] = useState<JournalEntryData[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      if (!Number.isInteger(entryId) || entryId <= 0) {
        setError('Invalid provisioning entry ID.')
        setLoading(false)
        return
      }

      setLoading(true)
      setError(null)
      try {
        const response = await journalEntriesApi.retrieveJournalEntries(
          undefined,
          undefined,
          entryId
        )
        // The SDK types this response as a string, but the API returns a page of journal entries
        const data = response.data as unknown as {
          pageItems?: JournalEntryData[]
        }
        if (!cancelled) setRows(data?.pageItems ?? [])
      } catch (err) {
        if (cancelled) return
        console.error('Failed to load provisioning journal entries', err)
        setError(
          datatableErrorMessage(err) ?? 'Unable to load journal entries.'
        )
        setRows([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [entryId])

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        items={[
          { label: 'Home', href: '/home' },
          { label: 'Accounting', href: '/accounting' },
          {
            label: 'Provisioning Entries',
            href: '/accounting/provisioning-entries',
          },
          { label: 'Journal Entries', current: true },
        ]}
      />

      <h1 className="text-2xl font-semibold mb-6">
        Provisioning Entry {entryIdParam} Journal Entries
      </h1>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <div className="rounded-md border bg-white shadow-sm dark:bg-zinc-900">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Entry ID</TableHead>
              <TableHead>Office</TableHead>
              <TableHead>Transaction Date</TableHead>
              <TableHead>Transaction ID</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Created By</TableHead>
              <TableHead>Account Code</TableHead>
              <TableHead>Account Name</TableHead>
              <TableHead>Debit</TableHead>
              <TableHead>Credit</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={10} className="py-8 text-center">
                  Loading...
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="py-8 text-center">
                  No journal entries found.
                </TableCell>
              </TableRow>
            ) : (
              rows.map(row => (
                <TableRow key={row.id}>
                  <TableCell>{row.id}</TableCell>
                  <TableCell>{row.officeName ?? '—'}</TableCell>
                  <TableCell>{formatDate(row.transactionDate)}</TableCell>
                  <TableCell>{row.transactionId ?? '—'}</TableCell>
                  <TableCell>{row.glAccountType?.value ?? '—'}</TableCell>
                  <TableCell>{row.createdByUserName ?? '—'}</TableCell>
                  <TableCell>{row.glAccountCode ?? '—'}</TableCell>
                  <TableCell>{row.glAccountName ?? '—'}</TableCell>
                  <TableCell>{formatAmount(row, 'DEBIT')}</TableCell>
                  <TableCell>{formatAmount(row, 'CREDIT')}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

export default ViewProvisioningJournalEntries
