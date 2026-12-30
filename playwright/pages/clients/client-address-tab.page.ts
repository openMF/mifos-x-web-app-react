/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { Locator, Page } from '@playwright/test'
import { BasePage } from '../BasePage'
import { CLIENT_ADDRESS_TAB_SELECTORS } from '../../config/selectors'
import { ROUTES } from '../../config/routes'

/**
 * The Address tab of the client page: the list of addresses, each with
 * an active switch and an Edit button.
 *
 * React only. The Angular spec drives its address tab without a page
 * object. This tab shows no street, no coordinates and no map.
 */
export class ClientAddressTabPage extends BasePage {
  readonly url: string

  constructor(page: Page, clientId: number) {
    super(page)
    this.url = ROUTES.clientAddress(clientId)
  }

  private get main(): Locator {
    return this.page.getByRole('main')
  }

  get heading(): Locator {
    return this.main.getByRole('heading', {
      name: CLIENT_ADDRESS_TAB_SELECTORS.heading,
      exact: true,
    })
  }

  get addButton(): Locator {
    return this.main.getByRole('button', {
      name: CLIENT_ADDRESS_TAB_SELECTORS.addButton,
      exact: true,
    })
  }

  /** The active switch of the address of this type, e.g. "Home". */
  activeSwitch(addressType: string): Locator {
    return this.main.getByRole('switch', {
      name: CLIENT_ADDRESS_TAB_SELECTORS.activeSwitch(addressType),
      exact: true,
    })
  }

  editButton(addressType: string): Locator {
    return this.main.getByRole('button', {
      name: CLIENT_ADDRESS_TAB_SELECTORS.editButton(addressType),
      exact: true,
    })
  }

  /** Every active switch of the list. */
  get activeSwitches(): Locator {
    return this.main.getByRole('switch')
  }

  /** The "Inactive" label next to the switch of an inactive address. */
  get inactiveStatus(): Locator {
    return this.main.getByText(
      CLIENT_ADDRESS_TAB_SELECTORS.statusInactiveText,
      { exact: true }
    )
  }

  /** A line of an address, e.g. "Synthetic building, Unit 4". */
  addressLine(text: string): Locator {
    return this.main.getByText(text)
  }

  /** Shown instead of the list when the addresses could not be read. */
  get loadFailed(): Locator {
    return this.main.getByText(CLIENT_ADDRESS_TAB_SELECTORS.loadFailedText)
  }

  /** The message under the heading when the active switch was refused. */
  get toggleError(): Locator {
    return this.page.locator(CLIENT_ADDRESS_TAB_SELECTORS.toggleError)
  }

  /** Shown when the address types and fields could not be read. */
  get settingsFailed(): Locator {
    return this.main.getByText(CLIENT_ADDRESS_TAB_SELECTORS.settingsFailedText)
  }

  /** The Retry button next to that message. */
  get settingsRetryButton(): Locator {
    return this.main.getByRole('button', {
      name: CLIENT_ADDRESS_TAB_SELECTORS.settingsRetryButton,
      exact: true,
    })
  }

  /** The dialog that Add opens. */
  get addDialog(): Locator {
    return this.page.getByRole('dialog', {
      name: CLIENT_ADDRESS_TAB_SELECTORS.addDialogName,
      exact: true,
    })
  }

  /** The note of the Add dialog when no address type is set up. */
  get noAddressTypes(): Locator {
    return this.addDialog.getByText(
      CLIENT_ADDRESS_TAB_SELECTORS.noAddressTypesText,
      { exact: true }
    )
  }

  /** The message of the Add dialog when it was sent without a type. */
  get missingTypeError(): Locator {
    return this.addDialog.getByText(
      CLIENT_ADDRESS_TAB_SELECTORS.missingTypeError,
      { exact: true }
    )
  }

  async waitForLoad(): Promise<void> {
    await this.waitForVisible(this.heading, 30000)
  }

  /** Opens the Add dialog. */
  async openAddDialog(): Promise<void> {
    await this.addButton.click()
    await this.waitForVisible(this.addDialog)
  }

  /** Presses Submit in the Add dialog. */
  async submitAddDialog(): Promise<void> {
    await this.addDialog
      .getByRole('button', {
        name: CLIENT_ADDRESS_TAB_SELECTORS.dialogSubmitButton,
        exact: true,
      })
      .click()
  }
}
