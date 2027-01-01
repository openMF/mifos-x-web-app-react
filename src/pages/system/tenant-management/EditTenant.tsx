/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import axios from 'axios'
import { Eye, EyeOff } from 'lucide-react'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import AppSelect from '@/components/custom/select/AppSelect'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

import { connectionProbeVerdict } from './connectionProbeVerdict'
import { getTenantErrorStatus } from './tenantErrors'
import {
  fetchTenantById,
  fetchTenantTemplate,
  testTenantConnection,
  updateTenant,
} from './tenantManagementApi'
import {
  isValidTenantPort,
  TENANT_EMAIL_PATTERN,
  TENANT_PORT_MAX,
  TENANT_PORT_MIN,
  type Tenant,
  type TestConnectionResponse,
  type UpdateTenantPayload,
} from './tenantModel'
import { useTenantMasterSession } from './useTenantMasterSession'

const EditTenant = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const { t } = useTranslation(['organization', 'common'])
  const { auth, reportError } = useTenantMasterSession()

  const [tenant, setTenant] = useState<Tenant | null>(null)
  const [timezones, setTimezones] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [testing, setTesting] = useState(false)
  const [probe, setProbe] = useState<TestConnectionResponse | null>(null)
  const probeAbortRef = useRef<AbortController | null>(null)
  const opGenRef = useRef(0)

  const [tenantForm, setTenantForm] = useState({
    name: '',
    timezoneId: '',
    description: '',
    contactEmail: '',
  })

  const [connectionForm, setConnectionForm] = useState({
    schemaServer: '',
    schemaServerPort: '',
    schemaUsername: '',
    schemaPassword: '',
    schemaConnectionParameters: '',
    autoUpdate: true,
  })

  useEffect(() => {
    if (!auth || !id) return
    const controller = new AbortController()
    opGenRef.current += 1
    setSubmitting(false)
    setLoading(true)
    setTenant(null)
    setProbe(null)
    probeAbortRef.current?.abort()
    Promise.all([
      fetchTenantTemplate(auth, controller.signal),
      fetchTenantById(auth, id, controller.signal),
    ])
      .then(([template, loadedTenant]) => {
        if (controller.signal.aborted) return
        setTimezones(template.timezones ?? [])
        setTenant(loadedTenant)
        setTenantForm({
          name: loadedTenant.name,
          timezoneId: loadedTenant.timezoneId,
          description: loadedTenant.description ?? '',
          contactEmail: loadedTenant.contactEmail ?? '',
        })
        setConnectionForm({
          schemaServer: loadedTenant.connection?.schemaServer ?? '',
          schemaServerPort: loadedTenant.connection?.schemaServerPort ?? '',
          schemaUsername: loadedTenant.connection?.schemaUsername ?? '',
          schemaPassword: '',
          schemaConnectionParameters:
            loadedTenant.connection?.schemaConnectionParameters ?? '',
          autoUpdate: loadedTenant.connection?.autoUpdate ?? true,
        })
      })
      .catch(error => {
        if (!axios.isCancel(error) && !controller.signal.aborted) {
          setTenant(null)
          reportError(error, auth)
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => {
      opGenRef.current += 1
      controller.abort()
      probeAbortRef.current?.abort()
    }
  }, [auth, id, reportError])

  const updateConnection = <K extends keyof typeof connectionForm>(
    field: K,
    value: (typeof connectionForm)[K]
  ) => {
    probeAbortRef.current?.abort()
    probeAbortRef.current = null
    setTesting(false)
    setProbe(null)
    setConnectionForm(prev => ({ ...prev, [field]: value }))
  }

  const emailInvalid =
    tenantForm.contactEmail.trim() !== '' &&
    !TENANT_EMAIL_PATTERN.test(tenantForm.contactEmail.trim())
  const portInvalid =
    connectionForm.schemaServerPort.trim() !== '' &&
    !isValidTenantPort(connectionForm.schemaServerPort)

  const tenantValid =
    tenantForm.name.trim() !== '' &&
    tenantForm.timezoneId !== '' &&
    !emailInvalid

  const connectionValid =
    connectionForm.schemaServer.trim() !== '' &&
    isValidTenantPort(connectionForm.schemaServerPort) &&
    connectionForm.schemaUsername.trim() !== ''

  const stored = tenant?.connection
  const connectionChanged =
    connectionForm.schemaPassword !== '' ||
    connectionForm.schemaServer !== (stored?.schemaServer ?? '') ||
    String(connectionForm.schemaServerPort) !==
      (stored?.schemaServerPort ?? '') ||
    connectionForm.schemaUsername !== (stored?.schemaUsername ?? '') ||
    connectionForm.schemaConnectionParameters !==
      (stored?.schemaConnectionParameters ?? '')

  const verdict = probe ? connectionProbeVerdict(probe, true) : null
  const canTestConnection =
    connectionValid && connectionForm.schemaPassword !== '' && !testing
  // The backend validates DB connectivity on create, not update — prove changed
  // connection settings before saving so a typo cannot break platform startup.
  const connectionProven = !connectionChanged || verdict?.tone === 'success'

  const handleTestConnection = async () => {
    if (!auth || !tenant || !canTestConnection) return
    probeAbortRef.current?.abort()
    const controller = new AbortController()
    probeAbortRef.current = controller
    setTesting(true)
    setProbe(null)
    try {
      const response = await testTenantConnection(
        auth,
        {
          schemaName: tenant.connection?.schemaName ?? '',
          schemaServer: connectionForm.schemaServer.trim(),
          schemaServerPort: String(connectionForm.schemaServerPort).trim(),
          schemaUsername: connectionForm.schemaUsername.trim(),
          schemaPassword: connectionForm.schemaPassword,
          schemaConnectionParameters:
            connectionForm.schemaConnectionParameters.trim() || undefined,
        },
        controller.signal
      )
      if (!controller.signal.aborted) {
        setProbe(response)
      }
    } catch (error) {
      if (!axios.isCancel(error) && !controller.signal.aborted) {
        reportError(error, auth)
      }
    } finally {
      if (probeAbortRef.current === controller) {
        probeAbortRef.current = null
        setTesting(false)
      }
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (
      !auth ||
      !tenant ||
      !id ||
      String(tenant.id) !== id ||
      !tenantValid ||
      !connectionValid ||
      !connectionProven ||
      submitting
    ) {
      return
    }
    const opGen = opGenRef.current
    setSubmitting(true)
    const targetId = tenant.id
    const payload: UpdateTenantPayload = {
      name: tenantForm.name.trim(),
      timezoneId: tenantForm.timezoneId,
      description: tenantForm.description.trim(),
      contactEmail: tenantForm.contactEmail.trim(),
      schemaServer: connectionForm.schemaServer.trim(),
      schemaServerPort: String(connectionForm.schemaServerPort).trim(),
      schemaUsername: connectionForm.schemaUsername.trim(),
      schemaConnectionParameters:
        connectionForm.schemaConnectionParameters.trim(),
      autoUpdate: connectionForm.autoUpdate,
    }
    if (connectionForm.schemaPassword) {
      payload.schemaPassword = connectionForm.schemaPassword
    }
    try {
      await updateTenant(auth, targetId, payload)
      if (opGen !== opGenRef.current) return
      navigate(`/system/tenant-management/${targetId}`)
    } catch (error) {
      const status = getTenantErrorStatus(error)
      const isTargetChanged =
        error instanceof Error && error.name === 'MasterTargetChangedError'
      if (opGen !== opGenRef.current) {
        // Keep current-session auth failures active across route switches;
        // reportError's auth-identity check protects replacement sessions.
        if (status === 401 || isTargetChanged) {
          reportError(error, auth)
        }
        return
      }
      reportError(error, auth)
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="p-10 text-center text-zinc-600 dark:text-zinc-300">
        {t('common:actions.loading')}
      </div>
    )
  }

  if (!tenant) {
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
    <div className="min-h-screen px-6 py-8 max-w-4xl mx-auto text-[15px]">
      <AppBreadCrumbs
        showTitle
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('common:nav.system'), href: '/system' },
          {
            label: t('tenantManagement.title'),
            href: '/system/tenant-management',
          },
          {
            label: tenant.identifier,
            href: `/system/tenant-management/${tenant.id}`,
            literal: true,
          },
          { label: t('tenantManagement.actions.edit'), current: true },
        ]}
      />

      <form
        onSubmit={handleSubmit}
        className="mt-6 space-y-6 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 p-8 shadow-sm"
      >
        <section className="space-y-4">
          <h2 className="text-lg font-semibold">
            {t('tenantManagement.sections.details')}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="tenant-identifier">
                {t('tenantManagement.fields.identifier')}
              </Label>
              <Input
                id="tenant-identifier"
                value={tenant.identifier}
                disabled
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="tenant-name">
                {t('tenantManagement.fields.name')}*
              </Label>
              <Input
                id="tenant-name"
                value={tenantForm.name}
                onChange={e =>
                  setTenantForm(prev => ({ ...prev, name: e.target.value }))
                }
                required
              />
            </div>

            <AppSelect
              selectLabel={`${t('tenantManagement.fields.timezoneId')}*`}
              selectValue={tenantForm.timezoneId}
              selectOnChange={value =>
                setTenantForm(prev => ({ ...prev, timezoneId: value }))
              }
              selectPlaceholder={t('tenantManagement.placeholders.timezone')}
              selectOptions={timezones.map(tz => ({ id: tz, name: tz }))}
              selectClassname="w-full space-y-2"
              selectRequired
            />

            <div className="space-y-2">
              <Label htmlFor="tenant-email">
                {t('tenantManagement.fields.contactEmail')}
              </Label>
              <Input
                id="tenant-email"
                type="email"
                value={tenantForm.contactEmail}
                onChange={e =>
                  setTenantForm(prev => ({
                    ...prev,
                    contactEmail: e.target.value,
                  }))
                }
                aria-invalid={emailInvalid || undefined}
              />
              {emailInvalid && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {t('tenantManagement.validation.email')}
                </p>
              )}
            </div>

            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="tenant-description">
                {t('tenantManagement.fields.description')}
              </Label>
              <Input
                id="tenant-description"
                value={tenantForm.description}
                onChange={e =>
                  setTenantForm(prev => ({
                    ...prev,
                    description: e.target.value,
                  }))
                }
              />
            </div>
          </div>
        </section>

        <section className="space-y-4 pt-4 border-t border-zinc-200 dark:border-zinc-700">
          <h2 className="text-lg font-semibold">
            {t('tenantManagement.sections.databaseConnection')}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="schema-name">
                {t('tenantManagement.fields.schemaName')}
              </Label>
              <Input
                id="schema-name"
                value={tenant.connection?.schemaName ?? ''}
                disabled
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="schema-server">
                {t('tenantManagement.fields.schemaServer')}*
              </Label>
              <Input
                id="schema-server"
                value={connectionForm.schemaServer}
                onChange={e => updateConnection('schemaServer', e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="schema-port">
                {t('tenantManagement.fields.schemaServerPort')}*
              </Label>
              <Input
                id="schema-port"
                type="number"
                min={TENANT_PORT_MIN}
                max={TENANT_PORT_MAX}
                value={connectionForm.schemaServerPort}
                onChange={e =>
                  updateConnection('schemaServerPort', e.target.value)
                }
                aria-invalid={portInvalid || undefined}
                required
              />
              {portInvalid && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {t('tenantManagement.validation.port')}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="schema-username">
                {t('tenantManagement.fields.schemaUsername')}*
              </Label>
              <Input
                id="schema-username"
                value={connectionForm.schemaUsername}
                onChange={e =>
                  updateConnection('schemaUsername', e.target.value)
                }
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="schema-password">
                {t('tenantManagement.fields.schemaPassword')}
              </Label>
              <div className="relative">
                <Input
                  id="schema-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder={t(
                    'tenantManagement.placeholders.keepStoredPassword'
                  )}
                  value={connectionForm.schemaPassword}
                  onChange={e =>
                    updateConnection('schemaPassword', e.target.value)
                  }
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(prev => !prev)}
                  aria-label={
                    showPassword
                      ? t('tenantManagement.signIn.hidePassword')
                      : t('tenantManagement.signIn.showPassword')
                  }
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="schema-params">
                {t('tenantManagement.fields.schemaConnectionParameters')}
              </Label>
              <Input
                id="schema-params"
                value={connectionForm.schemaConnectionParameters}
                onChange={e =>
                  updateConnection('schemaConnectionParameters', e.target.value)
                }
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <Checkbox
              id="auto-update"
              checked={connectionForm.autoUpdate}
              onCheckedChange={checked =>
                updateConnection('autoUpdate', checked === true)
              }
            />
            <Label htmlFor="auto-update">
              {t('tenantManagement.fields.autoUpdate')}
            </Label>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={!canTestConnection || submitting}
              onClick={handleTestConnection}
            >
              {testing
                ? t('tenantManagement.probe.testing')
                : t('tenantManagement.actions.testConnection')}
            </Button>

            {verdict && (
              <span
                role="status"
                className={`text-sm font-medium ${
                  verdict.tone === 'success'
                    ? 'text-green-700 dark:text-green-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                {t(`tenantManagement.probe.${verdict.key}`)}
              </span>
            )}
          </div>

          {connectionChanged && !connectionProven && (
            <p className="text-sm text-amber-700 dark:text-amber-400">
              {t('tenantManagement.messages.testBeforeSaving')}
            </p>
          )}
        </section>

        <div className="flex justify-end gap-4 pt-4">
          <Button
            type="button"
            variant="outline"
            disabled={submitting}
            onClick={() => navigate(`/system/tenant-management/${tenant.id}`)}
          >
            {t('common:actions.cancel')}
          </Button>
          <Button
            type="submit"
            disabled={
              !tenantValid ||
              !connectionValid ||
              !connectionProven ||
              submitting
            }
            className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
          >
            {submitting
              ? t('common:actions.saving')
              : t('common:actions.submit')}
          </Button>
        </div>
      </form>
    </div>
  )
}

export default EditTenant
