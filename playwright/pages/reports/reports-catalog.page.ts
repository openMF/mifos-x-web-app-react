/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type { Locator } from '@playwright/test'
import { BasePage } from '../BasePage'
import { ROUTES } from '../../config/routes'
import { REPORTS_CATALOG_SELECTORS } from '../../config/selectors'

/**
 * Reports catalogue (`/reports`).
 *
 * Same methods as `openMF/web-app:playwright/pages/reports/reports-catalog.page.ts`,
 * so the shared specs run on both apps. Rows are matched by the report
 * name they show, because search, engine filter and paging re-order them.
 */
export class ReportsCatalogPage extends BasePage {
  readonly url = ROUTES.reports

  /** Engine filter chips, `All` included. */
  get engineChips(): Locator {
    return this.page.locator(REPORTS_CATALOG_SELECTORS.engineChip)
  }

  /** The report rows of the current page, category rows excluded. */
  get reportRows(): Locator {
    return this.page.locator(REPORTS_CATALOG_SELECTORS.reportRow)
  }

  /** Shown instead of the rows when nothing matches. */
  get emptyState(): Locator {
    return this.page.locator(REPORTS_CATALOG_SELECTORS.emptyState)
  }

  /**
   * One engine chip, e.g. `Table`. It shows the engine and its count.
   * @param engine Engine as the chip shows it.
   */
  engineChip(engine: string): Locator {
    return this.engineChips.filter({ hasText: engine })
  }

  /**
   * The row of one report, matched on its exact name.
   * @param reportName Name shown in the row.
   */
  reportRow(reportName: string): Locator {
    return this.reportRows.filter({
      has: this.page
        .locator(REPORTS_CATALOG_SELECTORS.reportRowName)
        .getByText(reportName, { exact: true }),
    })
  }

  /**
   * Type into the search box; the list filters as it is typed.
   * @param term Text to search for; an empty string clears the search.
   */
  async search(term: string): Promise<void> {
    await this.page.locator(REPORTS_CATALOG_SELECTORS.searchInput).fill(term)
  }

  /** Names of the rows on the current page, in render order. */
  async visibleReportNames(): Promise<string[]> {
    const names = await this.reportRows
      .locator(REPORTS_CATALOG_SELECTORS.reportRowName)
      .allInnerTexts()
    return names.map(name => name.trim())
  }

  /** Engine labels of the rows on the current page, in render order. */
  async visibleReportEngines(): Promise<string[]> {
    const engines = await this.reportRows
      .locator(REPORTS_CATALOG_SELECTORS.reportRowEngine)
      .allInnerTexts()
    return engines.map(engine => engine.trim())
  }

  /**
   * Narrow the catalogue to one engine.
   * @param engine Engine as the chip shows it.
   */
  async filterByEngine(engine: string): Promise<void> {
    await this.engineChip(engine).click()
  }

  /**
   * Open the run screen of a report.
   * @param reportName Name shown in the row.
   */
  async openReport(reportName: string): Promise<void> {
    await this.reportRow(reportName).click()
  }

  /** Ready once the first report row is painted (the list loads after the page). */
  override async waitForLoad(): Promise<void> {
    await this.reportRows.first().waitFor({ state: 'visible' })
  }
}
