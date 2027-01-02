/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, Link } from 'react-router-dom'
import { AlertCircle, ArrowLeft, Loader2 } from 'lucide-react'

import {
  ReportsApi,
  RunReportsApi,
  type GetReportsResponse,
  type RunReportsResponse,
} from '@/fineract-api'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { getConfiguration } from '@/lib/fineract-openapi'
import { getFineractErrorMessage } from '@/lib/password-renewal'
import ReportResults from './ReportResults'
import {
  buildQuery,
  canRun,
  dependentNames,
  endBeforeStart,
  parseOptions,
  parseParameters,
  visibleParameters,
  type FieldValues,
  type ReportParameter,
  type SelectOption,
} from './run-report'

const reportsApi = new ReportsApi(getConfiguration())
const runReportsApi = new RunReportsApi(getConfiguration())

/** Fineract answers these with rows. Pentaho and BIRT answer with a file. */
const ROW_REPORTS = ['Table', 'Chart', 'SMS']

/** The option Fineract reads as "every record" */
const ALL = '-1'

const findReport = (reports: GetReportsResponse[], name: string) => {
  const byName = (wanted: string) =>
    reports.find(r => r.reportName?.toLowerCase() === wanted)
  // Match the exact name first so that names containing hyphens, such as
  // "Active Loans - Summary", are found. Hyphenated slugs from older links
  // are still matched as a fallback.
  return (
    byName(name.toLowerCase()) ?? byName(name.replace(/-/g, ' ').toLowerCase())
  )
}

const ErrorMessage = ({ children }: { children: string }) => (
  <div role="alert" className="mb-4 flex items-center text-red-500">
    <AlertCircle className="mr-2 shrink-0" />
    {children}
  </div>
)

