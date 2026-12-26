/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApprovalCard } from '@/components/copilot/ApprovalCard'
import type { ApprovalRequest } from '@/lib/copilot'

const NOW = new Date('2026-11-30T10:00:00Z')

const card = (expiresInSeconds: number): ApprovalRequest => ({
  cardId: 'card-1',
  tool: 'mifos_loan_approve',
  args: { loanId: 1, approvedOnDate: '30 November 2026' },
  rows: [
    { label: 'Client', value: 'Asha Copilot Test' },
    { label: 'Applied for', value: 'USD 1,500.00' },
  ],
  summary: 'Approve Copilot Test Loan for Asha Copilot Test',
  idempotencyKey: 'cop-123',
  expiresAt: new Date(NOW.getTime() + expiresInSeconds * 1000).toISOString(),
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function renderCard(approval: ApprovalRequest) {
  const onDecide = vi.fn()
  const onAskAgain = vi.fn()
  render(
    <ApprovalCard
      approval={approval}
      onDecide={onDecide}
      onAskAgain={onAskAgain}
    />
  )
  return { onDecide, onAskAgain }
}

describe('ApprovalCard', () => {
  it('takes focus on its heading, never on Confirm', () => {
    vi.useFakeTimers({ now: NOW })
    renderCard(card(300))

    expect(document.activeElement?.tagName).toBe('H3')
    expect(document.activeElement?.textContent).toBe(
      'Approve Copilot Test Loan for Asha Copilot Test'
    )
    // Enter on the focused heading does nothing.
    fireEvent.keyDown(document.activeElement!, { key: 'Enter' })
  })

  it('shows every value, the amount marked, the reference and the time left', () => {
    vi.useFakeTimers({ now: NOW })
    renderCard(card(245))

    expect(
      screen.getByText('USD 1,500.00').closest('[data-money]')
    ).not.toBeNull()
    expect(screen.getByText('Asha Copilot Test').closest('[data-money]')).toBe(
      null
    )
    expect(screen.getByText('Reference cop-123')).toBeTruthy()
    expect(screen.getByText('4:05 left')).toBeTruthy()
  })

  it('sends one decision, however often the buttons are pressed', () => {
    vi.useFakeTimers({ now: NOW })
    const { onDecide } = renderCard(card(300))

    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }))

    expect(onDecide).toHaveBeenCalledTimes(1)
    expect(onDecide).toHaveBeenCalledWith('approve')
  })

  it('cannot be decided once it has expired, and offers to ask again', () => {
    vi.useFakeTimers({ now: NOW })
    const { onDecide, onAskAgain } = renderCard(card(2))

    act(() => vi.advanceTimersByTime(3000))

    expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull()
    expect(
      screen.getByText('This confirmation has expired. Nothing was changed.')
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ask again' }))
    expect(onAskAgain).toHaveBeenCalledOnce()
    expect(onDecide).not.toHaveBeenCalled()
  })
})
