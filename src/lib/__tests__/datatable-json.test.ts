/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest'

import {
  ResultsetColumnHeaderDataColumnDisplayTypeEnum,
  ResultsetColumnHeaderDataColumnTypeEnum,
} from '@/fineract-api'
import {
  JSON_ROOT_PATH,
  childCount,
  childPath,
  collectContainerPaths,
  isJsonColumn,
  isJsonContainer,
  jsonEntries,
  jsonKind,
  parseJson,
  prettyPrintJson,
  summarizeJson,
  toJsonPayloadValue,
  unwrapJsonCell,
} from '../datatable-json'

describe('isJsonColumn', () => {
  it('returns true only when columnType is JSON', () => {
    expect(
      isJsonColumn({
        columnType: ResultsetColumnHeaderDataColumnTypeEnum.Json,
        columnDisplayType: ResultsetColumnHeaderDataColumnDisplayTypeEnum.Text,
      })
    ).toBe(true)

    expect(
      isJsonColumn({
        columnType: ResultsetColumnHeaderDataColumnTypeEnum.Varchar,
        columnDisplayType: ResultsetColumnHeaderDataColumnDisplayTypeEnum.Text,
      })
    ).toBe(false)

    expect(isJsonColumn(null)).toBe(false)
    expect(isJsonColumn(undefined)).toBe(false)
  })
})

describe('unwrapJsonCell', () => {
  it('returns null for null and undefined', () => {
    expect(unwrapJsonCell(null)).toBeNull()
    expect(unwrapJsonCell(undefined)).toBeNull()
  })

  it('returns strings untouched', () => {
    expect(unwrapJsonCell('{"a":1}')).toBe('{"a":1}')
    expect(unwrapJsonCell('')).toBe('')
  })

  it('unwraps the PostgreSQL PGobject envelope', () => {
    expect(unwrapJsonCell({ type: 'json', value: '{"k":"v"}' })).toBe(
      '{"k":"v"}'
    )
  })

  it('re-encodes plain objects that do not carry a string value', () => {
    expect(unwrapJsonCell({ nested: [1, 2] })).toBe('{"nested":[1,2]}')
    expect(unwrapJsonCell({ type: 'json', value: null })).toBe(
      '{"type":"json","value":null}'
    )
  })

  it('returns null for circular objects', () => {
    const circular: Record<string, unknown> = {}
    circular.self = circular
    expect(unwrapJsonCell(circular)).toBeNull()
  })

  it('stringifies primitive non-string values', () => {
    expect(unwrapJsonCell(42)).toBe('42')
    expect(unwrapJsonCell(true)).toBe('true')
  })
})

describe('parseJson', () => {
  it('marks null, undefined, empty, and whitespace-only strings as empty', () => {
    for (const input of [null, undefined, '', '   \n\t  ']) {
      expect(parseJson(input)).toEqual({
        raw: input ?? '',
        value: undefined,
        error: null,
        empty: true,
      })
    }
  })

  it('parses valid objects, arrays, and scalars', () => {
    expect(parseJson('{"a":1}')).toEqual({
      raw: '{"a":1}',
      value: { a: 1 },
      error: null,
      empty: false,
    })
    expect(parseJson('[1, 2]')).toEqual({
      raw: '[1, 2]',
      value: [1, 2],
      error: null,
      empty: false,
    })
    expect(parseJson('true').value).toBe(true)
    expect(parseJson('null').value).toBeNull()
    expect(parseJson('"hi"').value).toBe('hi')
    expect(parseJson('123').value).toBe(123)
  })

  it('reports error details for invalid JSON', () => {
    const single = parseJson('{"a":1,}')
    expect(single.empty).toBe(false)
    expect(single.value).toBeUndefined()
    expect(single.error).not.toBeNull()
    expect(single.error?.message).toBeTruthy()
    expect(single.error?.line).toBe(1)
    expect(single.error?.column).toBe(8)
    expect(single.error?.offset).toBe(7)
  })

  it('derives line and column accurately on multi-line invalid JSON', () => {
    const raw = '{\n  "a": 1,\n  "b": 2,\n}'
    const parsed = parseJson(raw)
    expect(parsed.error?.line).toBe(4)
    expect(parsed.error?.column).toBe(1)
    expect(parsed.error?.offset).toBe(raw.length - 1)
  })

  it('still returns the error message when V8 omits position', () => {
    const parsed = parseJson('{"a": }')
    expect(parsed.empty).toBe(false)
    expect(parsed.value).toBeUndefined()
    expect(parsed.error?.message).toBeTruthy()
    expect(parsed.error?.offset).toBeUndefined()
    expect(parsed.error?.line).toBeUndefined()
    expect(parsed.error?.column).toBeUndefined()
  })
})

describe('prettyPrintJson', () => {
  it('returns empty and invalid input unchanged', () => {
    expect(prettyPrintJson('')).toBe('')
    expect(prettyPrintJson('   ')).toBe('   ')
    expect(prettyPrintJson(null)).toBe('')
    expect(prettyPrintJson('{bad')).toBe('{bad')
  })

  it('formats objects, arrays, and scalars with default and custom indent', () => {
    expect(prettyPrintJson('{"a":1,"b":[2,3]}')).toBe(
      '{\n  "a": 1,\n  "b": [\n    2,\n    3\n  ]\n}'
    )
    expect(prettyPrintJson('{"a":1}', 4)).toBe('{\n    "a": 1\n}')
    expect(prettyPrintJson('[1,2]', 0)).toBe('[1,2]')
    expect(prettyPrintJson('  "hello"  ')).toBe('"hello"')
  })

  it('keeps empty containers on one line', () => {
    expect(prettyPrintJson('{  }')).toBe('{}')
    expect(prettyPrintJson('[  ]')).toBe('[]')
    expect(prettyPrintJson('{"a":{},"b":[]}')).toBe(
      '{\n  "a": {},\n  "b": []\n}'
    )
  })

  it('preserves exact number spelling, big integers, and duplicate keys', () => {
    const raw = '{"big":9007199254740993,"dec":1.10,"exp":1e3,"dup":1,"dup":2}'
    expect(prettyPrintJson(raw, 2)).toBe(
      '{\n  "big": 9007199254740993,\n  "dec": 1.10,\n  "exp": 1e3,\n  "dup": 1,\n  "dup": 2\n}'
    )
  })
})

