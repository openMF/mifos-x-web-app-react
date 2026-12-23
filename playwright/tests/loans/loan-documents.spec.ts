/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { expect, Page, test } from '@playwright/test'
import { readFile } from 'fs/promises'
import {
  FINERACT_API,
  mockFineract,
  seedMockedSession,
  type MockedFineract,
} from '../../fixtures/mocked-session'
import { LoanDocumentsTabPage } from '../../pages/loans/loan-documents-tab.page'

/**
 * React version of `loans/loan-documents.spec.ts` in openMF/web-app. The
 * Angular app has a documents workspace; this app has a table of
 * documents with Add, Preview, Download and Delete. The loan and the
 * document list are the ones of the web-app spec. Every Fineract call is
 * mocked.
 *
 * The loan account view is routed only under a group, so the mocked loan
 * is opened as a group loan. There is no /loans/:id route.
 *
 * Reduced tests (web-app title, then what is not here):
 * - "requires confirmation before deleting and refreshes real response
 *   state": the confirmation is the browser confirm, and its text does
 *   not name the document.
 * - "uploads multiple files independently and preserves their original
 *   names" is "uploads a file and preserves its original name". The form
 *   takes one file, with a name.
 *
 * Left out:
 * - "renders the served Mexican Spanish catalog and centers the empty
 *   grid and list": no es-MX catalog, no grid view, no upload tile.
 * - "uses the configured Material primary and foreground in light and
 *   dark themes": no Material theme.
 * - "changes language in place while retaining the search, category,
 *   sort and list view": no search, categories, sort or list view.
 * - "keeps previews and downloads accessible and hides mutations in both
 *   collection states": not part of this port.
 * - "navigates with real thumbnails, readable titles, categories and
 *   debounced search": no thumbnails, titles, categories or search.
 * - "reloads a retained thumbnail when an upload refresh cancels its
 *   pending attachment read": no thumbnails.
 * - "switches grid/list, sorts and persists preferences without a
 *   document-list request": no grid view, no sort, no preferences.
 * - "previews a real synthetic XLSX workbook locally": only images and
 *   PDF have a preview.
 * - "preserves CSV previews through the upstream reader": same.
 * - "exports only filtered documents as a ZIP with correct contents": no
 *   ZIP export, no filter.
 * - "updates metadata without uploading a binary": a document cannot be
 *   edited.
 * - "locks metadata fields while a save is pending and closes after
 *   success": same.
 * - "shows configured dossier and pending checklist, locates slots and
 *   prefills missing slots": no dossier, and the test needs the Angular
 *   debug API.
 * - "fits 1920/1280/768/390px without workspace overflow" (4 tests):
 *   they check the columns of the grid view.
 * - "supports dark theme and keyboard preview": the preview opens from a
 *   thumbnail, which is not here.
 */

const GROUP_ID = 9
const LOAN_ID = 1452

const codes = [
  '04-COMPROBANTE_DOMICILIO',
  '07-REPORTE_CREDITO_ESPECIAL',
  '08-CARTA_AUTORIZACION_REPORTES',
  '12-CONSTANCIA_SITUACION_FISCAL',
  '13-CARATULA_ESTADO_CUENTA_BANCARIA',
  '15-CONSULTA_SUSTRAE_FIRA',
  '16-RESULTADO_EVALUACION_CAPACIDAD_PAGO',
  '17-AUTORIZACION_CREDITO',
  '18-CONTRATO_CREDITO_FIRMADO',
  '19-CARTA_COMPROMISO_PAGO',
]

// A one-page PDF, written by hand: jsPDF is not a dependency here.
const bytes = Buffer.from(
  [
    '%PDF-1.4',
    '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj',
    '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj',
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj',
    'trailer<</Root 1 0 R>>',
    '%%EOF',
    'SYNTHETIC TEST DOCUMENT',
    '',
  ].join('\n')
)

const loan = {
  id: LOAN_ID,
  accountNo: 'SYNTHETIC-1452',
  loanProductId: 1452,
  loanProductName: 'Synthetic document product',
  clientId: 1452,
  clientName: 'Synthetic borrower',
  clientAccountNo: 'TEST-1452',
  status: {
    id: 100,
    code: 'loanStatusType.submitted.and.pending.approval',
    value: 'Submitted and pending approval',
    pendingApproval: true,
    active: false,
  },
  currency: {
    code: 'USD',
    decimalPlaces: 2,
    displaySymbol: '$',
    inMultiplesOf: 1,
  },
  summary: { totalOutstanding: 0, totalOverdue: 0 },
  timeline: { submittedOnDate: [2026, 1, 1] },
  transactions: [],
  disbursementDetails: [],
  loanType: { id: 1, value: 'Individual' },
  repaymentSchedule: { periods: [] },
  charges: [],
}

interface DocumentRecord {
  id: number
  name: string
  fileName: string
  type: string
  size: number
}

