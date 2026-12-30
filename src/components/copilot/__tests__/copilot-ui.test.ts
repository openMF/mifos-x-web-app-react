/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest'
import type { CopilotMessage } from '@/lib/copilot'
import {
  canUseCopilot,
  dayPart,
  elapsedSeconds,
  errorMessageKey,
  errorPresentation,
  groupTurns,
  firstNewAnswer,
  formatCountdown,
  isAllowedCardRoute,
  isDisplayMode,
  isMoneyValue,
  launcherStatus,
  replyArrived,
  replyPreview,
  secondsLeft,
  visibleText,
} from '../copilot-ui'

describe('canUseCopilot', () => {
  it('is hidden when the deployment has not switched it on', () => {
    expect(canUseCopilot(false, ['ALL_FUNCTIONS'])).toBe(false)
    expect(canUseCopilot(false, undefined)).toBe(false)
  })

  it.each(['ALL_FUNCTIONS', 'USE_MCP_TOOLS', 'READ_COPILOT'])(
    'is offered to an officer with %s',
    permission => {
      expect(canUseCopilot(true, ['READ_CLIENT', permission])).toBe(true)
    }
  )

  it('is hidden from an officer without any of those permissions', () => {
    expect(canUseCopilot(true, ['READ_CLIENT', 'READ_LOAN'])).toBe(false)
    expect(canUseCopilot(true, [])).toBe(false)
  })

  it('is offered when the permissions are not known to the app', () => {
    expect(canUseCopilot(true, undefined)).toBe(true)
    expect(canUseCopilot(true, null)).toBe(true)
  })
})

describe('errorPresentation', () => {
  it.each([
    ['RATE_LIMITED', true, 'wait', 'errorTitle.busy'],
    ['LLM_UNAVAILABLE', true, 'wait', 'errorTitle.modelUnavailable'],
    ['LLM_UNAVAILABLE', false, 'blocked', 'errorTitle.modelUnavailable'],
    ['TOOL_FAILED', true, 'wait', 'errorTitle.stepFailed'],
    ['TOOL_FAILED', false, 'blocked', 'errorTitle.stepFailed'],
    ['AUTH_EXPIRED', true, 'signIn', 'errorTitle.sessionExpired'],
    ['PERMISSION_DENIED', false, 'blocked', 'errorTitle.notAllowed'],
    ['INTERNAL', false, 'blocked', 'errorTitle.failed'],
  ] as const)(
    '%s (retryable: %s) is %s, titled %s',
    (code, retryable, tone, titleKey) => {
      expect(errorPresentation(code, retryable)).toEqual({ tone, titleKey })
    }
  )
})

describe('errorMessageKey', () => {
  it.each([
    ['LLM_UNAVAILABLE', 'errors.timedOut'],
    ['AUTH_EXPIRED', 'errors.sessionExpired'],
    ['PERMISSION_DENIED', 'errors.permissionDenied'],
    ['RATE_LIMITED', 'errors.rateLimited'],
    ['TOOL_FAILED', 'errors.toolFailed'],
    ['INTERNAL', 'errors.streamFailed'],
    ['CANCELLED', 'errors.streamFailed'],
  ] as const)('maps %s to %s', (code, key) => {
    expect(errorMessageKey(code)).toBe(key)
  })

  it.each(['LLM_UNAVAILABLE', 'INTERNAL'] as const)(
    'asks for the account to be checked when a decision on %s may have run',
    code => {
      expect(errorMessageKey(code, true)).toBe('errors.decisionUnconfirmed')
    }
  )
})

describe('visibleText', () => {
  it('hides a suggest block the model is still writing', () => {
    expect(visibleText('Here it is.\n\n```suggest\n- Show sch', true)).toBe(
      'Here it is.'
    )
  })

  it('leaves text without a suggest block alone', () => {
    expect(visibleText('The balance is', true)).toBe('The balance is')
  })

  it('shows a finished answer as the reducer left it', () => {
    expect(visibleText('Done.', false)).toBe('Done.')
  })
})

