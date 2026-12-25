/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it, vi } from 'vitest'

import commonEn from '@/locales/en-US/common.json'

vi.mock('i18next', () => {
  const lookup = (key: string) =>
    key
      .split('.')
      .reduce<unknown>(
        (node, part) => (node as Record<string, unknown> | undefined)?.[part],
        commonEn
      ) ?? key
  return {
    default: {
      t: (key: string) => String(lookup(key)),
    },
  }
})

import { buildAccountBreadcrumbs } from '../accountBreadcrumbs'

describe('buildAccountBreadcrumbs for centers', () => {
  it('builds breadcrumbs for a center savings account transactions tab', () => {
    expect(
      buildAccountBreadcrumbs('/centers/10/savings-accounts/25/transactions', {
        ownerLabel: 'Alpha Center',
        accountLabel: '000000025',
      })
    ).toEqual([
      { label: 'Home', href: '/home' },
      { label: 'Centers', href: '/centers' },
      { label: 'Alpha Center', href: '/centers/10/general' },
      {
        label: '000000025',
        href: '/centers/10/savings-accounts/25/general',
      },
      { label: 'Transactions' },
    ])
  })

  it('falls back to localized Center label and humanized action segment', () => {
    expect(
      buildAccountBreadcrumbs('/centers/10/savings-accounts/25/actions/Deposit')
    ).toEqual([
      { label: 'Home', href: '/home' },
      { label: 'Centers', href: '/centers' },
      { label: 'Center', href: '/centers/10/general' },
      {
        label: 'Savings Account',
        href: '/centers/10/savings-accounts/25/general',
      },
      { label: 'Deposit' },
    ])
  })
})
