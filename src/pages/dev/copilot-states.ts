/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type { LauncherStatus } from '@/components/copilot/copilot-ui'
import {
  copilotReducer,
  initialThread,
  type CopilotThread,
} from '@/lib/copilot'
import type { Verification } from '@/lib/copilot/verify-outcome'
import {
  approved,
  confirmationExpired,
  loanSummary,
  modelRefused,
  notConfirmed,
  overdueNotAvailable,
  rateLimited,
  rejected,
  repaymentSchedule,
  replay,
  sessionExpired,
  writeCard,
  type RecordedFrame,
} from '@/lib/copilot/recordings'

/** Every question below was asked at the same moment, so times match. */
const ASKED_AT = new Date(2026, 10, 20, 9, 41).getTime()

const LOAN = 'Summarise loan 000004521'
const REPAY = 'Record a repayment of 1,500 on loan 000004521'

/** How many frames to play to reach the first one that matches. */
function until(
  frames: RecordedFrame[],
  match: (frame: RecordedFrame) => boolean,
  extra = 0
): number {
  return frames.findIndex(match) + extra
}

const summary = loanSummary()

/** An approval whose answer never came: the connection dropped. */
function lostDecision(): CopilotThread {
  const sent = replay(
    [
      { ask: REPAY, frames: card },
      { decide: 'approve', frames: [] },
    ],
    { last: 0, sentAt: ASKED_AT }
  )
  return copilotReducer(sent, {
    type: 'event',
    event: {
      type: 'RunError',
      code: 'INTERNAL',
      retryable: false,
      outcomeUnknown: true,
    },
  })
}
const card = writeCard('repayment', 'card-1', new Date(ASKED_AT))

export interface CopilotState {
  id: string
  title: string
  /** What to look for in this state. */
  note: string
  thread: CopilotThread
  /** What the Fineract check finds, for a state that shows one. */
  verification?: Verification
  newMessage?: string
}

/**
 * The states, in the order a turn passes through them. Each is a replay of
 * recorded gateway frames through the real translator and reducer, so what
 * is shown here is what the panel shows for the same reply.
 */