describe('elapsedSeconds', () => {
  it('rounds to whole seconds and never shows zero', () => {
    expect(elapsedSeconds(200)).toBe(1)
    expect(elapsedSeconds(1400)).toBe(1)
    expect(elapsedSeconds(2600)).toBe(3)
  })
})

describe('groupTurns', () => {
  const message = (
    id: string,
    role: 'user' | 'assistant',
    text: string,
    streaming = false
  ): CopilotMessage => ({
    id,
    role,
    text,
    streaming,
    steps: [],
    cards: [],
    suggestions: [],
  })

  it('pairs each question with its answer', () => {
    const turns = groupTurns([
      message('1', 'user', 'Overdue loans?'),
      message('2', 'assistant', 'None.'),
      message('3', 'user', 'Find Maria'),
      message('4', 'assistant', 'Found her.'),
    ])
    expect(turns.map(turn => turn.question?.id)).toEqual(['1', '3'])
    expect(turns.map(turn => turn.answers.map(a => a.id))).toEqual([
      ['2'],
      ['4'],
    ])
  })

  it('makes the same question asked again a branch of that turn', () => {
    const turns = groupTurns([
      message('1', 'user', 'Overdue loans?'),
      message('2', 'assistant', 'None.'),
      message('3', 'user', 'Overdue loans?'),
      message('4', 'assistant', 'Still none.', true),
    ])
    expect(turns).toHaveLength(1)
    expect(turns[0].answers.map(a => a.id)).toEqual(['2', '4'])
  })

  it('keeps the same question apart when asked later, not right after', () => {
    const turns = groupTurns([
      message('1', 'user', 'Overdue loans?'),
      message('2', 'assistant', 'None.'),
      message('3', 'user', 'Find Maria'),
      message('4', 'assistant', 'Found her.'),
      message('5', 'user', 'Overdue loans?'),
      message('6', 'assistant', 'One now.'),
    ])
    expect(turns).toHaveLength(3)
  })
})

describe('replyArrived', () => {
  it('is true when a running turn finishes, fails or waits for a confirmation', () => {
    expect(replyArrived('streaming', 'idle')).toBe(true)
    expect(replyArrived('thinking', 'error')).toBe(true)
    expect(replyArrived('streaming', 'awaitingApproval')).toBe(true)
  })

  it('is false while a turn starts or keeps running', () => {
    expect(replyArrived('idle', 'thinking')).toBe(false)
    expect(replyArrived('thinking', 'streaming')).toBe(false)
    expect(replyArrived('idle', 'idle')).toBe(false)
  })
})

describe('launcherStatus', () => {
  const status = (
    phase: Parameters<typeof launcherStatus>[0]['phase'],
    unread = false,
    approvalPending = false
  ) => launcherStatus({ phase, unread, approvalPending })

  it('says what a running turn is doing', () => {
    expect(status('thinking')).toBe('working')
    expect(status('streaming')).toBe('replying')
  })

  it('puts a waiting confirmation above an unread reply', () => {
    expect(status('awaitingApproval', true, true)).toBe('approval')
    // Without the card itself, there is nothing to confirm.
    expect(status('awaitingApproval', true, false)).toBe('ready')
  })

  it('shows a reply as ready, and a failure as an error, until seen', () => {
    expect(status('idle', true)).toBe('ready')
    expect(status('error', true)).toBe('error')
    expect(status('idle')).toBe('idle')
    expect(status('error')).toBe('idle')
  })
})

describe('firstNewAnswer', () => {
  const message = (id: string, role: 'user' | 'assistant'): CopilotMessage => ({
    id,
    role,
    text: id,
    streaming: false,
    steps: [],
    cards: [],
    suggestions: [],
  })
  const thread = [
    message('q1', 'user'),
    message('a1', 'assistant'),
    message('q2', 'user'),
    message('a2', 'assistant'),
  ]

  it('finds the first answer the turn added, past its question', () => {
    expect(firstNewAnswer(thread, 2)).toBe('a2')
  })

  it("finds an answer added on its own, such as a decision's", () => {
    expect(firstNewAnswer(thread, 3)).toBe('a2')
  })

  it('is undefined when the turn left no answer', () => {
    expect(firstNewAnswer(thread, 4)).toBeUndefined()
    expect(firstNewAnswer(thread.slice(0, 3), 2)).toBeUndefined()
  })
})