interface DocumentsMock {
  api: MockedFineract
  records: DocumentRecord[]
  /** Methods of the calls that changed a document, in order. */
  writes: string[]
  /** Reads of an attachment, by document id. */
  attachmentReads: number[]
}

const DOCUMENTS = `/loans/${LOAN_ID}/documents`

/** The value of a text part of a multipart body. */
const formField = (body: string, field: string): string | undefined =>
  body.match(new RegExp(`name="${field}"\\r\\n\\r\\n([^\\r]*)`))?.[1]

async function mock(page: Page): Promise<DocumentsMock> {
  const state: DocumentsMock = {
    api: undefined as unknown as MockedFineract,
    records: codes.map((code, index) => ({
      id: index + 1,
      name: `TEST900101HDFXXX09-${code}.pdf`,
      fileName: `TEST900101HDFXXX09-${code}.pdf`,
      type: 'application/pdf',
      size: bytes.length,
    })),
    writes: [],
    attachmentReads: [],
  }
  await seedMockedSession(page)
  state.api = await mockFineract(page, [
    { path: DOCUMENTS, answer: () => ({ json: state.records }) },
    {
      method: 'POST',
      path: DOCUMENTS,
      answer: request => {
        state.writes.push('POST')
        const body = request.postDataBuffer()?.toString('latin1') ?? ''
        const id = Math.max(...state.records.map(record => record.id), 0) + 1
        state.records.push({
          id,
          name: formField(body, 'name') ?? '',
          fileName: body.match(/filename="([^"]+)"/)?.[1] ?? '',
          type: 'application/pdf',
          size: bytes.length,
        })
        return { json: { resourceId: id } }
      },
    },
    {
      method: 'DELETE',
      path: new RegExp(`^${DOCUMENTS}/\\d+$`),
      answer: request => {
        state.writes.push('DELETE')
        const id = Number(new URL(request.url()).pathname.split('/').pop())
        state.records = state.records.filter(record => record.id !== id)
        return { json: { resourceId: id } }
      },
    },
    { path: `/loans/${LOAN_ID}`, answer: { json: loan } },
    // The loan view asks which data tables are registered for loans.
    { path: '/datatables', answer: { json: [] } },
  ])
  // `mockFineract` answers in JSON only, and an attachment is the file
  // itself. This route is added after it, so it is asked first.
  await page.route(`${FINERACT_API}/documents/*/attachment`, async route => {
    const id = Number(new URL(route.request().url()).pathname.split('/').at(-2))
    state.attachmentReads.push(id)
    await route.fulfill({ contentType: 'application/pdf', body: bytes })
  })
  return state
}

async function open(page: Page): Promise<LoanDocumentsTabPage> {
  const documents = new LoanDocumentsTabPage(page, GROUP_ID, LOAN_ID)
  await documents.navigate()
  await expect(documents.documentRows).toHaveCount(codes.length)
  return documents
}

test('previews through the existing service and downloads original bytes and filename', async ({
  page,
}) => {
  const { api, records, attachmentReads } = await mock(page)
  const documents = await open(page)
  const first = records[0]

  await documents.openPreview(first.name)
  await expect(documents.previewPdf).toBeVisible()
  expect(attachmentReads).toEqual([first.id])
  // The viewer shows the bytes the attachment endpoint served.
  const shown = await documents.previewPdf.evaluate(async embed => {
    const response = await fetch((embed as HTMLEmbedElement).src)
    return Array.from(new Uint8Array(await response.arrayBuffer()))
  })
  expect(Buffer.from(shown)).toEqual(bytes)
  await documents.closePreview()

  const waiting = page.waitForEvent('download')
  await documents.download(first.name)
  const download = await waiting
  expect(download.suggestedFilename()).toBe(first.fileName)
  expect(await readFile(await download.path())).toEqual(bytes)
  expect(api.unmatched).toEqual([])
})

test('requires confirmation before deleting and refreshes real response state', async ({
  page,
}) => {
  const state = await mock(page)
  const documents = await open(page)
  const name = state.records[0].name

  const asked = await documents.deleteDocument(name, false)
  expect(asked).toBe(documents.confirmDeleteMessage)
  expect(state.writes).toHaveLength(0)
  await expect(documents.documentRows).toHaveCount(codes.length)

  await documents.deleteDocument(name, true)
  await expect(documents.documentRows).toHaveCount(codes.length - 1)
  await expect(documents.rowByName(name)).toHaveCount(0)
  expect(state.writes).toEqual(['DELETE'])
  expect(state.api.unmatched).toEqual([])
})

test('uploads a file and preserves its original name', async ({ page }) => {
  const state = await mock(page)
  const documents = await open(page)

  await documents.upload('Synthetic upload', {
    name: 'synthetic-a.pdf',
    mimeType: 'application/pdf',
    buffer: bytes,
  })
  await expect(documents.documentRows).toHaveCount(codes.length + 1)
  await expect(documents.rowByName('Synthetic upload')).toContainText(
    'synthetic-a.pdf'
  )
  expect(state.writes).toEqual(['POST'])
  expect(state.api.unmatched).toEqual([])
})
