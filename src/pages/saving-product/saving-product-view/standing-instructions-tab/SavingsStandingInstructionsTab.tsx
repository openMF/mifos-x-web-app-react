/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'

import AccountStandingInstructions from '@/components/custom/standing-instructions/AccountStandingInstructions'
import { TabMessage } from '@/pages/loans/loans-view/loan-view-components'

import { useSavingsView } from '../savings-view-shared'

/**
 * Savings account > Standing Instructions tab: the standing instructions that
 * transfer from this account, as in the Angular web app. Only a client's
 * account has the tab.
 */
const SavingsStandingInstructionsTab = () => {
  const { t } = useTranslation('savings')
  const { account, loadFailed } = useSavingsView()
  if (!account)
    return loadFailed ? null : <TabMessage>{t('view.loading')}</TabMessage>
  if (!account.clientId)
    return <TabMessage>{t('view.clientAccountsOnly')}</TabMessage>
  return (
    <AccountStandingInstructions
      key={account.id}
      accountId={account.id}
      accountType="savings"
      clientId={account.clientId}
      clientName={account.clientName}
    />
  )
}

export default SavingsStandingInstructionsTab
