/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { useCallback, useEffect, useState } from 'react'
import {
  ArrowSquareOutIcon,
  CheckCircleIcon,
  QuestionIcon,
  MagnifyingGlassIcon,
} from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

import { Shimmer } from '@/components/ai-elements/shimmer'
import { Button } from '@/components/ui/button'
import type { ApprovalRequest } from '@/lib/copilot'
import type { Verification } from '@/lib/copilot/verify-outcome'
import { cn } from '@/lib/utils'

/**
 * Shown under an approval whose answer never came back. It asks Fineract,
 * with the officer's own session, whether the write ran, and says so: done
 * (do not ask again), not done (safe to ask again), or not known (check by
 * hand). Fineract is the record; nothing here guesses.
 */
export function OutcomeCheck({
  approval,
  verify,
  onAskAgain,
}: {
  approval: ApprovalRequest
  verify: (approval: ApprovalRequest) => Promise<Verification>
  /** Offered only when Fineract shows the write did not run. */
  onAskAgain?: () => void
}) {
  const { t } = useTranslation('copilot')
  const [result, setResult] = useState<Verification | null>(null)
  const [attempt, setAttempt] = useState(0)

  const check = useCallback(() => {
    setResult(null)
    setAttempt(count => count + 1)
  }, [])

  useEffect(() => {
    let current = true
    void verify(approval).then(outcome => {
      if (current) setResult(outcome)
    })
    return () => {
      current = false
    }
  }, [approval, verify, attempt])

  if (!result) {
    return (
      <p role="status" className="text-sm">
        <Shimmer as="span">{t('outcome.checking')}</Shimmer>
      </p>
    )
  }

  const tone = {
    ran: {
      icon: CheckCircleIcon,
      className:
        'border-emerald-600/40 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200',
    },
    notRun: {
      icon: MagnifyingGlassIcon,
      className:
        'border-sky-600/40 bg-sky-50 text-sky-900 dark:bg-sky-950/40 dark:text-sky-200',
    },
    unknown: {
      icon: QuestionIcon,
      className:
        'border-amber-500/50 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200',
    },
  }[result.status]
  const Icon = tone.icon

  return (
    <div
      role="status"
      data-outcome={result.status}
      className={cn(
        'flex items-start gap-2.5 rounded-xl border p-3 text-sm shadow-xs',
        tone.className
      )}
    >
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white ring-1 ring-current/15 dark:bg-white/5">
        <Icon weight="duotone" className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <p className="leading-relaxed">{t(`outcome.${result.status}`)}</p>
        {result.status === 'ran' && result.detail && (
          <p className="text-xs opacity-80">
            {t('outcome.detail', { id: result.detail })}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {result.clientId !== undefined && (
            <Button asChild size="sm" variant="outline">
              <Link to={`/clients/${result.clientId}/general`}>
                {t('outcome.openClient')}
                <ArrowSquareOutIcon weight="bold" aria-hidden="true" />
              </Link>
            </Button>
          )}
          {result.status === 'notRun' && onAskAgain && (
            <Button size="sm" variant="outline" onClick={onAskAgain}>
              {t('approval.askAgain')}
            </Button>
          )}
          {result.status === 'unknown' && (
            <Button size="sm" variant="outline" onClick={check}>
              {t('outcome.checkAgain')}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
