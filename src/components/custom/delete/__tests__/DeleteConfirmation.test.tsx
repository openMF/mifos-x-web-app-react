/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type { ReactElement } from 'react'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { deleteMock, toastError } = vi.hoisted(() => ({
  deleteMock: vi.fn(),
  toastError: vi.fn(),
}))

vi.mock('sonner', () => ({ toast: { error: toastError } }))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  AccountingClosureApi: class {
    retreiveClosure = vi.fn().mockResolvedValue({ data: { id: 7 } })
    deleteGLClosure = deleteMock
  },
  AccountingRulesApi: class {
    retreiveAccountingRule = vi.fn().mockResolvedValue({ data: { id: 7 } })
    deleteAccountingRule = deleteMock
  },
  MappingFinancialActivitiesToAccountsApi: class {
    retreive = vi.fn().mockResolvedValue({ data: { id: 7 } })
    deleteGLAccount = deleteMock
  },
  UserGeneratedDocumentsApi: class {
    retrieveOne30 = vi.fn().mockResolvedValue({ data: { id: 7 } })
    deleteTemplate = deleteMock
  },
  PaymentTypeApi: class {
    getAllPaymentTypes = vi
      .fn()
      .mockResolvedValue({ data: [{ id: 7, name: 'Cash' }] })
    deleteCode1 = deleteMock
  },
}))

import ViewAccountingRules from '@/pages/accounting/accounting-rules/ViewAccountingRules'
import ViewClosure from '@/pages/accounting/closing-entries/ViewClosure'
import ViewFinancialActivityMappings from '@/pages/accounting/financial-activity-mappings/ViewFinancialActivityMappings'
import PaymentTypes from '@/pages/organization/payment-types/PaymentTypes'
import ViewTemplates from '@/pages/templates/ViewTemplates'

const pages: [string, ReactElement][] = [
  ['closing entry', <ViewClosure />],
  ['accounting rule', <ViewAccountingRules />],
  ['financial activity mapping', <ViewFinancialActivityMappings />],
  ['template', <ViewTemplates />],
  ['payment type', <PaymentTypes />],
]

const clickDelete = async (page: ReactElement) => {
  render(
    <MemoryRouter initialEntries={['/records/7']}>
      <Routes>
        <Route path="/records/:id" element={page} />
        <Route path="*" element={<div>List page</div>} />
      </Routes>
    </MemoryRouter>
  )
  fireEvent.click(await screen.findByRole('button', { name: /delete/i }))
}

describe.each(pages)('deleting a %s', (_name, page) => {
  afterEach(() => {
    cleanup()
    deleteMock.mockReset()
    toastError.mockReset()
  })

  it('asks for confirmation before deleting anything', async () => {
    await clickDelete(page)

    expect(screen.getByRole('alertdialog')).toBeTruthy()
    expect(deleteMock).not.toHaveBeenCalled()
  })

  it('keeps the record when the user cancels', async () => {
    await clickDelete(page)

    const dialog = screen.getByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: /cancel/i }))

    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(deleteMock).not.toHaveBeenCalled()
  })

  it('deletes the record once the user confirms', async () => {
    deleteMock.mockResolvedValue({ data: {} })
    await clickDelete(page)

    const dialog = screen.getByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: /delete/i }))

    expect(deleteMock).toHaveBeenCalledExactlyOnceWith(7)
  })

  it('shows why Fineract refused to delete', async () => {
    const reason = 'The latest closure must be deleted first.'
    deleteMock.mockRejectedValue({
      isAxiosError: true,
      response: { data: { errors: [{ defaultUserMessage: reason }] } },
    })
    await clickDelete(page)

    const dialog = screen.getByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: /delete/i }))

    await waitFor(() => expect(toastError).toHaveBeenCalledWith(reason))
    expect(screen.queryByText('List page')).toBeNull()
  })

  it('shows a general message when the failure gives no reason', async () => {
    deleteMock.mockRejectedValue(new Error('Network Error'))
    await clickDelete(page)

    const dialog = screen.getByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: /delete/i }))

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        'Could not delete this item. Please try again.'
      )
    )
  })
})
