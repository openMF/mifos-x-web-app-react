/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Edit, Loader2, Lock, Search, Trash2, Unlock, X } from 'lucide-react'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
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
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import {
  RolesApi,
  type GetRolesRoleIdPermissionsResponsePermissionData,
  type GetRolesRoleIdResponse,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'

const rolesApi = new RolesApi(getConfiguration())

// OpenAPI interface does not explicitly include `disabled` field on GetRolesRoleIdResponse
type RoleDetails = GetRolesRoleIdResponse & {
  disabled?: boolean
}

const GROUPING_DISPLAY_MAP: Record<string, string> = {
  account_transfer: 'Account Transfer',
  accounting: 'Accounting',
  authorisation: 'Authorisation',
  cash_mgmt: 'Cash Management',
  collection_sheet: 'Collection Sheet',
  configuration: 'Configuration',
  datatable: 'Data Table',
  externalservices: 'External Services',
  infrastructure: 'Infrastructure',
  interop: 'Interop',
  investor: 'Investor',
  jobs: 'Jobs',
  loan_product_attribute: 'Loan Product Attribute',
  loan_provisioning: 'Loan Provisioning',
  LOAN_PROVISIONING: 'Loan Provisioning',
  loan_reschedule: 'Loan Reschedule',
  organisation: 'Organisation',
  portfolio: 'Portfolio',
  portfolio_center: 'Portfolio Center',
  portfolio_group: 'Portfolio Group',
  report: 'Report',
  shareaccount: 'Share Account',
  SHAREACCOUNT: 'Share Account',
  shareproduct: 'Share Product',
  SHAREPRODUCT: 'Share Product',
  special: 'Special',
  ssbeneficiarytpt: 'Self Service Beneficiaries TPT',
  SSBENEFICIARYTPT: 'Self Service Beneficiaries TPT',
  survey: 'Survey',
  transaction_client: 'Client Transactions',
  transaction_loan: 'Loan Transactions',
  transaction_savings: 'Savings Transactions',
}

const formatGroupingName = (grouping: string): string => {
  if (!grouping) return ''
  if (GROUPING_DISPLAY_MAP[grouping]) {
    return GROUPING_DISPLAY_MAP[grouping]
  }
  const lower = grouping.toLowerCase()
  if (GROUPING_DISPLAY_MAP[lower]) {
    return GROUPING_DISPLAY_MAP[lower]
  }

  let clean = grouping
  if (clean.toLowerCase().startsWith('portfolio_')) {
    clean = clean.slice(10)
  }
  if (clean.toLowerCase().startsWith('transaction_')) {
    const parts = clean.split('_')
    return `${parts[1]} ${parts[0].charAt(0).toUpperCase() + parts[0].slice(1)}s`
  }

  return clean
    .split('_')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')
}

const titleCase = (str: string): string => {
  return str
    .split(' ')
    .map(word =>
      word ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : ''
    )
    .join(' ')
}

const formatPermissionName = (code: string, grouping?: string): string => {
  if (!code) return ''
  let name = code.trim()

  // Parity with Angular: Special case for report grouping
  if (grouping?.toLowerCase() === 'report') {
    name = name.replace(/^READ_/, 'VIEW_')
  }

  const underscoreIndex = name.indexOf('_')
  if (underscoreIndex === -1) {
    return titleCase(name)
  }

  const action = name.substring(0, underscoreIndex)
  const entity = name.substring(underscoreIndex + 1)

  return `${titleCase(action)} ${titleCase(entity.replace(/_/g, ' '))}`
}

const ViewRolesAndPermissions = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [role, setRole] = useState<RoleDetails | null>(null)
  const [permissions, setPermissions] = useState<
    GetRolesRoleIdPermissionsResponsePermissionData[]
  >([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [selectedGrouping, setSelectedGrouping] = useState<string>('special')
  const [searchText, setSearchText] = useState('')
  const [showOnlyEnabled, setShowOnlyEnabled] = useState(false)

  // Dialog states for Enable/Disable & Delete
  const [statusDialogOpen, setStatusDialogOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)

  useEffect(() => {
    let ignore = false

    if (!id) {
      setError('Role ID is missing.')
      setLoading(false)
      return
    }

    const roleId = Number(id)
    if (!Number.isInteger(roleId) || roleId <= 0) {
      setError('Invalid role ID.')
      setLoading(false)
      return
    }

    const loadData = async () => {
      setLoading(true)
      setError(null)
      try {
        const [roleResponse, permsResponse] = await Promise.all([
          rolesApi.retrieveRole(roleId),
          rolesApi.retrieveRolePermissions(roleId),
        ])

        if (ignore) return

        const roleData = roleResponse.data ?? {}
        const permsData = permsResponse.data?.permissionUsageData ?? []

        setRole(roleData)
        setPermissions(permsData)

        // Select initial grouping: prefer 'special' if exists, otherwise first grouping
        const uniqueGroupings = Array.from(
          new Set(
            permsData
              .map(p => p.grouping)
              .filter((g): g is string => Boolean(g))
          )
        )
        if (uniqueGroupings.includes('special')) {
          setSelectedGrouping('special')
        } else if (uniqueGroupings.length > 0) {
          setSelectedGrouping(uniqueGroupings[0])
        }
      } catch (err) {
        if (ignore) return
        console.error('Failed to load role and permissions:', err)
        setError('Failed to load role permissions details.')
      } finally {
        if (!ignore) {
          setLoading(false)
        }
      }
    }

    loadData()

    return () => {
      ignore = true
    }
  }, [id])

  // Extract unique groupings in the order they appear
  const groupings = useMemo(() => {
    const list: string[] = []
    for (const p of permissions) {
      if (p.grouping && !list.includes(p.grouping)) {
        list.push(p.grouping)
      }
    }
    return list
  }, [permissions])

  const isSearchActive = searchText.trim().length > 0

  // Calculate search match counts per grouping
  const groupingMatchCounts = useMemo(() => {
    if (!isSearchActive) return {}
    const query = searchText.trim().toLowerCase()
    const counts: Record<string, number> = {}

    for (const p of permissions) {
      if (!p.grouping) continue
      if (showOnlyEnabled && !p.selected) continue

      const code = (p.code || '').toLowerCase()
      const entity = (p.entityName || '').toLowerCase()
      const action = (p.actionName || '').toLowerCase()
      const formatted = formatPermissionName(
        p.code || '',
        p.grouping
      ).toLowerCase()

      if (
        code.includes(query) ||
        entity.includes(query) ||
        action.includes(query) ||
        formatted.includes(query)
      ) {
        counts[p.grouping] = (counts[p.grouping] || 0) + 1
      }
    }

    return counts
  }, [permissions, isSearchActive, searchText, showOnlyEnabled])

  // Filter permissions for the currently selected grouping
  const currentGroupPermissions = useMemo(() => {
    const groupPerms = permissions.filter(p => p.grouping === selectedGrouping)

    return groupPerms.filter(p => {
      if (showOnlyEnabled && !p.selected) {
        return false
      }

      if (!isSearchActive) {
        return true
      }

      const query = searchText.trim().toLowerCase()
      const code = (p.code || '').toLowerCase()
      const entity = (p.entityName || '').toLowerCase()
      const action = (p.actionName || '').toLowerCase()
      const formatted = formatPermissionName(
        p.code || '',
        p.grouping
      ).toLowerCase()

      return (
        code.includes(query) ||
        entity.includes(query) ||
        action.includes(query) ||
        formatted.includes(query)
      )
    })
  }, [
    permissions,
    selectedGrouping,
    showOnlyEnabled,
    isSearchActive,
    searchText,
  ])

  const handleToggleStatus = async () => {
    if (!id || !role) return
    const roleId = Number(id)
    const newCommand = role.disabled ? 'enable' : 'disable'

    setActionLoading(true)
    try {
      await rolesApi.actionsOnRoles(roleId, newCommand)
      setRole(prev => (prev ? { ...prev, disabled: !prev.disabled } : prev))
      setStatusDialogOpen(false)
    } catch (err) {
      console.error(`Failed to ${newCommand} role:`, err)
      setError(`Failed to ${newCommand} role. Please try again.`)
    } finally {
      setActionLoading(false)
    }
  }

  const handleDeleteRole = async () => {
    if (!id || !role) return
    const roleId = Number(id)

    setActionLoading(true)
    try {
      await rolesApi.deleteRole(roleId)
      setDeleteDialogOpen(false)
      navigate('/system/roles-and-permissions')
    } catch (err) {
      console.error('Failed to delete role:', err)
      setError('Failed to delete role. Please ensure no users are assigned.')
    } finally {
      setActionLoading(false)
    }
  }

  const isSuperUser = role?.name === 'Super user'

  if (loading) {
    return (
      <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto flex flex-col items-center justify-center space-y-4">
        <Loader2 className="h-10 w-10 animate-spin text-[#1074b9]" />
        <p className="text-muted-foreground text-base">
          Loading role details...
        </p>
      </div>
    )
  }

  if (error && !role) {
    return (
      <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto space-y-6">
        <AppBreadCrumbs
          items={[
            { label: 'Home', href: '/home' },
            { label: 'System', href: '/system' },
            {
              label: 'Roles and Permissions',
              href: '/system/roles-and-permissions',
            },
            { label: 'Error', current: true },
          ]}
        />
        <div className="bg-destructive/10 border border-destructive/20 text-destructive p-6 rounded-lg text-center space-y-4">
          <p className="text-lg font-semibold">{error}</p>
          <Button
            variant="outline"
            onClick={() => navigate('/system/roles-and-permissions')}
          >
            Back to Roles and Permissions
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen px-6 py-8 max-w-7xl mx-auto space-y-6 text-[15px]">
      {/* Top Header & Breadcrumbs */}
      <AppBreadCrumbs
        items={[
          { label: 'Home', href: '/home' },
          { label: 'System', href: '/system' },
          {
            label: 'Roles and Permissions',
            href: '/system/roles-and-permissions',
          },
          { label: role?.name || id || 'View Role', current: true },
        ]}
      />

      {/* Top Action Buttons */}
      <div className="flex items-center justify-end gap-3 flex-wrap">
        <Button
          size="sm"
          className="bg-[#1074b9] hover:bg-[#0e6aa5] text-white gap-2 font-medium"
          disabled={isSuperUser}
          onClick={() => navigate(`/system/roles-and-permissions/${id}/edit`)}
        >
          <Edit className="h-4 w-4" />
          Edit Role
        </Button>

        <Button
          variant="outline"
          size="sm"
          className="gap-2"
          disabled={isSuperUser}
          onClick={() => setStatusDialogOpen(true)}
        >
          {role?.disabled ? (
            <>
              <Unlock className="h-4 w-4 text-green-600" />
              Enable Role
            </>
          ) : (
            <>
              <Lock className="h-4 w-4" />
              Disable Role
            </>
          )}
        </Button>

        <Button
          variant="destructive"
          size="sm"
          className="bg-red-600 hover:bg-red-700 text-white gap-2 font-medium"
          disabled={isSuperUser}
          onClick={() => setDeleteDialogOpen(true)}
        >
          <Trash2 className="h-4 w-4" />
          Delete Role
        </Button>
      </div>

      {/* Role Details Card */}
      <div className="bg-card dark:bg-zinc-900 border border-border rounded-lg p-5 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex items-baseline gap-3">
            <span className="font-semibold text-foreground min-w-[140px]">
              Name:
            </span>
            <span className="text-muted-foreground font-normal">
              {role?.name || '—'}
            </span>
          </div>

          <div className="flex items-baseline gap-3">
            <span className="font-semibold text-foreground min-w-[140px]">
              Role Description:
            </span>
            <span className="text-muted-foreground font-normal">
              {role?.description || '—'}
            </span>
          </div>
        </div>
      </div>

      {/* Permissions Main Card (1091px x 606px layout with 24px padding) */}
      <div className="bg-card dark:bg-zinc-900 border border-border rounded-lg p-6 shadow-sm space-y-4">
        {/* Permission Toolbar */}
        <div className="flex items-center justify-between flex-wrap gap-4">
          <h3 className="text-xl font-semibold text-foreground">
            Permissions:{' '}
            <strong className="font-bold">
              {formatGroupingName(selectedGrouping)}
            </strong>
            {isSearchActive && (
              <span className="text-sm font-normal text-muted-foreground ml-2">
                ({currentGroupPermissions.length} matches)
              </span>
            )}
          </h3>

          <div className="flex items-center gap-2">
            <label
              htmlFor="filter-enabled-only"
              className="text-sm text-muted-foreground flex items-center gap-2 cursor-pointer select-none"
            >
              <Checkbox
                id="filter-enabled-only"
                checked={showOnlyEnabled}
                onCheckedChange={checked =>
                  setShowOnlyEnabled(Boolean(checked))
                }
                className="h-4 w-4 border-slate-400 data-[state=checked]:bg-[#1074b9] data-[state=checked]:border-[#1074b9]"
              />
              <span>Show only enabled permissions</span>
            </label>
          </div>
        </div>

        {/* Search Input Bar */}
        <div className="relative">
          <Input
            placeholder="Search Permissions"
            value={searchText}
            onChange={e => setSearchText(e.target.value)}
            className="pr-10 h-11 text-base bg-background"
          />
          {searchText ? (
            <button
              type="button"
              onClick={() => setSearchText('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground pointer-events-none" />
          )}
        </div>

        {/* Permissions Panel: Two Columns Layout */}
        <div className="grid grid-cols-1 md:grid-cols-12 border border-border rounded-lg overflow-hidden min-h-[380px] bg-background">
          {/* Left Column: Groupings / Categories List (Cols 4) */}
          <div className="md:col-span-4 border-r border-border max-h-[500px] overflow-y-auto p-2 space-y-1 bg-muted/20">
            {groupings.map(grouping => {
              const isSelected = selectedGrouping === grouping
              const label = formatGroupingName(grouping)
              const matchCount = groupingMatchCounts[grouping]

              return (
                <button
                  key={grouping}
                  type="button"
                  onClick={() => setSelectedGrouping(grouping)}
                  className={`w-full text-left px-4 py-2.5 rounded-md text-sm transition-all duration-200 flex items-center justify-between ${
                    isSelected
                      ? 'bg-[#1074b9] text-white font-semibold shadow-sm hover:bg-[#0e6aa5] active:bg-[#0c5889]'
                      : 'text-foreground font-normal hover:bg-slate-200 dark:hover:bg-zinc-800 hover:text-foreground'
                  }`}
                >
                  <span className="truncate">{label}</span>
                  {isSearchActive &&
                    matchCount !== undefined &&
                    matchCount > 0 && (
                      <span
                        className={`ml-2 px-2 py-0.5 text-xs rounded-full font-semibold ${
                          isSelected
                            ? 'bg-white/25 text-white'
                            : 'bg-[#1074b9] text-white'
                        }`}
                      >
                        {matchCount}
                      </span>
                    )}
                </button>
              )
            })}
          </div>

          {/* Right Column: Permissions List (Cols 8) */}
          <div className="md:col-span-8 p-6 max-h-[500px] overflow-y-auto">
            {currentGroupPermissions.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-muted-foreground space-y-2">
                <Search className="h-10 w-10 opacity-30" />
                <p className="text-base font-medium">No permissions found</p>
                {isSearchActive && (
                  <p className="text-sm">
                    No permissions in &ldquo;
                    {formatGroupingName(selectedGrouping)}&rdquo; match your
                    search.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {currentGroupPermissions.map(permission => {
                  const permName = formatPermissionName(
                    permission.code ?? '',
                    selectedGrouping
                  )
                  return (
                    <div
                      key={permission.code}
                      className="flex items-center space-x-3 py-1.5 px-2 rounded hover:bg-muted/40 transition-colors"
                    >
                      <Checkbox
                        id={permission.code}
                        checked={Boolean(permission.selected)}
                        className="h-5 w-5 shrink-0 rounded border-2 border-slate-400 dark:border-slate-500 data-[state=checked]:bg-[#1074b9] data-[state=checked]:border-[#1074b9] data-[state=checked]:text-white pointer-events-none cursor-default"
                      />
                      <label
                        htmlFor={permission.code}
                        className="text-base text-foreground font-normal select-none cursor-default"
                      >
                        {permName}
                      </label>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation Dialog: Enable / Disable Role */}
      <AlertDialog open={statusDialogOpen} onOpenChange={setStatusDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {role?.disabled ? 'Enable Role' : 'Disable Role'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to {role?.disabled ? 'enable' : 'disable'}{' '}
              the role &ldquo;{role?.name}&rdquo;?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionLoading}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleToggleStatus}
              disabled={actionLoading}
              className={
                role?.disabled ? 'bg-[#1074b9] hover:bg-[#0e6aa5]' : ''
              }
            >
              {actionLoading ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmation Dialog: Delete Role */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Role</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete the role &ldquo;{role?.name}
              &rdquo;? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionLoading}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteRole}
              disabled={actionLoading}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {actionLoading ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default ViewRolesAndPermissions