export const COPILOT_STATES: CopilotState[] = [
  {
    id: 'welcome',
    title: 'Empty conversation',
    note: 'Greeting and starter questions.',
    thread: initialThread,
  },
  {
    id: 'waiting',
    title: 'Waiting for the first word',
    note: 'Sent, and nothing has arrived yet.',
    thread: replay([{ ask: LOAN, frames: summary }], {
      last: 0,
      sentAt: ASKED_AT,
    }),
  },
  {
    id: 'notes',
    title: 'Working notes arriving',
    note: 'The model thinks before it answers; notes stay apart from the answer.',
    thread: replay([{ ask: LOAN, frames: summary }], {
      last: 10,
      sentAt: ASKED_AT,
    }),
  },
  {
    id: 'step',
    title: 'Reading the record',
    note: 'A tool step in progress, named by the gateway.',
    thread: replay([{ ask: LOAN, frames: summary }], {
      last: until(summary, f => f.data.phase === 'started', 1),
      sentAt: ASKED_AT,
    }),
  },
  {
    id: 'streaming',
    title: 'Answer arriving',
    note: 'Words fade in behind a caret.',
    thread: replay([{ ask: LOAN, frames: summary }], {
      last: until(summary, f => f.event === 'token', 14),
      sentAt: ASKED_AT,
    }),
  },
  {
    id: 'answer',
    title: 'Answer with follow-ups',
    note: 'Steps taken, the answer, and the follow-ups the model proposed.',
    thread: replay([{ ask: LOAN, frames: summary }], { sentAt: ASKED_AT }),
  },
  {
    id: 'table',
    title: 'Formatted answer',
    note: 'A table, as the model writes it in markdown.',
    thread: replay(
      [{ ask: 'Show the repayment schedule', frames: repaymentSchedule() }],
      { sentAt: ASKED_AT }
    ),
  },
  {
    id: 'no-tool',
    title: 'A question no tool answers',
    note: 'The gateway cannot search by arrears, so the answer says so.',
    thread: replay(
      [
        {
          ask: 'Which loans are overdue this week?',
          frames: overdueNotAvailable(),
        },
      ],
      { sentAt: ASKED_AT }
    ),
  },
  {
    id: 'approval',
    title: 'Waiting for a confirmation',
    note: 'Every value the write will send, the amount marked; with a five-minute countdown.',
    thread: replay([
      { ask: REPAY, frames: writeCard('repayment', 'card-live', new Date()) },
    ]),
  },
  {
    id: 'discard-approval',
    title: 'Warning before a new message cancels the card',
    note: 'Send the draft to preview the warning.',
    newMessage: 'Show the repayment schedule',
    thread: replay([
      {
        ask: REPAY,
        frames: writeCard('repayment', 'card-discard', new Date()),
      },
    ]),
  },
  {
    id: 'record-details',
    title: 'Structured record',
    note: 'Client fields from a JSON response, with expandable nested details.',
    thread: replay(
      [
        {
          ask: 'Show client 12',
          frames: [
            {
              event: 'token',
              data: {
                delta:
                  'Here is the client record.\n\n```json\n{"displayName":"Asha Copilot Test","accountNo":"000000012","status":{"active":true,"value":"Active"}}\n```',
              },
            },
            { event: 'done', data: { conversation_id: 'client-preview' } },
          ],
        },
      ],
      { sentAt: ASKED_AT }
    ),
  },
  {
    id: 'card-expired',
    title: 'Card expired before a decision',
    note: 'Not decided in time: it can no longer be confirmed, and asking again raises a fresh card.',
    thread: replay([{ ask: REPAY, frames: card }], { sentAt: ASKED_AT }),
  },
  {
    id: 'approved',
    title: 'Confirmed and recorded',
    note: 'The gateway’s outcome line, its receipt card, then the summary.',
    thread: replay(
      [
        { ask: REPAY, frames: card },
        { decide: 'approve', frames: approved('repayment') },
      ],
      { sentAt: ASKED_AT }
    ),
  },
  {
    id: 'rejected',
    title: 'Rejected',
    note: 'Nothing ran.',
    thread: replay(
      [
        { ask: REPAY, frames: card },
        { decide: 'reject', frames: rejected() },
      ],
      { sentAt: ASKED_AT }
    ),
  },
  {
    id: 'not-confirmed',
    title: 'Sent, outcome unknown',
    note: 'The banking system did not answer; the officer must check the account.',
    thread: replay(
      [
        { ask: REPAY, frames: card },
        { decide: 'approve', frames: notConfirmed('repayment') },
      ],
      { sentAt: ASKED_AT }
    ),
  },
  {
    id: 'checked-ran',
    title: 'No answer, found in Fineract',
    note: 'The answer was lost; the panel read Fineract and found the repayment, so it must not be asked again.',
    thread: lostDecision(),
    verification: { status: 'ran', clientId: 12, detail: '1043' },
  },
  {
    id: 'checked-not-run',
    title: 'No answer, not in Fineract',
    note: 'Fineract has no matching change yet. The officer can check again or open the account.',
    thread: lostDecision(),
    verification: { status: 'notRun', clientId: 12 },
  },
  {
    id: 'expired',
    title: 'Confirmation no longer valid',
    note: 'Decided after the card expired, or twice.',
    thread: replay(
      [
        { ask: REPAY, frames: card },
        { decide: 'approve', frames: confirmationExpired() },
      ],
      { sentAt: ASKED_AT }
    ),
  },
  {
    id: 'rate-limited',
    title: 'Busy, try again',
    note: 'A retryable error offers to ask again.',
    thread: replay([{ ask: LOAN, frames: rateLimited() }], {
      sentAt: ASKED_AT,
    }),
  },
  {
    id: 'refused',
    title: 'Model refused',
    note: 'Not retryable: no button, because waiting will not help.',
    thread: replay([{ ask: LOAN, frames: modelRefused() }], {
      sentAt: ASKED_AT,
    }),
  },
  {
    id: 'session-expired',
    title: 'Session expired',
    note: 'Fineract refused the credential during a step.',
    thread: replay([{ ask: LOAN, frames: sessionExpired() }], {
      sentAt: ASKED_AT,
    }),
  },
  {
    id: 'cut-off',
    title: 'Answer cut off',
    note: 'The stream closed before the gateway said it was done.',
    thread: replay(
      [
        {
          ask: LOAN,
          frames: summary.slice(
            0,
            until(summary, f => f.event === 'token', 20)
          ),
        },
      ],
      { last: 'cut', sentAt: ASKED_AT }
    ),
  },
]

export interface LauncherPillState {
  id: string
  title: string
  note: string
  status: LauncherStatus
  thread: CopilotThread
}

/**
 * The status pill beside the closed Copilot button, one per thing it can
 * say. The live confirmation counts down from when the page was opened.
 */
export const LAUNCHER_PILLS: LauncherPillState[] = [
  {
    id: 'pill-working',
    title: 'Working, panel closed',
    note: 'The orb thinks; the text shimmers until the first word arrives.',
    status: 'working',
    thread: replay([{ ask: LOAN, frames: summary }], { last: 0 }),
  },
  {
    id: 'pill-ready',
    title: 'Reply ready',
    note: 'The first line of the answer, as plain text. Folds into a blue dot after 8 seconds.',
    status: 'ready',
    thread: replay([{ ask: LOAN, frames: summary }], { sentAt: ASKED_AT }),
  },
  {
    id: 'pill-approval',
    title: 'Confirmation waiting',
    note: 'Amber orb and a ring that empties over five minutes; red in the last one.',
    status: 'approval',
    thread: replay([
      { ask: REPAY, frames: writeCard('repayment', 'card-2', new Date()) },
    ]),
  },
  {
    id: 'pill-expired',
    title: 'Confirmation expired',
    note: 'The gateway no longer accepts a decision; the officer asks again.',
    status: 'approval',
    thread: replay([{ ask: REPAY, frames: card }], { sentAt: ASKED_AT }),
  },
]
