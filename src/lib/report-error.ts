import { getFineractErrorMessage } from '@/lib/password-renewal'

export const getReportErrorMessage = (error: unknown): string =>
  getFineractErrorMessage(error, 'Unable to run this report. Please try again.')
