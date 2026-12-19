/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'

import { useAppSelector } from '@/app/hook'
import { useCopilotChat } from '@/hooks/use-copilot-chat'
import { isTurnActive, type ApprovalRequest } from '@/lib/copilot'
import { fineractOutcomeSource } from '@/lib/copilot/fineract-outcome-source'
import {
  needsBaseline,
  takeBaseline,
  verifyOutcome,
  type Baseline,
} from '@/lib/copilot/verify-outcome'
import {
  CopilotActionsContext,
  CopilotStateContext,
  type CopilotActions,
  type CopilotState,
} from './copilot-context'
import { firstNewAnswer, replyArrived } from './copilot-ui'

/** Put before the tab's title while something waits in a hidden tab. */
const TITLE_BADGE = '● '

/** Pages that show one client, group or centre, and so may need redrawing. */
const RECORD_PAGE =
  /^\/(?:(?:clients|groups|centers)\/\d+(?:\/general)?|(?:clients|groups)\/\d+\/loans-accounts\/\d+(?:\/(?:general|transactions|repayment-schedule))?)\/?$/

/**
 * Holds the Copilot conversation for the whole signed-in app, so it outlives
 * the panel: a reply keeps arriving while the panel is closed or the officer
 * moves to another page, and is there when they come back. Ends on sign-out.
 */
export function CopilotProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation('copilot')
  const source = useMemo(() => fineractOutcomeSource(), [])
  const baselines = useRef(new Map<string, Promise<Baseline>>())
  const refreshedCards = useRef(new Set<string>())
  const conversationGeneration = useRef(0)
  const prepareApproval = useCallback(
    (approval: ApprovalRequest) => {
      if (!needsBaseline(approval.tool)) return
      let baseline = baselines.current.get(approval.cardId)
      if (!baseline) {
        baseline = takeBaseline(approval, source).catch(() => ({}))
        baselines.current.set(approval.cardId, baseline)
      }
      return baseline
    },
    [source]
  )
  const chat = useCopilotChat(prepareApproval)
  const { thread } = chat
  const isAuthenticated = useAppSelector(state => state.auth.isAuthenticated)

  const [open, setOpenState] = useState(false)
  const [unread, setUnread] = useState(false)
  const [newFrom, setNewFrom] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const [pageVersion, setPageVersion] = useState(0)
  const markTitle = useTitleBadge()
  const { pathname } = useLocation()
  const pathnameRef = useRef(pathname)
  pathnameRef.current = pathname

  const pending = thread.pendingApproval
  useEffect(() => {
    if (pending) prepareApproval(pending)
  }, [pending, prepareApproval])

  const refreshRecord = useCallback((cardId: string) => {
    if (
      !RECORD_PAGE.test(pathnameRef.current) ||
      refreshedCards.current.has(cardId)
    )
      return
    refreshedCards.current.add(cardId)
    setPageVersion(version => version + 1)
  }, [])

  const clearVerification = useCallback(() => {
    baselines.current.clear()
    refreshedCards.current.clear()
    conversationGeneration.current++
  }, [])

  // The phase last seen, and how many messages there were before the
  // running turn, so its answers can be told from the ones already read.
  const settled = useRef({
    phase: thread.phase,
    count: thread.messages.length,
  })
  useEffect(() => {
    const was = settled.current
    const { phase, messages, pendingApproval } = thread
    settled.current = {
      phase,
      count: isTurnActive(phase) ? was.count : messages.length,
    }
    if (!replyArrived(was.phase, phase)) return

    // An approved write went through: a record page behind the panel may
    // now be out of date, so it is drawn afresh.
    const last = messages[messages.length - 1]
    if (
      last?.decision?.decision === 'approve' &&
      !last.error &&
      phase === 'idle'
    ) {
      refreshRecord(last.decision.approval.cardId)
    }

    const approval = phase === 'awaitingApproval' && pendingApproval !== null
    const answer = firstNewAnswer(messages, was.count)
    // A turn stopped before anything came leaves nothing to read.
    if (!approval && !answer) return

    markTitle()
    if (open) return
    setUnread(true)
    setNewFrom(current => current ?? answer ?? null)
    setAnnouncement(t(approval ? 'a11y.approvalNeeded' : 'a11y.replyReady'))
  }, [thread, open, t, markTitle, refreshRecord])

  // Sign-out ends the conversation; nothing of it, not even an unsent
  // question, is left for the next officer on a shared machine.
  useEffect(() => {
    if (isAuthenticated) return
    setOpenState(false)
    setUnread(false)
    setNewFrom(null)
    setDraft('')
    setAnnouncement('')
    clearVerification()
  }, [isAuthenticated, clearVerification])

  const { send: chatSend, decide: chatDecide, reset: chatReset, stop } = chat

  const decide = useCallback<CopilotActions['decide']>(
    decision => {
      const result = chatDecide(decision)
      if (result.sent) setNewFrom(null)
      return result
    },
    [chatDecide]
  )

  const verifyDecision = useCallback(
    async (approval: ApprovalRequest) => {
      const generation = conversationGeneration.current
      const baseline = await baselines.current.get(approval.cardId)
      const result = await verifyOutcome(approval, source, baseline)
      if (
        result.status === 'ran' &&
        generation === conversationGeneration.current
      ) {
        refreshRecord(approval.cardId)
      }
      return result
    },
    [source, refreshRecord]
  )

  const send = useCallback(
    (text: string) => {
      const result = chatSend(text)
      if (result.sent) setNewFrom(null)
      return result
    },
    [chatSend]
  )

  const reset = useCallback(() => {
    chatReset()
    clearVerification()
    setUnread(false)
    setNewFrom(null)
  }, [chatReset, clearVerification])

  const setOpen = useCallback((next: boolean) => {
    setOpenState(next)
    if (next) {
      setUnread(false)
      setAnnouncement('')
    }
  }, [])

  const actions = useMemo<CopilotActions>(
    () => ({ send, decide, verifyDecision, stop, reset, setOpen, setDraft }),
    [send, decide, verifyDecision, stop, reset, setOpen]
  )
  const state = useMemo<CopilotState>(
    () => ({ thread, open, unread, newFrom, draft, pageVersion }),
    [thread, open, unread, newFrom, draft, pageVersion]
  )

  return (
    <CopilotActionsContext.Provider value={actions}>
      <CopilotStateContext.Provider value={state}>
        {children}
        {/* While the panel is closed its own announcements are gone with
            it; this says that something is waiting, without moving focus. */}
        <p className="sr-only" aria-live="polite">
          {open ? '' : announcement}
        </p>
      </CopilotStateContext.Provider>
    </CopilotActionsContext.Provider>
  )
}

/**
 * Marks the tab's title while the officer is in another tab, so a reply or
 * a confirmation waiting shows in the tab strip. The mark goes as soon as
 * the tab is looked at.
 */
function useTitleBadge(): () => void {
  useEffect(() => {
    const clear = () => {
      if (!document.hidden) removeTitleBadge()
    }
    document.addEventListener('visibilitychange', clear)
    return () => {
      document.removeEventListener('visibilitychange', clear)
      removeTitleBadge()
    }
  }, [])

  return useCallback(() => {
    if (document.hidden && !document.title.startsWith(TITLE_BADGE)) {
      document.title = TITLE_BADGE + document.title
    }
  }, [])
}

function removeTitleBadge() {
  if (document.title.startsWith(TITLE_BADGE)) {
    document.title = document.title.slice(TITLE_BADGE.length)
  }
}
