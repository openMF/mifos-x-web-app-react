/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type { Locator, Page } from '@playwright/test'
import { BasePage } from '../BasePage'
import { ROUTES } from '../../config/routes'
import { RUN_REPORT_SELECTORS } from '../../config/selectors'

/** The report a run screen shows. Same shape as in web-app. */
export interface RunReportTarget {
  /** Report name, as it appears in the catalogue. */
  name: string
  /** Engine: `Table`, `Chart`, `Pentaho`, `BIRT` or `SMS`. */
  type: string
  /** Numeric report id. This app does not need it in the URL. */
  id: number
}

/**
 * Run-report screen (`/reports/run/:reportName`).
 *
 * Same method names as `openMF/web-app:playwright/pages/reports/run-report.page.ts`
 * for what the two screens have in common. The React screen has no
 * output types and no results yet. The members for them look for what a
 * user would see, not for web-app's markup, so they find these parts
 * however this app builds them; the specs that use them are in
 * `tests/reports/known-defects-reports.spec.ts`.
 */
export class RunReportPage extends BasePage {
  readonly url: string
  private readonly target: RunReportTarget

  constructor(page: Page, target: RunReportTarget) {
    super(page)
    this.target = target
    this.url = ROUTES.reportRun(target.name, target.type, target.id)
  }

  get reportName(): string {
    return this.target.name
  }

  /** Title of the screen; holds the report name. */
  get heading(): Locator {
    return this.page.locator(RUN_REPORT_SELECTORS.heading)
  }

  get runReportButton(): Locator {
    return this.page.locator(RUN_REPORT_SELECTORS.runReportButton)
  }

  get resultsTable(): Locator {
    return this.page.locator(RUN_REPORT_SELECTORS.resultsTable)
  }

  get resultRows(): Locator {
    return this.page.locator(RUN_REPORT_SELECTORS.resultsRow)
  }

  /**
   * One output type, matched on the text it shows (`PDF`, `HTML`, ...).
   * @param value Output type value.
   */
  outputTypeTile(value: string): Locator {
    return this.page
      .locator(RUN_REPORT_SELECTORS.form)
      .getByText(value, { exact: true })
  }

  async selectOutputType(value: string): Promise<void> {
    await this.outputTypeTile(value).click()
  }

  /**
   * Pick an option of a select parameter.
   * @param label Label of the parameter, e.g. `Office`.
   * @param option Visible text of the option.
   */
  async selectParameter(label: string, option: string): Promise<void> {
    const field = this.page
      .locator(`${RUN_REPORT_SELECTORS.form} .space-y-2`)
      .filter({ hasText: label })
    await field.getByRole('combobox').click()
    await this.page.getByRole('option', { name: option }).first().click()
  }

  async runReport(): Promise<void> {
    await this.runReportButton.click()
  }

  /** Ready once the run button is on screen. */
  override async waitForLoad(): Promise<void> {
    await this.runReportButton.waitFor({ state: 'visible' })
  }
}