describe('secondsLeft', () => {
  const now = Date.parse('2026-11-29T10:00:00Z')

  it('counts whole seconds up, so the last second still shows as one', () => {
    expect(secondsLeft('2026-11-29T10:05:00Z', now)).toBe(300)
    expect(secondsLeft('2026-11-29T10:00:00.200Z', now)).toBe(1)
  })

  it('stops at zero once the time is up', () => {
    expect(secondsLeft('2026-11-29T09:59:00Z', now)).toBe(0)
  })

  it('is undefined without an expiry the gateway gave as a date', () => {
    expect(secondsLeft(undefined, now)).toBeUndefined()
    expect(secondsLeft('', now)).toBeUndefined()
    expect(secondsLeft('soon', now)).toBeUndefined()
  })
})

describe('formatCountdown', () => {
  it('writes minutes and two-digit seconds', () => {
    expect(formatCountdown(300)).toBe('5:00')
    expect(formatCountdown(245)).toBe('4:05')
    expect(formatCountdown(9)).toBe('0:09')
    expect(formatCountdown(-3)).toBe('0:00')
  })
})

describe('replyPreview', () => {
  it('gives the first line as plain text', () => {
    expect(
      replyPreview(
        '## Loan **000004521**\n\nIs [active](https://x.test) and `on time`.'
      )
    ).toBe('Loan 000004521')
  })

  it('skips code, follow-up blocks and table rules', () => {
    expect(
      replyPreview(
        '```suggest\nShow the schedule\n```\n| Due | Amount |\n|---|---|'
      )
    ).toBe('Due Amount')
  })

  it.each([
    ['tildes', '~~~js\nsecret()\n~~~\nAnswer', 'Answer'],
    ['indented tildes', '  ~~~\nsecret()\n  ~~~~\nAnswer', 'Answer'],
    ['tildes still open', '~~~\nsecret()', ''],
    ['four backticks', '````\n```\nsecret()\n```\n````\nAnswer', 'Answer'],
    ['four tildes', '~~~~\n~~~\nsecret()\n~~~~\nAnswer', 'Answer'],
    ['backticks in tildes', '~~~\n```\nsecret()\n~~~\nAnswer', 'Answer'],
    ['tildes in backticks', '```\n~~~\nsecret()\n```\nAnswer', 'Answer'],
    ['a longer closing fence', '```\nsecret()\n`````\nAnswer', 'Answer'],
  ])('skips a code block fenced with %s', (_, markdown, preview) => {
    expect(replyPreview(markdown)).toBe(preview)
  })

  it('does not read tildes in the middle of a line as a fence', () => {
    expect(replyPreview('Balance ~~~ unchanged')).toBe('Balance unchanged')
  })

  it('drops list and quote markers', () => {
    expect(replyPreview('- Rajesh Kumar has 2 loans')).toBe(
      'Rajesh Kumar has 2 loans'
    )
    expect(replyPreview('> Overdue: none')).toBe('Overdue: none')
  })

  it('cuts a long line at a word, with an ellipsis', () => {
    const text =
      'Loan account 000004521 for Rajesh Kumar is active and has no overdue instalments'
    const preview = replyPreview(text, 40)
    expect(preview.length).toBeLessThanOrEqual(40)
    expect(preview.endsWith('…')).toBe(true)
    expect(text.startsWith(preview.slice(0, -1))).toBe(true)
    expect(preview).not.toMatch(/\s…$/)
  })

  it('skips a table rule line of any shape', () => {
    for (const rule of ['---', '|---|---|', '| :--- | ---: |', '--- | ---']) {
      expect(replyPreview(`${rule}\nFirst row`)).toBe('First row')
    }
    // A hyphen run with other text is not a rule.
    expect(replyPreview('---x')).toBe('---x')
  })

  it('stays fast on a line built to make a pattern backtrack', () => {
    const started = performance.now()
    // Long runs of hyphens, ending in something that is not a rule.
    const cut = replyPreview(`${'-'.repeat(60)}!\nText`)
    expect(cut).toMatch(/^-+…$/)
    expect(cut.length).toBeLessThanOrEqual(60)
    expect(replyPreview(`Intro\n${'-'.repeat(50_000)}!`)).toBe('Intro')
    expect(replyPreview(' '.repeat(3_900) + 'x')).toBe('x')
    // Past the scan limit there is no first line to find.
    expect(replyPreview(' '.repeat(50_000) + 'x')).toBe('')
    expect(performance.now() - started).toBeLessThan(500)
  })

  it('is empty when there is nothing to show', () => {
    expect(replyPreview('')).toBe('')
    expect(replyPreview('```\ncode only\n```')).toBe('')
  })
})

