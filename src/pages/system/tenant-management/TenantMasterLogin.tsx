/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, Eye, EyeOff, ShieldCheck } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'

import {
  getTenantErrorStatus,
  tenantManagementErrorMessage,
} from './tenantErrors'
import {
  getTenantManagementBaseUrl,
  isInsecureMasterTarget,
} from './tenantMasterSession'
import { useTenantMasterSession } from './useTenantMasterSession'

const TenantMasterLogin = () => {
  const { t } = useTranslation(['organization', 'common'])
  const { signIn } = useTenantMasterSession()
  // Pin the displayed target so a cross-tab server change requires explicit
  // confirmation before the master credential is sent anywhere.
  const [displayedTarget, setDisplayedTarget] = useState(() =>
    getTenantManagementBaseUrl()
  )
  const insecureHttpWarning = isInsecureMasterTarget(displayedTarget)

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmedUser = username.trim()
    if (!trimmedUser || !password || submitting) return

    setSubmitting(true)
    setErrorMessage(null)
    try {
      await signIn(trimmedUser, password, displayedTarget)
    } catch (error) {
      if (error instanceof Error && error.name === 'MasterTargetChangedError') {
        setDisplayedTarget(getTenantManagementBaseUrl())
        setErrorMessage(t('tenantManagement.errors.targetChanged'))
        return
      }
      const status = getTenantErrorStatus(error)
      if (status === 401) {
        setErrorMessage(t('tenantManagement.errors.signInRejected'))
      } else if (status === 404) {
        setErrorMessage(t('tenantManagement.errors.notAvailable'))
      } else {
        setErrorMessage(
          tenantManagementErrorMessage(error) ||
            t('tenantManagement.errors.unknown')
        )
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        showTitle
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('common:nav.system'), href: '/system' },
          { label: t('tenantManagement.title'), current: true },
        ]}
      />

      <Card className="max-w-lg mx-auto mt-10 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 shadow-sm">
        <CardHeader className="space-y-2">
          <div className="flex items-center gap-2">
            <ShieldCheck
              className="w-5 h-5 text-[#1074b9]"
              aria-hidden="true"
            />
            <CardTitle className="text-xl font-semibold">
              {t('tenantManagement.signIn.heading')}
            </CardTitle>
          </div>
          <CardDescription className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
            {t('tenantManagement.signIn.description')}
          </CardDescription>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 break-all">
            {t('tenantManagement.signIn.targetServer')}:{' '}
            <code className="font-mono text-zinc-700 dark:text-zinc-200">
              {displayedTarget}
            </code>
          </p>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            {insecureHttpWarning && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{t('tenantManagement.signIn.insecureHttpWarning')}</span>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
              >
                {errorMessage}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="master-username">
                {t('tenantManagement.signIn.username')}*
              </Label>
              <Input
                id="master-username"
                autoComplete="username"
                value={username}
                onChange={e => setUsername(e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="master-password">
                {t('tenantManagement.signIn.password')}*
              </Label>
              <div className="relative">
                <Input
                  id="master-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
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

            <div className="flex justify-end pt-2">
              <Button
                type="submit"
                disabled={submitting || !username.trim() || !password}
                className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
              >
                {submitting
                  ? t('tenantManagement.signIn.signingIn')
                  : t('tenantManagement.signIn.submit')}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

export default TenantMasterLogin
