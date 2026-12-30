/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import MfNavbar from '@/components/custom/navbar/MfNavbar'
import { AppSidebar } from '@/components/custom/sidebar/AppSidebar'
import { SidebarProvider } from '@/components/ui/sidebar'
import { Outlet, useNavigate } from 'react-router-dom'
import { type CSSProperties } from 'react'
import { useSidebar } from '@/components/ui/sidebar'
import { useGlobalShortcuts } from '@/hooks/use-global-shortcuts'
import { useTheme } from '@/hooks/use-theme'
import { useLogout } from '@/hooks/use-logout'
import SessionTimeout from '@/components/custom/session/SessionTimeout'
import { CopilotLauncher } from '@/components/copilot/CopilotLauncher'
import { CopilotProvider } from '@/components/copilot/CopilotProvider'
import { PermissionGuard } from '@/components/custom/permissions/PermissionGuard'
import { useCopilotState } from '@/hooks/use-copilot'

const LayoutShortcuts = () => {
  const navigate = useNavigate()
  const logout = useLogout()
  const { toggleSidebar } = useSidebar()

  useGlobalShortcuts({
    navigate,
    toggleSidebar,
    logout,
  })

  return null
}

/**
 * The page for the current route. After the Copilot carries out an approved
 * write, the page is drawn afresh, so it does not show the record as it was
 * before the change.
 */
const RoutedPage = () => {
  const { pageVersion } = useCopilotState()
  return <Outlet key={pageVersion} />
}

const Layout = () => {
  useTheme()
  return (
    // The Copilot conversation lives here, around every signed-in page, so
    // it carries on while the officer moves between them.
    <CopilotProvider>
      <SidebarProvider style={{ '--sidebar-width': '255px' } as CSSProperties}>
        <LayoutShortcuts />
        <SessionTimeout />
        <CopilotLauncher />
        <div className="flex min-h-screen w-full">
          <AppSidebar />
          <div className="flex min-w-0 flex-1 flex-col">
            <MfNavbar />
            <main className="min-w-0 flex-1 p-6 bg-gray-50 dark:bg-zinc-900">
              <PermissionGuard>
                <RoutedPage />
              </PermissionGuard>
            </main>
          </div>
        </div>
      </SidebarProvider>
    </CopilotProvider>
  )
}

export default Layout
