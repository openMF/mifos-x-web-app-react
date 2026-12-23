/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Locator, Page } from '@playwright/test'
import { BasePage } from '../BasePage'
import { LOANS_LIST_SELECTORS } from '../../config/selectors'
import { ROUTES } from '../../config/routes'

/**
 * The loans list: search, filters, the table, the pager and the export.
 *
 * React only. The Angular spec drives its loans list without a page
 * object. This list loads every loan in chunks and then searches,
 * filters, sorts and pages in the browser.
 */
export class LoansListPage extends BasePage {
  readonly url = ROUTES.loans

  constructor(page: Page) {
    super(page)
  }

  private get main(): Locator {
    return this.page.getByRole('main')
  }

  get searchInput(): Locator {
    return this.main.getByRole('textbox', {
      name: LOANS_LIST_SELECTORS.searchInput,
    })
  }

  /** The rows that are loans. */
  get loanRows(): Locator {
    return this.page.locator(LOANS_LIST_SELECTORS.loanRow)
  }

  /** "96 loans": the loans that match the search and the filters. */
  get count(): Locator {
    return this.main.getByText(LOANS_LIST_SELECTORS.countText)
  }

  /**
   * The text shown until the first chunk of loans arrives, in English
   * or, with the language set to es-ES, in Spanish.
   */
  loadingFeedback(language: 'en-US' | 'es-ES' = 'en-US'): Locator {
    return this.main.getByText(
      language === 'es-ES'
        ? LOANS_LIST_SELECTORS.loadingTextSpanish
        : LOANS_LIST_SELECTORS.loadingText,
      { exact: true }
    )
  }

  /** Shown while the later chunks are loading. */
  get loadingMore(): Locator {
    return this.main.getByText(LOANS_LIST_SELECTORS.loadingMoreText)
  }

  /** Shown instead of the table when the first chunk failed. */
  get loadError(): Locator {
    return this.main.getByText(LOANS_LIST_SELECTORS.loadError)
  }

  /** Shown above the table when a later chunk failed. */
  get partialLoadNotice(): Locator {
    return this.main.getByText(LOANS_LIST_SELECTORS.partialLoadText)
  }

  get datatableColumnsFailedNotice(): Locator {
    return this.main.getByText(LOANS_LIST_SELECTORS.datatableColumnsFailedText)
  }

  get retryButton(): Locator {
    return this.main.getByRole('button', {
      name: LOANS_LIST_SELECTORS.retryButton,
      exact: true,
    })
  }

  get exportButton(): Locator {
    return this.main.getByRole('button', {
      name: LOANS_LIST_SELECTORS.exportButton,
      exact: true,
    })
  }

  get noResults(): Locator {
    return this.main.getByRole('cell', {
      name: LOANS_LIST_SELECTORS.noResultsText,
      exact: true,
    })
  }

  /** "Showing 10 of 96 items, Page 1 of 10". */
  get pageInfo(): Locator {
    return this.main.getByText(LOANS_LIST_SELECTORS.pageInfoText)
  }

  get nextPageButton(): Locator {
    return this.main.getByRole('button', {
      name: LOANS_LIST_SELECTORS.nextPageButton,
      exact: true,
    })
  }

  /** The link on the name of a borrower, a client or a group. */
  borrowerLink(name: string): Locator {
    return this.main.getByRole('link', { name, exact: true })
  }

  /** The page shows the search box at once and loads the loans after it. */
  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(/\/loans$/)
    await this.waitForVisible(this.main, 30000)
  }

  /**
   * Sets the columns the list shows, as the page saves them, before the
   * page opens. A datatable column is `dt:<table>:<column>`.
   */
  async presetColumns(columnIds: string[]): Promise<void> {
    await this.page.addInitScript(
      ({ key, value }) => localStorage.setItem(key, value),
      {
        key: LOANS_LIST_SELECTORS.columnsStorageKey,
        value: JSON.stringify(columnIds),
      }
    )
  }

  async search(text: string): Promise<void> {
    await this.searchInput.fill(text)
  }

  private async pick(dropdown: string, option: string): Promise<void> {
    await this.main
      .getByRole('combobox', { name: dropdown, exact: true })
      .click()
    await this.page.getByRole('option', { name: option, exact: true }).click()
  }

  async selectOffice(name: string): Promise<void> {
    await this.pick(LOANS_LIST_SELECTORS.officeDropdown, name)
  }

  async selectProduct(name: string): Promise<void> {
    await this.pick(LOANS_LIST_SELECTORS.productDropdown, name)
  }

  async setItemsPerPage(size: number): Promise<void> {
    await this.pick(LOANS_LIST_SELECTORS.itemsPerPageDropdown, String(size))
  }

  async showClosedAccounts(): Promise<void> {
    const toggle = this.main.getByRole('switch', {
      name: LOANS_LIST_SELECTORS.showClosedSwitch,
      exact: true,
    })
    await toggle.click()
    await expect(toggle).toBeChecked()
  }

  /** Clicks a column header. The first click sorts ascending. */
  async sortBy(column: string): Promise<void> {
    await this.main
      .getByRole('columnheader', { name: column, exact: true })
      .getByRole('button')
      .click()
  }

  /** Sorts by the account number. A second call sorts descending. */
  async sortByLoanAccount(): Promise<void> {
    await this.sortBy(LOANS_LIST_SELECTORS.loanAccountColumn)
  }

  /** The page is drawn in the dark theme. */
  async expectDarkTheme(): Promise<void> {
    await expect(
      this.page.locator(LOANS_LIST_SELECTORS.documentRoot)
    ).toHaveClass(LOANS_LIST_SELECTORS.darkThemeClass)
  }

  /** The document says it is in this language, e.g. "es" for es-ES. */
  async expectDocumentLanguage(language: string): Promise<void> {
    await expect(
      this.page.locator(LOANS_LIST_SELECTORS.documentRoot)
    ).toHaveAttribute('lang', new RegExp(`^${language}`))
  }

  async gotoNextPage(): Promise<void> {
    await this.nextPageButton.click()
  }
}
