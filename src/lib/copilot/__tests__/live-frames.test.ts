/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import type { CopilotEvent } from '../events'
import { copilotReducer, initialThread, type CopilotThread } from '../reducer'
import { SseParser } from '../sse'
import { V1EventMapper } from '../v1-protocol'

/**
 * Streams recorded from a real gateway (openMF/mcp-mifosx `gateway`, main
 * at a05735b, mock AI) against the public sandbox, on 2026-11-30. They are
 * replayed through the same parser, translator and reducer a live session
 * uses, so a change on either side that breaks the contract fails here.
 *
 * The mock AI understands only keywords, so the answers are raw tool
 * results; the frames around them are production code.
 */
function frames(name: string): string {
  return readFileSync(
    new URL(`./fixtures/live-gateway/${name}.sse`, import.meta.url),
    'utf8'
  )
}

function events(name: string): CopilotEvent[] {
  const parser = new SseParser()
  const mapper = new V1EventMapper()
  const raw = [...parser.push(frames(name)), ...parser.flush()]
  // The stream closes after the last frame, as the transport sees it.
  return [...raw.flatMap(frame => mapper.map(frame)), ...mapper.end()]
}

function ask(thread: CopilotThread, text: string, name: string) {
  let next = copilotReducer(thread, {
    type: 'send',
    text,
    userMessageId: `${name}-q`,
    assistantMessageId: `${name}-a`,
  })
  for (const event of events(name)) {
    next = copilotReducer(next, { type: 'event', event })
  }
  return next
}

const last = (thread: CopilotThread) =>
  thread.messages[thread.messages.length - 1]

describe('a real gateway stream', () => {
  it.each([
    ['client', 'show client 1', 'Read the client record'],
    ['loan', 'show loan 3', 'Read the loan account'],
    ['search', 'find client asha', 'Looked up the client'],
  ])('%s: a finished read with its step and an answer', (name, text, step) => {
    const thread = ask(initialThread, text, name)

    expect(thread.phase).toBe('idle')
    expect(thread.conversationId).toMatch(/^conv-/)
    const answer = last(thread)
    expect(answer.role).toBe('assistant')
    expect(answer.error).toBeUndefined()
    expect(answer.steps).toEqual([
      expect.objectContaining({ label: step, done: true, readOnly: true }),
    ])
    expect(answer.text).toContain('Here is what Mifos X returned')
  })

  it('a write pauses for the officer with every row in the gateway order', () => {
    const thread = ask(initialThread, 'approve loan 1', 'approve')

    expect(thread.phase).toBe('awaitingApproval')
    const card = thread.pendingApproval!
    expect(card.cardId).toMatch(/^card-/)
    expect(card.tool).toBe('mifos_loan_approve')
    expect(card.summary).toBe('Approve Copilot Test Loan for Asha Copilot Test')
    expect(card.rows.map(row => row.label)).toEqual([
      'Client',
      'Loan account',
      'Product',
      'Applied for',
      'Approval date',
    ])
    expect(card.args).toEqual({ approvedOnDate: '30 November 2026', loanId: 1 })
    expect(card.idempotencyKey).toMatch(/^cop-/)
    expect(Number.isNaN(Date.parse(card.expiresAt ?? ''))).toBe(false)
  })

  it('a rejected write ends the turn with nothing pending and no error', () => {
    let thread = ask(initialThread, 'approve loan 1', 'approve')
    thread = copilotReducer(thread, {
      type: 'decide',
      decision: 'reject',
      assistantMessageId: 'reject-a',
    })
    for (const event of events('reject')) {
      thread = copilotReducer(thread, { type: 'event', event })
    }

    expect(thread.phase).toBe('idle')
    expect(thread.pendingApproval).toBeNull()
    expect(thread.decidedApproval).toBeNull()
    expect(last(thread).error).toBeUndefined()
    expect(last(thread).text).toContain('Nothing was executed')
  })

  it('without a model key, the gateway says how to use it', () => {
    const thread = ask(initialThread, 'what can you do', 'fallback')

    expect(thread.phase).toBe('idle')
    expect(last(thread).steps).toEqual([])
    expect(last(thread).text).toContain('mock-LLM mode')
  })
})
