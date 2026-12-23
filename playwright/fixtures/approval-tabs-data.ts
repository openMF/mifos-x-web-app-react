/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type { Page, Request } from '@playwright/test'

import type { MockAnswer, MockRoute } from './mocked-session'

/**
 * Backends for `client-approval-workspace.spec.ts` and
 * `loan-approval-workspace.spec.ts`: 27 pending clients or loans in two
 * offices, the batch endpoint and the business date. The records are
 * those of the same specs in openMF/web-app.
 *
 * One difference: a batch item is answered with the number 200, as
 * Fineract sends it. The web-app specs answer every other item with the
 * string '200', which these tabs read as a failure.
 */

/** One request of a `POST /batches` body. */
export interface BatchItem {
  requestId: number
  method: string
  relativeUrl: string
  body: string
}

export interface ApprovalBackend<Row> {
  rows: Row[]
  /** The body of every `POST /batches`, in order. */
  batches: BatchItem[][]
  /** Answer the list with a 503. */
  listFailure: boolean
  /** While set, a batch waits for it before it is answered. */
  hold?: Promise<void>
  routes: MockRoute[]
}

/** The business date both tabs approve on: 18 November 2026. */
const BUSINESS_DATE_ROUTES: MockRoute[] = [
  {
    path: '/configurations/name/enable-business-date',
    answer: {
      json: { name: 'enable-business-date', enabled: true, value: 0 },
    },
  },
  {
    path: '/businessdate/BUSINESS_DATE',
    answer: { json: { type: 'BUSINESS_DATE', date: [2026, 11, 18] } },
  },
]

const OFFICES = [
  { id: 1, name: 'Synthetic Central' },
  { id: 2, name: 'Synthetic East' },
]

/** The id in a batch item's `clients/7?command=...` or `loans/7?...`. */
const batchItemId = (item: BatchItem): number =>
  Number(/\/(\d+)/.exec(item.relativeUrl)?.[1])

/** One page of a list, as Fineract answers a paged read. */
const paged = <Row>(request: Request, rows: Row[]) => {
  const params = new URL(request.url()).searchParams
  const offset = Number(params.get('offset') || 0)
  const limit = Number(params.get('limit') || 1000)
  return {
    totalFilteredRecords: rows.length,
    pageItems: rows.slice(offset, offset + limit),
  }
}

export interface PendingClient {
  id: number
  accountNo: string
  displayName: string
  officeId: number
  officeName: string
  staffId: number | null
  staffName?: string
  active: boolean
  status: { id: number; code: string; value: string }
  timeline: { submittedOnDate: number[] }
}

/** Clients 1 to 27: twenty in Synthetic Central, seven in Synthetic East. */
export function syntheticPendingClients(): PendingClient[] {
  return Array.from({ length: 27 }, (_, i) => ({
    id: i + 1,
    accountNo: String(i + 1).padStart(9, '0'),
    displayName:
      i === 0
        ? 'Synthetic Élise Client'
        : i === 6
          ? 'Synthetic Client .'
          : 'Synthetic Client ' + (i + 1),
    officeId: i < 20 ? 1 : 2,
    officeName: i < 20 ? 'Synthetic Central' : 'Synthetic East',
    staffId: i === 4 ? 10 : null,
    staffName: i === 4 ? 'Synthetic Officer' : undefined,
    active: false,
    status: { id: 100, code: 'clientStatusType.pending', value: 'Pending' },
    timeline: { submittedOnDate: [2026, 11, i < 8 ? 12 : 10] },
  }))
}

/** A batch activates every client it names. */
export function clientApprovalBackend(): ApprovalBackend<PendingClient> {
  const backend: ApprovalBackend<PendingClient> = {
    rows: syntheticPendingClients(),
    batches: [],
    listFailure: false,
    routes: [
      {
        path: '/clients',
        answer: (request): MockAnswer =>
          backend.listFailure
            ? { status: 503, json: { errors: [] } }
            : {
                json: paged(
                  request,
                  backend.rows.filter(row => !row.active)
                ),
              },
      },
      {
        method: 'POST',
        path: '/batches',
        answer: async (request): Promise<MockAnswer> => {
          const batch: BatchItem[] = request.postDataJSON()
          backend.batches.push(batch)
          if (backend.hold) await backend.hold
          return {
            json: batch.map(item => {
              const id = batchItemId(item)
              const client = backend.rows.find(row => row.id === id)
              if (client) client.active = true
              return {
                requestId: item.requestId,
                statusCode: 200,
                body: JSON.stringify({ resourceId: id }),
              }
            }),
          }
        },
      },
      ...BUSINESS_DATE_ROUTES,
    ],
  }
  return backend
}

