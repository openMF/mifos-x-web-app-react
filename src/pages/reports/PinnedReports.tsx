/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Pin, Play } from 'lucide-react'

import { Button } from '@/components/ui/button'
import type { GetReportsResponse } from '@/fineract-api'
import { PINNED_REPORTS_LIMIT } from '@/hooks/use-pinned-reports'

/**
 * Pins or unpins one report. At the limit it stays focusable but does
 * nothing, so its tooltip can still say why.
 */
export const PinButton = ({
  reportName,
  pinned,
  limitReached,
  onToggle,
}: {
  reportName?: string
  pinned: boolean
  limitReached: boolean
  onToggle: () => void
}) => {
  const { t } = useTranslation('common')
  const blocked = !pinned && limitReached

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-pressed={pinned}
      aria-disabled={blocked || undefined}
      // One label in both states: aria-pressed says whether it is pinned.
      aria-label={t('reports.pin', { name: reportName })}
      title={
        blocked
          ? t('reports.pinLimit', { limit: PINNED_REPORTS_LIMIT })
          : undefined
      }
      className={`rounded-full ${
        pinned
          ? 'text-blue-700 dark:text-blue-300'
          : 'text-zinc-400 hover:text-blue-700 dark:text-zinc-500 dark:hover:text-blue-300'
      } ${blocked ? 'cursor-not-allowed opacity-40 hover:text-zinc-400' : ''}`}
      onClick={event => {
        // The pin sits inside a row or card that runs the report on click.
        event.stopPropagation()
        if (!blocked) onToggle()
      }}
    >
      <Pin className={`size-4 ${pinned ? 'fill-current' : ''}`} />
    </Button>
  )
}

/** The pinned reports, as cards above the report list. */
const PinnedReports = ({
  reports,
  pinnedCount,
  onRun,
  onUnpin,
}: {
  reports: GetReportsResponse[]
  /** Every stored pin, including ones outside the category shown. */
  pinnedCount: number
  onRun: (reportName?: string) => void
  onUnpin: (id?: number) => void
}) => {
  const { t } = useTranslation('common')
  const headingId = useId()

  if (reports.length === 0) return null

  return (
    <section aria-labelledby={headingId} className="mb-6">
      <div className="mb-4 flex items-center gap-2">
        <Pin className="size-3 fill-current text-blue-700 dark:text-blue-300" />
        <h3
          id={headingId}
          className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300"
        >
          {t('reports.pinned')}
        </h3>
        <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-700" />
        <span className="text-sm text-zinc-500 dark:text-zinc-400">
          {t('reports.pinnedCount', {
            count: pinnedCount,
            limit: PINNED_REPORTS_LIMIT,
          })}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {reports.map(report => (
          <div
            key={report.id}
            data-pinned-card
            onClick={() => onRun(report.reportName)}
            className="group flex cursor-pointer flex-col gap-4 rounded-lg border border-zinc-200 bg-white p-4 shadow-sm transition-colors hover:border-blue-200 hover:bg-blue-50/60 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:border-blue-900 dark:hover:bg-blue-950/60"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="inline-block rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-blue-700 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-300">
                {report.reportType}
              </span>
              <PinButton
                reportName={report.reportName}
                pinned
                limitReached={false}
                onToggle={() => onUnpin(report.id)}
              />
            </div>

            <div>
              <div className="text-base font-medium group-hover:text-blue-700 dark:group-hover:text-blue-300">
                {report.reportName}
              </div>
              <div className="text-sm text-zinc-500 dark:text-zinc-400">
                {report.reportCategory}
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                size="sm"
                className="rounded-full bg-blue-700 px-4 text-white hover:bg-blue-800"
                onClick={event => {
                  event.stopPropagation()
                  onRun(report.reportName)
                }}
              >
                {t('reports.run')}
                <Play className="size-2.5 fill-current" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

export default PinnedReports
