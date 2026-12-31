/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'

import type {
  FinancialActivityAccountData,
  GetFinancialActivityAccountsResponse,
} from '@/fineract-api'
import enUS from '@/locales/en-US/accounting.json'
import esES from '@/locales/es-ES/accounting.json'
import frFR from '@/locales/fr-FR/accounting.json'
import itIT from '@/locales/it-IT/accounting.json'

import {
  countActivities,
  filterSections,
  linkPath,
  toSections,
  toTitle,
} from '../financial-activity-map'

const template: FinancialActivityAccountData = {
  financialActivityOptions: [
    { id: 300, name: 'openingBalances', mappedGLAccountType: 'EQUITY' },
    { id: 200, name: 'liabilityTransfer', mappedGLAccountType: 'LIABILITY' },
    { id: 103, name: 'fundSource', mappedGLAccountType: 'ASSET' },
    { id: 102, name: 'cashAtTeller', mappedGLAccountType: 'ASSET' },
    { id: 100, name: 'assetTransfer', mappedGLAccountType: 'ASSET' },
  ],
  glAccountOptions: {
    assetAccountOptions: [
      { id: 1, name: 'Cash', glCode: '10', manualEntriesAllowed: true },
    ],
  },
}

const cash = { id: 1, name: 'Cash', glCode: '10' }
const mappings: GetFinancialActivityAccountsResponse[] = [
  {
    id: 7,
    financialActivityData: template.financialActivityOptions![2],
    glAccountData: cash,
  },
  {
    id: 8,
    financialActivityData: template.financialActivityOptions![4],
    glAccountData: cash,
  },
]

const sections = toSections(mappings, template)
const nameOf = ({ name }: { name?: string }) => toTitle(name)
const idsOf = (list: typeof sections) =>
  list.flatMap(s =>
    s.groups.flatMap(g => g.activities.map(({ activity }) => activity.id))
  )

describe('toSections', () => {
  it('lists every activity in balance sheet order', () => {
    expect(sections.map(s => s.type)).toEqual(['ASSET', 'LIABILITY', 'EQUITY'])
    expect(idsOf(sections)).toEqual([100, 103, 102, 200, 300])
  })

  it('groups the activities that share an account', () => {
    const [shared, unmapped] = sections[0].groups
    expect(shared.activities.map(a => a.mappingId)).toEqual([8, 7])
    expect(shared.account).toMatchObject({
      glCode: '10',
      manualEntriesAllowed: true,
    })
    expect(unmapped.account).toBeUndefined()
    expect(unmapped.activities[0].mappingId).toBeUndefined()
  })

  it('keeps a mapped activity that the template leaves out', () => {
    expect(idsOf(toSections(mappings, {}))).toEqual([100, 103])
  })
})

describe('filterSections', () => {
  it('counts and filters by whether an account is set', () => {
    expect(countActivities(sections)).toEqual({
      all: 5,
      mapped: 2,
      unmapped: 3,
    })
    expect(idsOf(filterSections(sections, 'mapped', '', nameOf))).toEqual([
      100, 103,
    ])
    expect(idsOf(filterSections(sections, 'unmapped', '', nameOf))).toEqual([
      102, 200, 300,
    ])
  })

  it('searches the shown name, the id and the account', () => {
    const search = (term: string) =>
      idsOf(filterSections(sections, 'all', term, nameOf))
    expect(search(' fund source ')).toEqual([103])
    expect(search('200')).toEqual([200])
    // The account's name, and an activity's own name
    expect(search('cash')).toEqual([100, 103, 102])
    expect(search('nothing')).toEqual([])
  })
})

describe('linkPath', () => {
  it('runs from each activity to the middle of its group', () => {
    expect(linkPath(0, 1)).toBe('M 0 0.5 C 50 0.5 50 0.5 100 0.5')
    expect(linkPath(1, 2)).toBe('M 0 1.5 C 50 1.5 50 1 100 1')
  })
})

describe('translations', () => {
  const keysOf = (value: object, prefix = ''): string[] =>
    Object.entries(value).flatMap(([key, child]) =>
      typeof child === 'object'
        ? keysOf(child, `${prefix}${key}.`)
        : [prefix + key]
    )

  it.each([
    ['es-ES', esES],
    ['fr-FR', frFR],
    ['it-IT', itIT],
  ])('%s has every string of the map', (_, locale) => {
    expect(keysOf(locale.financialActivityMap)).toEqual(
      keysOf(enUS.financialActivityMap)
    )
  })
})