export interface PendingLoan {
  id: number
  clientId: number
  clientName: string
  clientOfficeId: number
  accountNo: string
  loanProductId: number
  loanProductName: string
  principal: string
  currency: { code: string; decimalPlaces: number }
  loanPurposeName: string | null
  status: { id: number; pendingApproval: boolean }
  multiDisburseLoan: boolean
  loanType: { id: number }
  timeline: { submittedOnDate: number[]; expectedDisbursementDate: number[] }
}

function syntheticPendingLoan(id: number): PendingLoan {
  return {
    id,
    clientId: id === 3 ? 1 : id,
    clientName: id < 4 ? 'Synthetic Élise Hernández' : 'Synthetic Client ' + id,
    clientOfficeId: id > 20 ? 2 : 1,
    accountNo: String(id).padStart(9, '0'),
    loanProductId: id === 5 ? 2 : 1,
    loanProductName:
      id === 5 ? 'Synthetic PyME PFAE' : 'Synthetic Préstamo Ágil',
    principal:
      id === 1
        ? '1000000.10'
        : id === 3
          ? '0.10'
          : id === 4
            ? '0.20'
            : '100.00',
    currency: { code: id === 2 ? 'USD' : 'MXN', decimalPlaces: 2 },
    loanPurposeName: id % 3 === 0 ? 'Equipment' : null,
    status: { id: 100, pendingApproval: true },
    multiDisburseLoan: false,
    loanType: { id: 1 },
    timeline: {
      submittedOnDate: [2026, 11, 10],
      expectedDisbursementDate: [2026, 11, 20],
    },
  }
}

/** Loans 1 to 27: twenty in Synthetic Central, seven in Synthetic East. */
export function syntheticPendingLoans(): PendingLoan[] {
  return Array.from({ length: 27 }, (_, i) => syntheticPendingLoan(i + 1))
}

export interface LoanApprovalBackend extends ApprovalBackend<PendingLoan> {
  /**
   * How a batch is answered. `success` approves every loan it names.
   * `malformed` answers 200 with a body that is not a list of results.
   */
  mode: 'success' | 'malformed'
}

export function loanApprovalBackend(): LoanApprovalBackend {
  const backend: LoanApprovalBackend = {
    rows: syntheticPendingLoans(),
    batches: [],
    listFailure: false,
    mode: 'success',
    routes: [
      {
        path: '/loans',
        answer: (request): MockAnswer =>
          backend.listFailure
            ? { status: 503, json: { errors: [] } }
            : {
                json: paged(
                  request,
                  backend.rows.filter(row => row.status.pendingApproval)
                ),
              },
      },
      { path: '/offices', answer: { json: OFFICES } },
      {
        method: 'POST',
        path: '/batches',
        answer: async (request): Promise<MockAnswer> => {
          const batch: BatchItem[] = request.postDataJSON()
          backend.batches.push(batch)
          if (backend.hold) await backend.hold
          if (backend.mode === 'malformed') return { json: { invalid: true } }
          return {
            json: batch
              .map(item => {
                const id = batchItemId(item)
                const loan = backend.rows.find(row => row.id === id)
                if (loan) loan.status = { id: 200, pendingApproval: false }
                return {
                  requestId: item.requestId,
                  statusCode: 200,
                  body: JSON.stringify({ resourceId: id }),
                }
              })
              .reverse(),
          }
        },
      },
      ...BUSINESS_DATE_ROUTES,
    ],
  }
  return backend
}

/**
 * Makes every `POST /batches` fail on the network, so the page cannot
 * know whether Fineract ran it. The batch is still recorded in
 * `backend.batches`.
 *
 * `mockFineract` answers with JSON only, so this is a route of its own.
 * Call it after `mockFineract`: the route added last is asked first.
 */
export async function failBatchesOnTheNetwork(
  page: Page,
  backend: Pick<ApprovalBackend<unknown>, 'batches'>
): Promise<void> {
  await page.route(
    url => url.pathname.endsWith('/batches'),
    async route => {
      backend.batches.push(route.request().postDataJSON())
      await route.abort('failed')
    }
  )
}
