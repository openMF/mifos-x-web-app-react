/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { AxiosError } from 'axios'
import { Plus, Trash2 } from 'lucide-react'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ReportsApi, type PostRepostRequest } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { getTenantId } from '@/lib/http-client'

const reportsApi = new ReportsApi(getConfiguration())

/** The categories the Angular web app offers on Create Report */
const REPORT_CATEGORIES = ['Client', 'Loan', 'Savings', 'Fund', 'Accounting']

/** Fineract stores report names in a 100 character column */
const REPORT_NAME_MAX_LENGTH = 100

/** Fineract needs SQL for Table and Chart reports and rejects it for the other types */
const takesSql = (reportType: string) =>
  reportType === 'Table' || reportType === 'Chart'

type ParameterOption = { id: string; parameterName: string }

type ParameterRow = {
  uiKey: string
  parameterId: string
  reportParameterName: string
}

type ReportsApiErrorResponse = {
  defaultUserMessage?: string
  errors?: Array<{ defaultUserMessage?: string }>
}

const errorMessage = (error: unknown, fallback: string) => {
  const data = (error as AxiosError<ReportsApiErrorResponse>).response?.data
  return (
    data?.errors?.[0]?.defaultUserMessage ||
    data?.defaultUserMessage ||
    fallback
  )
}

