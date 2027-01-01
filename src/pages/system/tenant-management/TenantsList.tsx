/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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
import { formatDate } from '@/lib/date-utils'

import axios from 'axios'
import { fetchAllTenants } from './tenantManagementApi'
import type { Tenant } from './tenantModel'
import { useTenantMasterSession } from './useTenantMasterSession'

const UNRECOGNISED = 'UNRECOGNISED'
const ALL_STATUSES = 'ALL'

const TenantsList = () => {
  const { t, i18n } = useTranslation(['organization', 'common'])
  const navigate = useNavigate()
  const { auth, reportError } = useTenantMasterSession()

  const [tenants, setTenants] = useState<Tenant[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState(ALL_STATUSES)
  const [page, setPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)

  useEffect(() => {
    if (!auth) return
    const controller = new AbortController()
    setLoading(true)
    fetchAllTenants(auth, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setTenants(data)
      })
      .catch(error => {
        if (!axios.isCancel(error) && !controller.signal.aborted) {
          reportError(error, auth)
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => {
      controller.abort()
    }
  }, [auth, reportError])

  const statusLabel = (status: string | null): string => {
    switch (status) {
      case 'ACTIVE':
        return t('tenantManagement.statuses.active')
      case 'INACTIVE':
        return t('tenantManagement.statuses.inactive')
      case 'SUSPENDED':
        return t('tenantManagement.statuses.suspended')
      case null:
      case '':
      case UNRECOGNISED:
        return t('tenantManagement.statuses.unrecognised')
      default:
        return status
    }
  }

  const availableStatuses = useMemo(() => {
    const unique = new Set<string>()
    tenants.forEach(item => unique.add(item.status ?? UNRECOGNISED))
    return Array.from(unique)
  }, [tenants])

  const query = searchTerm.trim().toLowerCase()
  const filtered = useMemo(
    () =>
      tenants.filter(item => {
        const statusValue = item.status ?? UNRECOGNISED
        if (statusFilter !== ALL_STATUSES && statusValue !== statusFilter) {
          return false
        }
        if (!query) return true
        return (
          item.identifier.toLowerCase().includes(query) ||
          item.name.toLowerCase().includes(query)
        )
      }),
    [query, statusFilter, tenants]
  )

  const totalPages = Math.max(1, Math.ceil(filtered.length / itemsPerPage))
  const currentPage = Math.min(page, totalPages)
  const paginated = filtered.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  )

  return (
    <div className="min-h-screen px-6 py-8 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        showTitle
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('common:nav.system'), href: '/system' },
          { label: t('tenantManagement.title'), current: true },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-4 mt-6 mb-6">
        <Button
          className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
          onClick={() => navigate('/system/tenant-management/create')}
        >
          <Plus className="w-4 h-4 mr-2" />
          {t('tenantManagement.actions.create')}
        </Button>
      </div>

      <div className="flex flex-wrap justify-between items-center gap-4 mb-4">
        <Input
          placeholder={t('tenantManagement.list.searchPlaceholder')}
          value={searchTerm}
          onChange={e => {
            setSearchTerm(e.target.value)
            setPage(1)
          }}
          className="max-w-sm h-11 text-base"
        />

        <div className="flex items-center gap-2">
          <Select
            value={itemsPerPage.toString()}
            onValueChange={value => {
              setItemsPerPage(Number(value))
              setPage(1)
            }}
          >
            <SelectTrigger className="w-[140px] h-11 text-base">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="5">5</SelectItem>
              <SelectItem value="10">10</SelectItem>
              <SelectItem value="25">25</SelectItem>
              <SelectItem value="50">50</SelectItem>
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            size="sm"
            disabled={currentPage === 1}
            onClick={() => setPage(currentPage - 1)}
          >
            {t('tenantManagement.list.prev')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={currentPage === totalPages}
            onClick={() => setPage(currentPage + 1)}
          >
            {t('tenantManagement.list.next')}
          </Button>
        </div>
      </div>

      {availableStatuses.length > 0 && (
        <div
          className="flex flex-wrap gap-2 mb-6"
          role="group"
          aria-label={t('tenantManagement.fields.status')}
        >
          <Button
            type="button"
            size="sm"
            variant={statusFilter === ALL_STATUSES ? 'default' : 'outline'}
            className={
              statusFilter === ALL_STATUSES
                ? 'bg-[#1074b9] hover:bg-[#1074c9] text-white'
                : ''
            }
            onClick={() => {
              setStatusFilter(ALL_STATUSES)
              setPage(1)
            }}
          >
            {t('tenantManagement.list.allStatuses')}
          </Button>
          {availableStatuses.map(status => (
            <Button
              key={status}
              type="button"
              size="sm"
              variant={statusFilter === status ? 'default' : 'outline'}
              className={
                statusFilter === status
                  ? 'bg-[#1074b9] hover:bg-[#1074c9] text-white'
                  : ''
              }
              onClick={() => {
                setStatusFilter(status)
                setPage(1)
              }}
            >
              {statusLabel(status)}
            </Button>
          ))}
        </div>
      )}

      <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm">
        <Table>
          <TableCaption className="text-sm text-zinc-500 dark:text-zinc-400 pt-6 pb-2">
            {t('tenantManagement.list.caption', {
              shown: paginated.length,
              total: filtered.length,
              page: currentPage,
              pages: totalPages,
            })}
          </TableCaption>

          <TableHeader>
            <TableRow className="text-base">
              <TableHead className="px-6 py-4">
                {t('tenantManagement.fields.identifier')}
              </TableHead>
              <TableHead className="px-6 py-4">
                {t('tenantManagement.fields.name')}
              </TableHead>
              <TableHead className="px-6 py-4">
                {t('tenantManagement.fields.schemaName')}
              </TableHead>
              <TableHead className="px-6 py-4">
                {t('tenantManagement.fields.createdOn')}
              </TableHead>
              <TableHead className="px-6 py-4">
                {t('tenantManagement.fields.status')}
              </TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={5} className="px-6 py-8 text-center">
                  {t('common:actions.loading')}
                </TableCell>
              </TableRow>
            ) : paginated.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="px-6 py-8 text-center text-zinc-500"
                >
                  {t('tenantManagement.list.empty')}
                </TableCell>
              </TableRow>
            ) : (
              paginated.map(tenant => (
                <TableRow
                  key={tenant.id}
                  className="cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors text-base"
                  onClick={() =>
                    navigate(`/system/tenant-management/${tenant.id}`)
                  }
                >
                  <TableCell className="px-6 py-4 font-medium">
                    <Link
                      to={`/system/tenant-management/${tenant.id}`}
                      onClick={e => e.stopPropagation()}
                      className="text-[#1074b9] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1074b9] rounded-sm"
                    >
                      {tenant.identifier}
                    </Link>
                  </TableCell>
                  <TableCell className="px-6 py-4">{tenant.name}</TableCell>
                  <TableCell className="px-6 py-4">
                    {tenant.connection?.schemaName || '—'}
                  </TableCell>
                  <TableCell className="px-6 py-4">
                    {formatDate(tenant.createdDate, i18n.language)}
                  </TableCell>
                  <TableCell className="px-6 py-4">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        tenant.status === 'ACTIVE'
                          ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300'
                          : 'bg-zinc-200 text-zinc-800 dark:bg-zinc-700 dark:text-zinc-200'
                      }`}
                    >
                      {statusLabel(tenant.status)}
                    </span>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

export default TenantsList
