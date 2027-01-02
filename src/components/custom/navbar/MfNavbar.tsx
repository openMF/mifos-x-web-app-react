/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { SidebarTrigger } from '@/components/ui/sidebar'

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
  Info,
  Search,
  Bell,
  Moon,
  User,
  Sun,
  Menu,
  X,
} from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  type FormEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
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
import { usePermissions } from '@/hooks/use-permissions'
import { CONFIG_WIZARD_PERMISSION } from '@/lib/route-permissions'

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
  const { t, i18n } = useTranslation([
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

  const { can } = usePermissions()
  const activePath = findActivePath(
    pathname,
    [
      ...institutionOptions,
      ...reportOptions,
      ...adminOptions,
      { path: 'configuration-wizard' },
    ].map(option => option.path)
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
  const isConfigWizardActive = isPathActive(pathname, 'configuration-wizard')
  const isConfigWizardOverview =
    pathname.toLowerCase() === '/configuration-wizard'
  const showConfigWizard = can(CONFIG_WIZARD_PERMISSION)

  const barRef = useRef<HTMLDivElement>(null)
  const sidebarWrapRef = useRef<HTMLSpanElement>(null)
  const desktopNavRef = useRef<HTMLDivElement>(null)
  const rightIconsRef = useRef<HTMLDivElement>(null)
  const requiredBarWidthRef = useRef<number | null>(null)
  const [isCompactByWidth, setIsCompactByWidth] = useState(false)

  const evaluateNavbarFit = useCallback(() => {
    const bar = barRef.current
    const rightIcons = rightIconsRef.current
    if (!bar || !rightIcons) return
    const barWidth = bar.clientWidth
    if (barWidth === 0) return

    const desktopNav = desktopNavRef.current
    if (desktopNav && desktopNav.offsetWidth > 0) {
      const navRect = desktopNav.getBoundingClientRect()
      const rightRect = rightIcons.getBoundingClientRect()
      const linkOverflow = Math.max(
        0,
        desktopNav.scrollWidth - desktopNav.clientWidth
      )
      const visualOverlap = Math.max(0, navRect.right + 12 - rightRect.left)
      const horizontalOverflow = Math.max(0, bar.scrollWidth - barWidth)
      const overflowPx = Math.max(
        linkOverflow,
        visualOverlap,
        horizontalOverflow
      )
      if (overflowPx > 0) {
        requiredBarWidthRef.current = barWidth + Math.ceil(overflowPx) + 16
        setIsCompactByWidth(true)
      } else {
        requiredBarWidthRef.current =
          barWidth -
          Math.max(0, Math.floor(rightRect.left - navRect.right - 12))
        setIsCompactByWidth(false)
      }
    } else if (requiredBarWidthRef.current !== null) {
      if (barWidth >= requiredBarWidthRef.current) {
        setIsCompactByWidth(false)
      }
    }
  }, [])

  // Re-measure single-row fit whenever locale or permission visibility changes.
  useLayoutEffect(() => {
    requiredBarWidthRef.current = null
    setIsCompactByWidth(false)
  }, [i18n.language, showConfigWizard])

  useLayoutEffect(() => {
    evaluateNavbarFit()
  }, [evaluateNavbarFit, i18n.language, showConfigWizard, isCompactByWidth])

  useEffect(() => {
    const bar = barRef.current
    if (!bar || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      evaluateNavbarFit()
    })
    observer.observe(bar)
    window.addEventListener('resize', evaluateNavbarFit)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', evaluateNavbarFit)
    }
  }, [evaluateNavbarFit])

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
    <div
      ref={barRef}
      data-testid="mf-navbar"
      className="relative flex justify-between items-center gap-2 h-auto bg-[#1074b9] px-2 sm:px-4 py-2 shadow-3xl text-base text-white"
    >
      {/* Left Menu & Sections */}
      <div className="flex shrink-0 xl:flex-1 xl:min-w-0 items-center gap-2">
        <span ref={sidebarWrapRef} className="inline-flex shrink-0">
          <NavTooltip label={t('common:accessibility.toggleSidebar')}>
            <SidebarTrigger
              aria-label={t('common:accessibility.toggleSidebar')}
            />
          </NavTooltip>
        </span>

        {/* Compact Menu when width cannot fit all items on a single row */}
        <div
          className={isCompactByWidth ? 'block shrink-0' : 'xl:hidden shrink-0'}
        >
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
            triggerSize="icon"
            triggerClassName="p-0 size-8 min-[375px]:size-9"
            options={[
              {
                label: t('common:nav.institution'),
                children: institutionOptions,
              },
              { label: t('accounting:title'), path: 'accounting' },
              { label: t('common:nav.reports'), children: reportOptions },
              { label: t('common:nav.admin'), children: adminOptions },
              {
                label: t('common:nav.configurationWizard'),
                path: 'configuration-wizard',
                permission: CONFIG_WIZARD_PERMISSION,
              },
            ]}
            onSelect={handleNavigate}
            activePath={activePath}
          />
        </div>

        {/* Full Single-Row Menu for larger screens */}
        <div
          ref={desktopNavRef}
          className={
            isCompactByWidth
              ? 'hidden'
              : 'hidden xl:flex xl:items-center xl:gap-2 whitespace-nowrap'
          }
        >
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
          {showConfigWizard && (
            <Button
              asChild
              variant="ghost"
              className={cn(
                'flex items-center gap-2 px-4 py-2 text-base font-medium text-white bg-[#1074b9] hover:bg-[#0e6aa5] hover:text-white rounded-md transition duration-150',
                isConfigWizardActive && navActiveClassName
              )}
            >
              <Link
                to="/configuration-wizard"
                aria-current={isConfigWizardOverview ? 'page' : undefined}
              >
                <Info aria-hidden="true" />
                {t('common:nav.configurationWizard')}
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Right Icons */}
      <div
        ref={rightIconsRef}
        className="flex items-center gap-0 min-[360px]:gap-2 2xl:gap-4 shrink-0"
      >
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
              size="icon"
              variant="ghost"
              className="size-8 min-[375px]:size-9 hover:text-gray-200 transition-colors hover:bg-transparent dark:hover:bg-transparent cursor-pointer"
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
        <LanguageSwitcher className="w-24 min-[400px]:w-28 sm:w-[130px] px-2 py-2 gap-2 bg-[#1074b9] border-white text-white hover:bg-[#0e6aa5]" />
        <NavTooltip label={t('common:accessibility.notifications')}>
          <Button
            size="icon"
            variant="ghost"
            className="size-8 min-[375px]:size-9 hover:text-gray-200 transition-colors hover:bg-transparent dark:hover:bg-transparent cursor-pointer"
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
            size="icon"
            variant="ghost"
            className="size-8 min-[375px]:size-9 hover:text-gray-200 transition-colors hover:bg-transparent dark:hover:bg-transparent cursor-pointer"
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
          triggerSize="icon"
          triggerClassName="p-0 size-8 min-[375px]:size-9"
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
