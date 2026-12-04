/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { useEffect, useId, useMemo, useState } from 'react'
import { MotionConfig } from 'motion/react'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Shimmer } from '@/components/ai-elements/shimmer'
import {
  DynamicContainer,
  DynamicIsland,
  DynamicIslandProvider,
  useDynamicIslandSize,
  type SizePresets,
} from '@/components/ui/dynamic-island'
import { useIsMobile } from '@/hooks/use-mobile'
import type { CopilotThread } from '@/lib/copilot'
import { cn } from '@/lib/utils'
import { CopilotOrb } from '../CopilotOrb'
import {
  formatCountdown,
  replyPreview,
  secondsLeft,
  type LauncherStatus,
} from '../copilot-ui'
import { orbStateForStatus } from '../orb/orb-state'
import { CountdownRing } from './CountdownRing'

/** How long "Reply ready" stays out before folding back into the dot. */
export const READY_SHOWN_MS = 8000

/** Below this many seconds a confirmation's countdown turns red. */
const URGENT_SECONDS = 60

/**
 * How long the gateway holds a confirmation: the full ring. The ring is
 * measured against this, not against whenever the pill first saw the card,
 * so a confirmation that arrived while the panel was open is not drawn as
 * partly gone.
 */
const APPROVAL_LIFETIME_SECONDS = 300

/** What the pill can show; the rest of the time it is folded away. */
type PillContent = 'working' | 'replying' | 'ready' | 'approval'

export interface StatusPillProps {
  status: LauncherStatus
  thread: CopilotThread
  /** The panel is open, and says all of this itself. */
  hidden: boolean
  onOpen: () => void
  /** In the page's flow instead of beside the Copilot button, and a ready
   * reply stays out: for the development states page. */
  inline?: boolean
}

/**
 * A small glass pill beside the closed Copilot button that says what the
 * Copilot is doing: working, a reply ready with its first line, or a
 * confirmation waiting with the time it has left. It grows out of the
 * button and folds back into it. Focus never moves to it on its own.
 *
 * Loaded on demand with `motion`, so a page where the Copilot was never
 * used pays nothing for it.
 */
export default function StatusPill(props: StatusPillProps) {
  return (
    <MotionConfig reducedMotion="user">
      <DynamicIslandProvider initialSize="empty">
        <Pill {...props} />
      </DynamicIslandProvider>
    </MotionConfig>
  )
}

