/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useSidebar } from '@/components/ui/sidebar'

import DropDown from '@/components/custom/navbar/Dropdown'
import {
  findActivePath,
  isPathActive,
  navActiveClassName,
} from '@/components/custom/navbar/nav-active'

import {
  Landmark,
  Banknote,
  ChartBar,
  Shield,
  Search,
  Bell,
  Moon,
  User,
  Sun,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { type FormEvent, type ReactNode, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { useLogout } from '@/hooks/use-logout'
import { LogoutConfirmDialog } from '@/components/custom/logout/LogoutConfirmDialog'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '@/components/custom/language-switcher/LanguageSwitcher'
import { useTheme } from '@/hooks/use-theme'

// Icon-only controls get a visible hover/focus label next to their aria-label.
// The label already names the control, so the trigger skips Radix's
// aria-describedby to keep screen readers from announcing it twice.
const NavTooltip = ({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) => (
  <Tooltip>
    <TooltipTrigger asChild aria-describedby={undefined}>
      {children}
    </TooltipTrigger>
    <TooltipContent>{label}</TooltipContent>
  </Tooltip>
)

const MfNavbar = () => {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const handleLogout = useLogout()
  const [logoutOpen, setLogoutOpen] = useState(false)
  const { open, squeezed, isMobile, toggleSidebar, toggleSqueezed } =
    useSidebar()
  const isSqueezed = !isMobile && open && squeezed
  const { t } = useTranslation([
    'common',
    'accounting',
    'clients',
    'organization',
    'products',
    'loans',
  ])

  const handleNavigate = (path?: string) => {
    if (!path || path.trim() === '') return
    else if (path === 'signout') {
      setLogoutOpen(true)
    } else if (path.startsWith('http')) {
      window.open(path, '_blank')
    } else {
      navigate(`/${path.trim()}`)
    }
  }

  const { isDark: darkThemeActive, setTheme } = useTheme()

  const toggleTheme = () => {
    setTheme(darkThemeActive ? 'light' : 'dark')
  }

  const institutionOptions = [
    { label: t('clients:title'), path: 'clients', permission: 'READ_CLIENT' },
    { label: t('loans:title'), path: 'loans', permission: 'READ_LOAN' },
    { label: t('clients:groups'), path: 'groups', permission: 'READ_GROUP' },
    { label: t('clients:centers'), path: 'centers', permission: 'READ_CENTER' },
    { label: t('accounting:title'), path: 'accounting' },
  ]
  const reportOptions = [
    { label: t('common:actions.all'), path: 'reports' },
    { label: t('clients:title'), path: 'reports/client' },
    { label: t('loans:title'), path: 'reports/loan' },
    { label: t('loans:savings'), path: 'reports/savings' },
    { label: t('organization:nav.funds'), path: 'reports/fund' },
    { label: t('accounting:title'), path: 'reports/accounting' },
  ]
  const adminOptions = [
    { label: t('common:nav.users'), path: 'appusers', permission: 'READ_USER' },
    { label: t('organization:title'), path: 'organization' },
    { label: t('common:nav.system'), path: 'system' },
    { label: t('products:title'), path: 'products' },
    {
      label: t('common:nav.templates'),
      path: 'templates',
      permission: 'READ_TEMPLATE',
    },
  ]

  const activePath = findActivePath(
    pathname,
    [...institutionOptions, ...reportOptions, ...adminOptions].map(
      option => option.path
    )
  )
  const belongsTo = (options: { path: string }[]) =>
    options.some(option => option.path === activePath)
  // Accounting is also listed under Institution, but the top-level Accounting
  // button owns /accounting so that only one section is highlighted at a time
  const isAccountingActive = isPathActive(pathname, 'accounting')
  const isInstitutionActive =
    !isAccountingActive && belongsTo(institutionOptions)
  const isReportsActive = belongsTo(reportOptions)
  const isAdminActive = belongsTo(adminOptions)

  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const searchButtonRef = useRef<HTMLButtonElement>(null)

  const closeSearch = () => {
    setSearchOpen(false)
    setSearchQuery('')
  }

  const handleSearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const query = searchQuery.trim()
    if (!query) return
    navigate(`/search?query=${encodeURIComponent(query)}`)
    closeSearch()
  }

  return (
    <div className="relative flex justify-between items-center h-auto min-h-[52px] bg-[#1074b9] px-4 py-2 shadow-3xl text-base text-white">
      {/* Left Menu & Sections */}
      <div className="flex items-center gap-2 lg:gap-3 min-w-0">
        {/* 1st toggle: hide/show sidebar */}
        <NavTooltip label={t('common:accessibility.toggleSidebar')}>
          <Button
            data-sidebar="trigger"
            data-slot="sidebar-trigger"
            variant="ghost"
            size="icon"
            className="size-8 hover:bg-[#0e6aa5] hover:text-white dark:hover:bg-[#0e6aa5] cursor-pointer"
            onClick={toggleSidebar}
            aria-label={t('common:accessibility.toggleSidebar')}
            aria-expanded={isMobile ? undefined : open}
          >
            <Menu className="size-6" aria-hidden="true" />
          </Button>
        </NavTooltip>

        {/* 2nd toggle: collapse/expand (squeeze) sidebar on desktop */}
        {open && (
          <NavTooltip
            label={
              isSqueezed
                ? t('common:accessibility.expandSidebar')
                : t('common:accessibility.collapseSidebar')
            }
          >
            <Button
              data-sidebar="collapse-trigger"
              data-slot="sidebar-collapse-trigger"
              variant="ghost"
              size="icon"
              className="hidden md:inline-flex size-8 hover:bg-[#0e6aa5] hover:text-white dark:hover:bg-[#0e6aa5] cursor-pointer"
              onClick={toggleSqueezed}
              aria-label={
                isSqueezed
                  ? t('common:accessibility.expandSidebar')
                  : t('common:accessibility.collapseSidebar')
              }
              aria-expanded={!isSqueezed}
            >
              {isSqueezed ? (
                <ChevronRight className="size-6" aria-hidden="true" />
              ) : (
                <ChevronLeft className="size-6" aria-hidden="true" />
              )}
            </Button>
          </NavTooltip>
        )}

        {/* Compact Menu for small screens */}
        <div className="lg:hidden">
          <DropDown
            name={
              <span className="flex items-center gap-2">
                <Menu className="w-5 h-5" aria-hidden="true" />
                <span className="sr-only">
                  {t('common:accessibility.openNavigationMenu')}
                </span>
              </span>
            }
            tooltip={t('common:accessibility.openNavigationMenu')}
            options={[
              {
                label: t('common:nav.institution'),
                children: institutionOptions,
              },
              { label: t('accounting:title'), path: 'accounting' },
              { label: t('common:nav.reports'), children: reportOptions },
              { label: t('common:nav.admin'), children: adminOptions },
            ]}
            onSelect={handleNavigate}
            activePath={activePath}
          />
        </div>

        {/* Full Menu for larger screens */}
        <div className="hidden lg:flex lg:items-center lg:gap-3">
          <DropDown
            name={
              <span className="flex items-center gap-2">
                <Landmark /> {t('common:nav.institution')}
              </span>
            }
            options={institutionOptions}
            onSelect={handleNavigate}
            active={isInstitutionActive}
            activePath={activePath}
          />
          <Button
            className={cn(
              'flex items-center gap-2 shadow-none bg-transparent hover:bg-[#0e6aa5] hover:text-white dark:text-white',
              isAccountingActive && navActiveClassName
            )}
            onClick={() => navigate('/accounting')}
            aria-current={isAccountingActive ? 'page' : undefined}
          >
            <Banknote /> {t('accounting:title')}
          </Button>
          <DropDown
            name={
              <span className="flex items-center gap-2">
                <ChartBar /> {t('common:nav.reports')}
              </span>
            }
            options={reportOptions}
            onSelect={handleNavigate}
            active={isReportsActive}
            activePath={activePath}
          />
          <DropDown
            name={
              <span className="flex items-center gap-2">
                <Shield /> {t('common:nav.admin')}
              </span>
            }
            options={adminOptions}
            onSelect={handleNavigate}
            active={isAdminActive}
            activePath={activePath}
          />
        </div>
      </div>

      {/* Right Icons */}
      <div className="flex items-center gap-2 lg:gap-4 flex-shrink-0">
        {/* The input opens below the icon so the navbar row never widens.
            On small screens it spans the navbar width instead. */}
        <div className="md:relative">
          <NavTooltip
            label={
              searchOpen
                ? t('common:accessibility.closeSearch')
                : t('common:accessibility.openSearch')
            }
          >
            <Button
              ref={searchButtonRef}
              variant="ghost"
              className="hover:text-gray-200 transition-colors hover:bg-transparent dark:hover:bg-transparent cursor-pointer p-2"
              onClick={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
              aria-label={
                searchOpen
                  ? t('common:accessibility.closeSearch')
                  : t('common:accessibility.openSearch')
              }
              aria-expanded={searchOpen}
            >
              {searchOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Search className="w-5 h-5" aria-hidden="true" />
              )}
            </Button>
          </NavTooltip>
          {searchOpen && (
            <form
              role="search"
              onSubmit={handleSearch}
              className="absolute inset-x-4 top-full mt-2 z-50 md:inset-x-auto md:right-0 rounded-md bg-[#1074b9] p-2 shadow-lg"
            >
              <Input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Escape') {
                    closeSearch()
                    searchButtonRef.current?.focus()
                  }
                }}
                placeholder={t('common:search.placeholder')}
                aria-label={t('common:accessibility.searchQuery')}
                className="h-9 w-full md:w-72 bg-white text-zinc-900 placeholder:text-zinc-500 dark:bg-zinc-800 dark:text-white dark:placeholder:text-zinc-400"
              />
            </form>
          )}
        </div>
        <LanguageSwitcher className="w-[130px] bg-[#1074b9] border-white text-white hover:bg-[#0e6aa5]" />
        <NavTooltip label={t('common:accessibility.notifications')}>
          <Button
            variant="ghost"
            className="hover:text-gray-200 transition-colors hover:bg-transparent dark:hover:bg-transparent cursor-pointer p-2"
            aria-label={t('common:accessibility.notifications')}
          >
            <Bell className="w-5 h-5" />
          </Button>
        </NavTooltip>
        <NavTooltip
          label={
            !darkThemeActive
              ? t('common:accessibility.switchToDarkTheme')
              : t('common:accessibility.switchToLightTheme')
          }
        >
          <Button
            variant="ghost"
            className="hover:text-gray-200 transition-colors hover:bg-transparent dark:hover:bg-transparent cursor-pointer p-2"
            onClick={toggleTheme}
            aria-label={
              !darkThemeActive
                ? t('common:accessibility.switchToDarkTheme')
                : t('common:accessibility.switchToLightTheme')
            }
            aria-pressed={darkThemeActive}
          >
            {!darkThemeActive ? (
              <Moon className="w-5 h-5" />
            ) : (
              <Sun className="w-5 h-5" />
            )}
          </Button>
        </NavTooltip>
        <DropDown
          name={
            <span className="flex items-center gap-2">
              <User aria-hidden="true" />
              <span className="sr-only">
                {t('common:accessibility.userMenu')}
              </span>
            </span>
          }
          options={[
            {
              label: t('common:nav.help'),
              path: 'https://mifosforge.jira.com/wiki/spaces/docs/pages/52035622/User+Manualsers',
            },
            {
              label: t('common:nav.systemInformation'),
              path: 'system/system-information',
            },
            { label: t('common:nav.profile'), path: 'profile' },
            { label: t('common:nav.settings'), path: 'settings' },
            { label: t('common:actions.signOut'), path: 'signout' },
          ]}
          onSelect={handleNavigate}
          tooltip={t('common:accessibility.userMenu')}
        />
      </div>
      <LogoutConfirmDialog
        open={logoutOpen}
        onOpenChange={setLogoutOpen}
        onConfirm={() => void handleLogout()}
      />
    </div>
  )
}

export default MfNavbar
