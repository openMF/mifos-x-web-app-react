// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { getReportErrorMessage } from './report-error'

const responseError = (status: number, data: unknown) => ({
  isAxiosError: true,
  response: { status, data },
})

describe('getReportErrorMessage', () => {
  it('identifies permission failures', () => {
    expect(getReportErrorMessage(responseError(403, {}))).toContain(
      'Access denied'
    )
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
