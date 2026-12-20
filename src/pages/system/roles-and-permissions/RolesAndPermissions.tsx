/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus, PenSquare } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { getConfiguration } from '@/lib/fineract-openapi'
import { RolesApi, type GetRolesResponse } from '@/fineract-api'

// API instance
const rolesApi = new RolesApi(getConfiguration())

const RolesAndPermissions = () => {
  const { t } = useTranslation(['organization', 'common'])
  const navigate = useNavigate()

  // State
  const [roles, setRoles] = useState<GetRolesResponse[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [page, setPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)

  // Fetch all roles on mount
  useEffect(() => {
    const fetchRoles = async () => {
      try {
        const response = await rolesApi.retrieveAllRoles()
        setRoles(response.data || [])
      } catch (err) {
        console.error('Failed to fetch roles', err)
      }
    }
    fetchRoles()
  }, [])

  // Filter by search term
  const filtered = roles.filter(role =>
    role.name?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filtered.length / itemsPerPage))
  const paginated = filtered.slice(
    (page - 1) * itemsPerPage,
    page * itemsPerPage
  )

  // Items per page handler
  const handleItemsPerPageChange = (value: string) => {
    setItemsPerPage(parseInt(value))
    setPage(1)
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      {/* Breadcrumbs */}
      <AppBreadCrumbs
        showTitle
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('common:nav.system'), href: '/system' },
          { label: t('rolesAndPermissions'), current: true },
        ]}
      />

      {/* Add Role button */}
      <div className="flex justify-between items-center mb-6">
        <Button
          className="bg-[#1074b9] hover:bg-[#1074c9] px-6 py-3 text-base text-white"
          onClick={() => navigate('/system/roles-and-permissions/add')}
        >
          <Plus className="mr-2" /> Add Role
        </Button>
      </div>

      {/* Filter and Pagination Controls */}
      <div className="flex flex-wrap justify-between items-center gap-6 mb-6">
        {/* Search input */}
        <Input
          placeholder="Filter"
          value={searchTerm}
          onChange={e => {
            setSearchTerm(e.target.value)
            setPage(1)
          }}
          className="max-w-sm h-11 text-base"
        />

        {/* Pagination controls */}
        <div className="flex items-center gap-2">
          <Select
            value={itemsPerPage.toString()}
            onValueChange={handleItemsPerPageChange}
          >
            <SelectTrigger className="w-[140px] h-11 text-base">
              <SelectValue placeholder="Items per page" />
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
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Prev
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page === totalPages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      </div>

      {/* Roles Table */}
      <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm">
        <Table>
          <TableCaption className="text-sm text-gray-500 dark:text-gray-400 pt-6 pb-2">
            Showing {paginated.length} of {filtered.length} items • Page {page}{' '}
            of {totalPages}
          </TableCaption>

          {/* Table header */}
          <TableHeader>
            <TableRow>
              <TableHead className="px-6 py-4">Name</TableHead>
              <TableHead className="px-6 py-4">Description</TableHead>
              <TableHead className="px-6 py-4">Status</TableHead>
              <TableHead className="px-6 py-4">Actions</TableHead>
            </TableRow>
          </TableHeader>

          {/* Table body */}
          <TableBody>
            {paginated.map(role => (
              <TableRow
                key={role.id}
                className={
                  role.id != null
                    ? 'text-base hover:bg-muted cursor-pointer'
                    : 'text-base hover:bg-muted'
                }
                onClick={() => {
                  if (role.id != null) {
                    navigate(`/system/roles-and-permissions/${role.id}`)
                  }
                }}
              >
                <TableCell className="px-6 py-4">
                  {role.id != null ? (
                    <Link
                      to={`/system/roles-and-permissions/${role.id}`}
                      onClick={e => e.stopPropagation()}
                      className="font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1074b9] rounded-sm"
                    >
                      {role.name || '—'}
                    </Link>
                  ) : (
                    role.name || '—'
                  )}
                </TableCell>
                <TableCell className="px-6 py-4">
                  {role.description || '—'}
                </TableCell>
                <TableCell className="px-6 py-4">
                  {'missing in OpenApi'}
                </TableCell>
                <TableCell className="px-6 py-4">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={role.id == null}
                    aria-label={
                      role.name ? `Edit role ${role.name}` : 'Edit role'
                    }
                    onClick={e => {
                      e.stopPropagation()
                      if (role.id != null) {
                        navigate(
                          `/system/roles-and-permissions/${role.id}/edit`
                        )
                      }
                    }}
                  >
                    <PenSquare className="text-blue-600 hover:text-blue-800" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

export default RolesAndPermissions
