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
import { SavingsAccountApi } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'

// the same client and API base URL as the action pages themselves
const savingsApi = new SavingsAccountApi(getConfiguration())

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
  // the names with the account they belong to, so another account's names
  // are never shown while this one loads or after its load fails
  const [loaded, setLoaded] = useState<{
    accountId: string
    names: AccountNames
  } | null>(null)

  useEffect(() => {
    if (!accountId) return
    let active = true
    savingsApi
      .retrieveOne25(Number(accountId))
      .then(res => {
        if (active) setLoaded({ accountId, names: res.data as AccountNames })
      })
      .catch(() => {
        // the crumbs keep their generic labels
      })
    return () => {
      active = false
    }
  }, [accountId])

  const names = loaded?.accountId === accountId ? loaded?.names : undefined
  const isGroup = pathname.startsWith('/groups/')
  return useAccountBreadcrumbs({
    ownerLabel: isGroup ? names?.groupName : names?.clientName,
    accountLabel: names?.accountNo,
    actionLabel,
  })
}
