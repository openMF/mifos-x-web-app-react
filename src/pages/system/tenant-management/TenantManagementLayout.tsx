/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { Navigate, Outlet, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LogOut, ShieldCheck } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { envConfig } from '@/lib/env-config'
import TenantMasterLogin from './TenantMasterLogin'
import { TenantMasterSessionProvider } from './TenantMasterSessionContext'
import { useTenantMasterSession } from './useTenantMasterSession'

const TenantManagementGate = () => {
  const { t } = useTranslation('organization')
  const navigate = useNavigate()
  const { isSignedIn, username, signOut } = useTenantMasterSession()

  if (!isSignedIn) {
    return <TenantMasterLogin />
  }

  const handleSignOut = () => {
    signOut()
    navigate('/system/tenant-management')
  }

  return (
    <div>
      <div className="max-w-7xl mx-auto px-6 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-4 py-3 shadow-sm">
          <div className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-200">
            <ShieldCheck
              className="w-4 h-4 text-[#1074b9]"
              aria-hidden="true"
            />
            <span>
              {t('tenantManagement.session.signedInAs')}:{' '}
              <strong>{username}</strong>
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSignOut}
          >
            <LogOut className="w-4 h-4 mr-2" />
            {t('tenantManagement.session.signOut')}
          </Button>
        </div>
      </div>

      <Outlet />
    </div>
  )
}

const TenantManagementLayout = () => {
  if (!envConfig.enableTenantManagement) {
    return <Navigate to="/system" replace />
  }
  return (
    <TenantMasterSessionProvider>
      <TenantManagementGate />
    </TenantMasterSessionProvider>
  )
}

export default TenantManagementLayout
