/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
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
  createTenant,
  fetchTenantTemplate,
  testTenantConnection,
} from './tenantManagementApi'
import {
  isValidTenantPort,
  TENANT_EMAIL_PATTERN,
  TENANT_IDENTIFIER_PATTERN,
  TENANT_PORT_MAX,
  TENANT_PORT_MIN,
  TENANT_SCHEMA_NAME_PATTERN,
  type TestConnectionResponse,
} from './tenantModel'
import { useTenantMasterSession } from './useTenantMasterSession'

const CreateTenant = () => {
  const { t } = useTranslation(['organization', 'common'])
  const navigate = useNavigate()
  const { auth, reportError } = useTenantMasterSession()

  const [timezones, setTimezones] = useState<string[]>([])
  const [statuses, setStatuses] = useState<string[]>([])
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [testing, setTesting] = useState(false)
  const [probe, setProbe] = useState<TestConnectionResponse | null>(null)
  const probeAbortRef = useRef<AbortController | null>(null)
  const opGenRef = useRef(0)

  const [tenantForm, setTenantForm] = useState({
    identifier: '',
    name: '',
    timezoneId: '',
    description: '',
    contactEmail: '',
    status: 'ACTIVE',
  })

  const [connectionForm, setConnectionForm] = useState({
    schemaName: '',
    schemaServer: '',
    schemaServerPort: '5432',
    schemaUsername: '',
    schemaPassword: '',
    schemaConnectionParameters: '',
    autoUpdate: true,
  })

  useEffect(() => {
    if (!auth) return
    const controller = new AbortController()
    opGenRef.current += 1
    setSubmitting(false)
    fetchTenantTemplate(auth, controller.signal)
      .then(template => {
        if (!controller.signal.aborted) {
          setTimezones(template.timezones ?? [])
          setStatuses(template.statuses ?? [])
        }
      })
      .catch(error => {
        if (!axios.isCancel(error) && !controller.signal.aborted) {
          reportError(error, auth)
        }
      })
    return () => {
      opGenRef.current += 1
      controller.abort()
      probeAbortRef.current?.abort()
    }
  }, [auth, reportError])

  const updateConnection = <K extends keyof typeof connectionForm>(
    field: K,
    value: (typeof connectionForm)[K]
  ) => {
    // Cancel any in-flight probe so stale credentials can never show as proven.
    probeAbortRef.current?.abort()
    probeAbortRef.current = null
    setTesting(false)
    setProbe(null)
    setConnectionForm(prev => ({ ...prev, [field]: value }))
  }

  const identifierInvalid =
    tenantForm.identifier.trim() !== '' &&
    !TENANT_IDENTIFIER_PATTERN.test(tenantForm.identifier.trim())
  const emailInvalid =
    tenantForm.contactEmail.trim() !== '' &&
    !TENANT_EMAIL_PATTERN.test(tenantForm.contactEmail.trim())
  const schemaInvalid =
    connectionForm.schemaName.trim() !== '' &&
    !TENANT_SCHEMA_NAME_PATTERN.test(connectionForm.schemaName.trim())
  const portInvalid =
    connectionForm.schemaServerPort.trim() !== '' &&
    !isValidTenantPort(connectionForm.schemaServerPort)

  const connectionValid =
    TENANT_SCHEMA_NAME_PATTERN.test(connectionForm.schemaName.trim()) &&
    connectionForm.schemaServer.trim() !== '' &&
    isValidTenantPort(connectionForm.schemaServerPort) &&
    connectionForm.schemaUsername.trim() !== '' &&
    connectionForm.schemaPassword !== ''

  const tenantValid =
    TENANT_IDENTIFIER_PATTERN.test(tenantForm.identifier.trim()) &&
    tenantForm.name.trim() !== '' &&
    tenantForm.timezoneId !== '' &&
    !emailInvalid

  const verdict = probe ? connectionProbeVerdict(probe, false) : null

  const handleTestConnection = async () => {
    if (!auth || !connectionValid || testing) return
    probeAbortRef.current?.abort()
    const controller = new AbortController()
    probeAbortRef.current = controller
    setTesting(true)
    setProbe(null)
    try {
      const response = await testTenantConnection(
        auth,
        {
          schemaName: connectionForm.schemaName.trim(),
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
    if (!auth || !tenantValid || !connectionValid || submitting) return
    const opGen = opGenRef.current
    setSubmitting(true)
    try {
      const created = await createTenant(auth, {
        identifier: tenantForm.identifier.trim(),
        name: tenantForm.name.trim(),
        timezoneId: tenantForm.timezoneId,
        description: tenantForm.description.trim() || undefined,
        contactEmail: tenantForm.contactEmail.trim() || undefined,
        status: tenantForm.status || undefined,
        schemaName: connectionForm.schemaName.trim(),
        schemaServer: connectionForm.schemaServer.trim(),
        schemaServerPort: String(connectionForm.schemaServerPort).trim(),
        schemaUsername: connectionForm.schemaUsername.trim(),
        schemaPassword: connectionForm.schemaPassword,
        schemaConnectionParameters:
          connectionForm.schemaConnectionParameters.trim() || undefined,
        autoUpdate: connectionForm.autoUpdate,
      })
      // Avoid redirecting away from a newer view after unmount or session change
      // (server-side provisioning still completes).
      if (opGen !== opGenRef.current) return
      navigate(`/system/tenant-management/${created.id}`)
    } catch (error) {
      const status = getTenantErrorStatus(error)
      const isTargetChanged =
        error instanceof Error && error.name === 'MasterTargetChangedError'
      if (opGen !== opGenRef.current) {
        if (status === 401 || isTargetChanged) {
          reportError(error, auth)
        }
        return
      }
      reportError(error, auth)
      setSubmitting(false)
    }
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
          { label: t('tenantManagement.actions.create'), current: true },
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
                {t('tenantManagement.fields.identifier')}*
              </Label>
              <Input
                id="tenant-identifier"
                value={tenantForm.identifier}
                onChange={e =>
                  setTenantForm(prev => ({
                    ...prev,
                    identifier: e.target.value,
                  }))
                }
                aria-invalid={identifierInvalid || undefined}
                required
              />
              {identifierInvalid && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {t('tenantManagement.validation.identifier')}
                </p>
              )}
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

            <AppSelect
              selectLabel={t('tenantManagement.fields.status')}
              selectValue={tenantForm.status}
              selectOnChange={value =>
                setTenantForm(prev => ({ ...prev, status: value }))
              }
              selectPlaceholder={t('tenantManagement.placeholders.status')}
              selectOptions={statuses.map(s => ({ id: s, name: s }))}
              selectClassname="w-full space-y-2"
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

            <div className="space-y-2">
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
                {t('tenantManagement.fields.schemaName')}*
              </Label>
              <Input
                id="schema-name"
                value={connectionForm.schemaName}
                onChange={e => updateConnection('schemaName', e.target.value)}
                aria-invalid={schemaInvalid || undefined}
                required
              />
              {schemaInvalid && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {t('tenantManagement.validation.schemaName')}
                </p>
              )}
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
                {t('tenantManagement.fields.schemaPassword')}*
              </Label>
              <div className="relative">
                <Input
                  id="schema-password"
                  type={showPassword ? 'text' : 'password'}
                  value={connectionForm.schemaPassword}
                  onChange={e =>
                    updateConnection('schemaPassword', e.target.value)
                  }
                  className="pr-10"
                  required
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
              disabled={!connectionValid || testing || submitting}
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
        </section>

        {submitting && (
          <div
            role="status"
            className="rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-200"
          >
            {t('tenantManagement.messages.provisioning')}
          </div>
        )}

        <div className="flex justify-end gap-4 pt-4">
          <Button
            type="button"
            variant="outline"
            disabled={submitting}
            onClick={() => navigate('/system/tenant-management')}
          >
            {t('common:actions.cancel')}
          </Button>
          <Button
            type="submit"
            disabled={!tenantValid || !connectionValid || submitting}
            className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
          >
            {submitting
              ? t('common:actions.saving')
              : t('tenantManagement.actions.create')}
          </Button>
        </div>
      </form>
    </div>
  )
}

export default CreateTenant
