/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Search } from 'lucide-react'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import {
  cardTextKey,
  PRODUCT_CARDS,
  TEMPLATE_CATEGORIES,
  type ProductCard,
} from './config/productCards'
import {
  countByCategory,
  filterCards,
  filterFromSearchParams,
  filterToSearchParams,
  parseCategory,
  type CardFilter,
  type CategoryFilter,
} from './config/filterCards'

const CREATE_PATH = '/products/loan-products/create'
const CATEGORY_FILTERS: readonly CategoryFilter[] = [
  'all',
  ...TEMPLATE_CATEGORIES,
]

/**
 * Template picker for loan product creation ("Create Loan Product
 * (Convenient)"). The search and the category are copied into the URL, so
 * coming back from a template restores the list as it was left.
 */
const LoanProductTemplateLanding = () => {
  const { t } = useTranslation('products')
  const { t: tc } = useTranslation('common')
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  // The filter lives in state and the URL only remembers it. React Router
  // applies search-param changes in a transition, so an input fed from the
  // URL lags behind typing and drops keystrokes.
  const [filter, setFilter] = useState<CardFilter>(() =>
    filterFromSearchParams(searchParams)
  )
  const { query, category } = filter

  const cards = useMemo(
    () => filterCards(PRODUCT_CARDS, filter, key => t(key)),
    [filter, t]
  )
  const counts = useMemo(
    () => countByCategory(PRODUCT_CARDS, query, key => t(key)),
    [query, t]
  )

  const updateFilter = (change: Partial<CardFilter>) => {
    const next = { ...filter, ...change }
    setFilter(next)
    // `replace` keeps one history entry per visit, not one per keystroke
    setSearchParams(filterToSearchParams(next), { replace: true })
  }

  const categoryLabel = (filter: CategoryFilter) =>
    filter === 'all'
      ? tc('actions.all')
      : t(`loanProductTemplates.categories.${filter}`)

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px] text-zinc-800 dark:text-zinc-200">
      <AppBreadCrumbs
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/products' },
          { label: t('loanProducts'), href: '/products/loan-products' },
          { label: tc('actions.create'), current: true },
        ]}
      />

      <header className="mb-8 space-y-2">
        <p className="text-sm font-semibold uppercase tracking-wide text-[#2081C3]">
          {t('title')}
        </p>
        <h1 className="text-2xl font-semibold">
          {t('loanProductTemplates.landing.title')}
        </h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          {t('loanProductTemplates.landing.subtitle')}
        </p>
        <Link
          to={`${CREATE_PATH}/classic`}
          className="inline-block text-sm font-medium text-[#2081C3] underline-offset-4 hover:underline"
        >
          {t('loanProductTemplates.classicLink')}
        </Link>
      </header>

      <div className="mb-6 flex flex-col gap-4">
        <div className="relative w-full max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={e => updateFilter({ query: e.target.value })}
            placeholder={t('loanProductTemplates.landing.searchPlaceholder')}
            aria-label={t('loanProductTemplates.landing.searchPlaceholder')}
            className="h-10 pl-9"
          />
        </div>

        <ToggleGroup
          type="single"
          variant="outline"
          value={category}
          // Radix reports '' when the pressed chip is clicked again; keep it
          onValueChange={value =>
            value && updateFilter({ category: parseCategory(value) })
          }
          aria-label={t('loanProductTemplates.landing.categoryLabel')}
          className="flex w-full flex-wrap gap-2 data-[variant=outline]:shadow-none"
        >
          {CATEGORY_FILTERS.map(filter => (
            <ToggleGroupItem
              key={filter}
              value={filter}
              className="flex-none rounded-full border px-3 first:rounded-full last:rounded-full data-[variant=outline]:border-l data-[state=on]:border-[#2081C3] data-[state=on]:bg-[#2081C3]/10 data-[state=on]:text-[#2081C3]"
            >
              {categoryLabel(filter)}
              <span className="ml-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                {counts[filter]}
              </span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <p className="sr-only" aria-live="polite">
        {t('loanProductTemplates.landing.resultCount', { count: cards.length })}
      </p>

      {cards.length ? (
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {cards.map(card => (
            <li key={card.id} className="flex">
              <TemplateCard
                card={card}
                onCreate={route => navigate(`${CREATE_PATH}/${route}`)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <div className="rounded-xl border border-dashed px-6 py-12 text-center">
          <p className="mb-4 text-zinc-600 dark:text-zinc-400">
            {t('loanProductTemplates.landing.empty', { query })}
          </p>
          <Button
            variant="outline"
            onClick={() => updateFilter({ query: '', category: 'all' })}
          >
            {t('loanProductTemplates.landing.clearFilters')}
          </Button>
        </div>
      )}
    </div>
  )
}

interface TemplateCardProps {
  card: ProductCard
  onCreate: (route: string) => void
}

const TemplateCard = ({ card, onCreate }: TemplateCardProps) => {
  const { t } = useTranslation('products')
  const { t: tc } = useTranslation('common')
  const Icon = card.icon
  const active = card.status === 'active' && !!card.route
  const name = t(cardTextKey(card.id, 'name'))

  return (
    <Card
      aria-disabled={active ? undefined : true}
      className={cn(
        'w-full gap-4 px-5 py-5 transition-shadow',
        active ? 'hover:shadow-md' : 'opacity-60'
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#2081C3]/10 text-[#2081C3]">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
        <span
          className={cn(
            'rounded-full px-2.5 py-0.5 text-xs font-medium',
            active
              ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300'
              : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
          )}
        >
          {active
            ? tc('status.active')
            : t('loanProductTemplates.status.upcoming')}
        </span>
      </div>

      <div className="flex-1 space-y-1.5">
        <h2 className="text-base font-semibold">{name}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {t(cardTextKey(card.id, 'description'))}
        </p>
      </div>

      {active && (
        <Button
          variant="outline"
          className="self-start border-[#2081C3] text-[#2081C3] hover:text-[#2081C3]"
          // Every active card has a "Create" button; the name tells them apart
          aria-label={`${tc('actions.create')}: ${name}`}
          onClick={() => onCreate(card.route!)}
        >
          {tc('actions.create')}
        </Button>
      )}
    </Card>
  )
}

export default LoanProductTemplateLanding
