/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Eye, Link2, Pencil, Plus, Search, X } from 'lucide-react'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { HasPermission } from '@/components/custom/permissions/PermissionGuard'
import RouteSuccessMessage from '@/components/custom/route-success-message/RouteSuccessMessage'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  MappingFinancialActivitiesToAccountsApi,
  type FinancialActivityData,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { cn } from '@/lib/utils'

import {
  countActivities,
  filterSections,
  linkPath,
  toSections,
  toTitle,
  type MapSection,
  type MappingFilter,
} from './financial-activity-map'

// API client
const financialActivityApi = new MappingFinancialActivitiesToAccountsApi(
  getConfiguration()
)

const BASE_PATH = '/accounting/financial-activity-mappings'
const FILTERS: MappingFilter[] = ['all', 'mapped', 'unmapped']

const primaryButton = 'bg-[#1074b9] hover:bg-[#1074c9] text-white'
const card =
  'rounded-lg border border-zinc-200 bg-white shadow-sm dark:border-zinc-700 dark:bg-zinc-800'
const node =
  'flex h-16 w-full min-w-0 flex-col justify-center rounded-md border px-2 text-left text-sm sm:px-4 sm:text-base'

/** Colour of each account type, on its heading and its accounts */
const typeStyles: Record<string, { dot: string; account: string }> = {
  ASSET: { dot: 'bg-sky-500', account: 'border-l-4 border-l-sky-500' },
  LIABILITY: { dot: 'bg-amber-500', account: 'border-l-4 border-l-amber-500' },
  EQUITY: { dot: 'bg-violet-500', account: 'border-l-4 border-l-violet-500' },
}
const otherType = {
  dot: 'bg-zinc-500',
  account: 'border-l-4 border-l-zinc-500',
}

/**
 * Accounting > Financial Activity Mappings: every financial activity, with a
 * line to the GL account it is mapped to. The ones with no account yet are
 * listed too, so they can be configured from here.
 */
