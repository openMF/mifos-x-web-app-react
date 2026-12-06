/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useLocation, useParams } from 'react-router-dom'

import {
  useAccountBreadcrumbs,
  type AccountBreadcrumbOptions,
} from '@/components/custom/breadcrumbs/accountBreadcrumbs'
import fineract from '@/lib/axios'

type AccountNames = {
  clientName?: string
  groupName?: string
  accountNo?: string
}

/**
 * Breadcrumbs of a savings account action page, with the client or group
 * name and the account number, as the account view shows them, instead of
 * "Client / Savings Account". The names fill in once the account has loaded.
 */
export function useSavingsActionBreadcrumbs(
  actionLabel?: AccountBreadcrumbOptions['actionLabel']
) {
  const { accountId } = useParams()
  const { pathname } = useLocation()
  const [names, setNames] = useState<AccountNames>({})

  useEffect(() => {
    if (!accountId) return
    let active = true
    fineract
      .get<AccountNames>(`v1/savingsaccounts/${accountId}`)
      .then(res => {
        if (active) setNames(res.data)
      })
      .catch(() => {
        // the crumbs keep their generic labels
      })
    return () => {
      active = false
    }
  }, [accountId])

  const isGroup = pathname.startsWith('/groups/')
  return useAccountBreadcrumbs({
    ownerLabel: isGroup ? names.groupName : names.clientName,
    accountLabel: names.accountNo,
    actionLabel,
  })
}
