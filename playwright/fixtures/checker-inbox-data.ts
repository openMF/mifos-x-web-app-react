/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type { Request } from '@playwright/test'

import type { MockAnswer, MockRoute } from './mocked-session'

/**
 * A maker-checker backend for `checker-inbox-workspace.spec.ts`: seven
 * pending entries and the endpoints the Checker Inbox tab calls. The
 * entries and the answers are those of the same spec in openMF/web-app.
 */

/** One entry of `GET /makercheckers`. */
export interface CheckerInboxEntry {
  id: number
  actionName: string
  entityName: string
  resourceId: number
  clientId: number
  clientName: string
  loanAccountNo?: string
  maker: string
  /** Epoch seconds. */
  madeOnDate: number
  processingResult: string
}

export interface CheckerInboxWrite {
  id: number
  command: string
}

export interface CheckerInboxBackend {
  /** The pending entries. A write that succeeds removes its entry. */
  entries: CheckerInboxEntry[]
  /** Every approve, reject and delete the page sent, in order. */
  writes: CheckerInboxWrite[]
  /** The URL of every `GET /makercheckers`. */
  reads: URL[]
  /** Answer `GET /makercheckers` with a 503. */
  listFailure: boolean
  /** Entry 2186 fails, and entry 2185 is accepted but stays pending. */
  partial: boolean
  /** While set, a write waits for it before it is answered. */
  hold?: Promise<void>
  routes: MockRoute[]
}

const ACTIONS = [
  'UPDATE',
  'CREATE',
  'DISBURSE',
  'DELETE',
  'UPDATE',
  'CREATE',
  'ACTIVATE',
]

const CLIENT_NAMES = [
  'Synthetic Rosario Saldaña',
  'Synthetic Fiamma Chavarria',
  'Synthetic Loan Client',
  'Synthetic Document Client',
  'Synthetic Own Request',
  'Synthetic Laura Vázquez',
  'Synthetic Pedro Sánchez',
]

/** Entries 2187 down to 2181, the newest first. */
export function syntheticCheckerInboxEntries(): CheckerInboxEntry[] {
  return ACTIONS.map((actionName, i) => ({
    id: 2187 - i,
    actionName,
    entityName: i === 2 || i === 4 ? 'LOAN' : 'CLIENT',
    resourceId: 52 + i,
    clientId: 52 + i,
    clientName: CLIENT_NAMES[i],
    loanAccountNo: i === 2 ? '000000049' : undefined,
    maker: i === 4 ? 'reviewer' : i % 2 ? 'laura' : 'juan',
    madeOnDate: 1795000000 - i * 3600,
    processingResult: 'awaiting.approval',
  }))
}

const SEARCH_TEMPLATE = {
  appUsers: [
    { id: 1, username: 'juan' },
    { id: 2, username: 'laura' },
  ],
  actionNames: ['UPDATE', 'CREATE', 'DELETE', 'DISBURSE', 'ACTIVATE'],
  entityNames: ['CLIENT', 'LOAN'],
}

const ENTRY_PATH = /^\/makercheckers\/(\d+)$/

export function checkerInboxBackend(): CheckerInboxBackend {
  const list = (request: Request): MockAnswer => {
    const url = new URL(request.url())
    backend.reads.push(url)
    if (backend.listFailure) return { status: 503, json: { errors: [] } }
    let found = backend.entries
    for (const key of ['actionName', 'entityName', 'resourceId'] as const) {
      const value = url.searchParams.get(key)
      if (value !== null) {
        found = found.filter(entry => String(entry[key]) === value)
      }
    }
    const makerId = url.searchParams.get('makerId')
    if (makerId !== null) {
      const maker = makerId === '1' ? 'juan' : 'laura'
      found = found.filter(entry => entry.maker === maker)
    }
    return { json: found }
  }

  const write = async (request: Request): Promise<MockAnswer> => {
    const url = new URL(request.url())
    const id = Number(url.pathname.split('/').pop())
    const command =
      request.method() === 'DELETE'
        ? 'delete'
        : (url.searchParams.get('command') ?? '')
    backend.writes.push({ id, command })
    if (backend.hold) await backend.hold
    if (backend.partial && id === 2186) {
      return { status: 400, json: { errors: [] } }
    }
    if (backend.partial && id === 2185) return { json: {} }
    backend.entries = backend.entries.filter(entry => entry.id !== id)
    return { json: { commandId: id, resourceId: id } }
  }

  const backend: CheckerInboxBackend = {
    entries: syntheticCheckerInboxEntries(),
    writes: [],
    reads: [],
    listFailure: false,
    partial: false,
    routes: [
      {
        path: '/makercheckers/searchtemplate',
        answer: { json: SEARCH_TEMPLATE },
      },
      { path: '/makercheckers', answer: list },
      { method: 'POST', path: ENTRY_PATH, answer: write },
      { method: 'DELETE', path: ENTRY_PATH, answer: write },
    ],
  }
  return backend
}
