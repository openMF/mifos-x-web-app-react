/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  ResultsetColumnHeaderDataColumnDisplayTypeEnum as DisplayType,
  type ResultsetColumnHeaderData,
} from '@/fineract-api'
import {
  dateArrayToDatetimeInputValue,
  dateArrayToInputValue,
  inputToFineractDate,
  toDatetimeSecondsValue,
} from '@/lib/date-utils'
import {
  isJsonColumn,
  parseJson,
  toJsonPayloadValue,
  unwrapJsonCell,
} from '@/lib/datatable-json'
import { editableColumns, type DatatableEntry } from '@/lib/datatables-api'

/** Fineract parses dates it is given against the format sent alongside them. */
const FINERACT_DATE_FORMAT = 'dd MMMM yyyy'
/**
 * Datetimes are parsed against `dateTimeFormat`, not `dateFormat`. Seconds are
 * included so saving an entry does not truncate a stored timestamp.
 */
const FINERACT_DATETIME_FORMAT = "yyyy-MM-dd'T'HH:mm:ss"
const FINERACT_LOCALE = 'en'

/** Every control is edited as text, keyed by column name. */
export type DatatableValues = Record<string, string>

/** Turns a stored cell into the text its control edits. */
const toFieldValue = (
  header: ResultsetColumnHeaderData,
  cell: unknown
): string => {
  if (isJsonColumn(header)) return unwrapJsonCell(cell) ?? ''
  if (cell === null || cell === undefined) return ''
  if (typeof cell === 'boolean') return cell ? 'true' : 'false'

  const isDatetime = header.columnDisplayType === DisplayType.Datetime

  // Fineract sends a date as [y, m, d] and a datetime as [y, m, d, h, min, s].
  // The time has to survive the round trip: `datetime-local` rejects a
  // date-only value outright, and an untouched edit would then post the day
  // without the hour it was stored with.
  if (Array.isArray(cell)) {
    return isDatetime
      ? dateArrayToDatetimeInputValue(cell as number[])
      : dateArrayToInputValue(cell as number[])
  }

  if (typeof cell === 'string') {
    // `date` takes YYYY-MM-DD and `datetime-local` takes YYYY-MM-DDTHH:mm:ss;
    // anything longer is discarded by the control.
    if (header.columnDisplayType === DisplayType.Date) return cell.slice(0, 10)
    if (isDatetime) return toDatetimeSecondsValue(cell)
  }

  return String(cell)
}

/** The form's starting values: the entry's when editing, blank when adding. */
export const buildInitialDatatableValues = (
  headers: ResultsetColumnHeaderData[],
  entry?: DatatableEntry
): DatatableValues => {
  const values: DatatableValues = {}
  for (const header of editableColumns(headers)) {
    const name = header.columnName
    if (!name) continue
    values[name] =
      header.columnDisplayType === DisplayType.Boolean && !entry
        ? 'false'
        : toFieldValue(header, entry?.[name])
  }
  return values
}

/**
 * The JSON columns whose current text cannot be sent.
 *
 * Derived from the values themselves rather than read from the editors'
 * reported validity, so the check cannot lag behind the last keystroke.
 */
export const invalidJsonColumns = (
  headers: ResultsetColumnHeaderData[],
  values: DatatableValues
): string[] =>
  editableColumns(headers)
    .filter(header => isJsonColumn(header) && header.columnName)
    .filter(header => {
      const parsed = parseJson(values[header.columnName as string] ?? '')
      if (parsed.error) return true
      return parsed.empty && header.isColumnNullable === false
    })
    .map(header => header.columnName as string)

/**
 * The required columns left blank. A checkbox always has a value, and JSON
 * columns are checked by `invalidJsonColumns`.
 */
export const missingRequiredColumns = (
  headers: ResultsetColumnHeaderData[],
  values: DatatableValues
): string[] =>
  editableColumns(headers)
    .filter(
      header =>
        header.columnName &&
        header.isColumnNullable === false &&
        header.columnDisplayType !== DisplayType.Boolean &&
        !isJsonColumn(header) &&
        !(values[header.columnName] ?? '').trim()
    )
    .map(header => header.columnName as string)

/**
 * Converts the form's text into what the API expects: numbers as numbers,
 * JSON documents as strings, dates in Fineract's own format.
 */
export const buildDatatablePayload = (
  headers: ResultsetColumnHeaderData[],
  values: DatatableValues
): Record<string, unknown> => {
  const payload: Record<string, unknown> = {}
  let hasDate = false
  let hasDatetime = false

  for (const header of editableColumns(headers)) {
    const name = header.columnName
    if (!name) continue
    const raw = values[name] ?? ''

    if (isJsonColumn(header)) {
      payload[name] = toJsonPayloadValue(raw)
      continue
    }

    switch (header.columnDisplayType) {
      case DisplayType.Boolean:
        // A stored null loads as '' and stays that way until the checkbox is
        // touched, so an edit elsewhere does not turn it into false.
        payload[name] =
          raw === '' && header.isColumnNullable !== false
            ? null
            : raw === 'true'
        break
      case DisplayType.Integer:
      case DisplayType.Decimal:
      case DisplayType.Float:
      case DisplayType.Codelookup:
      case DisplayType.Codevalue:
        payload[name] = raw === '' ? null : Number(raw)
        break
      case DisplayType.Date:
        payload[name] = inputToFineractDate(raw) ?? null
        hasDate = true
        break
      case DisplayType.Datetime:
        // Normalized to seconds: the control omits them when they are zero,
        // which would not match the format declared below.
        payload[name] = raw === '' ? null : toDatetimeSecondsValue(raw)
        hasDatetime = true
        break
      default:
        payload[name] = raw === '' ? null : raw
    }
  }

  payload.locale = FINERACT_LOCALE
  if (hasDate) payload.dateFormat = FINERACT_DATE_FORMAT
  if (hasDatetime) payload.dateTimeFormat = FINERACT_DATETIME_FORMAT
  return payload
}
