/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  ClientChargesApi,
  type GetClientsChargesPageItems,
} from '@/fineract-api'
import { formatDate } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'
import { routeId } from '@/lib/route-id'
import BadChargeLink from '../BadChargeLink'

const chargesApi = new ClientChargesApi(getConfiguration())

const PAGE_SIZES = [10, 20, 25]

/** A charge that is paid or waived needs nothing more, so its dot is grey. */
const isSettled = (charge: GetClientsChargesPageItems) =>
  Boolean(charge.isPaid || charge.isWaived)

/**
 * Every charge of a client, paid and waived ones included, like the Angular
 * web app's Charges Overview (/clients/{clientId}/charges/overview). The
 * General tab only lists the charges still to pay.
 */
const ChargesOverview = () => {
  const navigate = useNavigate()
  const { clientId } = useParams<{ clientId: string }>()
  const { t, i18n } = useTranslation('clients')
  const { t: tc } = useTranslation('common')

  // the page of charges on screen, with the client and page it belongs to, so
  // the caption and the rows always match even while the next page loads
  const [loaded, setLoaded] = useState<{
    clientId?: string
    page: number
    pageSize: number
    items: GetClientsChargesPageItems[]
    total: number
  }>({ page: 1, pageSize: PAGE_SIZES[0], items: [], total: 0 })
  const [isLoading, setIsLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0])

  // a different client starts again on the first page
  useEffect(() => {
    setPage(1)
  }, [clientId])

  // Fineract sends 10 charges when no limit is given, so ask for one page at a
  // time and page on the server, as the Angular web app does.
  // the number the API is sent; with none, nothing is sent at all
  const clientNo = routeId(clientId)

  useEffect(() => {
    if (clientNo === undefined) return
    let stale = false
    setIsLoading(true)
    setLoadFailed(false)
    ;(async () => {
      try {
        const res = await chargesApi.retrieveAllClientCharges(
          clientNo,
          undefined,
          undefined,
          pageSize,
          (page - 1) * pageSize
        )
        if (stale) return
        const items = res.data?.pageItems ? Array.from(res.data.pageItems) : []
        setLoaded({
          clientId,
          page,
          pageSize,
          items,
          total: res.data?.totalFilteredRecords ?? items.length,
        })
      } catch (err) {
        if (stale) return
        console.error("Couldn't load the client's charges", err)
        setLoaded({ clientId, page, pageSize, items: [], total: 0 })
        setLoadFailed(true)
      } finally {
        if (!stale) setIsLoading(false)
      }
    })()
    return () => {
      stale = true
    }
  }, [clientId, clientNo, page, pageSize])

  // rows of another client (after a switch) are never shown or linked
  const charges = loaded.clientId === clientId ? loaded.items : []
  const totalPages = Math.max(1, Math.ceil(loaded.total / loaded.pageSize))

  // if the list got shorter (say a charge was deleted), go back to its last page
  useEffect(() => {
    if (!isLoading && !loadFailed && page > totalPages) setPage(totalPages)
  }, [isLoading, loadFailed, page, totalPages])

  if (clientId && clientNo === undefined) return <BadChargeLink />

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/clients' },
          { label: t('client'), href: `/clients/${clientId}/general` },
          { label: t('general.chargesOverview'), current: true },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <h1 className="text-xl font-semibold">
          {t('general.chargesOverview')}
        </h1>
        <div className="flex items-center gap-2">
          <Select
            value={String(pageSize)}
            onValueChange={value => {
              setPageSize(Number(value))
              setPage(1)
            }}
          >
            <SelectTrigger
              className="w-[140px]"
              aria-label={tc('pagination.rowsPerPage')}
            >
              <SelectValue placeholder={tc('pagination.rowsPerPage')} />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZES.map(size => (
                <SelectItem key={size} value={String(size)}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="sm"
            disabled={isLoading || page <= 1}
            onClick={() => setPage(p => p - 1)}
          >
            {tc('actions.prev')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={isLoading || page >= totalPages}
            onClick={() => setPage(p => p + 1)}
          >
            {tc('actions.next')}
          </Button>
        </div>
      </div>

      {loadFailed && (
        <div
          role="alert"
          className="mb-4 rounded-md bg-destructive/15 p-4 text-sm font-medium text-destructive"
        >
          {t('chargesOverview.loadError')}
        </div>
      )}

      <div className="bg-white dark:bg-zinc-800 rounded-lg border shadow-sm">
        <Table>
          {charges.length > 0 && (
            <TableCaption className="pb-4">
              {tc('pagination.showing', {
                current: charges.length,
                total: loaded.total,
                page: loaded.page,
                pages: totalPages,
              })}
            </TableCaption>
          )}
          <TableHeader>
            <TableRow>
              <TableHead className="px-6 py-4">
                {t('general.chargeTableName')}
              </TableHead>
              <TableHead className="px-6 py-4">
                {t('general.chargeTableDueAsOf')}
              </TableHead>
              <TableHead className="px-6 py-4">
                {t('general.chargeTableDue')}
              </TableHead>
              <TableHead className="px-6 py-4">
                {t('general.chargeTablePaid')}
              </TableHead>
              <TableHead className="px-6 py-4">
                {t('general.chargeTableWaived')}
              </TableHead>
              <TableHead className="px-6 py-4">
                {t('general.chargeTableOutstanding')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {charges.map(charge => (
              <TableRow
                key={charge.id}
                className="cursor-pointer"
                onClick={() =>
                  navigate(`/clients/${clientId}/charges/${charge.id}`)
                }
              >
                <TableCell className="px-6 py-4">
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`inline-block h-2.5 w-2.5 rounded-sm ${
                        isSettled(charge) ? 'bg-zinc-400' : 'bg-green-600'
                      }`}
                    />
                    {/* a link too, so the charge opens from the keyboard */}
                    <Link
                      to={`/clients/${clientId}/charges/${charge.id}`}
                      onClick={e => e.stopPropagation()}
                      className="underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-[#1074b9]"
                    >
                      {charge.name}
                    </Link>
                  </span>
                </TableCell>
                <TableCell className="px-6 py-4">
                  {formatDate(charge.dueDate, i18n.language)}
                </TableCell>
                <TableCell className="px-6 py-4">{charge.amount}</TableCell>
                <TableCell className="px-6 py-4">{charge.amountPaid}</TableCell>
                <TableCell className="px-6 py-4">
                  {charge.amountWaived}
                </TableCell>
                <TableCell className="px-6 py-4">
                  {charge.amountOutstanding}
                </TableCell>
              </TableRow>
            ))}
            {!isLoading && !loadFailed && charges.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="px-6 py-6 text-center text-zinc-500"
                >
                  {t('chargesOverview.empty')}
                </TableCell>
              </TableRow>
            )}
            {isLoading && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="px-6 py-6 text-center text-zinc-500"
                >
                  {tc('actions.loading')}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="mt-6">
        <Button
          type="button"
          variant="outline"
          onClick={() => navigate(`/clients/${clientId}/general`)}
        >
          {tc('actions.back')}
        </Button>
      </div>
    </div>
  )
}

export default ChargesOverview
