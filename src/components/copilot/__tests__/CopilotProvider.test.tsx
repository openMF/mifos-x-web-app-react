/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { act, cleanup, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { CopilotState } from '@/components/copilot/copilot-context'
import { CopilotProvider } from '@/components/copilot/CopilotProvider'
import { useCopilotActions, useCopilotState } from '@/hooks/use-copilot'
import type { ApprovalRequest, CopilotEvent } from '@/lib/copilot'

// The gateway, fed by hand: each test says exactly what arrives and when.
const gateway = vi.hoisted(() => {
  let waiting: ((event: CopilotEvent | null) => void) | null = null
  const queued: (CopilotEvent | null)[] = []
  async function* stream(): AsyncGenerator<CopilotEvent> {
    while (true) {
      const next = queued.length
        ? queued.shift()!
        : await new Promise<CopilotEvent | null>(r => (waiting = r))
      if (next === null) return
      yield next
    }
  }
  return {
    stream,
    send(event: CopilotEvent | null) {
      const resolve = waiting
      waiting = null
      if (resolve) resolve(event)
      else queued.push(event)
    },
    clear() {
      queued.length = 0
      waiting = null
    },
  }
})

vi.mock('@/lib/copilot', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/copilot')>()),
  createCopilotTransport: () => ({
    chat: () => gateway.stream(),
    decide: () => gateway.stream(),
  }),
}))

const auth = vi.hoisted(() => ({ isAuthenticated: true }))
// Fineract as the outcome check sees it, set by each test.
const fineract = vi.hoisted(() => ({
  loans: [] as unknown[],
  loan: vi.fn(),
  clientLoans: vi.fn(),
}))
vi.mock('@/lib/copilot/fineract-outcome-source', () => ({
  fineractOutcomeSource: () => ({
    loan: fineract.loan,
    clientLoans: fineract.clientLoans,
  }),
}))

vi.mock('@/app/hook', () => ({
  useAppSelector: <T,>(select: (state: { auth: typeof auth }) => T) =>
    select({ auth }),
}))

const APPROVAL: ApprovalRequest = {
  cardId: 'card-1',
  tool: 'make_repayment',
  args: { loanId: 4521, amount: 1500 },
  rows: [{ label: 'Amount', value: '1,500.00' }],
  summary: 'Record repayment of 1,500.00 on loan 000004521',
}

let latest: {
  state: CopilotState
  actions: ReturnType<typeof useCopilotActions>
}

/** Reads the provider, and can be taken away like the panel. */
function Probe() {
  latest = { state: useCopilotState(), actions: useCopilotActions() }
  return null
}

function App({ path = '/clients/3/general' }: { path?: string }) {
  const [panel, setPanel] = useState(true)
  showPanel = setPanel
  return (
    // On a client's page, so an approved write can redraw it.
    <MemoryRouter initialEntries={[path]}>
      <CopilotProvider>{panel && <Probe />}</CopilotProvider>
    </MemoryRouter>
  )
}
let showPanel: (shown: boolean) => void

/** Lets the stream's promises run, so dispatched events land. */
const settle = () => act(async () => await new Promise(r => setTimeout(r, 0)))

async function answer(...events: CopilotEvent[]) {
  for (const event of events) gateway.send(event)
  gateway.send(null)
  await settle()
}

const replyEvents: CopilotEvent[] = [
  { type: 'RunStarted' },
  { type: 'TextMessageContent', delta: 'Loan 000004521 is on schedule.' },
  { type: 'RunFinished', outcome: { type: 'success' } },
]

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => hidden,
  })
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  fineract.loan.mockReset()
  fineract.clientLoans.mockReset()
  gateway.clear()
  auth.isAuthenticated = true
  document.title = 'Mifos X'
  render(<App />)
})

afterEach(() => {
  cleanup()
  setHidden(false)
})

