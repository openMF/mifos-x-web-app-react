/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { Fragment, memo, useDeferredValue, useEffect, useState } from 'react'
import {
  ArrowUpRightIcon,
  CheckCircleIcon,
  ReceiptIcon,
  XCircleIcon,
} from '@phosphor-icons/react'
import { Check, Copy, RotateCcw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import MifosLogo from '@/assets/images/MifosX_logo.png'
import {
  Message,
  MessageAction,
  MessageActions,
  MessageBranch,
  MessageBranchContent,
  MessageBranchNext,
  MessageBranchPage,
  MessageBranchPrevious,
  MessageBranchSelector,
  MessageContent,
  MessageResponse,
  MessageToolbar,
} from '@/components/ai-elements/message'
import { Suggestion, Suggestions } from '@/components/ai-elements/suggestion'
import {
  isTurnActive,
  type ApprovalRequest,
  type CopilotMessage,
  type Decision,
  type CopilotThread,
  type DisplayCard,
} from '@/lib/copilot'
import type { Verification } from '@/lib/copilot/verify-outcome'
import { cn } from '@/lib/utils'
import { AiBadge } from './AiBadge'
import { CopilotOrb } from './CopilotOrb'
import { ApprovalCard } from './ApprovalCard'
import { groupTurns, isAllowedCardRoute, visibleText } from './copilot-ui'
import { ErrorNotice } from './ErrorNotice'
import { OutcomeCheck } from './OutcomeCheck'
import { RecordDetails } from './RecordDetails'
import { ThinkingTrail } from './ThinkingTrail'

/** Marks the "New" divider, so the panel can open the conversation there. */
export const NEW_DIVIDER_ATTRIBUTE = 'data-copilot-new'

export function MessageList({
  thread,
  onAsk,
  newFrom,
  onDecide,
  verifyDecision,
  autoFocusCard,
}: {
  thread: CopilotThread
  /** Send a question: a suggestion chip, or the last question again. */
  onAsk: (text: string) => void
  /** The first answer that arrived while the panel was closed. */
  newFrom?: string
  /** Confirm or reject the card waiting at the end, if there is one. */
  onDecide?: (decision: Decision) => void
  /** Ask Fineract whether an approval whose answer was lost ran. */
  verifyDecision?: (approval: ApprovalRequest) => Promise<Verification>
  /** Whether a new card takes focus; off on the states page. */
  autoFocusCard?: boolean
}) {
  const { t } = useTranslation('copilot')
  const active = isTurnActive(thread.phase)
  const last = thread.messages[thread.messages.length - 1]

  return (
    <>
      {groupTurns(thread.messages).map(turn => {
        const newest = turn.answers[turn.answers.length - 1]
        const id = turn.question?.id ?? turn.answers[0].id
        const isNew =
          newFrom !== undefined &&
          (turn.question?.id === newFrom ||
            turn.answers.some(answer => answer.id === newFrom))
        return (
          <Fragment key={id}>
            {isNew && <NewDivider />}
            <MessageBranch
              // A new answer remounts the turn, so it opens on that answer.
              key={`${id}-${turn.answers.length}`}
              defaultBranch={Math.max(0, turn.answers.length - 1)}
              className="gap-4"
            >
              {turn.question && <UserMessage text={turn.question.text} />}
              {!turn.question && turn.answers[0]?.decision && (
                <DecisionMessage decision={turn.answers[0].decision} />
              )}
              {turn.answers.length > 0 && (
                <MessageBranchContent>
                  {turn.answers.map(message => (
                    <AssistantMessage
                      key={message.id}
                      message={message}
                      live={message.streaming && active}
                      retryPrompt={
                        message === last && message.error?.retryable
                          ? thread.lastPrompt
                          : undefined
                      }
                      askAgainPrompt={
                        message === newest &&
                        message === last &&
                        thread.phase === 'idle' &&
                        !message.error
                          ? turn.question?.text
                          : undefined
                      }
                      onAsk={onAsk}
                      outcome={
                        message.error?.outcomeUnknown &&
                        message.decision?.decision === 'approve' &&
                        verifyDecision
                          ? {
                              approval: message.decision.approval,
                              verify: verifyDecision,
                              prompt: thread.lastPrompt,
                            }
                          : undefined
                      }
                      answerCount={turn.answers.length}
                      showSuggestions={
                        message === last && thread.phase === 'idle'
                      }
                      branchLabels={{
                        previous: t('branch.previous'),
                        next: t('branch.next'),
                      }}
                    />
                  ))}
                </MessageBranchContent>
              )}
            </MessageBranch>
          </Fragment>
        )
      })}
      {thread.phase === 'awaitingApproval' && thread.pendingApproval && (
        <ApprovalCard
          key={thread.pendingApproval.cardId}
          approval={thread.pendingApproval}
          onDecide={onDecide ?? (() => undefined)}
          onAskAgain={
            thread.lastPrompt
              ? () => onAsk(thread.lastPrompt as string)
              : undefined
          }
          autoFocus={autoFocusCard}
        />
      )}
    </>
  )
}

/**
 * Where the answers that came while the panel was closed begin. Read as a
 * separator named "New", so a screen reader announces where they start.
 */
function NewDivider() {
  const { t } = useTranslation('copilot')
  return (
    <div
      {...{ [NEW_DIVIDER_ATTRIBUTE]: '' }}
      role="separator"
      aria-label={t('newDivider')}
      className="flex items-center gap-3 text-xs font-medium text-[#1074b9] motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-500 dark:text-sky-300"
    >
      <span className="h-px flex-1 bg-[#1074b9]/30 dark:bg-sky-400/30" />
      <span aria-hidden="true">{t('newDivider')}</span>
      <span className="h-px flex-1 bg-[#1074b9]/30 dark:bg-sky-400/30" />
    </div>
  )
}

/** A new message rises into place. */
const ARRIVE =
  'motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:duration-300'

const RECORD_PLUGINS = {
  renderers: [{ language: 'json', component: RecordDetails }],
}

const WORD_FADE = { animation: 'fadeIn', duration: 260 } as const

const UserMessage = memo(function UserMessage({ text }: { text: string }) {
  const { t } = useTranslation('copilot')
  return (
    <Message from="user" className={ARRIVE}>
      <MessageContent className="group-[.is-user]:rounded-2xl group-[.is-user]:rounded-br-md group-[.is-user]:bg-[#1074b9] group-[.is-user]:px-3.5 group-[.is-user]:py-2 group-[.is-user]:text-white group-[.is-user]:shadow-sm">
        <p className="whitespace-pre-wrap break-words">
          <span className="sr-only">{t('you')}: </span>
          {text}
        </p>
      </MessageContent>
    </Message>
  )
})

/**
 * One answer. Memoised: while a reply streams, only the message that is
 * changing re-renders, never the conversation above it.
 */
const AssistantMessage = memo(function AssistantMessage({
  message,
  live,
  retryPrompt,
  askAgainPrompt,
  showSuggestions,
  onAsk,
  outcome,
  answerCount,
  branchLabels,
}: {
  message: CopilotMessage
  live: boolean
  /** For an approval whose answer was lost: check Fineract for it. */
  outcome?: {
    approval: ApprovalRequest
    verify: (approval: ApprovalRequest) => Promise<Verification>
    prompt?: string
  }
  retryPrompt?: string
  /** Set on the latest finished answer, to ask its question once more. */
  askAgainPrompt?: string
  showSuggestions: boolean
  onAsk: (text: string) => void
  /** How many answers this question has had. */
  answerCount: number
  branchLabels: { previous: string; next: string }
}) {
  const { t } = useTranslation('copilot')
  // While it streams, the answer's markdown is redrawn at a lower priority
  // than typing and scrolling, so a long table cannot make the page stutter.
  // A finished answer is shown exactly as it is.
  const deferred = useDeferredValue(message.text)
  const text = visibleText(
    message.streaming ? deferred : message.text,
    message.streaming
  )
  const hasActions = Boolean(text) && !message.error
  // An answer that failed before saying or doing anything has no bubble,
  // only its error.
  const hasBody =
    live ||
    Boolean(text || message.reasoning) ||
    message.steps.length > 0 ||
    message.cards.length > 0

  return (
    <Message
      from="assistant"
      className={cn('max-w-full flex-row gap-2.5', ARRIVE)}
    >
      {/* While it works on this answer the avatar is alive; then it settles
          into the Mifos mark. */}
      <span className="grid size-8 shrink-0 place-items-center">
        {live ? (
          <CopilotOrb state={text ? 'speaking' : 'thinking'} size={32} />
        ) : (
          <span className="grid size-7 place-items-center rounded-full border border-zinc-200 bg-white motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-75 motion-safe:duration-300 dark:border-zinc-700">
            <img src={MifosLogo} alt="" className="size-6" />
          </span>
        )}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <MessageMeta createdAt={message.createdAt} />
        {hasBody && (
          <MessageContent className="w-full gap-3 rounded-2xl rounded-tl-md border border-zinc-200/80 bg-white/80 px-4 py-3 shadow-xs dark:border-white/10 dark:bg-white/5">
            <ThinkingTrail message={message} live={live} />
            {text && (
              // Words fade in as they arrive, behind a caret, the way speech
              // does; a finished answer is simply there.
              <MessageResponse
                isAnimating={message.streaming}
                animated={WORD_FADE}
                plugins={RECORD_PLUGINS}
                caret="block"
              >
                {text}
              </MessageResponse>
            )}
            {message.cards.map((card, index) => (
              <DataCard key={index} card={card} />
            ))}
          </MessageContent>
        )}
        {/* Beside the answer, not inside it: an error is about the turn, and
            a box within the bubble read as part of what was said. */}
        {message.error && (
          <ErrorNotice
            error={message.error}
            onRetry={retryPrompt ? () => onAsk(retryPrompt) : undefined}
          />
        )}
        {outcome && (
          <OutcomeCheck
            approval={outcome.approval}
            verify={outcome.verify}
            onAskAgain={
              outcome.prompt ? () => onAsk(outcome.prompt as string) : undefined
            }
          />
        )}
        {/* The answer switcher stays even when this answer failed, so an
            earlier answer to the same question is still within reach. */}
        {!message.streaming && (hasActions || answerCount > 1) && (
          <MessageToolbar className="mt-0">
            {hasActions ? (
              <AnswerActions
                text={message.text}
                askAgainPrompt={askAgainPrompt}
                onAsk={onAsk}
              />
            ) : (
              <span />
            )}
            <MessageBranchSelector>
              <MessageBranchPrevious aria-label={branchLabels.previous} />
              <MessageBranchPage>
                {(current, total) => t('branch.page', { current, total })}
              </MessageBranchPage>
              <MessageBranchNext aria-label={branchLabels.next} />
            </MessageBranchSelector>
          </MessageToolbar>
        )}
        {showSuggestions && message.suggestions.length > 0 && (
          <Suggestions className="mt-1">
            {message.suggestions.map(item => (
              <Suggestion
                key={item}
                suggestion={item}
                onClick={onAsk}
                className="border-[#1074b9]/30 bg-white text-[#1074b9] hover:bg-[#1074b9]/5 hover:text-[#1074b9] dark:border-sky-400/30 dark:bg-transparent dark:text-sky-300 dark:hover:bg-sky-400/10"
              />
            ))}
          </Suggestions>
        )}
      </div>
    </Message>
  )
})

/** Who wrote the answer, that it is AI-generated, and when it was asked. */
function MessageMeta({ createdAt }: { createdAt?: number }) {
  const { t, i18n } = useTranslation('copilot')
  return (
    <p className="flex items-center gap-1.5 text-xs">
      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
        {t('brand')}
      </span>
      <AiBadge />
      {createdAt !== undefined && (
        <time
          dateTime={new Date(createdAt).toISOString()}
          className="text-zinc-500 dark:text-zinc-400"
        >
          {new Intl.DateTimeFormat(i18n.language, {
            hour: 'numeric',
            minute: '2-digit',
          }).format(createdAt)}
        </time>
      )}
    </p>
  )
}

/**
 * Copy and ask again. Always visible on the latest answer; on older ones
 * they show on hover or focus, so the conversation stays quiet to read.
 */
function AnswerActions({
  text,
  askAgainPrompt,
  onAsk,
}: {
  text: string
  askAgainPrompt?: string
  onAsk: (text: string) => void
}) {
  const { t } = useTranslation('copilot')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  return (
    <MessageActions
      className={
        askAgainPrompt
          ? undefined
          : 'opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100'
      }
    >
      <MessageAction
        tooltip={copied ? t('actions.copied') : t('actions.copy')}
        onClick={() =>
          void navigator.clipboard
            ?.writeText(text)
            .then(() => setCopied(true))
            .catch(() => undefined)
        }
      >
        {copied ? (
          <Check className="size-3.5" aria-hidden="true" />
        ) : (
          <Copy className="size-3.5" aria-hidden="true" />
        )}
      </MessageAction>
      {askAgainPrompt && (
        <MessageAction
          tooltip={t('retry')}
          onClick={() => onAsk(askAgainPrompt)}
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
        </MessageAction>
      )}
    </MessageActions>
  )
}

/** Read-only data the gateway attached to an answer. */
function DataCard({ card }: { card: DisplayCard }) {
  const rows = Object.entries(card.data)
  const actions = (card.actions ?? []).filter(action =>
    isAllowedCardRoute(action.route)
  )
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800">
        <span className="grid size-7 shrink-0 place-items-center rounded-md bg-sky-100 text-sky-900 dark:bg-sky-400/15 dark:text-sky-200">
          <ReceiptIcon weight="duotone" className="size-4" aria-hidden="true" />
        </span>
        <h3 className="font-semibold [overflow-wrap:anywhere]">{card.title}</h3>
      </div>
      {rows.length > 0 && (
        <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-3 gap-y-1.5 px-3 py-2.5 [overflow-wrap:anywhere]">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="break-words">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {/* A button opens a place in this app, and only one the app has:
          the route comes from the gateway, so it is never followed
          unchecked. */}
      {actions.length > 0 && (
        <div className="flex flex-wrap gap-2 border-t border-slate-200 px-3 py-2 dark:border-slate-700">
          {actions.map(action => (
            <Link
              key={action.route}
              to={action.route as string}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-[#1074b9]/30 px-3 text-sm font-medium text-[#1074b9] hover:bg-[#1074b9]/5 dark:border-sky-400/30 dark:text-sky-300 dark:hover:bg-sky-400/10"
            >
              {action.label}
              <ArrowUpRightIcon
                weight="bold"
                className="size-3 shrink-0"
                aria-hidden="true"
              />
            </Link>
          ))}
        </div>
      )}
    </section>
  )
}

/**
 * The officer's decision on a card, shown where their question would be:
 * what they decided, on what. A rejection says plainly that nothing
 * changed, whatever the reply below goes on to say.
 */
function DecisionMessage({
  decision,
}: {
  decision: NonNullable<CopilotMessage['decision']>
}) {
  const { t } = useTranslation('copilot')
  const rejected = decision.decision === 'reject'
  const DecisionIcon = rejected ? XCircleIcon : CheckCircleIcon
  return (
    <Message from="user" className={ARRIVE}>
      <MessageContent
        data-decision={decision.decision}
        className="group-[.is-user]:rounded-2xl group-[.is-user]:rounded-br-md group-[.is-user]:bg-[#1074b9] group-[.is-user]:px-3.5 group-[.is-user]:py-2 group-[.is-user]:text-white group-[.is-user]:shadow-sm"
      >
        <p className="flex items-start gap-2 whitespace-pre-wrap break-words">
          <DecisionIcon
            weight="duotone"
            className="mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />
          <span>
            <span className="sr-only">{t('you')}: </span>
            {t(rejected ? 'decision.rejected' : 'decision.confirmed', {
              summary: decision.approval.summary,
            })}
          </span>
        </p>
        {rejected && (
          <p className="text-xs text-white/80">
            {t('decision.nothingChanged')}
          </p>
        )}
      </MessageContent>
    </Message>
  )
}
