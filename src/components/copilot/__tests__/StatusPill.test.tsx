/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MotionGlobalConfig } from 'motion/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import StatusPill, {
  READY_SHOWN_MS,
} from '@/components/copilot/launcher/StatusPill'
import type { LauncherStatus } from '@/components/copilot/copilot-ui'
import type { CopilotThread } from '@/lib/copilot'
import { loanSummary, replay, writeCard } from '@/lib/copilot/recordings'

const ASK = 'Summarise loan 000004521'
const REPAY = 'Record a repayment of 1,500'

beforeAll(() => {
  // Content changes at once, so a hidden pill is gone, not mid-exit.
  MotionGlobalConfig.skipAnimations = true
})

afterEach(() => {
  vi.useRealTimers()
  window.innerWidth = 1024
})

function renderPill(
  status: LauncherStatus,
  thread: CopilotThread,
  hidden = false
) {
  const onOpen = vi.fn()
  const view = render(
    <StatusPill
      status={status}
      thread={thread}
      hidden={hidden}
      onOpen={onOpen}
    />
  )
  return { onOpen, view }
}

const answered = () => replay([{ ask: ASK, frames: loanSummary() }])
const waiting = (now = new Date()) =>
  replay([{ ask: REPAY, frames: writeCard('repayment', 'card-1', now) }])

/** The pill's main button: what it says, and what opening it does. */
const pill = () => screen.queryByRole('button', { name: /^(?!Hide)/ })

describe('StatusPill', () => {
  it('says the Copilot is working, without moving focus to itself', () => {
    const before = document.activeElement
    renderPill(
      'working',
      replay([{ ask: ASK, frames: loanSummary() }], { last: 0 })
    )

    expect(pill()?.textContent).toContain('Working on your question…')
    expect(document.activeElement).toBe(before)
  })

  it('shows a ready reply with its first line as plain text, and opens the panel', () => {
    const { onOpen } = renderPill('ready', answered())

    const button = pill()!
    expect(button.textContent).toContain('Reply ready')
    expect(button.textContent).toContain('Loan account 000004521')
    expect(button.querySelector('strong, a, table')).toBeNull()
    fireEvent.click(button)
    expect(onOpen).toHaveBeenCalledOnce()
  })

  it('folds a ready reply away after a few seconds', async () => {
    // Only the pill's own timer is faked; the animation runs on real time.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    renderPill('ready', answered())
    expect(pill()).not.toBeNull()

    act(() => vi.advanceTimersByTime(READY_SHOWN_MS - 1))
    expect(pill()).not.toBeNull()
    act(() => vi.advanceTimersByTime(1))
    vi.useRealTimers()
    await waitFor(() => expect(pill()).toBeNull())
  })

  it('says what a waiting confirmation is, and how long it has left', () => {
    renderPill('approval', waiting())

    const button = pill()!
    expect(button.textContent).toContain('Confirmation needed')
    expect(button.textContent).toContain(
      'Record repayment on Small Business Loan for Rajesh Kumar'
    )
    expect(button.textContent).toMatch(/[45]:\d\d left/)
  })

  it('turns red in the last minute, and says when the time is up', () => {
    vi.useFakeTimers()
    const start = new Date('2026-11-29T10:00:00Z')
    vi.setSystemTime(start)
    const { view } = renderPill('approval', waiting(start))

    act(() => vi.advanceTimersByTime(4 * 60_000 + 30_000))
    expect(pill()!.textContent).toContain('0:30 left')
    expect(view.container.querySelector('[data-urgent]')).not.toBeNull()

    act(() => vi.advanceTimersByTime(31_000))
    expect(pill()!.textContent).toContain('Confirmation expired')
    expect(pill()!.textContent).toContain('Ask again to start over.')
  })

  it('draws a confirmation that arrived while the pill was idle as a full ring', () => {
    vi.useFakeTimers()
    const start = new Date('2026-11-29T10:00:00Z')
    vi.setSystemTime(start)
    const idle = answered()
    const { view } = renderPill('idle', idle, true)

    // Two minutes pass with nothing showing, then a confirmation arrives.
    act(() => vi.advanceTimersByTime(2 * 60_000))
    const arrived = new Date(Date.now())
    view.rerender(
      <StatusPill
        status="approval"
        thread={waiting(arrived)}
        hidden={false}
        onOpen={() => undefined}
      />
    )

    expect(pill()!.textContent).toMatch(/[45]:\d\d left/)
    const ring = view.container.querySelector('circle[stroke-dashoffset]')!
    // Nothing of the ring is gone yet: five minutes of five are left.
    expect(Number(ring.getAttribute('stroke-dashoffset'))).toBeLessThan(1)
  })

  it('hides on Escape pressed anywhere, but not Escape that closes a dialog', async () => {
    renderPill('ready', answered())
    expect(pill()).not.toBeNull()

    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    const field = document.createElement('input')
    dialog.append(field)
    document.body.append(dialog)
    // Escape inside a dialog is for the dialog.
    fireEvent.keyDown(field, { key: 'Escape' })
    expect(pill()).not.toBeNull()
    dialog.remove()

    // Focus is elsewhere on the page, as it always is.
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() => expect(pill()).toBeNull())
  })

  it('says on a phone, in one line, that an expired confirmation needs asking again', () => {
    window.innerWidth = 390
    renderPill('approval', waiting(new Date(Date.now() - 10 * 60_000)))

    expect(pill()!.textContent).toContain('Expired. Ask again.')
  })

  it('can be hidden with its button or Escape, and comes back for the next thing', async () => {
    const { view } = renderPill('approval', waiting())

    fireEvent.click(screen.getByRole('button', { name: 'Hide' }))
    await waitFor(() => expect(pill()).toBeNull())

    view.rerender(
      <StatusPill
        status="ready"
        thread={answered()}
        hidden={false}
        onOpen={() => undefined}
      />
    )
    expect(pill()?.textContent).toContain('Reply ready')
    fireEvent.keyDown(pill()!, { key: 'Escape' })
    await waitFor(() => expect(pill()).toBeNull())
  })

  it('shows nothing while the panel is open, or when there is nothing to say', () => {
    renderPill('working', answered(), true)
    expect(pill()).toBeNull()

    renderPill('idle', answered())
    expect(pill()).toBeNull()
  })
})
