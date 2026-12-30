/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { useEffect, useId, useRef, useState } from 'react'
import {
  CheckIcon,
  ClockCountdownIcon,
  ClockCounterClockwiseIcon,
  LockKeyIcon,
  ArrowCounterClockwiseIcon,
  ShieldCheckIcon,
  XIcon,
} from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card'
import { useNow } from '@/hooks/use-now'
import type { ApprovalRequest, Decision } from '@/lib/copilot'
import { cn } from '@/lib/utils'
import {
  APPROVAL_LIFETIME_SECONDS,
  formatCountdown,
  isMoneyValue,
  secondsLeft,
} from './copilot-ui'

/** Below this many seconds the countdown turns red. */
const URGENT_SECONDS = 60

/**
 * A write the gateway paused on, waiting for the officer: what will happen,
 * every value that will be sent, and how long the card stays valid.
 *
 * Built so that nothing is approved by accident. Focus goes to the card's
 * heading, never to Confirm, so a stray Enter does nothing; Confirm and
 * Reject are explicit actions; and once the card expires it can no longer
 * be decided. The gateway's copy of the card is the one that counts: it
 * runs exactly the arguments it showed.
 */
export function ApprovalCard({
  approval,
  onDecide,
  onAskAgain,
  autoFocus = true,
}: {
  approval: ApprovalRequest
  onDecide: (decision: Decision) => void
  /** After expiry: ask the question again, which raises a fresh card. */
  onAskAgain?: () => void
  /** Off where several cards are shown at once, as on the states page. */
  autoFocus?: boolean
}) {
  const { t } = useTranslation('copilot')
  const headingId = useId()
  const headingRef = useRef<HTMLHeadingElement>(null)
  // A second press of either button does nothing, even before the panel
  // has re-rendered without the card.
  const [decided, setDecided] = useState(false)

  const now = useNow(true)
  const seconds = secondsLeft(approval.expiresAt, now)
  const expired = seconds === 0
  const urgent = seconds !== undefined && seconds <= URGENT_SECONDS
  const amounts = approval.rows.filter(row => isMoneyValue(row.value))
  const details = approval.rows.filter(row => !isMoneyValue(row.value))
  const StatusIcon = expired ? ClockCounterClockwiseIcon : ShieldCheckIcon

  useEffect(() => {
    if (autoFocus) headingRef.current?.focus()
  }, [autoFocus, approval.cardId])

  const decide = (decision: Decision) => {
    if (decided || secondsLeft(approval.expiresAt, Date.now()) === 0) return
    setDecided(true)
    onDecide(decision)
  }

  return (
    <Card
      role="region"
      aria-labelledby={headingId}
      data-card-id={approval.cardId}
      className="gap-0 overflow-hidden rounded-2xl border-slate-200 bg-white py-0 text-slate-950 shadow-md dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
    >
      <CardHeader
        className={cn(
          'relative flex flex-col gap-3 px-4 pt-4 pb-4',
          expired
            ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
            : 'bg-linear-to-br from-[#123b61] to-[#07213b] text-white dark:from-[#184772] dark:to-[#0b2746]'
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div
            className={cn(
              'inline-flex min-w-0 items-center gap-2 text-xs leading-snug font-semibold',
              expired ? 'text-slate-600 dark:text-slate-300' : 'text-sky-100'
            )}
          >
            <span
              className={cn(
                'grid size-9 shrink-0 place-items-center rounded-lg ring-1 ring-inset',
                expired
                  ? 'bg-white ring-slate-200 dark:bg-slate-700 dark:ring-slate-600'
                  : 'bg-sky-200/15 text-sky-100 ring-sky-200/25'
              )}
            >
              <StatusIcon
                weight="duotone"
                className="size-5"
                aria-hidden="true"
              />
            </span>
            {t(expired ? 'approval.expiredTitle' : 'approval.eyebrow')}
          </div>
          {seconds !== undefined && !expired && (
            <span
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums',
                urgent
                  ? 'border-amber-200/40 bg-amber-200/15 text-amber-100'
                  : 'border-sky-100/25 bg-sky-100/10 text-sky-50'
              )}
            >
              <ClockCountdownIcon
                weight="bold"
                className="size-3.5"
                aria-hidden="true"
              />
              {t('approval.timeLeft', { time: formatCountdown(seconds) })}
            </span>
          )}
        </div>
        <h3
          id={headingId}
          ref={headingRef}
          tabIndex={-1}
          className={cn(
            'rounded-sm text-lg leading-tight font-semibold tracking-tight text-pretty [overflow-wrap:anywhere] outline-none focus-visible:outline-2 focus-visible:outline-offset-3',
            expired
              ? 'focus-visible:outline-slate-500 dark:focus-visible:outline-slate-300'
              : 'focus-visible:outline-sky-200'
          )}
        >
          {approval.summary}
        </h3>
        {seconds !== undefined && !expired && (
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-1 bg-white/15"
          >
            <div
              className={cn(
                'h-full rounded-e-full motion-safe:transition-[width] motion-safe:duration-1000 motion-safe:ease-linear',
                urgent ? 'bg-amber-300' : 'bg-sky-300'
              )}
              style={{
                width: `${Math.min(1, seconds / APPROVAL_LIFETIME_SECONDS) * 100}%`,
              }}
            />
          </div>
        )}
      </CardHeader>

      {(approval.rows.length > 0 || approval.idempotencyKey) && (
        <CardContent className="space-y-3 px-4 py-3">
          {amounts.length > 0 && (
            <dl
              className={cn(
                'grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))] gap-px overflow-hidden rounded-xl border text-sm',
                expired
                  ? 'border-slate-200 bg-slate-200 dark:border-slate-700 dark:bg-slate-700'
                  : 'border-sky-100 bg-sky-100 dark:border-sky-300/20 dark:bg-sky-300/20'
              )}
            >
              {amounts.map(({ label, value }, index) => (
                <div
                  key={index}
                  data-money
                  className={cn(
                    'min-w-0 px-3 py-2.5 [overflow-wrap:anywhere]',
                    expired
                      ? 'bg-slate-50 dark:bg-slate-800'
                      : 'bg-sky-50 dark:bg-[#122d45]'
                  )}
                >
                  <dt className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {label}
                  </dt>
                  <dd className="mt-0.5 text-lg leading-tight font-semibold tracking-tight tabular-nums">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {details.length > 0 && (
            <dl className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
              {details.map(({ label, value }, index) => (
                <div
                  key={index}
                  className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-baseline gap-3 py-1.5 [overflow-wrap:anywhere]"
                >
                  <dt className="text-xs leading-snug text-slate-600 dark:text-slate-300">
                    {label}
                  </dt>
                  <dd className="text-end leading-snug font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {approval.idempotencyKey && (
            <p className="text-[11px] leading-4 text-slate-600 [overflow-wrap:anywhere] dark:text-slate-400">
              {t('approval.reference', { reference: approval.idempotencyKey })}
            </p>
          )}
        </CardContent>
      )}

      <CardFooter className="flex-col items-stretch gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 [.border-t]:pt-3 dark:border-slate-800 dark:bg-slate-950/45">
        <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <LockKeyIcon
            weight="duotone"
            className="mt-0.5 size-3.5 shrink-0"
            aria-hidden="true"
          />
          <span>{t(expired ? 'approval.expired' : 'approval.note')}</span>
        </p>
        {expired ? (
          onAskAgain && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-end"
              onClick={onAskAgain}
            >
              <ArrowCounterClockwiseIcon weight="bold" aria-hidden="true" />
              {t('approval.askAgain')}
            </Button>
          )
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={decided}
              onClick={() => decide('reject')}
              className="h-9 border-slate-300 text-slate-800 dark:border-slate-600 dark:text-slate-100"
            >
              <XIcon weight="bold" aria-hidden="true" />
              {t('approval.reject')}
            </Button>
            <Button
              type="button"
              disabled={decided}
              onClick={() => decide('approve')}
              className="h-9 bg-[#125d97] text-white hover:bg-[#104d7d] dark:bg-sky-300 dark:text-sky-950 dark:hover:bg-sky-200"
            >
              <CheckIcon weight="bold" aria-hidden="true" />
              {t('approval.confirm')}
            </Button>
          </div>
        )}
      </CardFooter>
    </Card>
  )
}
