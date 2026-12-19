import { isAxiosError } from 'axios'
import { getFineractErrorMessage } from '@/lib/password-renewal'

export const getReportErrorMessage = (error: unknown): string => {
  if (isAxiosError(error) && error.response?.status === 403) {
    return 'Access denied. You do not have permission to run this report.'
  }

  return getFineractErrorMessage(
    error,
    'Unable to run this report. Please try again.'
  )
}
