/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import AccountStandingInstructions from '@/components/custom/standing-instructions/AccountStandingInstructions'
import { TabMessage } from '@/pages/loans/loans-view/loan-view-components'
import { useLoanView } from '@/pages/loans/loans-view/loan-view-shared'

/**
 * Loan account > Standing Instructions tab: the standing instructions that
 * transfer from this loan, as in the Angular web app.
 */
const LoansStandingInstructionsTab = () => {
  const { loan } = useLoanView()
  if (!loan) return <TabMessage>Loading...</TabMessage>
  return (
    <AccountStandingInstructions
      accountId={loan.id}
      accountType="loan"
      clientId={loan.clientId}
      clientName={loan.clientName}
    />
  )
}

export default LoansStandingInstructionsTab
