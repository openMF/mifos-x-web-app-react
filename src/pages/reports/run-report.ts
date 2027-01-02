/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type { RunReportsResponse } from '@/fineract-api'

/** The format a date field gives, and the one sent to Fineract */
const DATE_FORMAT = 'yyyy-MM-dd'

/** One field of a report, as the FullParameterList report describes it */
export interface ReportParameter {
  name: string
  label: string
  /** 'select', 'date', 'text' or 'none' */
  displayType: string
  defaultValue: string
  /** Whether the dropdown also offers every record at once */
  selectAll: boolean
  /** The field this one depends on, such as the office of a loan officer */
  parentName?: string
  /** The name the report query reads, such as R_officeId */
  inputName: string
}

export interface SelectOption {
  id: string
  name: string
}

export interface ChartPoint {
  label: string
  value: number
}

export type FieldValues = Record<string, string>

const text = (value: unknown) =>
  value === null || value === undefined ? '' : String(value)

export const reportRows = (response: RunReportsResponse): unknown[][] =>
  (response.data ?? []).flatMap(entry => (entry.row ? [entry.row] : []))

/** Reads the rows of the FullParameterList report */
export const parseParameters = (
  response: RunReportsResponse
): ReportParameter[] => {
  const rows = reportRows(response)
  const names = new Set(rows.map(row => text(row[0])))
  return rows.map(row => {
    const parentName = text(row[8])
    return {
      name: text(row[0]),
      label: text(row[2]),
      displayType: text(row[3]),
      defaultValue: text(row[5]),
      selectAll: row[7] === 'Y',
      // A parent that is not a field of this report can never be filled in.
      parentName: names.has(parentName) ? parentName : undefined,
      inputName: `R_${text(row[1])}`,
    }
  })
}

/** Reads dropdown options. Fineract indents child offices with dots. */
export const parseOptions = (response: RunReportsResponse): SelectOption[] =>
  reportRows(response).map(row => ({
    id: text(row[0]),
    name: text(row[1]).replace(/^\.+/, ''),
  }))

/** The fields to show. A dependent field waits until its parent is filled. */
export const visibleParameters = (
  parameters: ReportParameter[],
  values: FieldValues
) =>
  parameters.filter(
    p =>
      p.displayType !== 'none' &&
      (p.parentName === undefined || Boolean(values[p.parentName]))
  )

/** The names of every field that depends on this one, at any depth */
export const dependentNames = (
  parameters: ReportParameter[],
  name: string,
  found = new Set<string>()
): Set<string> => {
  for (const child of parameters) {
    if (child.parentName !== name || found.has(child.name)) continue
    found.add(child.name)
    dependentNames(parameters, child.name, found)
  }
  return found
}

const dateKey = (p: ReportParameter) =>
  `${p.name}${p.inputName.slice(2)}${p.label}`.toLowerCase()

/** The end date field, when its date is before the start date */
export const endBeforeStart = (
  parameters: ReportParameter[],
  values: FieldValues
): string | undefined => {
  const dates = parameters.filter(p => p.displayType === 'date')
  const start = dates.find(p => /start|from/.test(dateKey(p)))
  const end = dates.find(p => p !== start && /end|to/.test(dateKey(p)))
  if (!start || !end) return undefined
  const from = values[start.name]
  const to = values[end.name]
  // yyyy-MM-dd sorts in date order
  return from && to && to < from ? end.name : undefined
}

export const canRun = (parameters: ReportParameter[], values: FieldValues) =>
  visibleParameters(parameters, values).every(p => values[p.name]?.trim()) &&
  !endBeforeStart(parameters, values)

/** The query Fineract expects, such as { R_officeId: '1' } */
export const buildQuery = (
  parameters: ReportParameter[],
  values: FieldValues,
  language: string
): Record<string, string> => {
  const query: Record<string, string> = {}
  for (const p of visibleParameters(parameters, values))
    query[p.inputName] = values[p.name].trim()
  for (const p of parameters)
    if (p.displayType === 'none' && p.defaultValue)
      query[p.inputName] = p.defaultValue
  if (parameters.some(p => p.displayType === 'date')) {
    query.dateFormat = DATE_FORMAT
    query.locale = language.split('-')[0]
  }
  return query
}

const pad = (value: unknown) => String(value).padStart(2, '0')

/** Fineract sends a date as [2026, 12, 1] and a time as [2026, 12, 1, 9, 30] */
const plainCell = (value: unknown, type?: string): string => {
  if (!Array.isArray(value)) return text(value)
  if (type !== 'DATE' && type !== 'DATETIME') return value.join(', ')
  const [year, month, day, hour, minute = 0] = value
  const date = `${year}-${pad(month)}-${pad(day)}`
  return hour === undefined ? date : `${date} ${pad(hour)}:${pad(minute)}`
}

/** A cell as the results table shows it */
export const formatCell = (
  value: unknown,
  type: string | undefined,
  decimals: number,
  language: string
): string => {
  if (type === 'DECIMAL' && value !== null && value !== '') {
    const number = Number(value)
    if (Number.isFinite(number))
      return new Intl.NumberFormat(language, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(number)
  }
  return plainCell(value, type)
}

/** The rows for a CSV file. Amounts keep every decimal the server sent. */
export const csvRows = (response: RunReportsResponse): string[][] =>
  reportRows(response).map(row =>
    row.map((value, i) =>
      plainCell(value, response.columnHeaders?.[i]?.columnDisplayType)
    )
  )

/**
 * The points of a chart report. Most give a label and a value per row. The
 * trend reports put the count first, and the collection reports give a single
 * row with one amount per column. Empty when nothing can be drawn.
 */
export const chartPoints = (response: RunReportsResponse): ChartPoint[] => {
  const headers = response.columnHeaders ?? []
  const rows = reportRows(response)
  const isNumeric = (i: number) =>
    rows.length > 0 &&
    rows.every(row => row[i] === null || typeof row[i] === 'number')

  const count = headers.findIndex(h => /^l?count$/i.test(h.columnName ?? ''))
  const numeric = headers.map((_, i) => i).filter(isNumeric)

  if (count === -1 && rows.length === 1 && numeric.length === headers.length)
    return headers.map((h, i) => ({
      label: h.columnName ?? '',
      value: Number(rows[0][i] ?? 0),
    }))

  const value = count !== -1 ? count : numeric.find(i => i > 0)
  if (value === undefined || headers.length < 2) return []
  const label = value === 0 ? 1 : 0
  return rows.map(row => ({
    label: plainCell(row[label], headers[label]?.columnDisplayType),
    value: Number(row[value] ?? 0),
  }))
}
