/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest'

import { filterOptionsByPermission } from '@/components/custom/navbar/dropdown-options'
import { hasPermission } from '../permissions'
import { routePermission } from '../route-permissions'

describe('hasPermission', () => {
  it('allows everything to ALL_FUNCTIONS', () => {
    expect(hasPermission(['ALL_FUNCTIONS'], 'APPROVE_LOAN')).toBe(true)
    expect(hasPermission(['ALL_FUNCTIONS'], 'READ_CLIENT')).toBe(true)
  })

  it('allows only READ_ permissions to ALL_FUNCTIONS_READ', () => {
    expect(hasPermission(['ALL_FUNCTIONS_READ'], 'READ_LOAN')).toBe(true)
    expect(hasPermission(['ALL_FUNCTIONS_READ'], 'APPROVE_LOAN')).toBe(false)
  })

  it('otherwise needs the exact code', () => {
    const granted = ['READ_LOAN', 'REPAYMENT_LOAN']
    expect(hasPermission(granted, 'REPAYMENT_LOAN')).toBe(true)
    expect(hasPermission(granted, ' REPAYMENT_LOAN ')).toBe(true)
    expect(hasPermission(granted, 'APPROVE_LOAN')).toBe(false)
    expect(hasPermission(granted, 'REPAYMENT')).toBe(false)
  })

  it('allows nothing to a user without permissions', () => {
    expect(hasPermission([], 'READ_CLIENT')).toBe(false)
  })

  it('refuses a blank code', () => {
    expect(hasPermission(['ALL_FUNCTIONS'], '  ')).toBe(false)
  })

  it('allows everything when the permissions are not known', () => {
    expect(hasPermission(null, 'APPROVE_LOAN')).toBe(true)
    expect(hasPermission(undefined, 'APPROVE_LOAN')).toBe(true)
  })
})

describe('routePermission', () => {
  it.each([
    ['/clients/1/loans-accounts/7/actions/Approve', 'APPROVE_LOAN'],
    ['/groups/3/loans-accounts/7/actions/Disburse', 'DISBURSE_LOAN'],
    [
      '/clients/1/loans-accounts/7/actions/DisbursetoSavings',
      'DISBURSETOSAVINGS_LOAN',
    ],
    ['/clients/1/loans-accounts/7/actions/PrepayLoan', 'REPAYMENT_LOAN'],
    ['/clients/1/savings-accounts/2/actions/Deposit', 'DEPOSIT_SAVINGSACCOUNT'],
    ['/centers/4/savings-accounts/2/actions/Deposit', 'DEPOSIT_SAVINGSACCOUNT'],
    [
      '/centers/4/savings-accounts/2/actions/Withdrawal',
      'WITHDRAWAL_SAVINGSACCOUNT',
    ],
    ['/centers/4/savings-accounts/2/actions/Approve', 'APPROVE_SAVINGSACCOUNT'],
    [
      '/centers/4/savings-accounts/2/actions/UndoApproval',
      'APPROVALUNDO_SAVINGSACCOUNT',
    ],
    [
      '/centers/4/savings-accounts/2/actions/Activate',
      'ACTIVATE_SAVINGSACCOUNT',
    ],
    ['/clients/1/shares-accounts/2/actions/Approve', 'APPROVE_SHAREACCOUNT'],
    ['/clients/1/actions/close', 'CLOSE_CLIENT'],
    ['/clients/1/actions/withdraw', 'WITHDRAW_CLIENT'],
    ['/clients/1/edit', 'UPDATE_CLIENT'],
    ['/clients/create', 'CREATE_CLIENT'],
    ['/groups/3/actions/manage-members', 'ASSOCIATECLIENTS_GROUP'],
    ['/groups/3/actions/transfer-clients', 'TRANSFERCLIENTS_GROUP'],
    ['/centers/4/actions/assign-staff', 'ASSIGNSTAFF_GROUP'],
    ['/centers/4/edit', 'UPDATE_CENTER'],
    ['/products/breach-configurations/create', 'CREATE_WORKINGCAPITALBREACH'],
    ['/products/breach-configurations/4/edit', 'UPDATE_WORKINGCAPITALBREACH'],
  ])('%s needs %s', (pathname, permission) => {
    expect(routePermission(pathname)).toBe(permission)
  })

  it('leaves pages that only need a session alone', () => {
    expect(routePermission('/home')).toBeUndefined()
    expect(routePermission('/clients')).toBeUndefined()
    expect(routePermission('/clients/1/general')).toBeUndefined()
    expect(
      routePermission('/clients/1/loans-accounts/7/general')
    ).toBeUndefined()
  })

  it('needs the same for an encoded spelling of the path', () => {
    expect(routePermission('/products/breach-configurations/cre%61te')).toBe(
      'CREATE_WORKINGCAPITALBREACH'
    )
    expect(routePermission('/clients/1%2F2/edit')).toBe('UPDATE_CLIENT')
    expect(routePermission('/clients/%E0%A4%A/edit')).toBe('UPDATE_CLIENT')
  })

  it('matches paths case-insensitively and in full, as the router does', () => {
    expect(routePermission('/clients/1/loans-accounts/7/actions/approve')).toBe(
      'APPROVE_LOAN'
    )
    expect(
      routePermission('/clients/1/loans-accounts/7/actions/Approve/extra')
    ).toBeUndefined()
  })
})

describe('filterOptionsByPermission', () => {
  const can = (permission?: string) =>
    !permission || hasPermission(['READ_LOAN', 'REPAYMENT_LOAN'], permission)

  it('drops the options the user may not use', () => {
    const options = filterOptionsByPermission(
      [
        { label: 'Approve', permission: 'APPROVE_LOAN' },
        { label: 'Make Repayment', permission: 'REPAYMENT_LOAN' },
        { label: 'Help' },
      ],
      can
    )
    expect(options.map(option => option.label)).toEqual([
      'Make Repayment',
      'Help',
    ])
  })

  it('filters submenus and drops one left empty', () => {
    const options = filterOptionsByPermission(
      [
        {
          label: 'More',
          children: [
            { label: 'Write Off', permission: 'WRITEOFF_LOAN' },
            { label: 'Loan Screen Report', permission: 'READ_LOAN' },
          ],
        },
        {
          label: 'Payments',
          children: [{ label: 'Goodwill', permission: 'GOODWILLCREDIT_LOAN' }],
        },
      ],
      can
    )
    expect(options).toEqual([
      {
        label: 'More',
        children: [{ label: 'Loan Screen Report', permission: 'READ_LOAN' }],
      },
    ])
  })
})