const FinancialActivityMappings = () => {
  const { t, i18n } = useTranslation(['accounting', 'common'])

  const [sections, setSections] = useState<MapSection[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [searchTerm, setSearchTerm] = useState('')
  const [filter, setFilter] = useState<MappingFilter>('all')
  const [selectedId, setSelectedId] = useState<number>()

  const mapRef = useRef<HTMLDivElement>(null)
  const detailsRef = useRef<HTMLElement>(null)

  useEffect(() => {
    let current = true
    Promise.all([
      financialActivityApi.retrieveAll(),
      financialActivityApi.retrieveTemplate(),
    ])
      .then(([mappings, template]) => {
        if (!current) return
        setSections(toSections(mappings.data ?? [], template.data ?? {}))
      })
      .catch(err => {
        if (!current) return
        console.error('Failed to fetch financial activity mappings', err)
        setFailed(true)
      })
    return () => {
      current = false
    }
  }, [attempt])

  // Below the map on small screens, out of sight of the activity that opened it
  useEffect(() => {
    if (selectedId !== undefined) {
      detailsRef.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [selectedId])

  // Fineract can add activities and types this app has no translation for
  const nameOf = useCallback(
    ({ name = '' }: FinancialActivityData) => {
      const key = `accounting:financialActivityMap.activities.${name}`
      return i18n.exists(key) ? String(t(key as never)) : toTitle(name)
    },
    [i18n, t]
  )
  const typeName = (type: string) => {
    const key = `accounting:financialActivityMap.types.${type}`
    return i18n.exists(key)
      ? String(t(key as never))
      : toTitle(type.toLowerCase())
  }

  const counts = useMemo(() => countActivities(sections ?? []), [sections])
  const visible = useMemo(
    () => filterSections(sections ?? [], filter, searchTerm, nameOf),
    [sections, filter, searchTerm, nameOf]
  )

  // Nothing is selected while the filter or the search hides it
  const selected = visible
    .flatMap(section => section.groups)
    .flatMap(({ account, activities }) =>
      activities.map(item => ({ ...item, account }))
    )
    .find(({ activity, account }) => account && activity.id === selectedId)

  const closeDetails = () => {
    // The Close button is about to go, so return the focus to the activity
    mapRef.current
      ?.querySelector<HTMLElement>('[aria-expanded="true"]')
      ?.focus()
    setSelectedId(undefined)
  }

  const retry = () => {
    setFailed(false)
    setAttempt(attempt + 1)
  }

  const clearFilters = () => {
    setSearchTerm('')
    setFilter('all')
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      {/* Breadcrumbs */}
      <AppBreadCrumbs
        showTitle
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('title'), href: '/accounting' },
          {
            label: t('common:activities.financialActivityMappings'),
            current: true,
          },
        ]}
      />

      <RouteSuccessMessage className="mt-6" />

      {/* Summary */}
      <section
        className={cn(card, 'mb-6 flex flex-wrap items-center gap-4 p-6')}
      >
        <span
          aria-hidden="true"
          className="flex size-12 items-center justify-center rounded-full bg-[#1074b9]/10 text-[#1074b9] dark:text-sky-300"
        >
          <Link2 />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold">
            {sections
              ? t('financialActivityMap.summary', {
                  mapped: counts.mapped,
                  total: counts.all,
                })
              : '—'}
          </p>
          <p className="text-muted-foreground text-sm">
            {t('financialActivityMap.description')}
          </p>
        </div>
        <HasPermission permission="CREATE_FINANCIALACTIVITYACCOUNT">
          <Button asChild className={primaryButton}>
            <Link to={`${BASE_PATH}/create`}>
              <Plus /> {t('financialActivityMap.define')}
            </Link>
          </Button>
        </HasPermission>
      </section>

      {failed && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {t('financialActivityMap.loadFailed')}
          <Button variant="outline" size="sm" onClick={retry}>
            {t('financialActivityMap.retry')}
          </Button>
        </div>
      )}
      {!failed && !sections && (
        <p role="status">{t('common:actions.loading')}</p>
      )}

      {sections && (
        <div className="flex flex-col items-start gap-6 lg:flex-row">
          <div ref={mapRef} className={cn(card, 'w-full min-w-0 flex-1')}>
            {/* Search and filter */}
            <div className="flex flex-wrap items-center gap-4 border-b border-zinc-200 p-4 dark:border-zinc-700">
              <div className="relative w-full sm:w-72">
                <Search
                  aria-hidden="true"
                  className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2"
                />
                <Input
                  type="search"
                  className="pl-10"
                  aria-label={t('financialActivityMap.search')}
                  placeholder={t('financialActivityMap.search')}
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                />
              </div>
              <ToggleGroup
                type="single"
                variant="outline"
                className="max-w-full overflow-x-auto"
                aria-label={t('financialActivityMap.status')}
                value={filter}
                // Radix sends '' when the pressed one is clicked again
                onValueChange={value =>
                  setFilter((value || 'all') as MappingFilter)
                }
              >
                {FILTERS.map(value => (
                  <ToggleGroupItem
                    key={value}
                    value={value}
                    className="flex-none px-2 text-xs sm:px-3 sm:text-sm data-[state=on]:bg-[#1074b9] data-[state=on]:text-white"
                  >
                    {t(`financialActivityMap.filters.${value}`)}
                    <span className="tabular-nums opacity-75">
                      {counts[value]}
                    </span>
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>

            {/* Map */}
            <div className="space-y-6 p-2 sm:p-6">
              {visible.map(({ type, groups }) => {
                const style = typeStyles[type] ?? otherType
                return (
                  <section key={type} aria-label={typeName(type)}>
                    <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                      <span
                        aria-hidden="true"
                        className={cn('size-2 rounded-full', style.dot)}
                      />
                      {typeName(type)}
                    </h2>
                    {groups.map(({ key, account, activities }) => (
                      <div key={key} className="flex items-center">
                        <ul className="min-w-0 flex-1">
                          {activities.map(({ activity }) => {
                            const isSelected =
                              account !== undefined &&
                              activity.id === selectedId
                            const label = (
                              <>
                                <span className="line-clamp-2 leading-5 font-medium break-words">
                                  {nameOf(activity)}
                                </span>
                                <span className="text-muted-foreground text-xs">
                                  {activity.id}
                                </span>
                              </>
                            )
                            return (
                              <li
                                key={activity.id}
                                className="flex h-20 items-center"
                              >
                                {account ? (
                                  <button
                                    type="button"
                                    aria-expanded={isSelected}
                                    aria-label={`${nameOf(activity)}: (${account.glCode}) ${account.name}`}
                                    title={nameOf(activity)}
                                    className={cn(
                                      node,
                                      'hover:bg-muted cursor-pointer transition-colors focus-visible:ring-2 focus-visible:ring-[#1074b9] focus-visible:outline-none',
                                      isSelected &&
                                        'border-[#1074b9] bg-[#1074b9]/10 dark:border-sky-400'
                                    )}
                                    onClick={() =>
                                      setSelectedId(
                                        isSelected ? undefined : activity.id
                                      )
                                    }
                                  >
                                    {label}
                                  </button>
                                ) : (
                                  <div
                                    className={cn(node, 'border-dashed')}
                                    title={nameOf(activity)}
                                  >
                                    {label}
                                  </div>
                                )}
                              </li>
                            )
                          })}
                        </ul>

                        <svg
                          aria-hidden="true"
                          viewBox={`0 0 100 ${activities.length}`}
                          preserveAspectRatio="none"
                          style={{ height: `${activities.length * 5}rem` }}
                          className="w-6 shrink-0 fill-none sm:w-24"
                        >
                          {activities.map(({ activity }, index) => (
                            <path
                              key={activity.id}
                              d={linkPath(index, activities.length)}
                              vectorEffect="non-scaling-stroke"
                              strokeWidth={2}
                              strokeDasharray={account ? undefined : '4 4'}
                              className={
                                account && activity.id === selectedId
                                  ? 'stroke-[#1074b9] dark:stroke-sky-400'
                                  : 'stroke-zinc-300 dark:stroke-zinc-600'
                              }
                            />
                          ))}
                        </svg>

                        <div className="min-w-0 flex-1">
                          {account ? (
                            <div
                              className={cn(node, style.account)}
                              title={account.name}
                            >
                              <span className="line-clamp-2 leading-5 font-medium break-words">
                                {account.name}
                              </span>
                              <span className="text-muted-foreground text-xs">
                                {account.glCode}
                              </span>
                            </div>
                          ) : (
                            <div
                              className={cn(
                                node,
                                'flex-row items-center justify-between gap-2 border-dashed'
                              )}
                            >
                              <span className="text-muted-foreground leading-5">
                                {t('financialActivityMap.filters.unmapped')}
                              </span>
                              <HasPermission permission="CREATE_FINANCIALACTIVITYACCOUNT">
                                <Button asChild variant="outline" size="sm">
                                  <Link
                                    to={`${BASE_PATH}/create?financialActivityId=${activities[0].activity.id}`}
                                    aria-label={t(
                                      'financialActivityMap.defineFor',
                                      { name: nameOf(activities[0].activity) }
                                    )}
                                  >
                                    <Plus />
                                    <span className="hidden sm:inline">
                                      {t('financialActivityMap.configure')}
                                    </span>
                                  </Link>
                                </Button>
                              </HasPermission>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </section>
                )
              })}

              {visible.length === 0 && (
                <div role="status" className="py-8 text-center">
                  <p className="text-muted-foreground">
                    {counts.all
                      ? t('financialActivityMap.noMatch')
                      : t('financialActivityMap.empty')}
                  </p>
                  {counts.all > 0 && (
                    <Button
                      variant="outline"
                      className="mt-4"
                      onClick={clearFilters}
                    >
                      {t('financialActivityMap.clearFilters')}
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* The selected activity and its account */}
          {selected?.account && (
            <aside
              ref={detailsRef}
              aria-label={nameOf(selected.activity)}
              className={cn(
                card,
                'w-full shrink-0 p-6 lg:sticky lg:top-6 lg:w-80'
              )}
            >
              <div className="mb-4 flex items-start justify-between gap-2">
                <h2 className="text-lg font-semibold">
                  {nameOf(selected.activity)}
                </h2>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t('common:actions.close')}
                  onClick={closeDetails}
                >
                  <X />
                </Button>
              </div>
              <dl className="space-y-4">
                {[
                  ['accountName', selected.account.name] as const,
                  ['accountCode', selected.account.glCode] as const,
                  [
                    'accountType',
                    typeName(selected.activity.mappedGLAccountType ?? ''),
                  ] as const,
                  [
                    'manualEntries',
                    selected.account.manualEntriesAllowed === undefined
                      ? undefined
                      : selected.account.manualEntriesAllowed
                        ? t('common:actions.yes')
                        : t('common:actions.no'),
                  ] as const,
                  ['accountDescription', selected.account.description] as const,
                ]
                  .filter(([, value]) => value)
                  .map(([key, value]) => (
                    <div key={key}>
                      <dt className="text-muted-foreground text-sm">
                        {t(`financialActivityMap.${key}`)}
                      </dt>
                      <dd className="font-medium break-words">{value}</dd>
                    </div>
                  ))}
              </dl>
              <div className="mt-6 flex gap-2">
                <Button asChild variant="outline">
                  <Link to={`${BASE_PATH}/${selected.mappingId}`}>
                    <Eye /> {t('financialActivityMap.view')}
                  </Link>
                </Button>
                <HasPermission permission="UPDATE_FINANCIALACTIVITYACCOUNT">
                  <Button asChild className={primaryButton}>
                    <Link to={`${BASE_PATH}/${selected.mappingId}/edit`}>
                      <Pencil /> {t('common:actions.edit')}
                    </Link>
                  </Button>
                </HasPermission>
              </div>
            </aside>
          )}
        </div>
      )}
    </div>
  )
}

export default FinancialActivityMappings
