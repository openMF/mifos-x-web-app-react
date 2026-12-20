/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { getReportErrorMessage } from './report-error'

const responseError = (status: number, data: unknown) => ({
  isAxiosError: true,
  response: { status, data },
})

describe('getReportErrorMessage', () => {
  it('uses a neutral fallback for a 403 without a message', () => {
    expect(getReportErrorMessage(responseError(403, {}))).toBe(
      'Unable to run this report. Please try again.'
    )
  })

  it('shows the server explanation for a 403 with invalid parameters', () => {
    expect(
      getReportErrorMessage(
        responseError(403, {
          errors: [
            {
              defaultUserMessage: "Parameter value 'abc' is not a valid number",
            },
          ],
        })
      )
    ).toBe("Parameter value 'abc' is not a valid number")
  })

  it('shows the server explanation for a permission failure', () => {
    expect(
      getReportErrorMessage(
        responseError(403, {
          errors: [
            { defaultUserMessage: 'Not authorised to run report: Portfolio' },
          ],
        })
      )
    ).toBe('Not authorised to run report: Portfolio')
  })

  it('shows the server explanation for invalid report parameters', () => {
    expect(
      getReportErrorMessage(
        responseError(400, {
          errors: [{ defaultUserMessage: 'Office ID is required' }],
        })
      )
    ).toBe('Office ID is required')
  })

  it('uses a neutral fallback for network errors', () => {
    expect(getReportErrorMessage(new Error('Network Error'))).toBe(
      'Unable to run this report. Please try again.'
    )
  })
})
