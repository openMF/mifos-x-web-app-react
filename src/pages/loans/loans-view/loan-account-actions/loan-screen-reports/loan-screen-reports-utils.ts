/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { AxiosError } from 'axios'
import { sanitizeHtml } from '@/lib/sanitize-html'
import {
  detectTemplateTextFormat,
  plainTextToHtml,
  type TemplateTextFormat,
} from '@/pages/templates/templateText'

export type ScreenReportTemplate = {
  id?: number
  name?: string
}

type FineractErrorBody = {
  defaultUserMessage?: string
  errors?: Array<{ defaultUserMessage?: string }>
}

export type RenderedScreenReport = {
  format: TemplateTextFormat
  sanitizedHtml: string
  plainText: string
}

export function mapScreenReportOptions(
  templates: ScreenReportTemplate[] | undefined
): Array<{ id: string; name: string }> {
  if (!Array.isArray(templates)) return []
  return templates
    .filter(
      (item): item is ScreenReportTemplate & { id: number } =>
        item.id != null && Boolean(item.name?.trim())
    )
    .map(item => ({
      id: String(item.id),
      name: item.name!.trim(),
    }))
}

export function getLoanReturnPath(params: {
  clientId?: string
  groupId?: string
  loanId?: string
}): string | null {
  if (params.clientId && params.loanId) {
    return `/clients/${params.clientId}/loans-accounts/${params.loanId}/general`
  }
  if (params.groupId && params.loanId) {
    return `/groups/${params.groupId}/loans-accounts/${params.loanId}/general`
  }
  return null
}

function parseErrorBody(raw: unknown): FineractErrorBody | undefined {
  if (!raw) return undefined
  if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw)
      return parsed && typeof parsed === 'object'
        ? (parsed as FineractErrorBody)
        : undefined
    } catch {
      return undefined
    }
  }
  return typeof raw === 'object' ? (raw as FineractErrorBody) : undefined
}

export function getScreenReportErrorMessage(
  err: unknown,
  fallback: string
): string {
  const raw = (err as AxiosError<unknown> | undefined)?.response?.data
  const data = parseErrorBody(raw)
  const nested = data?.errors?.[0]?.defaultUserMessage?.trim()
  if (nested) return nested
  const top = data?.defaultUserMessage?.trim()
  return top || fallback
}

export function prepareScreenReportContent(raw: string): RenderedScreenReport {
  const format = detectTemplateTextFormat(raw)
  if (format === 'html') {
    return {
      format: 'html',
      sanitizedHtml: sanitizeHtml(raw),
      plainText: '',
    }
  }
  return {
    format: 'plain',
    sanitizedHtml: plainTextToHtml(raw),
    plainText: raw,
  }
}