describe('groupTurns, with a decision', () => {
  const msg = (
    id: string,
    role: 'user' | 'assistant',
    decision?: CopilotMessage['decision']
  ): CopilotMessage => ({
    id,
    role,
    text: id,
    streaming: false,
    steps: [],
    cards: [],
    suggestions: [],
    decision,
  })

  it('makes the answer to a decision a turn of its own', () => {
    const decision = {
      decision: 'approve' as const,
      approval: { cardId: 'c', tool: 't', args: {}, rows: [], summary: 's' },
    }
    const turns = groupTurns([
      msg('q', 'user'),
      msg('card-answer', 'assistant'),
      msg('decided', 'assistant', decision),
    ])
    expect(turns).toHaveLength(2)
    expect(turns[1].question).toBeUndefined()
    expect(turns[1].answers.map(a => a.id)).toEqual(['decided'])
  })
})

describe('isAllowedCardRoute', () => {
  it('opens only pages this app has', () => {
    expect(isAllowedCardRoute('/clients/12/general')).toBe(true)
    expect(isAllowedCardRoute('/groups/3/loans-accounts/9/general')).toBe(true)
    // Client loans have no page here yet.
    expect(isAllowedCardRoute('/clients/12/loans-accounts/9/general')).toBe(
      false
    )
    expect(isAllowedCardRoute('https://evil.test/clients/1/general')).toBe(
      false
    )
    expect(isAllowedCardRoute('/clients/12/general?next=/admin')).toBe(false)
    expect(isAllowedCardRoute(undefined)).toBe(false)
  })
})

describe('isMoneyValue', () => {
  it('spots a currency amount', () => {
    expect(isMoneyValue('USD 1,500.00')).toBe(true)
    expect(isMoneyValue('INR 42,000')).toBe(true)
    expect(isMoneyValue('Asha Copilot Test')).toBe(false)
    expect(isMoneyValue('000000001')).toBe(false)
  })
})

describe('isDisplayMode', () => {
  it('accepts the three modes and nothing else', () => {
    expect(isDisplayMode('floating')).toBe(true)
    expect(isDisplayMode('docked')).toBe(true)
    expect(isDisplayMode('fullscreen')).toBe(true)
    // An old or tampered stored value falls back to the default.
    expect(isDisplayMode('expanded')).toBe(false)
    expect(isDisplayMode(null)).toBe(false)
  })
})

describe('dayPart', () => {
  it('greets by the hour on the clock', () => {
    expect(dayPart(5)).toBe('morning')
    expect(dayPart(11)).toBe('morning')
    expect(dayPart(12)).toBe('afternoon')
    expect(dayPart(17)).toBe('afternoon')
    expect(dayPart(18)).toBe('evening')
    expect(dayPart(23)).toBe('evening')
    // A late shift is still an evening, not a morning.
    expect(dayPart(2)).toBe('evening')
  })
})
