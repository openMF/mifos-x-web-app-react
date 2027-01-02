/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

const { accountMock } = vi.hoisted(() => ({ accountMock: vi.fn() }))

vi.mock('@/fineract-api', () => ({
  LoansApi: class {
    retrieveLoan = accountMock
  },
  SavingsAccountApi: class {
    retrieveOne25 = accountMock
  },
  FixedDepositAccountApi: class {
    retrieveOne19 = accountMock
  },
  RecurringDepositAccountApi: class {
    retrieveOne22 = accountMock
  },
  ShareAccountApi: class {
    retrieveAccount = accountMock
  },
}))
vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))

import { getNotificationPath } from '../notifications'

describe('getNotificationPath', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it.each([
    ['client', '/clients/7/general'],
    ['group', '/groups/7/general'],
    ['center', '/centers/7/general'],
    ['loanProduct', '/products/loan-products/7/general'],
    ['shareProduct', '/products/share-products/7'],
  ])('opens a %s without reading anything else', async (objectType, path) => {
    expect(await getNotificationPath({ objectType, objectId: 7 })).toBe(path)
    expect(accountMock).not.toHaveBeenCalled()
  })

  it.each([
    ['loan', { group: { id: 3 } }, '/groups/3/loans-accounts/7/general'],
    ['loan', { clientId: 2 }, '/clients/2/general'],
    [
      'loan',
      { clientId: 2, group: { id: 3 } },
      '/groups/3/loans-accounts/7/general',
    ],
    [
      'savingsAccount',
      { clientId: 2 },
      '/clients/2/savings-accounts/7/general',
    ],
    ['savingsAccount', { groupId: 3 }, '/groups/3/savings-accounts/7/general'],
    ['shareAccount', { clientId: 2 }, '/clients/2/shares-accounts/7/general'],
    [
      'recurringDepositAccount',
      { clientId: 2 },
      '/clients/2/recurring-deposits-accounts/7/general',
    ],
    ['recurringDepositAccount', { groupId: 3 }, '/groups/3/general'],
    ['fixedDeposit', { clientId: 2 }, '/clients/2/general'],
  ])('opens a %s owned by %o', async (objectType, owner, path) => {
    accountMock.mockResolvedValue({ data: owner })

    expect(await getNotificationPath({ objectType, objectId: 7 })).toBe(path)
    expect(accountMock.mock.calls[0][0]).toBe(7)
  })

  it.each([
    ['has no target', {}],
    ['has an unknown type', { objectType: 'other', objectId: 7 }],
  ])('fails when the notification %s', async (_case, notification) => {
    await expect(getNotificationPath(notification)).rejects.toThrow()
  })
})