const RunReport = ({ reportName }: { reportName: string }) => {
  const { t, i18n } = useTranslation(['reports', 'common'])
  const [report, setReport] = useState<GetReportsResponse>()
  const [parameters, setParameters] = useState<ReportParameter[]>([])
  const [values, setValues] = useState<FieldValues>({})
  /** The choices of each dropdown, or 'error' when they did not load */
  const [options, setOptions] = useState<
    Record<string, SelectOption[] | 'error'>
  >({})
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'notFound' | 'error'
  >('loading')
  const [running, setRunning] = useState(false)
  const [runError, setRunError] = useState<string>()
  const [results, setResults] = useState<RunReportsResponse>()
  /** Only the newest run and the newest load of each dropdown may be shown */
  const latestRun = useRef(0)
  const latestLoad = useRef<Record<string, number>>({})

  const loadOptions = useCallback(
    async (parameter: ReportParameter, parentQuery = {}) => {
      const { name } = parameter
      const load = (latestLoad.current[name] ?? 0) + 1
      latestLoad.current[name] = load
      let loaded: SelectOption[] | 'error'
      try {
        const response = await runReportsApi.runReport(name, undefined, {
          params: { ...parentQuery, parameterType: true },
        })
        loaded = parseOptions(response.data)
      } catch {
        loaded = 'error'
      }
      if (latestLoad.current[name] === load)
        setOptions(current => ({ ...current, [name]: loaded }))
    },
    []
  )

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const { data } = await reportsApi.retrieveReportList()
        const found = findReport(data, reportName)
        if (!active) return
        if (!found?.reportName) {
          setStatus('notFound')
          return
        }
        const response = await runReportsApi.runReport(
          'FullParameterList',
          undefined,
          { params: { R_reportListing: found.reportName, parameterType: true } }
        )
        if (!active) return
        const fields = parseParameters(response.data)
        setReport(found)
        setParameters(fields)
        setStatus('ready')
        for (const field of fields)
          if (field.displayType === 'select' && !field.parentName)
            void loadOptions(field)
      } catch {
        if (active) setStatus('error')
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [reportName, loadOptions])

  const clearResults = () => {
    latestRun.current += 1
    setRunning(false)
    setRunError(undefined)
    setResults(undefined)
  }

  const reloadOptions = (parameter: ReportParameter, current: FieldValues) => {
    const parent = parameters.find(p => p.name === parameter.parentName)
    setOptions(({ [parameter.name]: _old, ...others }) => others)
    void loadOptions(
      parameter,
      parent ? { [parent.inputName]: current[parent.name] } : {}
    )
  }

  const changeValue = (parameter: ReportParameter, value: string) => {
    const next = { ...values, [parameter.name]: value }
    // Their choices belong to the old value, so they start again.
    for (const name of dependentNames(parameters, parameter.name))
      delete next[name]
    setValues(next)
    clearResults()
    if (!value) return
    for (const child of parameters)
      if (child.parentName === parameter.name && child.displayType === 'select')
        reloadOptions(child, next)
  }

  const handleRun = async () => {
    clearResults()
    const run = latestRun.current
    setRunning(true)
    try {
      const response = await runReportsApi.runReport(
        report?.reportName ?? reportName,
        undefined,
        { params: buildQuery(parameters, values, i18n.language) }
      )
      if (latestRun.current === run) setResults(response.data)
    } catch (error) {
      if (latestRun.current === run)
        setRunError(getFineractErrorMessage(error, t('runFailed')))
    } finally {
      if (latestRun.current === run) setRunning(false)
    }
  }

  /** Fineract names the fields in English. The common ones are translated. */
  const fieldLabel = ({ label }: ReportParameter) => {
    const known: Record<string, string> = {
      office: t('fields.office'),
      branch: t('fields.branch'),
      loanofficer: t('fields.loanOfficer'),
      currency: t('fields.currency'),
      fund: t('fields.fund'),
      product: t('fields.product'),
      loanpurpose: t('fields.loanPurpose'),
      startdate: t('fields.startDate'),
      enddate: t('fields.endDate'),
      fromdate: t('fields.fromDate'),
      todate: t('fields.toDate'),
      ondate: t('fields.onDate'),
      account: t('fields.account'),
    }
    return known[label.replace(/\s/g, '').toLowerCase()] ?? label
  }

  const renderField = (parameter: ReportParameter) => {
    const { name, displayType, selectAll } = parameter
    const label = fieldLabel(parameter)
    const value = values[name] ?? ''
    const id = `report-${name}`

    if (displayType !== 'select') {
      const wrongOrder = endBeforeStart(parameters, values) === name
      return (
        <>
          <Input
            id={id}
            type={displayType === 'date' ? 'date' : 'text'}
            required
            aria-invalid={wrongOrder}
            value={value}
            onChange={e => changeValue(parameter, e.target.value)}
          />
          {wrongOrder && (
            <p role="alert" className="text-sm text-red-500">
              {t('endBeforeStart')}
            </p>
          )}
        </>
      )
    }

    const choices = options[name]
    if (choices === 'error')
      return (
        <div role="alert" className="text-sm text-red-500">
          {t('optionsFailed', { field: label })}{' '}
          <Button
            variant="link"
            className="h-auto p-0"
            onClick={() => reloadOptions(parameter, values)}
          >
            {t('retry')}
          </Button>
        </div>
      )
    return (
      <Select
        value={value}
        disabled={!choices}
        onValueChange={v => changeValue(parameter, v)}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder={t('select', { field: label })} />
        </SelectTrigger>
        <SelectContent>
          {choices?.map(option => (
            <SelectItem key={option.id} value={option.id}>
              {option.name}
            </SelectItem>
          ))}
          {selectAll && !choices?.some(option => option.id === ALL) && (
            <SelectItem value={ALL}>{t('all')}</SelectItem>
          )}
        </SelectContent>
      </Select>
    )
  }

  if (status === 'loading')
    return (
      <div role="status" className="flex justify-center p-10">
        <Loader2 className="animate-spin" />
        <span className="sr-only">{t('loading')}</span>
      </div>
    )

  const displayName = report?.reportName ?? reportName
  const category = report?.reportCategory
  const type = report?.reportType ?? ''
  const supported = ROW_REPORTS.includes(type)
  const fields = visibleParameters(parameters, values)

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <AppBreadCrumbs
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('common:nav.reports'), href: '/reports' },
          ...(category
            ? [{ label: category, href: `/reports/${category.toLowerCase()}` }]
            : []),
          { label: displayName },
        ]}
      />
      <Link
        to="/reports"
        className="flex items-center text-zinc-500 mb-4 hover:text-black dark:hover:text-white"
      >
        <ArrowLeft className="w-4 h-4 mr-2" /> {t('back')}
      </Link>
      <Card>
        <CardHeader>
          <CardTitle>{displayName}</CardTitle>
        </CardHeader>
        <CardContent>
          {status === 'notFound' && (
            <ErrorMessage>{t('notFound', { name: reportName })}</ErrorMessage>
          )}
          {status === 'error' && <ErrorMessage>{t('loadFailed')}</ErrorMessage>}
          {status === 'ready' && (
            <>
              {runError && <ErrorMessage>{runError}</ErrorMessage>}
              {!supported && (
                <ErrorMessage>{t('unsupported', { type })}</ErrorMessage>
              )}
              {fields.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  {t('noParameters')}
                </p>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {fields.map(parameter => (
                  <div key={parameter.name} className="space-y-2">
                    <Label htmlFor={`report-${parameter.name}`}>
                      {fieldLabel(parameter)}
                      <span aria-hidden className="text-red-500">
                        *
                      </span>
                    </Label>
                    {renderField(parameter)}
                  </div>
                ))}
              </div>
              <Button
                onClick={handleRun}
                disabled={!supported || running || !canRun(parameters, values)}
                className="mt-8 w-full bg-sky-600 text-white hover:bg-sky-700"
              >
                {running && <Loader2 className="animate-spin" />}
                {running ? t('running') : t('runReport')}
              </Button>
              {results && (
                <ReportResults
                  name={displayName}
                  response={results}
                  showChart={type === 'Chart'}
                />
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

/** Each report starts with an empty form, also when only the URL changes */
const RunReports = () => {
  const { reportName = '' } = useParams<{ reportName: string }>()
  return <RunReport key={reportName} reportName={reportName} />
}

export default RunReports
