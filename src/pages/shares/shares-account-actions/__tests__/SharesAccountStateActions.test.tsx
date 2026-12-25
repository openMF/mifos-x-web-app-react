/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type { ReactElement } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { handleCommandsMock } = vi.hoisted(() => ({
  handleCommandsMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  DataTablesApi: class {},
  ShareAccountApi: class {
    handleCommands2 = handleCommandsMock
  },
  GlobalConfigurationApi: class {
    retrieveOneByName = vi.fn().mockResolvedValue({ data: { enabled: true } })
  },
  BusinessDateManagementApi: class {
    getBusinessDate = vi
      .fn()
      .mockResolvedValue({ data: { date: [2026, 12, 7] } })
  },
}))

import ActivateSharesAccount from '../activate-shares-account/ActivateSharesAccount'
import ApproveSharesAccount from '../approve-shares-account/ApproveSharesAccount'
import UndoApprovalSharesAccount from '../undo-approval-shares-account/UndoApprovalSharesAccount'

const clientPage = '/clients/720/general'

const renderAction = (action: string, page: ReactElement) =>
  render(
    <MemoryRouter
      initialEntries={[
        clientPage,
        `/clients/720/shares-accounts/7/actions/${action}`,
      ]}
      initialIndex={1}
    >
      <Routes>
        <Route path={clientPage} element={<div>Client page</div>} />
        <Route
          path="/clients/:clientId/shares-accounts/:sharesAccountId/general"
          element={<div>Share account page</div>}
        />
        <Route
          path={`/clients/:clientId/shares-accounts/:sharesAccountId/actions/${action}`}
          element={
            <>
              {/* stands in for the breadcrumbs, which stay usable while saving */}
              <Link to={clientPage}>Leave</Link>
              {page}
            </>
          }
        />
        <Route path="*" element={<div>Page not found</div>} />
      </Routes>
    </MemoryRouter>
  )

const fineractError = (message: string) => ({
  response: { data: { errors: [{ defaultUserMessage: message }] } },
})

describe('share account Approve, Activate and Undo Approval', () => {
  afterEach(() => {
    cleanup()
    handleCommandsMock.mockReset()
  })

  it('Approve sends the approve command and opens the share account', async () => {
    handleCommandsMock.mockResolvedValue({ data: {} })
    renderAction('Approve', <ApproveSharesAccount />)

    // the date starts as the business date
    await screen.findByDisplayValue('2026-12-07')
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Checked by the branch' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(await screen.findByText('Share account page')).toBeTruthy()
    expect(handleCommandsMock).toHaveBeenCalledWith(
      'share',
      7,
      {
        locale: 'en',
        dateFormat: 'yyyy-MM-dd',
        approvedDate: '2026-12-07',
        note: 'Checked by the branch',
      },
      'approve'
    )
  })

  it('Approve leaves out an empty note', async () => {
    handleCommandsMock.mockResolvedValue({ data: {} })
    renderAction('Approve', <ApproveSharesAccount />)

    await screen.findByDisplayValue('2026-12-07')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await screen.findByText('Share account page')
    expect(handleCommandsMock.mock.calls[0][2]).not.toHaveProperty('note')
  })

  it('Approve Cancel goes back to the page it came from', async () => {
    renderAction('Approve', <ApproveSharesAccount />)

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(await screen.findByText('Client page')).toBeTruthy()
    expect(handleCommandsMock).not.toHaveBeenCalled()
  })

  it('Activate sends the activate command and opens the share account', async () => {
    handleCommandsMock.mockResolvedValue({ data: {} })
    renderAction('Activate', <ActivateSharesAccount />)

    const date = await screen.findByDisplayValue('2026-12-07')
    fireEvent.change(date, { target: { value: '2026-12-08' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(await screen.findByText('Share account page')).toBeTruthy()
    expect(handleCommandsMock).toHaveBeenCalledWith(
      'share',
      7,
      {
        locale: 'en',
        dateFormat: 'yyyy-MM-dd',
        activatedDate: '2026-12-08',
      },
      'activate'
    )
  })

  it('Undo Approval sends the undoapproval command with no fields', async () => {
    handleCommandsMock.mockResolvedValue({ data: {} })
    renderAction('UndoApproval', <UndoApprovalSharesAccount />)

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(await screen.findByText('Share account page')).toBeTruthy()
    expect(handleCommandsMock).toHaveBeenCalledWith(
      'share',
      7,
      {},
      'undoapproval'
    )
  })

  it.each([
    ['Approve', <ApproveSharesAccount />],
    ['Activate', <ActivateSharesAccount />],
    ['UndoApproval', <UndoApprovalSharesAccount />],
  ])(
    '%s shows the error from Fineract and stays on the form',
    async (action, page) => {
      handleCommandsMock.mockRejectedValue(
        fineractError('The date cannot be before the submitted date.')
      )
      renderAction(action, page)

      if (action !== 'UndoApproval') {
        await screen.findByDisplayValue('2026-12-07')
      }
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

      expect(
        await screen.findByText('The date cannot be before the submitted date.')
      ).toBeTruthy()
      expect(screen.queryByText('Share account page')).toBeNull()
      expect(screen.queryByText('Client page')).toBeNull()
    }
  )
  it.each([
    ['Approve', <ApproveSharesAccount />],
    ['Activate', <ActivateSharesAccount />],
    ['UndoApproval', <UndoApprovalSharesAccount />],
  ])(
    '%s does not pull the user back after they leave while saving',
    async (action, page) => {
      let finish: (value: unknown) => void = () => {}
      handleCommandsMock.mockReturnValue(
        new Promise(resolve => {
          finish = resolve
        })
      )
      renderAction(action, page)

      if (action !== 'UndoApproval') {
        await screen.findByDisplayValue('2026-12-07')
      }
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
      expect(handleCommandsMock).toHaveBeenCalled()

      fireEvent.click(screen.getByRole('link', { name: 'Leave' }))
      expect(await screen.findByText('Client page')).toBeTruthy()

      await act(async () => {
        finish({ data: {} })
      })

      expect(screen.getByText('Client page')).toBeTruthy()
      expect(screen.queryByText('Share account page')).toBeNull()
    }
  )
})
