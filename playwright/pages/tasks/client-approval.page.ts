/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { Page } from '@playwright/test'

import { ROUTES } from '../../config/routes'
import { CLIENT_APPROVAL_SELECTORS } from '../../config/selectors'
import { ApprovalTabPage } from './approval-tab.page'

/**
 * Client Approval tab (`/checker-inbox-and-tasks/client-approval`): the
 * pending clients, activated in one batch on the business date.
 */
export class ClientApprovalPage extends ApprovalTabPage {
  readonly url = ROUTES.clientApproval

  constructor(page: Page) {
    super(page, 'clientApproval', CLIENT_APPROVAL_SELECTORS)
  }
}
