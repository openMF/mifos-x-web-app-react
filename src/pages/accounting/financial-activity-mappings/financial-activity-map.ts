/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type {
  FinancialActivityAccountData,
  FinancialActivityData,
  GetFinancialActivityAccountsResponse,
  GLAccountData,
} from '@/fineract-api'

/** An activity on the map. It has no mapping id while it is not configured. */
export type MapActivity = {
  activity: FinancialActivityData
  mappingId?: number
}

/** The activities that share a GL account, or one that has no account yet. */
export type MapGroup = {
  key: string
  account?: GLAccountData
  activities: MapActivity[]
}

/** The groups that need the same type of GL account. */
export type MapSection = {
  type: string
  groups: MapGroup[]
}

export type MappingFilter = 'all' | 'mapped' | 'unmapped'

/** Balance sheet order. Any other type comes after these. */
const TYPE_ORDER = ['ASSET', 'LIABILITY', 'EQUITY']

const typeRank = (type: string) => {
  const index = TYPE_ORDER.indexOf(type)
  return index < 0 ? TYPE_ORDER.length : index
}

/** "cashAtTeller" to "Cash At Teller", for activities with no translation. */
export const toTitle = (name = '') =>
  name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, letter => letter.toUpperCase())

/**
 * Lists every financial activity by account type, with the ones that share a
 * GL account together. The mappings only name their account; the template has
 * its description and whether it takes manual entries.
 */
export const toSections = (
  mappings: GetFinancialActivityAccountsResponse[],
  template: FinancialActivityAccountData
): MapSection[] => {
  const accounts = new Map(
    Object.values(template.glAccountOptions ?? {})
      .flat()
      .map(account => [account.id, account])
  )
  const mappingOf = new Map(
    mappings.map(mapping => [mapping.financialActivityData?.id, mapping])
  )
  const activities = new Map<number | undefined, FinancialActivityData>()
  for (const activity of [
    ...mappings.map(mapping => mapping.financialActivityData),
    ...(template.financialActivityOptions ?? []),
  ]) {
    if (activity) activities.set(activity.id, activity)
  }

  const sections = new Map<string, Map<string, MapGroup>>()
  const sorted = [...activities.values()].sort(
    (a, b) =>
      typeRank(a.mappedGLAccountType ?? '') -
        typeRank(b.mappedGLAccountType ?? '') || (a.id ?? 0) - (b.id ?? 0)
  )
  for (const activity of sorted) {
    const mapping = mappingOf.get(activity.id)
    const account = mapping?.glAccountData && {
      ...accounts.get(mapping.glAccountData.id),
      ...mapping.glAccountData,
    }
    const type = activity.mappedGLAccountType ?? ''
    const key = account ? `account-${account.id}` : `activity-${activity.id}`

    const groups = sections.get(type) ?? new Map<string, MapGroup>()
    const group = groups.get(key) ?? { key, account, activities: [] }
    group.activities.push({ activity, mappingId: mapping?.id })
    groups.set(key, group)
    sections.set(type, groups)
  }

  return [...sections].map(([type, groups]) => ({
    type,
    groups: [...groups.values()],
  }))
}

/**
 * Keeps the activities that match the filter and the search, without the
 * groups and sections this leaves empty. The search looks at the name shown
 * for the activity, its id, and the name and code of its account.
 */
export const filterSections = (
  sections: MapSection[],
  filter: MappingFilter,
  search: string,
  nameOf: (activity: FinancialActivityData) => string
): MapSection[] => {
  const term = search.trim().toLowerCase()
  const matches = (...values: (string | number | undefined)[]) =>
    values.some(value =>
      String(value ?? '')
        .toLowerCase()
        .includes(term)
    )

  return sections
    .map(section => ({
      ...section,
      groups: section.groups
        .filter(
          group =>
            filter === 'all' || Boolean(group.account) === (filter === 'mapped')
        )
        .map(group => ({
          ...group,
          activities: group.activities.filter(({ activity }) =>
            matches(
              nameOf(activity),
              activity.id,
              group.account?.name,
              group.account?.glCode
            )
          ),
        }))
        .filter(group => group.activities.length > 0),
    }))
    .filter(section => section.groups.length > 0)
}

export const countActivities = (
  sections: MapSection[]
): Record<MappingFilter, number> => {
  const groups = sections.flatMap(section => section.groups)
  const count = (list: MapGroup[]) =>
    list.reduce((total, group) => total + group.activities.length, 0)
  const all = count(groups)
  const mapped = count(groups.filter(group => group.account))
  return { all, mapped, unmapped: all - mapped }
}

/**
 * SVG path from an activity to the middle of its group, where the account is.
 * Drawn in a box 100 wide and one unit tall per activity.
 */
export const linkPath = (index: number, count: number) => {
  const from = index + 0.5
  const to = count / 2
  return `M 0 ${from} C 50 ${from} 50 ${to} 100 ${to}`
}