const CreateReports = () => {
  const navigate = useNavigate()

  const [reportTypes, setReportTypes] = useState<string[]>([])
  const [reportSubTypes, setReportSubTypes] = useState<string[]>([])
  const [parameterOptions, setParameterOptions] = useState<ParameterOption[]>(
    []
  )
  const [reportName, setReportName] = useState('')
  const [reportType, setReportType] = useState('')
  const [reportSubType, setReportSubType] = useState('')
  const [reportCategory, setReportCategory] = useState('')
  const [useReport, setUseReport] = useState(false)
  const [description, setDescription] = useState('')
  const [reportSql, setReportSql] = useState('')
  const [parameters, setParameters] = useState<ParameterRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Kept apart from field errors, so editing a field cannot hide a failed template load
  const [templateError, setTemplateError] = useState<string | null>(null)
  const [templateAttempt, setTemplateAttempt] = useState(0)
  const nextUiKey = useRef(0)
  const saveOwner = useRef(0)
  // The tenant the template was loaded from; the report is saved to it, so a
  // sign in to another tenant in another tab cannot get this report
  const loadedTenant = useRef(getTenantId())

  // A save that finishes after the user has left this page must not navigate
  useEffect(() => {
    const owner = ++saveOwner.current
    return () => {
      if (saveOwner.current === owner) saveOwner.current += 1
    }
  }, [])

  useEffect(() => {
    let ignore = false
    loadedTenant.current = getTenantId()
    setLoading(true)
    setTemplateError(null)
    reportsApi
      .retrieveOfficeTemplate()
      .then(response => {
        if (ignore) return
        const template = response.data ?? {}
        setReportTypes(template.allowedReportTypes ?? [])
        setReportSubTypes(template.allowedReportSubTypes ?? [])
        setParameterOptions(
          (template.allowedParameters ?? []).flatMap(option => {
            const { id, parameterName } = option as {
              id?: number
              parameterName?: string
            }
            return id === undefined || !parameterName
              ? []
              : [{ id: String(id), parameterName }]
          })
        )
      })
      .catch(loadError => {
        if (ignore) return
        console.error('Failed to load the report template', loadError)
        setTemplateError(
          errorMessage(loadError, 'Failed to load the report template.')
        )
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })
    return () => {
      ignore = true
    }
  }, [templateAttempt])

  const updateParameter = (index: number, update: Partial<ParameterRow>) => {
    setParameters(current =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...update } : row
      )
    )
    setError(null)
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return

    if (!reportName.trim()) return setError('Report name is required.')
    if (reportName.trim().length > REPORT_NAME_MAX_LENGTH)
      return setError(
        `Report name must be ${REPORT_NAME_MAX_LENGTH} characters or fewer.`
      )
    if (!reportType) return setError('Report type is required.')
    if (reportType === 'Chart' && !reportSubType)
      return setError('Report sub type is required for a Chart report.')
    if (takesSql(reportType) && !reportSql.trim())
      return setError('SQL is required.')
    if (parameters.some(row => !row.parameterId))
      return setError('Select an allowed parameter for each report parameter.')
    if (getTenantId() !== loadedTenant.current)
      return setError(
        'You signed in to another tenant in another tab. Please open this page again.'
      )

    const request: PostRepostRequest = {
      reportName: reportName.trim(),
      reportType,
      reportSubType:
        reportType === 'Chart' ? reportSubType || undefined : undefined,
      reportCategory: reportCategory || undefined,
      description: description.trim() || undefined,
      reportSql: takesSql(reportType) ? reportSql : undefined,
      reportParameters: parameters.map(row => ({
        parameterId: Number(row.parameterId),
        reportParameterName: row.reportParameterName.trim() || undefined,
      })),
    }
    // useReport is accepted by Fineract but missing from the generated request type
    const body = { ...request, useReport } as PostRepostRequest

    const owner = saveOwner.current
    setSaving(true)
    setError(null)
    try {
      const response = await reportsApi.createReport(body, {
        headers: { 'Fineract-Platform-TenantId': loadedTenant.current },
      })
      if (saveOwner.current !== owner) return
      // The report ID belongs to the saved tenant, so do not open it in another one
      if (getTenantId() !== loadedTenant.current) {
        setError(
          'The report was saved, but you signed in to another tenant in another tab. Please open this page again.'
        )
        setSaving(false)
        return
      }
      const newId = response.data?.resourceId
      navigate(newId ? `/system/reports/${newId}` : '/system/reports')
    } catch (saveError) {
      console.error('Failed to create report', saveError)
      if (saveOwner.current !== owner) return
      setError(errorMessage(saveError, 'Failed to create report.'))
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        items={[
          { label: 'Home', href: '/home' },
          { label: 'System', href: '/system' },
          { label: 'Manage Reports', href: '/system/reports' },
          { label: 'Create Report', current: true },
        ]}
      />

      <div className="mx-auto max-w-3xl rounded-lg border bg-white p-8 shadow dark:bg-zinc-900">
        <h1 className="mb-6 text-2xl font-semibold">Create Report</h1>

        {loading ? (
          <p className="py-4 text-sm text-muted-foreground">Loading...</p>
        ) : templateError ? (
          <div className="space-y-6">
            <p
              role="alert"
              className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
            >
              {templateError}
            </p>
            <div className="flex justify-center gap-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate('/system/reports')}
              >
                Back
              </Button>
              <Button
                type="button"
                className="bg-[#1074b9] text-white hover:bg-[#1074c9]"
                onClick={() => setTemplateAttempt(attempt => attempt + 1)}
              >
                Retry
              </Button>
            </div>
          </div>
        ) : (
          <form className="space-y-6" onSubmit={handleSubmit} noValidate>
            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="reportName">Report Name *</Label>
                <Input
                  id="reportName"
                  value={reportName}
                  disabled={saving}
                  onChange={event => {
                    setReportName(event.target.value)
                    setError(null)
                  }}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="reportType">Report Type *</Label>
                <Select
                  value={reportType}
                  disabled={saving}
                  onValueChange={value => {
                    setReportType(value)
                    if (value !== 'Chart') setReportSubType('')
                    setError(null)
                  }}
                >
                  <SelectTrigger id="reportType" className="w-full">
                    <SelectValue placeholder="Select a report type" />
                  </SelectTrigger>
                  <SelectContent>
                    {reportTypes.map(type => (
                      <SelectItem key={type} value={type}>
                        {type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="reportSubType">
                  Report Sub Type{reportType === 'Chart' ? ' *' : ''}
                </Label>
                <Select
                  value={reportSubType}
                  disabled={saving || reportType !== 'Chart'}
                  onValueChange={value => {
                    setReportSubType(value)
                    setError(null)
                  }}
                >
                  <SelectTrigger id="reportSubType" className="w-full">
                    <SelectValue placeholder="Only for Chart reports" />
                  </SelectTrigger>
                  <SelectContent>
                    {reportSubTypes.map(subType => (
                      <SelectItem key={subType} value={subType}>
                        {subType}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="reportCategory">Report Category</Label>
                <Select
                  value={reportCategory}
                  disabled={saving}
                  onValueChange={setReportCategory}
                >
                  <SelectTrigger id="reportCategory" className="w-full">
                    <SelectValue placeholder="Select a category" />
                  </SelectTrigger>
                  <SelectContent>
                    {REPORT_CATEGORIES.map(category => (
                      <SelectItem key={category} value={category}>
                        {category}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Checkbox
                id="useReport"
                checked={useReport}
                disabled={saving}
                onCheckedChange={checked => setUseReport(checked === true)}
              />
              <Label htmlFor="useReport">User Report (UI)</Label>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={description}
                disabled={saving}
                onChange={event => setDescription(event.target.value)}
              />
            </div>

            {takesSql(reportType) && (
              <div className="space-y-2">
                <Label htmlFor="reportSql">SQL *</Label>
                <Textarea
                  id="reportSql"
                  className="min-h-32 font-mono"
                  value={reportSql}
                  disabled={saving}
                  onChange={event => {
                    setReportSql(event.target.value)
                    setError(null)
                  }}
                />
              </div>
            )}

            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-medium">Report Parameters</h2>
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving || parameterOptions.length === 0}
                  onClick={() => {
                    setParameters(current => [
                      ...current,
                      {
                        uiKey: `parameter-${++nextUiKey.current}`,
                        parameterId: '',
                        reportParameterName: '',
                      },
                    ])
                    setError(null)
                  }}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Add Parameter
                </Button>
              </div>

              {parameters.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No report parameters.
                </p>
              ) : (
                <div className="space-y-4">
                  {parameters.map((row, index) => (
                    <div
                      key={row.uiKey}
                      className="grid gap-3 rounded-md border p-4 md:grid-cols-[1fr_1fr_auto]"
                    >
                      <div className="space-y-2">
                        <Label htmlFor={`parameter-${index}`}>
                          Allowed Parameter
                        </Label>
                        <Select
                          value={row.parameterId}
                          disabled={saving}
                          onValueChange={value =>
                            updateParameter(index, { parameterId: value })
                          }
                        >
                          <SelectTrigger
                            id={`parameter-${index}`}
                            className="w-full"
                          >
                            <SelectValue placeholder="Select a parameter" />
                          </SelectTrigger>
                          <SelectContent>
                            {parameterOptions.map(option => (
                              <SelectItem key={option.id} value={option.id}>
                                {option.parameterName}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor={`engine-parameter-${index}`}>
                          Parameter Name Passed to Report Engine
                        </Label>
                        <Input
                          id={`engine-parameter-${index}`}
                          value={row.reportParameterName}
                          disabled={saving}
                          onChange={event =>
                            updateParameter(index, {
                              reportParameterName: event.target.value,
                            })
                          }
                        />
                      </div>
                      <div className="flex items-end">
                        <Button
                          type="button"
                          variant="outline"
                          aria-label={`Remove parameter ${index + 1}`}
                          disabled={saving}
                          onClick={() => {
                            setParameters(current =>
                              current.filter(
                                (_, rowIndex) => rowIndex !== index
                              )
                            )
                            setError(null)
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {error && (
              <p
                role="alert"
                className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
              >
                {error}
              </p>
            )}

            <div className="flex justify-center gap-4 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => navigate('/system/reports')}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="bg-[#1074b9] text-white hover:bg-[#1074c9]"
                disabled={saving}
              >
                {saving ? 'Saving...' : 'Submit'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

export default CreateReports
