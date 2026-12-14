/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import { MessageList } from '@/components/copilot/MessageList'
import { RecordDetails } from '@/components/copilot/RecordDetails'
import { copilotReducer, type CopilotThread } from '@/lib/copilot'
import {
  approved,
  loanSummary,
  rejected,
  modelRefused,
  rateLimited,
  replay,
  writeCard,
  type ScriptedTurn,
} from '@/lib/copilot/recordings'

const ASK = 'Summarise loan 000004521'
const REPAY = 'Record a repayment of 1,500'

function renderThread(thread: CopilotThread, newFrom?: string) {
  const onAsk = vi.fn()
  render(<MessageList thread={thread} onAsk={onAsk} newFrom={newFrom} />)
  return onAsk
}

const turns = (...list: ScriptedTurn[]) => replay(list)

describe('MessageList', () => {
  it('says it is thinking before anything arrives, without an expander that opens nothing', () => {
    renderThread(replay([{ ask: ASK, frames: loanSummary() }], { last: 0 }))

    expect(screen.getByText('Thinking')).toBeTruthy()
    expect(screen.queryByRole('button', { expanded: true })).toBeNull()
  })

  it('shows the answer without the suggest block, and its follow-ups as buttons', () => {
    const onAsk = renderThread(turns({ ask: ASK, frames: loanSummary() }))

    expect(screen.getByText(ASK)).toBeTruthy()
    expect(screen.queryByText(/```suggest/)).toBeNull()
    fireEvent.click(
      screen.getByRole('button', { name: 'Show the repayment schedule' })
    )
    expect(onAsk).toHaveBeenCalledWith('Show the repayment schedule')
  })

  it("shows the gateway's own wording for an error, and offers to ask again when it may work", () => {
    const onAsk = renderThread(turns({ ask: ASK, frames: rateLimited() }))

    const alert = screen.getByRole('alert')
    // Busy is a wait, not a failure: calm, with a short title to scan.
    expect(alert.dataset.tone).toBe('wait')
    expect(alert.textContent).toContain('Busy right now')
    expect(alert.textContent).toContain('That was a lot of questions at once.')
    fireEvent.click(screen.getByRole('button', { name: 'Ask again' }))
    expect(onAsk).toHaveBeenCalledWith(ASK)
  })

  it('does not offer to ask again when waiting will not help', () => {
    renderThread(turns({ ask: ASK, frames: modelRefused() }))

    const alert = screen.getByRole('alert')
    expect(alert.dataset.tone).toBe('blocked')
    expect(alert.textContent).toContain('Retrying will not help')
    expect(screen.queryByRole('button', { name: 'Ask again' })).toBeNull()
  })

  it('asks for a decision on a waiting write, with every value it will send', () => {
    const onDecide = vi.fn()
    render(
      <MessageList
        thread={turns({ ask: REPAY, frames: writeCard('repayment', 'card-1') })}
        onAsk={vi.fn()}
        onDecide={onDecide}
      />
    )

    const card = screen.getByRole('region', {
      name: 'Record repayment on Small Business Loan for Rajesh Kumar',
    })
    // The amount is the value that must not be misread.
    const amounts = [...card.querySelectorAll('[data-money]')].map(
      row => row.textContent
    )
    expect(amounts.some(text => /1,500/.test(text ?? ''))).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(onDecide).toHaveBeenCalledWith('approve')
  })

  it('offers a new decision when the gateway restores the card after expired auth', () => {
    const sent = replay(
      [
        { ask: REPAY, frames: writeCard('repayment', 'card-1') },
        { decide: 'approve', frames: [] },
      ],
      { last: 0 }
    )
    const restored = copilotReducer(sent, {
      type: 'event',
      event: { type: 'RunError', code: 'AUTH_EXPIRED', retryable: false },
    })
    expect(restored.phase).toBe('error')
    const onDecide = vi.fn()
    render(
      <MessageList thread={restored} onAsk={vi.fn()} onDecide={onDecide} />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(onDecide).toHaveBeenCalledWith('approve')
  })

  it('keeps large JSON identifiers exact', () => {
    const { rerender } = render(
      <RecordDetails
        code={'{"id":9007199254740991}'}
        isIncomplete={false}
        language="json"
      />
    )
    expect(screen.getByText('9007199254740991')).toBeTruthy()
    rerender(
      <RecordDetails
        code={'{"id":9007199254740993}'}
        isIncomplete={false}
        language="json"
      />
    )
    expect(screen.queryByText('9007199254740992')).toBeNull()
    expect(screen.queryByText('Record details')).toBeNull()
  })

  it('shows the decision where the question would be, as its own step', () => {
    renderThread(
      turns(
        { ask: REPAY, frames: writeCard('repayment', 'card-1') },
        { decide: 'reject', frames: rejected() }
      )
    )

    expect(
      screen.getByText(
        'Rejected: Record repayment on Small Business Loan for Rajesh Kumar'
      )
    ).toBeTruthy()
    expect(screen.getByText('Nothing was changed.')).toBeTruthy()
    // Not "2 of 2" answers to the question that raised the card.
    expect(screen.queryByText(/2 of 2/)).toBeNull()
  })

  it('shows the receipt the gateway sends after a confirmed write', () => {
    renderThread(
      turns(
        { ask: REPAY, frames: writeCard('repayment', 'card-1') },
        { decide: 'approve', frames: approved('repayment') }
      )
    )

    const receipt = screen
      .getByRole('heading', {
        name: 'Loan updated',
      })
      .closest('section')!
    expect(receipt.textContent).toContain('Loan account')
    expect(receipt.textContent).toContain('000004521')
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('asks the officer to check the account, not to retry, when a decision got no answer', () => {
    const sent = replay(
      [
        { ask: REPAY, frames: writeCard('repayment', 'card-1') },
        { decide: 'approve', frames: [] },
      ],
      { last: 0 }
    )
    // What the transport reports when a decision's stream dies unanswered.
    renderThread(
      copilotReducer(sent, {
        type: 'event',
        event: {
          type: 'RunError',
          code: 'INTERNAL',
          retryable: false,
          outcomeUnknown: true,
        },
      })
    )

    expect(screen.getByRole('alert').textContent).toContain(
      'Check the account before you try again.'
    )
    expect(screen.queryByRole('button', { name: 'Ask again' })).toBeNull()
  })

  it('puts "New" above the question whose answer arrived while the panel was closed', () => {
    const thread = turns(
      { ask: ASK, frames: loanSummary() },
      { ask: REPAY, frames: rateLimited() }
    )
    renderThread(thread, thread.messages[3].id)

    const divider = screen.getByRole('separator', { name: 'New' })
    const order = (node: Node) =>
      divider.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING
    expect(order(screen.getByText(ASK))).toBe(0)
    expect(order(screen.getByText(REPAY))).not.toBe(0)
  })

  it('shows no "New" divider when nothing arrived unseen', () => {
    renderThread(turns({ ask: ASK, frames: loanSummary() }))

    expect(screen.queryByRole('separator', { name: 'New' })).toBeNull()
  })

  it('checks Fineract when an approval got no answer, and says what it found', async () => {
    const sent = replay(
      [
        { ask: REPAY, frames: writeCard('repayment', 'card-1') },
        { decide: 'approve', frames: [] },
      ],
      { last: 0 }
    )
    const lost = copilotReducer(sent, {
      type: 'event',
      event: {
        type: 'RunError',
        code: 'INTERNAL',
        retryable: false,
        outcomeUnknown: true,
      },
    })
    const verify = vi.fn().mockResolvedValue({ status: 'notRun', clientId: 12 })
    const onAsk = vi.fn()
    render(
      <MemoryRouter>
        <MessageList thread={lost} onAsk={onAsk} verifyDecision={verify} />
      </MemoryRouter>
    )

    expect(await screen.findByText(/It may still go through/)).toBeTruthy()
    expect(verify).toHaveBeenCalledWith(
      expect.objectContaining({ cardId: 'card-1' })
    )
    expect(
      screen.getByRole('link', { name: 'Open the client' }).getAttribute('href')
    ).toBe('/clients/12/general')
    expect(screen.queryByRole('button', { name: 'Ask again' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }))
    expect(verify).toHaveBeenCalledTimes(2)
    expect(onAsk).not.toHaveBeenCalled()
  })
})