describe('summarizeJson', () => {
  it('returns an empty string for absent or blank input', () => {
    expect(summarizeJson(null)).toBe('')
    expect(summarizeJson(undefined)).toBe('')
    expect(summarizeJson('   ')).toBe('')
  })

  it('collapses valid JSON onto one line', () => {
    expect(summarizeJson('{\n  "a": 1,\n  "b": 2\n}')).toBe('{"a":1,"b":2}')
  })

  it('truncates long valid JSON with an ellipsis', () => {
    const result = summarizeJson('{"alpha":1,"beta":2,"gamma":3}', 12)
    expect(result).toBe('{"alpha":1,"…')
  })

  it('truncates oversized input without parsing it', () => {
    const huge = `{"x":"${'a'.repeat(500)}"}`
    const result = summarizeJson(huge, 20)
    expect(result).toBe(`${huge.slice(0, 20)}…`)
  })

  it('returns truncated raw text when JSON is invalid', () => {
    expect(summarizeJson('{invalid json', 8)).toBe('{invalid…')
    expect(summarizeJson('{bad', 20)).toBe('{bad')
  })
})

describe('toJsonPayloadValue', () => {
  it('returns null for absent or whitespace-only values', () => {
    expect(toJsonPayloadValue(null)).toBeNull()
    expect(toJsonPayloadValue(undefined)).toBeNull()
    expect(toJsonPayloadValue('')).toBeNull()
    expect(toJsonPayloadValue('  \n ')).toBeNull()
  })

  it('trims outer whitespace while preserving inner text verbatim', () => {
    expect(toJsonPayloadValue('  {"n": 1.10}  ')).toBe('{"n": 1.10}')
  })
})

describe('jsonKind and isJsonContainer', () => {
  it('classifies every JSON value kind', () => {
    expect(jsonKind({})).toBe('object')
    expect(jsonKind([])).toBe('array')
    expect(jsonKind('text')).toBe('string')
    expect(jsonKind(3.14)).toBe('number')
    expect(jsonKind(false)).toBe('boolean')
    expect(jsonKind(null)).toBe('null')
    expect(jsonKind(undefined)).toBe('string')
  })

  it('identifies only objects and arrays as containers', () => {
    expect(isJsonContainer({})).toBe(true)
    expect(isJsonContainer([])).toBe(true)
    expect(isJsonContainer('str')).toBe(false)
    expect(isJsonContainer(1)).toBe(false)
    expect(isJsonContainer(true)).toBe(false)
    expect(isJsonContainer(null)).toBe(false)
  })
})

describe('childCount and jsonEntries', () => {
  it('counts children for arrays, objects, and leaves', () => {
    expect(childCount([1, 2, 3])).toBe(3)
    expect(childCount({ a: 1, b: 2 })).toBe(2)
    expect(childCount(null)).toBe(0)
    expect(childCount('abc')).toBe(0)
    expect(childCount(123)).toBe(0)
  })

  it('returns entries for arrays, objects, and leaves', () => {
    expect(jsonEntries(['x', 'y'])).toEqual([
      ['0', 'x'],
      ['1', 'y'],
    ])
    expect(jsonEntries({ a: 1, b: 2 })).toEqual([
      ['a', 1],
      ['b', 2],
    ])
    expect(jsonEntries(null)).toEqual([])
    expect(jsonEntries(7)).toEqual([])
  })
})

describe('childPath', () => {
  it('formats array indexes and quoted object keys', () => {
    expect(childPath(JSON_ROOT_PATH, '0', true)).toBe('$[0]')
    expect(childPath(JSON_ROOT_PATH, 'name', false)).toBe('$["name"]')
  })

  it('keeps keys containing dots or brackets distinct from nested paths', () => {
    const dottedKey = childPath(JSON_ROOT_PATH, 'a.b', false)
    const nestedKey = childPath(
      childPath(JSON_ROOT_PATH, 'a', false),
      'b',
      false
    )
    expect(dottedKey).toBe('$["a.b"]')
    expect(nestedKey).toBe('$["a"]["b"]')
    expect(dottedKey).not.toBe(nestedKey)
  })
})

describe('collectContainerPaths', () => {
  const sample = {
    a: { b: [1, { c: true }] },
    d: 'leaf',
  }

  it('collects all expandable container paths by default', () => {
    expect(collectContainerPaths(sample)).toEqual([
      '$',
      '$["a"]',
      '$["a"]["b"]',
      '$["a"]["b"][1]',
    ])
  })

  it('respects maxDepth', () => {
    expect(collectContainerPaths(sample, 1)).toEqual(['$'])
    expect(collectContainerPaths(sample, 2)).toEqual(['$', '$["a"]'])
  })

  it('returns an empty list for scalar values', () => {
    expect(collectContainerPaths('plain')).toEqual([])
    expect(collectContainerPaths(null)).toEqual([])
  })
})
