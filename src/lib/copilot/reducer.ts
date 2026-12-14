/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type {
  ApprovalRequest,
  CopilotErrorCode,
  CopilotEvent,
  DisplayCard,
} from './events'
import type { Decision } from './transport'

/**
 * Where the current turn has got to, as one value, so exactly one indicator
 * can be right at a time.
 */
export type TurnPhase =
  /** Nothing in flight. */
  | 'idle'
  /** Asked, and nothing of the answer has arrived yet. */
  | 'thinking'
  /** The answer is arriving. */
  | 'streaming'
  /** Stopped at a write the officer has to approve. */
  | 'awaitingApproval'
  /** The turn ended badly, and the reply says how. */
  | 'error'

/** One step the assistant took, e.g. reading a loan. */
export interface ToolStep {
  id: string
  toolName: string
  label: string
  /** Writes are shown apart from reads: that is what matters on an account. */
  readOnly: boolean
  done: boolean
  durationMs?: number
}

export interface CopilotMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  /** True while the answer is still arriving. */
  streaming: boolean
  /** The model's working notes, kept apart from the answer. */
  reasoning?: string
  reasoningElapsedMs?: number
  steps: ToolStep[]
  cards: DisplayCard[]
  suggestions: string[]
  error?: {
    code: CopilotErrorCode
    message?: string
    retryable: boolean
    /** A decision that may or may not have run; see the RunError event. */
    outcomeUnknown?: boolean
  }
  /** When the question was sent, in epoch ms; shown next to the message. */
  createdAt?: number
  /**
   * Set on the answer to an officer's decision: what was decided, on which
   * card. It shows the decision in the conversation, and lets the panel
   * check in Fineract whether a write whose answer never came did run.
   */
  decision?: { decision: Decision; approval: ApprovalRequest }
}

export interface CopilotThread {
  /** Issued by the gateway on the first turn; sent back on later turns. */
  conversationId?: string
  messages: CopilotMessage[]
  phase: TurnPhase
  /** The write waiting for the officer's decision, if any. */
  pendingApproval: ApprovalRequest | null
  /**
   * The card a decision was made on, kept until that decision settles. If
   * the session expired, the gateway puts the card back, so the panel does
   * too and the officer can decide again after signing in.
   */
  decidedApproval: ApprovalRequest | null
  /** The last question, so a failed turn can offer to ask it again. */
  lastPrompt?: string
}

export type CopilotAction =
  | {
      type: 'send'
      text: string
      userMessageId: string
      assistantMessageId: string
      /** Passed in rather than read here, so the reducer stays pure. */
      sentAt?: number
    }
  | {
      type: 'decide'
      decision: Decision
      assistantMessageId: string
      /** Passed in rather than read here, so the reducer stays pure. */
      decidedAt?: number
    }
  /** The officer pressed stop. */
  | { type: 'cancel' }
  /** Sign-out or user switch: nothing of the previous session survives. */
  | { type: 'reset' }
  | { type: 'event'; event: CopilotEvent }

export const initialThread: CopilotThread = {
  messages: [],
  phase: 'idle',
  pendingApproval: null,
  decidedApproval: null,
}

/** Whether a turn is running, which is what re-entrancy guards mean. */
export const isTurnActive = (phase: TurnPhase): boolean =>
  phase === 'thinking' || phase === 'streaming'

/**
 * The Copilot conversation as a pure function of what happened: the
 * officer's actions and the transport's events. No I/O and no clock, so
 * every rule below is testable with plain values.
 */
