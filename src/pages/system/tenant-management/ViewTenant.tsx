/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import axios from 'axios'
import { Pencil, Trash2 } from 'lucide-react'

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
import { formatDate } from '@/lib/date-utils'

import {
  changeTenantStatus,
  deleteTenant,
  fetchTenantById,
} from './tenantManagementApi'
import type { Tenant, TenantStatusCommand } from './tenantModel'
import { useTenantMasterSession } from './useTenantMasterSession'

const COMMAND_RESULT: Record<TenantStatusCommand, string> = {
  activate: 'ACTIVE',
  deactivate: 'INACTIVE',
  suspend: 'SUSPENDED',
}

const ALL_COMMANDS: TenantStatusCommand[] = [
  'activate',
  'deactivate',
  'suspend',
]

const ViewTenant = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const { t, i18n } = useTranslation(['organization', 'common'])
  const { auth, reportError } = useTenantMasterSession()

  const [tenant, setTenant] = useState<Tenant | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [pendingCommand, setPendingCommand] =
    useState<TenantStatusCommand | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const requestIdRef = useRef(0)
  const routeIdRef = useRef(id ?? '')
  const abortRef = useRef<AbortController | null>(null)

  const load = useCallback(async () => {
    if (!auth || !id) return
    const reqId = ++requestIdRef.current
    const expectedId = id
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setLoading(true)
    try {
      const data = await fetchTenantById(auth, expectedId, controller.signal)
      if (
        controller.signal.aborted ||
        reqId !== requestIdRef.current ||
        expectedId !== routeIdRef.current
      ) {
        return
      }
      setTenant(data)
    } catch (error) {
      if (
        axios.isCancel(error) ||
        controller.signal.aborted ||
        reqId !== requestIdRef.current ||
        expectedId !== routeIdRef.current
      ) {
        return
      }
      setTenant(null)
      reportError(error, auth)
    } finally {
      if (
        !controller.signal.aborted &&
        reqId === requestIdRef.current &&
        expectedId === routeIdRef.current
      ) {
        setLoading(false)
      }
    }
  }, [auth, id, reportError])

  useEffect(() => {
    routeIdRef.current = id ?? ''
    requestIdRef.current += 1
    abortRef.current?.abort()
    setTenant(null)
    setPendingCommand(null)
    setDeleteOpen(false)
    setBusy(false)
    void load()
    return () => {
      routeIdRef.current = ''
      requestIdRef.current += 1
      abortRef.current?.abort()
    }
  }, [id, load])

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
        return t('tenantManagement.statuses.unrecognised')
      default:
        return status
    }
  }

  // Guard all actions so a stale tenant can never be acted on under a new route id.
  const tenantMatchesRoute = Boolean(tenant && id && String(tenant.id) === id)

  const availableCommands = !tenant?.status
    ? ALL_COMMANDS
    : ALL_COMMANDS.filter(cmd => COMMAND_RESULT[cmd] !== tenant.status)

  const canDelete = tenantMatchesRoute && tenant?.status !== 'ACTIVE'

  const handleConfirmCommand = async () => {
    if (!auth || !tenant || !tenantMatchesRoute || !pendingCommand) return
    const targetId = tenant.id
    const expectedRouteId = String(targetId)
    setBusy(true)
    try {
      await changeTenantStatus(auth, targetId, pendingCommand)
      if (routeIdRef.current !== expectedRouteId) return
      setPendingCommand(null)
      await load()
    } catch (error) {
      if (routeIdRef.current === expectedRouteId) {
        setPendingCommand(null)
      }
      reportError(error, auth)
    } finally {
      if (routeIdRef.current === expectedRouteId) {
        setBusy(false)
      }
    }
  }

  const handleConfirmDelete = async () => {
    if (!auth || !tenant || !tenantMatchesRoute || tenant.status === 'ACTIVE') {
      return
    }
    const targetId = tenant.id
    const expectedRouteId = String(targetId)
    setBusy(true)
    try {
      await deleteTenant(auth, targetId)
      if (routeIdRef.current !== expectedRouteId) return
      setDeleteOpen(false)
      navigate('/system/tenant-management')
    } catch (error) {
      if (routeIdRef.current === expectedRouteId) {
        setDeleteOpen(false)
      }
      reportError(error, auth)
    } finally {
      if (routeIdRef.current === expectedRouteId) {
        setBusy(false)
      }
    }
  }

  if (loading) {
    return (
      <div className="p-10 text-center text-zinc-600 dark:text-zinc-300">
        {t('common:actions.loading')}
      </div>
    )
  }

  if (!tenant || !tenantMatchesRoute) {
    return (
      <div className="px-6 py-8 max-w-4xl mx-auto">
        <Button
          variant="outline"
          onClick={() => navigate('/system/tenant-management')}
        >
          {t('tenantManagement.actions.back')}
        </Button>
      </div>
    )
  }

  return (
    <div className="min-h-screen px-6 py-8 max-w-5xl mx-auto text-[15px]">
      <AppBreadCrumbs
        showTitle
        title={tenant.identifier}
        titleLiteral
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('common:nav.system'), href: '/system' },
          {
            label: t('tenantManagement.title'),
            href: '/system/tenant-management',
          },
          { label: tenant.identifier, current: true, literal: true },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-4 mt-6 mb-6">
        <span
          className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-medium ${
            tenant.status === 'ACTIVE'
              ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300'
              : 'bg-zinc-200 text-zinc-800 dark:bg-zinc-700 dark:text-zinc-200'
          }`}
        >
          {statusLabel(tenant.status)}
        </span>

        <div className="flex flex-wrap gap-2">
          <Button
            className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
            disabled={busy}
            onClick={() =>
              navigate(`/system/tenant-management/${tenant.id}/edit`)
            }
          >
            <Pencil className="w-4 h-4 mr-2" />
            {t('tenantManagement.actions.edit')}
          </Button>

          {availableCommands.map(cmd => (
            <Button
              key={cmd}
              variant={cmd === 'activate' ? 'default' : 'outline'}
              className={
                cmd === 'activate'
                  ? 'bg-green-600 hover:bg-green-700 text-white'
                  : ''
              }
              disabled={busy}
              onClick={() => setPendingCommand(cmd)}
            >
              {t(`tenantManagement.commands.${cmd}`)}
            </Button>
          ))}

          {canDelete && (
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="w-4 h-4 mr-2" />
              {t('tenantManagement.actions.delete')}
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6">
        <section className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 p-6 shadow-sm">
          <h2 className="text-lg font-semibold mb-4">
            {t('tenantManagement.sections.details')}
          </h2>
          <dl className="grid grid-cols-1 md:grid-cols-2 gap-y-4 gap-x-8 text-sm">
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">
                {t('tenantManagement.fields.identifier')}
              </dt>
              <dd className="font-medium mt-1">{tenant.identifier}</dd>
            </div>
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">
                {t('tenantManagement.fields.name')}
              </dt>
              <dd className="font-medium mt-1">{tenant.name}</dd>
            </div>
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">
                {t('tenantManagement.fields.timezoneId')}
              </dt>
              <dd className="font-medium mt-1">{tenant.timezoneId || '—'}</dd>
            </div>
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">
                {t('tenantManagement.fields.contactEmail')}
              </dt>
              <dd className="font-medium mt-1">{tenant.contactEmail || '—'}</dd>
            </div>
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">
                {t('tenantManagement.fields.description')}
              </dt>
              <dd className="font-medium mt-1">{tenant.description || '—'}</dd>
            </div>
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">
                {t('tenantManagement.fields.createdOn')}
              </dt>
              <dd className="font-medium mt-1">
                {formatDate(tenant.createdDate, i18n.language)}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">
                {t('tenantManagement.fields.updatedOn')}
              </dt>
              <dd className="font-medium mt-1">
                {formatDate(tenant.lastModifiedDate, i18n.language)}
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 p-6 shadow-sm">
          <h2 className="text-lg font-semibold mb-4">
            {t('tenantManagement.sections.databaseConnection')}
          </h2>
          <dl className="grid grid-cols-1 md:grid-cols-2 gap-y-4 gap-x-8 text-sm">
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">
                {t('tenantManagement.fields.schemaName')}
              </dt>
              <dd className="font-medium mt-1">
                {tenant.connection?.schemaName || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">
                {t('tenantManagement.fields.schemaServer')}
              </dt>
              <dd className="font-medium mt-1">
                {tenant.connection?.schemaServer || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">
                {t('tenantManagement.fields.schemaServerPort')}
              </dt>
              <dd className="font-medium mt-1">
                {tenant.connection?.schemaServerPort || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">
                {t('tenantManagement.fields.schemaUsername')}
              </dt>
              <dd className="font-medium mt-1">
                {tenant.connection?.schemaUsername || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">
                {t('tenantManagement.fields.schemaConnectionParameters')}
              </dt>
              <dd className="font-medium mt-1">
                {tenant.connection?.schemaConnectionParameters || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">
                {t('tenantManagement.fields.autoUpdate')}
              </dt>
              <dd className="font-medium mt-1">
                {tenant.connection?.autoUpdate
                  ? t('tenantManagement.common.yes')
                  : t('tenantManagement.common.no')}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      <AlertDialog
        open={pendingCommand !== null}
        onOpenChange={open => {
          if (!open) setPendingCommand(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingCommand
                ? t(`tenantManagement.commands.${pendingCommand}`)
                : ''}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingCommand
                ? t(`tenantManagement.dialogs.${pendingCommand}Tenant`, {
                    identifier: tenant.identifier,
                  })
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>
              {t('common:actions.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={handleConfirmCommand}>
              {t('tenantManagement.actions.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('tenantManagement.actions.delete')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('tenantManagement.dialogs.removeTenant', {
                identifier: tenant.identifier,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>
              {t('common:actions.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={handleConfirmDelete}
            >
              {t('tenantManagement.actions.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default ViewTenant
