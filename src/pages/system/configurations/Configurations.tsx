/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'
import { useEffect, useRef, useState } from 'react'
import type { AxiosError } from 'axios'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Switch } from '@/components/ui/switch'
import { Pencil } from 'lucide-react'

import BusinessDateTab from './BusinessDateTab'

import { getConfiguration } from '@/lib/fineract-openapi'
import {
  GlobalConfigurationApi,
  type GlobalConfigurationPropertyData,
  type PutGlobalConfigurationsRequest,
} from '@/fineract-api'

const api = new GlobalConfigurationApi(getConfiguration())

const TABS = ['global', 'businessDate'] as const
type Tab = (typeof TABS)[number]

type ApiErrorBody = {
  defaultUserMessage?: string
  errors?: Array<{ defaultUserMessage?: string }>
}

const apiErrorMessage = (err: unknown, fallback: string) => {
  const data = (err as AxiosError<ApiErrorBody>)?.response?.data
  return (
    data?.errors?.[0]?.defaultUserMessage ||
    data?.defaultUserMessage ||
    fallback
  )
}

type EditFieldType = 'string' | 'date' | 'number'

const getRowKey = (row: GlobalConfigurationPropertyData) =>
  row.id != null ? String(row.id) : (row.name ?? '')

const getEditFieldType = (
  row: GlobalConfigurationPropertyData
): EditFieldType => {
  if (row.stringValue !== undefined && row.stringValue !== null) {
    return 'string'
  }
  if (row.dateValue !== undefined && row.dateValue !== null) {
    return 'date'
  }
  return 'number'
}

const formatDateValue = (
  dateValue: GlobalConfigurationPropertyData['dateValue']
): string => {
  if (Array.isArray(dateValue) && dateValue.length >= 3) {
    const [year, month, day] = dateValue
    return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  }
  return typeof dateValue === 'string' ? dateValue : ''
}

const isPendingApproval = (result: unknown): boolean =>
  Boolean(
    result &&
    typeof result === 'object' &&
    'rollbackTransaction' in result &&
    (result as { rollbackTransaction?: boolean }).rollbackTransaction
  )

const getInitialEditValue = (row: GlobalConfigurationPropertyData) => {
  const fieldType = getEditFieldType(row)
  if (fieldType === 'string') return row.stringValue ?? ''
  if (fieldType === 'date') return formatDateValue(row.dateValue)
  return String(row.value ?? 0)
}

const updateConfigurationItem = async (
  row: GlobalConfigurationPropertyData,
  payload: PutGlobalConfigurationsRequest
) => {
  if (row.id != null) {
    const res = await api.updateConfiguration1(row.id, payload)
    return res.data
  }
  if (row.name) {
    const res = await api.updateConfigurationByName(row.name, payload)
    return res.data
  }
  throw new Error('Configuration identifier is missing.')
}

