/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ClientApi, ScoreCardApi, type ScorecardData } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'

const clientApi = new ClientApi(getConfiguration())
const scoreCardApi = new ScoreCardApi(getConfiguration())

type SurveyRow = {
  key: string
  surveyName?: string
  createdBy?: string
  createdOn?: string | number[]
  score?: number
}

/**
 * One row per answer, as the Angular web app's View Survey table shows it.
 * Fineract sends one record per answer, and each record repeats every answer
 * for its survey and client, so only the first record of each survey is read.
 */
const toSurveyRows = (scorecards: ScorecardData[]): SurveyRow[] =>
  scorecards
    .filter(
      (scorecard, i) =>
        scorecard.surveyId == null ||
        scorecards.findIndex(s => s.surveyId === scorecard.surveyId) === i
    )
    .flatMap((scorecard, i) =>
      (scorecard.scorecardValues ?? []).map((value, j) => ({
        key: `${scorecard.id ?? i}-${j}`,
        surveyName: scorecard.surveyName,
        createdBy: scorecard.username,
        createdOn: value.createdOn as string | number[] | undefined,
        score: value.value,
      }))
    )

/**
 * Lists the surveys a client has taken (GET /surveys/scorecards/clients/{id}),
 * like the View Survey page of the Angular web app.
 */
const ClientSurveys = () => {
  const { id } = useParams()
  const clientId = Number(id)
  const validClientId = Number.isSafeInteger(clientId) && clientId > 0
  const { t, i18n } = useTranslation('clients')
  const { t: tc } = useTranslation('common')

  const [clientName, setClientName] = useState('')
  const [rows, setRows] = useState<SurveyRow[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setClientName('')
    if (!validClientId) return
    let cancelled = false
    clientApi
      .retrieveOne11(clientId)
      .then(res => {
        if (!cancelled) setClientName(res.data.displayName ?? '')
      })
      .catch(err => console.error('Failed to fetch client', err))
    return () => {
      cancelled = true
    }
  }, [clientId, validClientId])

  useEffect(() => {
    let cancelled = false
    const fetchSurveys = async () => {
      setLoading(true)
      setFailed(false)
      if (!validClientId) {
        setFailed(true)
        setLoading(false)
        return
      }
      try {
        const res = await scoreCardApi.findByClient1(clientId)
        if (!cancelled) setRows(toSurveyRows(res.data ?? []))
      } catch (err) {
        if (cancelled) return
        console.error('Failed to fetch surveys', err)
        setFailed(true)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    fetchSurveys()
    return () => {
      cancelled = true
    }
  }, [clientId, validClientId])

  const formatDateTime = (value?: string | number[]) => {
    if (!value) return '—'
    // Fineract may send the date as [year, month, day, hour, minute, second]
    const date = Array.isArray(value)
      ? new Date(
          value[0],
          (value[1] ?? 1) - 1,
          value[2] ?? 1,
          value[3] ?? 0,
          value[4] ?? 0,
          value[5] ?? 0
        )
      : new Date(value)
    if (isNaN(date.getTime())) return '—'
    return new Intl.DateTimeFormat(i18n.language, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date)
  }

  return (
    <div className="min-h-screen px-6 py-10">
      <AppBreadCrumbs
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/clients' },
          ...(clientName
            ? [{ label: clientName, href: `/clients/${clientId}/general` }]
            : []),
          { label: t('survey.title'), current: true },
        ]}
      />

      <div className="mt-6 bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-semibold">{t('survey.title')}</h2>
          <Button asChild className="bg-[#0e77b7] hover:bg-[#0662a3]">
            <Link to={`/clients/${id}/actions/take-survey`}>
              {t('survey.takeSurvey')}
            </Link>
          </Button>
        </div>

        {loading ? (
          <p className="text-sm text-zinc-500">{t('survey.loading')}</p>
        ) : failed ? (
          <p className="text-sm text-red-600">{t('survey.failedLoad')}</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-zinc-500">{t('survey.empty')}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('survey.columnSurvey')}</TableHead>
                <TableHead>{t('survey.columnCreatedBy')}</TableHead>
                <TableHead>{t('survey.columnDateTime')}</TableHead>
                <TableHead className="text-right">
                  {t('survey.columnScore')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(row => (
                <TableRow key={row.key}>
                  <TableCell>{row.surveyName || '—'}</TableCell>
                  <TableCell>{row.createdBy || '—'}</TableCell>
                  <TableCell>{formatDateTime(row.createdOn)}</TableCell>
                  <TableCell className="text-right">
                    {row.score ?? '—'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  )
}

export default ClientSurveys