describe('CopilotProvider', () => {
  it('keeps a reply arriving while the panel is closed, and says where it starts', async () => {
    act(() => latest.actions.setOpen(true))
    act(() => void latest.actions.send('How is loan 4521?'))
    act(() => latest.actions.setOpen(false))
    await answer(...replyEvents)

    const { thread, unread, newFrom } = latest.state
    expect(thread.phase).toBe('idle')
    expect(unread).toBe(true)
    expect(newFrom).toBe(thread.messages[1].id)
    expect(screen.getByText('Reply ready')).toBeTruthy()

    act(() => latest.actions.setOpen(true))
    expect(latest.state.unread).toBe(false)
    // "New" stays while the officer reads; the next question clears it.
    expect(latest.state.newFrom).toBe(thread.messages[1].id)
    act(() => void latest.actions.send('And its schedule?'))
    expect(latest.state.newFrom).toBeNull()
  })

  it('keeps the conversation and the unsent question when the panel goes away', async () => {
    act(() => void latest.actions.send('How is loan 4521?'))
    act(() => latest.actions.setDraft('Show the sched'))
    act(() => showPanel(false))
    await answer(...replyEvents)
    act(() => showPanel(true))

    expect(latest.state.thread.messages.map(m => m.text)).toEqual([
      'How is loan 4521?',
      'Loan 000004521 is on schedule.',
    ])
    expect(latest.state.draft).toBe('Show the sched')
  })

  it('marks nothing when the panel was open for the reply', async () => {
    act(() => latest.actions.setOpen(true))
    act(() => void latest.actions.send('How is loan 4521?'))
    await answer(...replyEvents)

    expect(latest.state.unread).toBe(false)
    expect(latest.state.newFrom).toBeNull()
  })

  it('marks nothing for a turn stopped before anything came', async () => {
    act(() => void latest.actions.send('How is loan 4521?'))
    act(() => latest.actions.stop())
    await settle()

    expect(latest.state.unread).toBe(false)
    expect(latest.state.newFrom).toBeNull()
  })

  it('says a confirmation is waiting, even when it came with no text', async () => {
    act(() => void latest.actions.send('Record a repayment of 1,500'))
    await answer(
      { type: 'RunStarted' },
      {
        type: 'RunFinished',
        outcome: { type: 'interrupt', approval: APPROVAL },
      }
    )

    expect(latest.state.thread.phase).toBe('awaitingApproval')
    expect(latest.state.unread).toBe(true)
    expect(screen.getByText('Your confirmation is needed')).toBeTruthy()
  })

  it('marks the tab title while the officer is in another tab', async () => {
    act(() => latest.actions.setOpen(true))
    act(() => void latest.actions.send('How is loan 4521?'))
    setHidden(true)
    await answer(...replyEvents)
    expect(document.title).toBe('● Mifos X')

    act(() => setHidden(false))
    expect(document.title).toBe('Mifos X')
  })

  it('leaves nothing behind on sign-out, not even an unsent question', async () => {
    act(() => latest.actions.setOpen(true))
    act(() => void latest.actions.send('How is loan 4521?'))
    act(() => latest.actions.setOpen(false))
    await answer(...replyEvents)
    act(() => latest.actions.setDraft('Show the sched'))

    auth.isAuthenticated = false
    act(() => showPanel(false))
    act(() => showPanel(true))

    expect(latest.state.thread.messages).toEqual([])
    expect(latest.state.draft).toBe('')
    expect(latest.state.unread).toBe(false)
    expect(latest.state.newFrom).toBeNull()
    expect(latest.state.open).toBe(false)
  })

  describe('decisions', () => {
    const REPAY: ApprovalRequest = {
      cardId: 'card-9',
      tool: 'mifos_loan_repayment',
      args: {
        loanId: 3,
        transactionAmount: 300,
        transactionDate: '30 November 2026',
      },
      rows: [{ label: 'Repayment amount', value: 'USD 300.00' }],
      summary: 'Record repayment of 300.00 on loan 000000003',
    }
    const repayment = (id: number) => ({
      id,
      repayment: true,
      reversed: false,
      amount: 300,
      date: [2026, 11, 30],
    })
    const loanWith = (...ids: number[]) => ({
      clientId: 3,
      pendingApproval: false,
      waitingForDisbursal: false,
      active: true,
      transactions: ids.map(repayment),
    })

    async function cardWaiting() {
      act(() => void latest.actions.send('Record a repayment of 300'))
      await answer(
        { type: 'RunStarted' },
        { type: 'RunFinished', outcome: { type: 'interrupt', approval: REPAY } }
      )
    }

    it('waits for the baseline and sends a decision once', async () => {
      let finishBaseline!: (snapshot: ReturnType<typeof loanWith>) => void
      fineract.loan.mockReturnValueOnce(
        new Promise(resolve => {
          finishBaseline = resolve
        })
      )
      await cardWaiting()

      let first = { sent: false }
      let second = { sent: true }
      act(() => {
        first = latest.actions.decide('approve')
        second = latest.actions.decide('approve')
      })

      expect(first.sent).toBe(true)
      expect(second.sent).toBe(false)
      expect(latest.state.thread.pendingApproval).toEqual(REPAY)
      await act(async () => {
        finishBaseline(loanWith())
      })
      expect(latest.state.thread.pendingApproval).toBeNull()
    })

    it('draws the record page afresh after an approved write goes through', async () => {
      fineract.loan.mockResolvedValue(loanWith())
      await cardWaiting()
      const before = latest.state.pageVersion

      await act(async () => void latest.actions.decide('approve'))
      await answer(
        { type: 'RunStarted' },
        { type: 'TextMessageContent', delta: 'Recorded.' },
        { type: 'RunFinished', outcome: { type: 'success' } }
      )

      expect(latest.state.pageVersion).toBe(before + 1)
    })

    it.each(['/clients/3/edit', '/clients/3/fixed-deposits/create'])(
      'does not refresh the form at %s after an approval',
      async path => {
        cleanup()
        render(<App path={path} />)
        fineract.loan.mockResolvedValue(loanWith())
        await cardWaiting()

        const before = latest.state.pageVersion
        await act(async () => void latest.actions.decide('approve'))
        await answer(
          { type: 'RunStarted' },
          { type: 'RunFinished', outcome: { type: 'success' } }
        )

        expect(latest.state.pageVersion).toBe(before)
      }
    )

    it('leaves the page alone after a rejection', async () => {
      fineract.loan.mockResolvedValue(loanWith())
      await cardWaiting()
      const before = latest.state.pageVersion

      act(() => void latest.actions.decide('reject'))
      await answer(
        { type: 'RunStarted' },
        { type: 'TextMessageContent', delta: 'Nothing was executed.' },
        { type: 'RunFinished', outcome: { type: 'success' } }
      )

      expect(latest.state.pageVersion).toBe(before)
    })

    it('tells this repayment from an earlier one of the same amount', async () => {
      // Repayment 7 was there when the card was shown.
      fineract.loan.mockResolvedValueOnce(loanWith(7))
      await cardWaiting()
      await settle()

      fineract.loan.mockResolvedValueOnce(loanWith(7))
      expect(await latest.actions.verifyDecision(REPAY)).toEqual({
        status: 'notRun',
        clientId: 3,
      })

      const before = latest.state.pageVersion
      fineract.loan.mockResolvedValueOnce(loanWith(7, 8))
      await act(async () => {
        expect(await latest.actions.verifyDecision(REPAY)).toEqual({
          status: 'ran',
          clientId: 3,
          detail: '8',
        })
      })
      expect(latest.state.pageVersion).toBe(before + 1)
    })

    it('says it cannot tell when Fineract cannot be read', async () => {
      fineract.loan.mockRejectedValue(new Error('offline'))
      await cardWaiting()
      await settle()

      expect(await latest.actions.verifyDecision(REPAY)).toEqual({
        status: 'unknown',
      })
    })
  })
})
