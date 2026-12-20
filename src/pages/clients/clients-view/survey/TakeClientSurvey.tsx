/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { AxiosError } from 'axios'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import type { RouteSuccessState } from '@/components/custom/route-success-message/RouteSuccessMessage'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  ClientApi,
  ScoreCardApi,
  SpmSurveysApi,
  type QuestionData,
  type SurveyData,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'

const clientApi = new ClientApi(getConfiguration())
const scoreCardApi = new ScoreCardApi(getConfiguration())
const surveysApi = new SpmSurveysApi(getConfiguration())

type ApiErrorResponse = {
  defaultUserMessage?: string
  errors?: Array<{ defaultUserMessage?: string }>
}

/** Questions grouped by component, in the order they first appear. */
const groupByComponent = (questions: QuestionData[]) => {
  const groups = new Map<string, QuestionData[]>()
  for (const question of questions) {
    const key = question.componentKey ?? ''
    groups.set(key, [...(groups.get(key) ?? []), question])
  }
  return [...groups.entries()]
}

/**
 * Lets the user answer a survey for a client and saves it as a scorecard
 * (POST /surveys/scorecards/{surveyId}), like the Take Survey page of the
 * Angular web app. Fineract sets the user and the date itself.
 */
const TakeClientSurvey = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const clientId = Number(id)
  const validClientId = Number.isSafeInteger(clientId) && clientId > 0
  const { t } = useTranslation('clients')
  const { t: tc } = useTranslation('common')

  const [clientName, setClientName] = useState('')
  const [surveys, setSurveys] = useState<SurveyData[]>([])
  const [loading, setLoading] = useState(true)
  const [surveyId, setSurveyId] = useState('')
  // question id -> chosen response id
  const [answers, setAnswers] = useState<Record<number, number>>({})
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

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
    surveysApi
      .fetchAllSurveys1()
      .then(res => {
        if (!cancelled) setSurveys(res.data ?? [])
      })
      .catch(err => {
        console.error('Failed to fetch surveys', err)
        if (!cancelled) setError(t('survey.failedLoadSurveys'))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [t])

  const survey = surveys.find(s => String(s.id) === surveyId)
  const questions = survey?.questionDatas ?? []
  const hasAnswer = questions.some(q => q.id != null && answers[q.id] != null)

  const backToSurveys = () => navigate(`/clients/${id}/actions/survey`)

  const onSubmit = async () => {
    if (!survey?.id || !hasAnswer) return
    setSubmitting(true)
    setError(null)
    const scorecardValues = questions.flatMap(question => {
      const response = question.responseDatas?.find(
        r => question.id != null && r.id === answers[question.id]
      )
      return response
        ? [
            {
              questionId: question.id,
              responseId: response.id,
              value: response.value,
            },
          ]
        : []
    })
    try {
      await scoreCardApi.createScorecard1(survey.id, {
        clientId,
        surveyId: survey.id,
        scorecardValues,
      })
      const state: RouteSuccessState = {
        successMessage: t('success.surveySubmitted'),
      }
      navigate(`/clients/${id}/general`, { state })
    } catch (err) {
      const data = (err as AxiosError<ApiErrorResponse>).response?.data
      setError(
        data?.errors?.[0]?.defaultUserMessage ||
          data?.defaultUserMessage ||
          t('survey.failedSubmit')
      )
    } finally {
      setSubmitting(false)
    }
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
          { label: t('survey.title'), href: `/clients/${id}/actions/survey` },
          { label: t('survey.takeSurvey'), current: true },
        ]}
      />

      <div className="max-w-3xl mx-auto">
        <div className="mt-6 bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm p-8 space-y-6">
          <h2 className="text-2xl font-semibold">{t('survey.takeSurvey')}</h2>

          <div className="space-y-2">
            <Label htmlFor="survey" className="text-sm font-medium">
              {t('survey.surveyName')}
            </Label>
            <Select
              value={surveyId}
              disabled={loading || surveys.length === 0}
              onValueChange={value => {
                setSurveyId(value)
                setAnswers({})
                setError(null)
              }}
            >
              <SelectTrigger id="survey" className="w-full">
                <SelectValue
                  placeholder={
                    loading
                      ? t('survey.loading')
                      : surveys.length === 0
                        ? t('survey.noSurveys')
                        : t('survey.selectSurvey')
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {surveys.map(s => (
                  <SelectItem key={s.id} value={String(s.id)}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {groupByComponent(questions).map(([component, group]) => (
            <div key={component} className="space-y-4">
              {component && (
                <h3 className="text-lg font-semibold">{component}</h3>
              )}
              {group.map(question => {
                const chosen =
                  question.id != null ? answers[question.id] : undefined
                const chosenText = question.responseDatas?.find(
                  r => r.id === chosen
                )?.text
                return (
                  <div
                    key={question.id}
                    className="space-y-2 border-b border-zinc-200 dark:border-zinc-700 pb-4"
                  >
                    <p className="text-sm font-medium">{question.text}</p>
                    <RadioGroup
                      aria-label={question.text}
                      value={chosen != null ? String(chosen) : ''}
                      onValueChange={value => {
                        if (question.id == null) return
                        setAnswers(prev => ({
                          ...prev,
                          [question.id as number]: Number(value),
                        }))
                      }}
                    >
                      {question.responseDatas?.map(response => (
                        <div
                          key={response.id}
                          className="flex items-center gap-2"
                        >
                          <RadioGroupItem
                            id={`q${question.id}-r${response.id}`}
                            value={String(response.id)}
                          />
                          <Label htmlFor={`q${question.id}-r${response.id}`}>
                            {response.text}
                          </Label>
                        </div>
                      ))}
                    </RadioGroup>
                    {chosenText && (
                      <p className="text-xs text-zinc-500">
                        {t('survey.yourAnswer', { answer: chosenText })}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          ))}

          {error && (
            <div className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-3">
            <Button
              variant="outline"
              onClick={backToSurveys}
              disabled={submitting}
            >
              {tc('actions.cancel')}
            </Button>
            <Button
              className="bg-[#0e77b7] hover:bg-[#0662a3]"
              onClick={onSubmit}
              disabled={!hasAnswer || submitting}
            >
              {t('survey.submit')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default TakeClientSurvey
