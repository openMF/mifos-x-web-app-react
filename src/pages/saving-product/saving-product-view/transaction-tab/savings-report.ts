/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'

import { RunReportsApi } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { getTenantId } from '@/lib/http-client'

const reportsApi = new RunReportsApi(getConfiguration())

/**
 * Runs a Pentaho report and returns its PDF. Fails when the answer is not a
 * PDF: the result is shown in a frame of this app, so nothing that could run
 * as a page may get there.
 */
export const fetchPdfReport = async (
  reportName: string,
  params: Record<string, string>
): Promise<Blob> => {
  const res = await reportsApi.runReport(reportName, undefined, {
    responseType: 'blob',
    params: {
      tenantIdentifier: getTenantId(),
      locale: 'en',
      dateFormat: 'yyyy-MM-dd',
      'output-type': 'PDF',
      ...params,
    },
  })
  const body = res.data as unknown as Blob
  const type = String(res.headers['content-type'] ?? body?.type ?? '')
    .split(';')[0]
    .trim()
    .toLowerCase()
  if (!body?.size || type !== 'application/pdf') {
    throw new Error(`${reportName} did not return a PDF`)
  }
  return new Blob([body], { type: 'application/pdf' })
}

/** A URL for the PDF, released when the PDF changes or the page closes. */
export const usePdfUrl = (pdf: Blob | null): string | null => {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!pdf) {
      setUrl(null)
      return
    }
    const objectUrl = URL.createObjectURL(pdf)
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [pdf])
  return url
}
