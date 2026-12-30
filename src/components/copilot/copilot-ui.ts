/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type {
  CopilotErrorCode,
  CopilotMessage,
  CopilotThread,
  TurnPhase,
} from '@/lib/copilot'
// The reducer module, not the package index: the index reads the deployment
// config on load, which this file (and its tests) must not depend on.
import { isTurnActive } from '@/lib/copilot/reducer'

/** Any one of these lets an officer see the Copilot. */
export const COPILOT_PERMISSIONS = [
  'ALL_FUNCTIONS',
  'USE_MCP_TOOLS',
  'READ_COPILOT',
] as const

/**
 * Whether to offer the Copilot to the signed-in officer.
 *
 * This only decides whether the button is shown. What the assistant can do is
 * decided by Fineract, which checks the officer's own credential on every
 * call. The permissions are stored at sign-in, for both password and OIDC;
 * only a session signed in before they were stored lacks them, and hiding the
 * button then would hide it from everyone, so it is shown.
 */
export function canUseCopilot(enabled: boolean, permissions: unknown): boolean {
  if (!enabled) return false
  if (!Array.isArray(permissions)) return true
  return permissions.some(permission =>
    (COPILOT_PERMISSIONS as readonly unknown[]).includes(permission)
  )
}

export type CopilotErrorKey =
  | 'errors.timedOut'
  | 'errors.streamFailed'
  | 'errors.sessionExpired'
  | 'errors.permissionDenied'
  | 'errors.rateLimited'
  | 'errors.toolFailed'
  | 'errors.decisionUnconfirmed'

/**
 * The translated message for an error the gateway did not describe itself.
 * The browser's own wording ("Failed to fetch") is never shown: it tells an
 * officer nothing they can act on.
 *
 * A decision whose outcome is unknown gets its own message: "Please try
 * again" would lead the officer to ask afresh and raise a second card for a
 * payment that may already have been made.
 */
export function errorMessageKey(
  code: CopilotErrorCode,
  outcomeUnknown = false
): CopilotErrorKey {
  if (outcomeUnknown) return 'errors.decisionUnconfirmed'
  switch (code) {
    case 'LLM_UNAVAILABLE':
      return 'errors.timedOut'
    case 'AUTH_EXPIRED':
      return 'errors.sessionExpired'
    case 'PERMISSION_DENIED':
      return 'errors.permissionDenied'
    case 'RATE_LIMITED':
      return 'errors.rateLimited'
    case 'TOOL_FAILED':
      return 'errors.toolFailed'
    default:
      return 'errors.streamFailed'
  }
}

/**
 * How serious an error is, which sets how it looks. Waiting will fix a
 * busy or slow service, so it is not shown as a failure; signing in fixes an
 * expired session; anything else is a real stop.
 */
export type ErrorTone = 'wait' | 'signIn' | 'blocked'

export type CopilotErrorTitleKey =
  | 'errorTitle.busy'
  | 'errorTitle.modelUnavailable'
  | 'errorTitle.stepFailed'
  | 'errorTitle.sessionExpired'
  | 'errorTitle.notAllowed'
  | 'errorTitle.failed'

/** The tone and short title for an error, from its code and the gateway's verdict. */
export function errorPresentation(
  code: CopilotErrorCode,
  retryable: boolean
): { tone: ErrorTone; titleKey: CopilotErrorTitleKey } {
  const tone: ErrorTone = retryable ? 'wait' : 'blocked'
  switch (code) {
    case 'AUTH_EXPIRED':
      return { tone: 'signIn', titleKey: 'errorTitle.sessionExpired' }
    case 'RATE_LIMITED':
      return { tone: 'wait', titleKey: 'errorTitle.busy' }
    case 'LLM_UNAVAILABLE':
      return { tone, titleKey: 'errorTitle.modelUnavailable' }
    case 'TOOL_FAILED':
      return { tone, titleKey: 'errorTitle.stepFailed' }
    case 'PERMISSION_DENIED':
      return { tone: 'blocked', titleKey: 'errorTitle.notAllowed' }
    default:
      return { tone, titleKey: 'errorTitle.failed' }
  }
}

