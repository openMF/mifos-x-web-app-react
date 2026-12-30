/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { Page } from '@playwright/test'

import { ROUTES } from '../../config/routes'
import { LOAN_APPROVAL_SELECTORS } from '../../config/selectors'
import { ApprovalTabPage } from './approval-tab.page'

/**
 * Loan Approval tab (`/checker-inbox-and-tasks/loan-approval`): the
 * loans pending approval, approved in one batch on the business date.
 */
export class LoanApprovalPage extends ApprovalTabPage {
  readonly url = ROUTES.loanApproval

  constructor(page: Page) {
    super(page, 'loanApproval', LOAN_APPROVAL_SELECTORS)
  }
}
