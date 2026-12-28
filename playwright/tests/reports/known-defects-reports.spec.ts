/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { test, expect } from '../../fixtures/test-fixtures'
import { RunReportPage } from '../../pages/reports/run-report.page'

/** The fields of a `GET /reports` entry these specs read. */
interface ReportSummary {
  id: number
  reportName: string
  reportType: string
}

/**
 * What the run-report screen of this app does not do yet, compared with
 * openMF/web-app.
 *
 * Each test states what the screen should do, as web-app's
 * `tests/reports/run-table-report.spec.ts` and
 * `tests/reports/birt-run-report.spec.ts` check it. It is tagged
 * `@known-defect` and calls `test.fail()`, with the gap and its ticket, right
 * before the check of the gap, so it is green while the gap is there. A
 * failure before that call, such as a broken login, is still a failure.
 * When the screen learns it, the test passes, Playwright reports that as a
 * failure, and the test moves to a shared spec as a plain `test`.
 */

const TABLE_REPORT = 'Client Listing'
// The plugin registers this report on every installation.
const BIRT_REPORT = 'Active_Loans_Details'

async function findReport(
  fineractApi: { getReports(): Promise<ReportSummary[]> },
  name: string
): Promise<ReportSummary> {
  const report = (await fineractApi.getReports()).find(
    candidate => candidate.reportName === name
  )
  if (!report) {
    throw new Error(`the tenant has no report named ${name}`)
  }
  return report
}

test.describe('Reports · run screen gaps against web-app', () => {
  test(
    'keeps Run Report disabled until the required parameters are chosen',
    { tag: '@known-defect' },
    async ({ page, fineractApi }) => {
      const report = await findReport(fineractApi, TABLE_REPORT)
      const runReport = new RunReportPage(page, {
        name: report.reportName,
        type: report.reportType,
        id: report.id,
      })

      await runReport.navigate()

      test.fail(
        true,
        'MXWAR-341: Run Report is enabled before the required parameters are chosen.'
      )
      await expect(runReport.runReportButton).toBeDisabled({ timeout: 5000 })
    }
  )

  test(
    'shows the rows of a Table report',
    { tag: '@known-defect' },
    async ({ page, fineractApi }) => {
      const report = await findReport(fineractApi, TABLE_REPORT)
      const offices = await fineractApi.getOffices()
      const runReport = new RunReportPage(page, {
        name: report.reportName,
        type: report.reportType,
        id: report.id,
      })
      page.on('dialog', dialog => dialog.dismiss())

      await runReport.navigate()
      await runReport.selectParameter('Office', offices[0].name)
      await runReport.runReport()

      test.fail(
        true,
        'MXWAR-341: The office is sent as OfficeIdSelectOne, so Fineract refuses the request, and the screen has no place for results.'
      )
      await expect(runReport.resultRows.first()).toBeVisible({ timeout: 10000 })
    }
  )

  test(
    'offers the output types of a BIRT report',
    // `@birt` marks a test that needs a Fineract with the BIRT plugin.
    { tag: ['@known-defect', '@birt'] },
    async ({ page, fineractApi }) => {
      const report = (await fineractApi.getReports()).find(
        candidate => candidate.reportName === BIRT_REPORT
      )
      test.skip(
        !report,
        `${BIRT_REPORT} is not registered: this Fineract runs without the BIRT plugin`
      )
      if (!report) return
      const runReport = new RunReportPage(page, {
        name: report.reportName,
        type: report.reportType,
        id: report.id,
      })

      await runReport.navigate()

      test.fail(
        true,
        'MXWAR-341: The screen has no output type for BIRT reports.'
      )
      for (const outputType of ['PDF', 'HTML', 'XLS', 'XLSX', 'CSV']) {
        await expect(runReport.outputTypeTile(outputType)).toBeVisible({
          timeout: 5000,
        })
      }
    }
  )
})