/**
 * The part of an answer to show. While it streams, a ```suggest block the
 * model is still writing is hidden: it becomes the chips once the answer is
 * finished, and should never flash up as raw text.
 */
export function visibleText(text: string, streaming: boolean): string {
  if (!streaming) return text
  const fence = text.search(/```suggest\b/i)
  return (fence === -1 ? text : text.slice(0, fence)).trimEnd()
}

/** Whole seconds for "Thought for N s", never shown as zero. */
export function elapsedSeconds(ms: number): number {
  return Math.max(1, Math.round(ms / 1000))
}

/**
 * One question and every answer it got: asking again adds a branch. A turn
 * that answers an officer's decision has no question; its answer carries
 * the decision instead.
 */
export interface Turn {
  question?: CopilotMessage
  answers: CopilotMessage[]
}

/**
 * Groups the conversation into turns. The same question asked again right
 * after its answer, by "Ask again" or retyped, becomes another branch of
 * that turn rather than a repeat of the question.
 */
export function groupTurns(messages: CopilotMessage[]): Turn[] {
  const turns: Turn[] = []
  for (const message of messages) {
    const last = turns[turns.length - 1]
    if (message.role === 'assistant') {
      // The answer to a decision is a step of its own, not another answer
      // to the question that raised the card.
      if (last && !message.decision) last.answers.push(message)
      else turns.push({ answers: [message] })
    } else if (
      last?.question?.text === message.text &&
      last.answers.length > 0 &&
      !last.answers[last.answers.length - 1].streaming
    ) {
      continue
    } else {
      turns.push({ question: message, answers: [] })
    }
  }
  return turns
}

/**
 * Where the panel sits: floating above its button, docked to the right edge,
 * or filling the screen. Phones always get the whole screen.
 */
export const DISPLAY_MODES = ['floating', 'docked', 'fullscreen'] as const
export type DisplayMode = (typeof DISPLAY_MODES)[number]

export function isDisplayMode(value: unknown): value is DisplayMode {
  return (DISPLAY_MODES as readonly unknown[]).includes(value)
}

/**
 * Whether a turn just left the officer something to read: it finished,
 * failed, or stopped to ask for a confirmation. Shown on the closed launcher
 * as an unread dot.
 */
export function replyArrived(previous: TurnPhase, next: TurnPhase): boolean {
  return isTurnActive(previous) && !isTurnActive(next)
}

/**
 * What the closed launcher says. A confirmation waiting outranks everything:
 * it expires, and nothing else here does.
 */
export type LauncherStatus =
  | 'idle'
  | 'working'
  | 'replying'
  | 'ready'
  | 'approval'
  | 'error'

export function launcherStatus({
  phase,
  unread,
  approvalPending,
}: {
  phase: TurnPhase
  unread: boolean
  approvalPending: boolean
}): LauncherStatus {
  if (phase === 'awaitingApproval' && approvalPending) return 'approval'
  if (phase === 'thinking') return 'working'
  if (phase === 'streaming') return 'replying'
  if (!unread) return 'idle'
  return phase === 'error' ? 'error' : 'ready'
}

/**
 * Whole seconds until a confirmation expires, never below zero. Undefined
 * when the gateway gave no expiry, or one that is not a date.
 */
export function secondsLeft(
  expiresAt: string | undefined,
  now: number
): number | undefined {
  if (!expiresAt) return undefined
  const at = Date.parse(expiresAt)
  if (Number.isNaN(at)) return undefined
  return Math.max(0, Math.ceil((at - now) / 1000))
}

/**
 * How long the gateway holds a confirmation (`COPILOT_APPROVAL_TTL_SECONDS`,
 * 300 by default): a full countdown ring. Measured against this, not
 * against when a card was first seen, so a card that arrived while the
 * panel was elsewhere is not drawn as partly gone.
 */
export const APPROVAL_LIFETIME_SECONDS = 300

/** "4:05" for 245 seconds: minutes, then seconds in two digits. */
export function formatCountdown(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

/** How much of an answer is read to find its first line. */
const PREVIEW_SCAN = 4000

/**
 * A fenced code block, closed or still open. Backticks open one anywhere,
 * tildes only at the start of a line. It closes on the same character, at
 * least as many of them, so a shorter or different fence inside it is code.
 */
const FENCED_BLOCK =
  /(`{3,})[\s\S]*?(?:\1`*|$(?![\s\S]))|^[ \t]*(~{3,})[\s\S]*?(?:^[ \t]*\2~*[ \t]*$|$(?![\s\S]))/gm

/**
 * The first line of an answer as plain text, for the launcher's preview: no
 * markdown, no code or follow-up blocks, cut at a word with an ellipsis.
 * Shown as text, never as HTML, so nothing in an answer can render there.
 */
export function replyPreview(markdown: string, max = 60): string {
  // Only the start of an answer can be the first line, so a very long one
  // is never scanned whole.
  const line = markdown
    .slice(0, PREVIEW_SCAN)
    // Code, and the follow-up `suggest` block among it.
    .replace(FENCED_BLOCK, '\n')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .split('\n')
    .map(text =>
      text
        // A table's rule line says nothing. Each cell is split from the
        // next by a pipe, so a run of hyphens can only be read one way and
        // a long one cannot make the match slow.
        .replace(
          /^\s*(?:\|\s*)?:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*(?:\|\s*)?$/,
          ''
        )
        .replace(/^\s*(#{1,6}\s+|>\s*|[-*+]\s+|\d+[.)]\s+)/, '')
        .replace(/\|/g, ' ')
        .replace(/(\*\*|__|[*`~])/g, '')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .find(Boolean)
  if (!line) return ''
  if (line.length <= max) return line
  const cut = line.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`
}

/**
 * The first answer a turn added, given how many messages the conversation
 * had before it: where "New" goes when the officer comes back. Undefined
 * when the turn left no answer, such as one stopped before anything came.
 */
export function firstNewAnswer(
  messages: readonly CopilotMessage[],
  countBefore: number
): string | undefined {
  return messages.slice(countBefore).find(m => m.role === 'assistant')?.id
}

export type DayPart = 'morning' | 'afternoon' | 'evening'

/** Which greeting fits the hour on the officer's own clock (0 to 23). */
export function dayPart(hour: number): DayPart {
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 18) return 'afternoon'
  return 'evening'
}

/**
 * In-app places a button on a gateway card may open. Anything else is
 * ignored: a route comes from the gateway, and through the model from
 * text it read, so it is never followed unchecked. Only routes this app
 * has are listed (client loans have no page here yet).
 */
const CARD_ROUTES = [
  /^\/clients\/\d+\/general$/,
  /^\/groups\/\d+\/loans-accounts\/\d+\/general$/,
]

export function isAllowedCardRoute(route: string | undefined): boolean {
  return !!route && CARD_ROUTES.some(pattern => pattern.test(route))
}

/** A waiting card, including a decision refused before it ran due to expired auth. */
export function actionableApproval(thread: CopilotThread) {
  const last = thread.messages.at(-1)
  return thread.phase === 'awaitingApproval' ||
    (thread.phase === 'error' &&
      last?.error?.code === 'AUTH_EXPIRED' &&
      last.decision?.approval.cardId === thread.pendingApproval?.cardId)
    ? thread.pendingApproval
    : null
}

/** A card row whose value is an amount, such as "USD 1,500.00". */
export function isMoneyValue(value: string): boolean {
  return /^[A-Z]{3}\s?-?[\d,]+(\.\d+)?$/.test(value.trim())
}