function Pill({ status, thread, hidden, onOpen, inline }: StatusPillProps) {
  const { t } = useTranslation('copilot')
  const narrow = useIsMobile()
  const { dispatch } = useDynamicIslandSize()
  const islandId = useId()

  const reply = [...thread.messages].reverse().find(m => m.role === 'assistant')
  const approval = thread.pendingApproval
  // What is being shown, so hiding it or letting it time out applies to this
  // one only, and the next reply or confirmation is shown again.
  const key = `${status}:${status === 'approval' ? approval?.cardId : reply?.id}`

  const [dismissed, setDismissed] = useState<string | null>(null)
  const [timedOut, setTimedOut] = useState<string | null>(null)

  useEffect(() => {
    if (status !== 'ready' || hidden || inline) return
    const timer = setTimeout(() => setTimedOut(key), READY_SHOWN_MS)
    return () => clearTimeout(timer)
  }, [status, key, hidden, inline])

  let content: PillContent | null = null
  if (!hidden && dismissed !== key) {
    if (status === 'working' || status === 'replying') content = status
    else if (status === 'approval' && approval) content = 'approval'
    else if (status === 'ready' && timedOut !== key) content = 'ready'
  }

  const preview = content === 'ready' && reply ? replyPreview(reply.text) : ''

  // Time left on the confirmation, measured once a second while it shows.
  const now = useNow(content === 'approval')
  const seconds =
    content === 'approval' ? secondsLeft(approval?.expiresAt, now) : undefined
  const expired = seconds === 0

  // Two lines where there is room for them; one line on a phone.
  const twoLines =
    !narrow && (content === 'approval' || (content === 'ready' && !!preview))
  const size: SizePresets = !content
    ? 'empty'
    : narrow
      ? 'compact'
      : twoLines
        ? 'long'
        : 'compactLong'
  useEffect(() => {
    // Straight to the reducer: the island's own `setSize` refuses to go
    // back to the size it has just left, so the pill could not fold away.
    dispatch({ type: 'SET_SIZE', newSize: size })
  }, [size, dispatch])

  const dismiss = () => setDismissed(key)

  // Escape hides the pill wherever focus is, since the pill never takes it:
  // it is on the page, beside whatever the officer is doing. Not when the
  // key is already closing something else (a dialog, a menu, a list).
  const showing = content !== null
  useEffect(() => {
    if (!showing) return
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return
      }
      const target = event.target
      if (
        target instanceof Element &&
        target.closest(
          '[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"]'
        )
      ) {
        return
      }
      setDismissed(key)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [showing, key])

  let title = ''
  let detail = ''
  if (content === 'working') title = t('launcher.pill.working')
  else if (content === 'replying') title = t('launcher.pill.replying')
  else if (content === 'ready') {
    title = t('launcher.pill.ready')
    detail = preview
  } else if (content === 'approval') {
    // One line on a phone, so the whole message is the title there.
    title = expired
      ? t(narrow ? 'launcher.pill.expiredShort' : 'launcher.pill.expired')
      : t('launcher.pill.approval')
    detail = expired
      ? t('launcher.pill.expiredHint')
      : (approval?.summary ?? '')
  }

  return (
    <DynamicIsland
      id={islandId}
      // Beside the 56px button: 16px clear of it, centred on its middle.
      containerClassName={
        inline
          ? 'h-auto w-auto items-start justify-start'
          : 'pointer-events-none fixed right-[5.5rem] bottom-[1.875rem] z-50 h-auto w-auto items-end justify-end'
      }
      className={cn(
        'pointer-events-auto relative overflow-hidden text-start text-zinc-900 dark:text-zinc-100',
        // The panel's frosted glass, so the two read as one family.
        'border-zinc-200/80 bg-white/85 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.3)] backdrop-blur-2xl backdrop-saturate-150 focus-within:bg-white/95 hover:shadow-[0_12px_36px_-10px_rgb(0_0_0/0.35)] dark:border-white/10 dark:bg-zinc-900/80 dark:focus-within:bg-zinc-900/95',
        content === 'approval' &&
          'border-amber-500/60 dark:border-amber-400/50',
        // Folded away: no border either, or a 2px speck would stay behind.
        !content && 'border-0 shadow-none'
      )}
    >
      {content && (
        <DynamicContainer
          key={key}
          className="flex size-full items-center gap-1 ps-1.5 pe-1.5"
        >
          <button
            type="button"
            onClick={onOpen}
            data-content={content}
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-full py-1 ps-0.5 pe-1 text-start outline-none focus-visible:ring-[3px] focus-visible:ring-[#1074b9]/40"
          >
            <span className="relative grid size-9 shrink-0 place-items-center">
              {content === 'approval' && seconds !== undefined && (
                <CountdownRing
                  fraction={seconds / APPROVAL_LIFETIME_SECONDS}
                  urgent={seconds <= URGENT_SECONDS}
                />
              )}
              <CopilotOrb state={orbStateForStatus(status)} size={28} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="flex items-baseline gap-2">
                {content === 'working' || content === 'replying' ? (
                  <Shimmer as="span" className="truncate text-sm font-semibold">
                    {title}
                  </Shimmer>
                ) : (
                  <span
                    className={cn(
                      'truncate text-sm font-semibold',
                      content === 'approval' &&
                        'text-amber-800 dark:text-amber-300'
                    )}
                  >
                    {title}
                  </span>
                )}
                {content === 'approval' &&
                  !expired &&
                  seconds !== undefined && (
                    <span
                      className={cn(
                        'ms-auto shrink-0 text-xs font-medium tabular-nums',
                        seconds <= URGENT_SECONDS
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-zinc-600 dark:text-zinc-300'
                      )}
                    >
                      {t('launcher.pill.timeLeft', {
                        time: formatCountdown(seconds),
                      })}
                    </span>
                  )}
              </span>
              {twoLines && detail && (
                // Plain text, never markdown: nothing in an answer can
                // render out here on whatever page the officer is on.
                <span className="truncate text-xs text-zinc-600 dark:text-zinc-300">
                  {detail}
                </span>
              )}
            </span>
          </button>
          <button
            type="button"
            onClick={dismiss}
            aria-label={t('launcher.pill.hide')}
            title={t('launcher.pill.hide')}
            className="grid size-7 shrink-0 place-items-center rounded-full text-zinc-500 outline-none hover:bg-zinc-900/5 hover:text-zinc-900 focus-visible:ring-[3px] focus-visible:ring-[#1074b9]/40 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </DynamicContainer>
      )}
    </DynamicIsland>
  )
}

/**
 * The clock, read once a second while `active`, and again the moment it
 * becomes active: what it returns is never a reading from before then.
 */
function useNow(active: boolean): number {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => setTick(count => count + 1), 1000)
    return () => clearInterval(timer)
  }, [active])
  // `tick` and `active` are what make this a new reading.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => Date.now(), [tick, active])
}