export function copilotReducer(
  thread: CopilotThread,
  action: CopilotAction
): CopilotThread {
  switch (action.type) {
    case 'send':
      if (isTurnActive(thread.phase)) return thread
      return {
        ...thread,
        phase: 'thinking',
        // A new question replaces any card still on screen.
        pendingApproval: null,
        decidedApproval: null,
        lastPrompt: action.text,
        messages: [
          ...thread.messages,
          {
            ...emptyMessage(action.userMessageId, 'user'),
            text: action.text,
            createdAt: action.sentAt,
          },
          { ...draft(action.assistantMessageId), createdAt: action.sentAt },
        ],
      }

    case 'decide':
      if (!thread.pendingApproval || isTurnActive(thread.phase)) return thread
      return {
        ...thread,
        phase: 'thinking',
        pendingApproval: null,
        decidedApproval: thread.pendingApproval,
        messages: [
          ...thread.messages,
          {
            ...draft(action.assistantMessageId),
            decision: {
              decision: action.decision,
              approval: thread.pendingApproval,
            },
            createdAt: action.decidedAt,
          },
        ],
      }

    case 'cancel': {
      if (!isTurnActive(thread.phase)) return thread
      // A rejection never runs anything, so stopping it changes nothing.
      if (!thread.decidedApproval || deciding(thread) === 'reject') {
        return { ...finalize(thread), phase: 'idle', decidedApproval: null }
      }
      // Stopping only stops reading: the gateway still carries out a
      // decision it has received. So the answer says the outcome is not
      // known, and the panel checks Fineract, as for a lost connection.
      const stopped = finalize(
        updateDraft(thread, m => ({
          ...m,
          error: {
            code: 'INTERNAL',
            retryable: false,
            outcomeUnknown: true,
          },
        }))
      )
      return { ...stopped, phase: 'idle', decidedApproval: null }
    }

    case 'reset':
      return initialThread

    case 'event':
      return applyEvent(thread, action.event)
  }
}

function applyEvent(thread: CopilotThread, event: CopilotEvent): CopilotThread {
  // Events only ever belong to the turn in flight. Anything arriving after a
  // turn ended (a late frame after stop) is dropped.
  if (!isTurnActive(thread.phase)) return thread

  switch (event.type) {
    case 'RunStarted':
      return thread

    case 'TextMessageContent':
      return {
        ...updateDraft(thread, m => ({ ...m, text: m.text + event.delta })),
        // Whitespace is not the answer arriving: runtimes send it as a
        // keep-alive, and switching on it would flash an empty bubble.
        phase: event.delta.trim() ? 'streaming' : thread.phase,
      }

    case 'ReasoningStart':
      return thread

    case 'ReasoningContent':
      return updateDraft(thread, m => ({
        ...m,
        reasoning: (m.reasoning ?? '') + event.delta,
      }))

    case 'ReasoningEnd':
      return updateDraft(thread, m => ({
        ...m,
        reasoningElapsedMs: event.elapsedMs,
      }))

    case 'ToolCallStart':
      return updateDraft(thread, m => ({
        ...m,
        steps: [
          ...m.steps,
          {
            id: event.toolCallId,
            toolName: event.toolName,
            label: event.label,
            readOnly: event.readOnly,
            done: false,
          },
        ],
      }))

    case 'ToolCallEnd':
      return updateDraft(thread, m => ({
        ...m,
        steps: m.steps.map(step =>
          step.id === event.toolCallId
            ? {
                ...step,
                // Finished steps are worded in the past tense by the gateway.
                label: event.label,
                done: true,
                durationMs: event.durationMs,
              }
            : step
        ),
      }))

    case 'DisplayCard':
      return updateDraft(thread, m => ({
        ...m,
        cards: [...m.cards, event.card],
      }))

    case 'Custom':
      return event.name === 'suggestions'
        ? updateDraft(thread, m => ({ ...m, suggestions: event.value }))
        : thread

    case 'RunFinished': {
      const finished = finalize({
        ...thread,
        conversationId: event.conversationId || thread.conversationId,
      })
      if (event.outcome.type === 'interrupt') {
        return {
          ...finished,
          phase: 'awaitingApproval',
          pendingApproval: event.outcome.approval,
          decidedApproval: null,
        }
      }
      return { ...finished, phase: 'idle', decidedApproval: null }
    }

    case 'RunError': {
      // After a decision, asking again resends the original question, which
      // can raise a second card for a write that may already have run. The
      // gateway may report a retryable failure even after the write ran
      // (its summary turn failed), so nothing after a decision is retryable.
      const afterDecision = thread.decidedApproval !== null
      // A rejection that got no answer still ran nothing: the card simply
      // expires on the gateway. Only an approval's outcome can be unknown.
      const unknown =
        event.outcomeUnknown === true && deciding(thread) !== 'reject'
      const failed = finalize(
        updateDraft(
          {
            ...thread,
            conversationId: event.conversationId || thread.conversationId,
          },
          m => ({
            ...m,
            error: {
              code: event.code,
              message: event.message,
              retryable: event.retryable && !afterDecision,
              ...(unknown ? { outcomeUnknown: true } : {}),
            },
          })
        )
      )
      // Only an expired session gives the card back. On any other error a
      // restored card could already have run, and offering it again would
      // invite a second repayment.
      const restore =
        event.code === 'AUTH_EXPIRED' && thread.decidedApproval
          ? thread.decidedApproval
          : null
      return {
        ...failed,
        phase: 'error',
        pendingApproval: restore ?? failed.pendingApproval,
        decidedApproval: null,
      }
    }
  }
}