const Configurations = () => {
  const { t } = useTranslation(['organization', 'common'])
  const [tab, setTab] = useState<Tab>('global')
  const [configs, setConfigs] = useState<GlobalConfigurationPropertyData[]>([])
  const [filter, setFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [togglingKeys, setTogglingKeys] = useState<Set<string>>(() => new Set())

  const [editingRow, setEditingRow] =
    useState<GlobalConfigurationPropertyData | null>(null)
  const [editValue, setEditValue] = useState('')
  const [editError, setEditError] = useState<string | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)

  const isMountedRef = useRef(true)
  const fetchIdRef = useRef(0)

  useEffect(() => {
    isMountedRef.current = true
    const requestId = ++fetchIdRef.current

    ;(async () => {
      try {
        const res = await api.retrieveConfiguration()
        if (!isMountedRef.current || requestId !== fetchIdRef.current) return
        setConfigs(res.data.globalConfiguration ?? [])
        setError(null)
      } catch (err) {
        if (!isMountedRef.current || requestId !== fetchIdRef.current) return
        console.error('Failed to fetch configurations', err)
        setError(apiErrorMessage(err, 'Failed to load configurations.'))
      } finally {
        if (isMountedRef.current && requestId === fetchIdRef.current) {
          setLoading(false)
        }
      }
    })()

    return () => {
      isMountedRef.current = false
    }
  }, [])

  const handleToggle = async (row: GlobalConfigurationPropertyData) => {
    const key = getRowKey(row)
    if (!key || togglingKeys.has(key)) return

    const nextEnabled = !row.enabled
    setTogglingKeys(prev => new Set(prev).add(key))
    setError(null)
    setNotice(null)

    try {
      const result = await updateConfigurationItem(row, {
        enabled: nextEnabled,
      })
      if (!isMountedRef.current) return
      if (isPendingApproval(result)) {
        setNotice('Configuration update submitted for maker-checker approval.')
        return
      }
      setConfigs(prev =>
        prev.map(c =>
          getRowKey(c) === key ? { ...c, enabled: nextEnabled } : c
        )
      )
    } catch (err) {
      if (!isMountedRef.current) return
      console.error('Failed to toggle configuration', err)
      setError(apiErrorMessage(err, 'Failed to update configuration.'))
    } finally {
      if (isMountedRef.current) {
        setTogglingKeys(prev => {
          const next = new Set(prev)
          next.delete(key)
          return next
        })
      }
    }
  }

  const openEditDialog = (row: GlobalConfigurationPropertyData) => {
    if (!getRowKey(row)) return
    setEditingRow(row)
    setEditValue(getInitialEditValue(row))
    setEditError(null)
  }

  const handleEditDialogOpenChange = (open: boolean) => {
    if (!open && !savingEdit) {
      setEditingRow(null)
      setEditError(null)
    }
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingRow || savingEdit) return

    const fieldType = getEditFieldType(editingRow)
    let payload: PutGlobalConfigurationsRequest
    let patch: Partial<GlobalConfigurationPropertyData>

    if (fieldType === 'number') {
      const trimmed = editValue.trim()
      const parsed = Number(trimmed)
      if (trimmed === '' || !Number.isSafeInteger(parsed)) {
        setEditError('Please enter a valid safe integer.')
        return
      }
      payload = { value: parsed }
      patch = { value: parsed }
    } else if (fieldType === 'date') {
      const trimmed = editValue.trim()
      if (!trimmed) {
        setEditError('Please enter a valid date.')
        return
      }
      payload = {
        dateValue: trimmed,
        dateFormat: 'yyyy-MM-dd',
        locale: 'en',
      }
      patch = { dateValue: trimmed }
    } else {
      payload = { stringValue: editValue }
      patch = { stringValue: editValue }
    }

    const targetKey = getRowKey(editingRow)
    setSavingEdit(true)
    setEditError(null)
    setNotice(null)

    try {
      const result = await updateConfigurationItem(editingRow, payload)
      if (!isMountedRef.current) return
      if (isPendingApproval(result)) {
        setNotice('Configuration update submitted for maker-checker approval.')
        setEditingRow(null)
        return
      }
      setConfigs(prev =>
        prev.map(c => (getRowKey(c) === targetKey ? { ...c, ...patch } : c))
      )
      setEditingRow(null)
    } catch (err) {
      if (!isMountedRef.current) return
      console.error('Failed to update configuration', err)
      setEditError(apiErrorMessage(err, 'Failed to update configuration.'))
    } finally {
      if (isMountedRef.current) {
        setSavingEdit(false)
      }
    }
  }

  const rows = configs.filter(c =>
    (c.name ?? '').toLowerCase().includes(filter.toLowerCase())
  )

  const editFieldType = editingRow ? getEditFieldType(editingRow) : 'number'
  const editFieldLabel =
    editFieldType === 'string'
      ? 'String Value'
      : editFieldType === 'date'
        ? 'Date Value'
        : 'Numeric Value'

  const header = (
    <>
      <AppBreadCrumbs
        showTitle
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('common:nav.system'), href: '/system' },
          { label: t('configurations'), current: true },
        ]}
      />

      <div
        role="tablist"
        aria-label={t('configurations')}
        className="mb-6 flex gap-6 border-b border-zinc-200 dark:border-zinc-700"
      >
        {TABS.map(value => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={`-mb-px border-b-2 pb-3 text-sm font-medium transition-colors ${
              tab === value
                ? 'border-[#1074b9] text-[#1074b9]'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            {t(`configurationsTabs.${value}`)}
          </button>
        ))}
      </div>
    </>
  )

  if (tab === 'businessDate') {
    return (
      <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
        {header}
        <BusinessDateTab />
      </div>
    )
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      {header}

      {notice && (
        <div
          role="status"
          className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {/* Filter */}
      <div className="mb-4">
        <Input
          placeholder="Filter by name..."
          aria-label="Filter configurations by name"
          value={filter}
          onChange={e => setFilter(e.target.value)}
          className="max-w-md h-10"
        />
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="px-6 py-3">Name</TableHead>
              <TableHead className="px-6 py-3">Status</TableHead>
              <TableHead className="px-6 py-3">Value</TableHead>
              <TableHead className="px-6 py-3">String Value</TableHead>
              <TableHead className="px-6 py-3">Date Value</TableHead>
              <TableHead className="px-6 py-3">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="text-center py-8 text-zinc-500"
                >
                  Loading configurations...
                </TableCell>
              </TableRow>
            ) : (
              <>
                {rows.map(row => {
                  const key = getRowKey(row)
                  const isToggling = togglingKeys.has(key)
                  return (
                    <TableRow key={key}>
                      <TableCell className="px-6 py-3 font-medium">
                        {row.name}
                      </TableCell>

                      <TableCell className="px-6 py-3">
                        <div className="flex items-center gap-3">
                          <Switch
                            checked={!!row.enabled}
                            disabled={isToggling}
                            aria-label={`Toggle ${row.name ?? 'configuration'}`}
                            onCheckedChange={() => handleToggle(row)}
                          />
                          <span
                            className={
                              row.enabled ? 'text-green-600' : 'text-rose-500'
                            }
                          >
                            {row.enabled ? 'Enabled' : 'Disabled'}
                          </span>
                        </div>
                      </TableCell>

                      <TableCell className="px-6 py-3">
                        {row.value ?? 0}
                      </TableCell>
                      <TableCell className="px-6 py-3">
                        {row.stringValue ?? ''}
                      </TableCell>
                      <TableCell className="px-6 py-3">
                        {formatDateValue(row.dateValue)}
                      </TableCell>

                      <TableCell className="px-6 py-3">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEditDialog(row)}
                          title="Edit"
                          aria-label={`Edit ${row.name ?? 'configuration'}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}

                {rows.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="text-center py-8 text-zinc-500"
                    >
                      No configurations found.
                    </TableCell>
                  </TableRow>
                )}
              </>
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog
        open={editingRow !== null}
        onOpenChange={handleEditDialogOpenChange}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Configuration</DialogTitle>
            <DialogDescription>
              {editingRow?.description || editingRow?.name}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleEditSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="configuration-value-input">
                {editFieldLabel}
              </Label>
              <Input
                id="configuration-value-input"
                type={
                  editFieldType === 'number'
                    ? 'number'
                    : editFieldType === 'date'
                      ? 'date'
                      : 'text'
                }
                value={editValue}
                disabled={savingEdit}
                onChange={e => {
                  setEditValue(e.target.value)
                  if (editError) setEditError(null)
                }}
              />
            </div>

            {editError && (
              <p
                role="alert"
                className="text-sm text-red-600 dark:text-red-400"
              >
                {editError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={savingEdit}
                onClick={() => handleEditDialogOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingEdit}
                className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
              >
                {savingEdit ? 'Saving...' : 'Save'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default Configurations
