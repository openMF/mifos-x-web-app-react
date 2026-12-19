/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faFile, faGears } from '@fortawesome/free-solid-svg-icons'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { useAccountBreadcrumbs } from '@/components/custom/breadcrumbs/accountBreadcrumbs'
import AppSelect from '@/components/custom/select/AppSelect'
import { Button } from '@/components/ui/button'
import fineract from '@/lib/axios'
import { templateHtmlClasses } from '@/pages/templates/templateHtmlStyles'
import {
  getLoanReturnPath,
  getScreenReportErrorMessage,
  mapScreenReportOptions,
  prepareScreenReportContent,
  type RenderedScreenReport,
  type ScreenReportOption,
  type ScreenReportTemplate,
} from './loan-screen-reports-utils'

const LOAN_TEMPLATE_ENTITY_ID = 1
const DOCUMENT_TEMPLATE_TYPE_ID = 0

const LoanScreenReports = () => {
  const { t } = useTranslation(['loans', 'common'])
  const breadcrumbs = useAccountBreadcrumbs({
    actionLabel: t('loans:loanScreenReports'),
  })
  const navigate = useNavigate()
  const params = useParams<{
    clientId?: string
    groupId?: string
    loanId?: string
    id?: string
  }>()
  const loanId = params.loanId ?? params.id

  const [templateOptions, setTemplateOptions] = useState<ScreenReportOption[]>(
    []
  )
  const [selectedTemplateId, setSelectedTemplateId] = useState('')
  const [loadingTemplates, setLoadingTemplates] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)
  const [generateError, setGenerateError] = useState<string | null>(null)
  const [printError, setPrintError] = useState<string | null>(null)
  const [report, setReport] = useState<RenderedScreenReport | null>(null)

  const mountedRef = useRef(true)
  const requestSeqRef = useRef(0)
  const tRef = useRef(t)
  tRef.current = t

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    requestSeqRef.current += 1
    setSelectedTemplateId('')
    setReport(null)
    setGenerating(false)
    setGenerateError(null)
    setPrintError(null)

    if (!loanId) {
      setTemplateOptions([])
      setLoadingTemplates(false)
      setLoadError(tRef.current('loans:screenReports.errors.failedLoad'))
      return
    }

    let cancelled = false
    setLoadingTemplates(true)
    setLoadError(null)

    fineract
      .get<ScreenReportTemplate[]>('/v1/templates', {
        params: {
          entityId: LOAN_TEMPLATE_ENTITY_ID,
          typeId: DOCUMENT_TEMPLATE_TYPE_ID,
        },
      })
      .then(res => {
        if (cancelled) return
        setTemplateOptions(mapScreenReportOptions(res.data))
      })
      .catch(err => {
        if (cancelled) return
        console.error('Failed to load loan screen reports:', err)
        setTemplateOptions([])
        setLoadError(
          getScreenReportErrorMessage(
            err,
            tRef.current('loans:screenReports.errors.failedLoad')
          )
        )
      })
      .finally(() => {
        if (!cancelled) setLoadingTemplates(false)
      })

    return () => {
      cancelled = true
    }
  }, [loanId])

  const returnPath = getLoanReturnPath({
    clientId: params.clientId,
    groupId: params.groupId,
    loanId,
  })

  const navigateBack = () => {
    if (returnPath) {
      navigate(returnPath)
    } else {
      navigate(-1)
    }
  }

  const canGenerate =
    Boolean(selectedTemplateId && loanId) &&
    !loadingTemplates &&
    !loadError &&
    !generating

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canGenerate || !loanId) return

    const seq = ++requestSeqRef.current
    const selectedTemplateText = templateOptions.find(
      option => option.id === selectedTemplateId
    )?.text
    setGenerating(true)
    setGenerateError(null)
    setPrintError(null)

    try {
      const res = await fineract.post<string>(
        `/v1/templates/${encodeURIComponent(selectedTemplateId)}`,
        {},
        {
          params: { loanId },
          headers: { Accept: 'text/html' },
          responseType: 'text',
        }
      )

      if (!mountedRef.current || seq !== requestSeqRef.current) return

      const raw = typeof res.data === 'string' ? res.data : ''
      if (!raw.trim()) {
        setReport(null)
        setGenerateError(t('loans:screenReports.errors.emptyResponse'))
        return
      }
      setReport(prepareScreenReportContent(raw, selectedTemplateText))
    } catch (err) {
      if (!mountedRef.current || seq !== requestSeqRef.current) return
      console.error('Failed to generate loan screen report:', err)
      setReport(null)
      setGenerateError(
        getScreenReportErrorMessage(
          err,
          t('loans:screenReports.errors.failedGenerate')
        )
      )
    } finally {
      if (mountedRef.current && seq === requestSeqRef.current) {
        setGenerating(false)
      }
    }
  }

  const handlePrint = () => {
    if (!report) return
    setPrintError(null)

    const printWindow = window.open('', '_blank', 'height=600,width=800')
    if (!printWindow) {
      setPrintError(t('loans:screenReports.errors.popupBlocked'))
      return
    }
    printWindow.opener = null

    const doc = printWindow.document
    doc.title = t('loans:loanScreenReport')

    const style = doc.createElement('style')
    style.textContent =
      'body { font-family: sans-serif; margin: 24px; color: #18181b; } table { border-collapse: collapse; width: 100%; } th, td { border: 1px solid #d4d4d8; padding: 6px 8px; text-align: left; }'
    doc.head.replaceChildren(style)

    const container = doc.createElement('div')
    // Already sanitised through sanitizeHtml / plainTextToHtml.
    container.innerHTML = report.sanitizedHtml
    doc.body.replaceChildren(container)

    printWindow.onafterprint = () => {
      printWindow.close()
    }
    printWindow.focus()
    printWindow.print()
  }

  return (
    <div className="min-h-screen px-6 py-10 bg-gray-50 dark:bg-zinc-900">
      <AppBreadCrumbs items={breadcrumbs} />

      <div className="max-w-3xl mx-auto space-y-6">
        <div className="bg-white dark:bg-zinc-800 shadow-md rounded-lg p-8">
          <h2 className="text-2xl font-semibold mb-6 text-zinc-800 dark:text-zinc-100">
            {t('loans:loanScreenReports')}
          </h2>

          {loadError && (
            <div
              role="alert"
              className="mb-6 p-3 rounded-md text-sm bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-300 border border-red-200 dark:border-red-800"
            >
              {loadError}
            </div>
          )}

          <form onSubmit={e => void handleGenerate(e)} className="space-y-6">
            <div className="w-full space-y-2">
              <AppSelect
                selectLabel={t('loans:screenReports.selectLabel')}
                selectPlaceholder={
                  loadingTemplates
                    ? t('common:actions.loading')
                    : templateOptions.length === 0
                      ? t('loans:screenReports.noTemplates')
                      : t('loans:screenReports.selectPlaceholder')
                }
                selectValue={selectedTemplateId}
                selectOnChange={val => {
                  requestSeqRef.current += 1
                  setSelectedTemplateId(val)
                  setReport(null)
                  setGenerating(false)
                  setGenerateError(null)
                  setPrintError(null)
                }}
                selectOptions={templateOptions}
                disabled={
                  loadingTemplates ||
                  Boolean(loadError) ||
                  templateOptions.length === 0 ||
                  generating
                }
                selectClassname="w-full space-y-2"
              />
            </div>

            {generateError && (
              <div
                role="alert"
                className="p-3 rounded-md text-sm bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-300 border border-red-200 dark:border-red-800"
              >
                {generateError}
              </div>
            )}

            <div className="flex justify-center gap-4 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={generating}
                onClick={navigateBack}
                className="cursor-pointer"
              >
                {t('common:actions.cancel')}
              </Button>
              <Button
                type="submit"
                disabled={!canGenerate}
                className="bg-[#1074b9] hover:bg-[#1074c9] text-white cursor-pointer"
              >
                <FontAwesomeIcon icon={faGears} className="mr-2" />
                {generating
                  ? t('loans:screenReports.generating')
                  : t('loans:screenReports.generateReport')}
              </Button>
            </div>
          </form>
        </div>

        <div className="bg-white dark:bg-zinc-800 shadow-md rounded-lg p-8 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h3 className="text-lg font-medium text-zinc-800 dark:text-zinc-100">
              {t('loans:screenReports.outputTitle')}
            </h3>
            <Button
              type="button"
              variant="outline"
              disabled={!report}
              onClick={handlePrint}
              className="cursor-pointer"
            >
              <FontAwesomeIcon icon={faFile} className="mr-2" />
              {t('loans:screenReports.print')}
            </Button>
          </div>

          {printError && (
            <div
              role="alert"
              className="p-3 rounded-md text-sm bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-300 border border-red-200 dark:border-red-800"
            >
              {printError}
            </div>
          )}

          {report ? (
            report.format === 'html' ? (
              <div
                data-testid="loan-screen-report-output"
                className={`relative isolate overflow-auto [contain:layout_paint] text-sm text-zinc-700 dark:text-zinc-200 [&_th]:text-left ${templateHtmlClasses}`}
                // Sanitised via sanitizeHtml in prepareScreenReportContent.
                dangerouslySetInnerHTML={{ __html: report.sanitizedHtml }}
              />
            ) : (
              <div
                data-testid="loan-screen-report-output"
                className="whitespace-pre-wrap text-sm text-zinc-700 dark:text-zinc-200"
              >
                {report.plainText}
              </div>
            )
          ) : (
            <p className="py-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
              {t('loans:screenReports.emptyOutput')}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

export default LoanScreenReports