/** Close the answer in flight: tidy its text and drop it if it is empty. */
function finalize(thread: CopilotThread): CopilotThread {
  const last = lastMessage(thread)
  if (!last || last.role !== 'assistant' || !last.streaming) return thread

  const suggestions = last.suggestions.length
    ? last.suggestions
    : parseSuggestions(last.text)
  const done: CopilotMessage = {
    ...last,
    text: stripSuggestions(last.text),
    suggestions,
    streaming: false,
  }
  const empty =
    !done.text &&
    !done.reasoning &&
    !done.error &&
    !done.decision &&
    !done.steps.length &&
    !done.cards.length &&
    !done.suggestions.length
  return {
    ...thread,
    messages: empty
      ? thread.messages.slice(0, -1)
      : [...thread.messages.slice(0, -1), done],
  }
}

function updateDraft(
  thread: CopilotThread,
  update: (message: CopilotMessage) => CopilotMessage
): CopilotThread {
  const last = lastMessage(thread)
  if (!last || last.role !== 'assistant' || !last.streaming) return thread
  return {
    ...thread,
    messages: [...thread.messages.slice(0, -1), update(last)],
  }
}

/** The decision the running turn is answering, if it is answering one. */
function deciding(thread: CopilotThread): Decision | undefined {
  return thread.decidedApproval
    ? lastMessage(thread)?.decision?.decision
    : undefined
}

function lastMessage(thread: CopilotThread): CopilotMessage | undefined {
  return thread.messages[thread.messages.length - 1]
}

function draft(id: string): CopilotMessage {
  return { ...emptyMessage(id, 'assistant'), streaming: true }
}

function emptyMessage(
  id: string,
  role: CopilotMessage['role']
): CopilotMessage {
  return {
    id,
    role,
    text: '',
    streaming: false,
    steps: [],
    cards: [],
    suggestions: [],
  }
}

const SUGGEST_BLOCK = /```suggest\s*([\s\S]*?)```/gi

/**
 * Follow-up questions a model wrote into a fenced ```suggest block, one per
 * line. Only suggestions are read from prose: approvals arrive solely as
 * gateway-built events, so text that merely looks like a card stays text.
 */
export function parseSuggestions(text: string): string[] {
  const suggestions: string[] = []
  for (const match of text.matchAll(SUGGEST_BLOCK)) {
    for (const line of match[1].split('\n')) {
      const item = line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()
      if (item) suggestions.push(item)
    }
  }
  return suggestions
}

function stripSuggestions(text: string): string {
  return text
    .replace(SUGGEST_BLOCK, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
