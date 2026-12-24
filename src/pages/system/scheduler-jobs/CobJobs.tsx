/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { HasPermission } from '@/components/custom/permissions/PermissionGuard'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatDate } from '@/lib/date-utils'
import fineract from '@/lib/axios'
import { captureTarget, isCurrentTarget } from '@/lib/http-client'

import JobsTabs from './JobsTabs'
import LockedLoansTable, { type LockedLoan } from './LockedLoansTable'
import { apiErrorDetail, type JobsError, type JobsErrorKey } from './types'

// The most Fineract returns per page
const PAGE_SIZE = 100
export const POLL_MS = 5000
/**
 * Stop polling after this many false reads: the status is also false between
 * business days and just after starting
 */
export const IDLE_READS = 3

type CobDates = { cobProcessedDate?: string; cobBusinessDate?: string }

const readRunning = async () => {
  const res = await fineract.get<{ catchUpRunning?: boolean }>(
    'v1/loans/is-catch-up-running'
  )
  return !!res.data?.catchUpRunning
}

const CobPage = ({ onRestart }: { onRestart: () => void }) => {
  const { t } = useTranslation(['organization', 'common'])
  const navigate = useNavigate()
  const [running, setRunning] = useState<boolean | null>(null)
  const [dates, setDates] = useState<CobDates>({})
  const [loans, setLoans] = useState<LockedLoan[]>([])
  const [loading, setLoading] = useState(true)
  // Not read from `error`, which another request can overwrite
  const [listFailed, setListFailed] = useState(false)
  const [statusFailed, setStatusFailed] = useState(false)
  const [page, setPage] = useState(0)
  const [reload, setReload] = useState(0)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<JobsError | null>(null)
  const [notice, setNotice] = useState<'upToDate' | 'inlineDone' | null>(null)
  // Ignore a loan lookup once another has started or the page is gone
  const opening = useRef(0)
  const [target] = useState(captureTarget)
  const stopped = useRef(false)
  const fail = (key: JobsErrorKey, err?: unknown) =>
    setError({ key, detail: err ? apiErrorDetail(err) : undefined })
  /**
   * Another tab may have switched server or tenant, where the same loan ids can
   * exist. The page then stops until it is restarted on the new one.
   */
  const targetChanged = useCallback(() => {
    if (!stopped.current && isCurrentTarget(target)) return false
    stopped.current = true
    setError({ key: 'targetChanged' })
    return true
  }, [target])
  // Drops an error once the request behind it has worked again
  const recovered = (key: JobsErrorKey) =>
    setError(e => (e && 'key' in e && e.key === key ? null : e))

  useEffect(
    () => () => {
      opening.current++
    },
    []
  )

  useEffect(() => {
    let cancelled = false
    if (targetChanged()) return
    ;(async () => {
      try {
        const on = await readRunning()
        if (cancelled || targetChanged()) return
        setRunning(previous => previous || on)
        const oldest = await fineract.get<CobDates>(
          'v1/loans/oldest-cob-closed'
        )
        if (cancelled || targetChanged()) return
        setDates(oldest.data ?? {})
        recovered('loadCatchUp')
      } catch (err) {
        if (cancelled || targetChanged()) return
        setStatusFailed(true)
        fail('loadCatchUp', err)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [reload, targetChanged])

  // Polls only while a catch-up runs; leaving the page clears the timer
  useEffect(() => {
    if (!running) return
    let cancelled = false
    let idle = 0
    let timer: ReturnType<typeof setTimeout>
    const poll = async () => {
      if (targetChanged()) return
      try {
        const on = await readRunning()
        if (cancelled || targetChanged()) return
        idle = on ? 0 : idle + 1
        recovered('loadCatchUp')
      } catch (err) {
        if (cancelled || targetChanged()) return
        fail('loadCatchUp', err)
      }
      if (idle < IDLE_READS) {
        timer = setTimeout(poll, POLL_MS)
        return
      }
      setRunning(false)
      // The finished catch-up has moved the dates and the locked loans
      setReload(n => n + 1)
    }
    timer = setTimeout(poll, POLL_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [running, targetChanged])

  useEffect(() => {
    let cancelled = false
    if (targetChanged()) return
    setLoading(true)
    setSelected([])
    // Rows of the previous page must not stay selectable while this one loads
    setLoans([])
    setListFailed(false)
    ;(async () => {
      try {
        const res = await fineract.get<{ content?: LockedLoan[] }>(
          'v1/loans/locked',
          { params: { page, limit: PAGE_SIZE } }
        )
        if (cancelled) return
        if (targetChanged()) {
          setListFailed(true)
          return
        }
        const content = res.data?.content ?? []
        recovered('loadLocked')
        // Unlocking the last loans of a page leaves it empty
        if (!content.length && page > 0) setPage(page - 1)
        else setLoans(content)
      } catch (err) {
        if (cancelled) return
        setListFailed(true)
        if (!targetChanged()) fail('loadLocked', err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [page, reload, targetChanged])

  const runCatchUp = async () => {
    if (targetChanged()) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const res = await fineract.post('v1/loans/catch-up', {})
      // 202: started. 200: every loan was already up to date.
      if (res.status === 202) setRunning(true)
      else setNotice('upToDate')
    } catch (err) {
      fail('runCatchUp', err)
    } finally {
      setBusy(false)
      // A refused start can mean one is already running
      setReload(n => n + 1)
    }
  }

  const runInlineCob = async () => {
    if (targetChanged()) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await fineract.post('v1/jobs/LOAN_COB/inline', {
        loanIds: selected,
      })
      setNotice('inlineDone')
    } catch (err) {
      fail('inlineCob', err)
    } finally {
      setBusy(false)
      setReload(n => n + 1)
    }
  }

  // A client's loan has no view of its own yet, so it opens the client page
  const openLoan = async (loanId: number) => {
    if (targetChanged()) return
    const request = ++opening.current
    try {
      const res = await fineract.get<{
        clientId?: number
        group?: { id?: number }
      }>(`v1/loans/${loanId}`)
      if (request !== opening.current || targetChanged()) return
      const { clientId, group } = res.data ?? {}
      if (clientId) navigate(`/clients/${clientId}/general`)
      else if (group?.id)
        navigate(`/groups/${group.id}/loans-accounts/${loanId}/general`)
      else fail('loadLoan')
    } catch (err) {
      if (request === opening.current && !targetChanged()) fail('loadLoan', err)
    }
  }

  const retry = () => (targetChanged() ? onRestart() : setReload(n => n + 1))

  const term = search.trim().toLowerCase()
  const visible = loans.filter(loan =>
    [loan.loanId, loan.lockOwner, loan.error]
      .join(' ')
      .toLowerCase()
      .includes(term)
  )
  const retryButton = (
    <Button variant="outline" size="sm" className="ml-3" onClick={retry}>
      {t('jobs.cob.retry')}
    </Button>
  )
  // Without a status, Run Catch-Up stays disabled and nothing polls
  const statusMissing =
    running === null &&
    statusFailed &&
    !listFailed &&
    !(error && 'key' in error && error.key === 'targetChanged')
  const empty = loading ? (
    t('jobs.cob.loading')
  ) : listFailed ? (
    <Button variant="outline" size="sm" onClick={retry}>
      {t('jobs.cob.retry')}
    </Button>
  ) : term && loans.length ? (
    t('jobs.cob.noMatch')
  ) : (
    t('jobs.cob.empty')
  )

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        showTitle
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('common:nav.system'), href: '/system' },
          { label: t('manageJobs'), current: true },
        ]}
      />
      <JobsTabs />

      {error && 'key' in error && (
        <div
          role="alert"
          className="mb-6 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {error.detail ?? t(`jobs.errors.${error.key}`)}
          {!listFailed && error.key === 'targetChanged' && retryButton}
        </div>
      )}

      <p
        role="status"
        className="mb-4 text-sm text-green-700 dark:text-green-400 empty:mb-0"
      >
        {notice && t(`jobs.cob.${notice}`)}
      </p>

      <section className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-4 py-3">
        <div>
          <h2 className="font-semibold">{t('jobs.cob.catchUp')}</h2>
          <p role="status" className="text-sm text-zinc-600 dark:text-zinc-300">
            {running === null
              ? ''
              : running
                ? t('jobs.cob.running')
                : t('jobs.cob.idle')}
          </p>
          {dates.cobProcessedDate && (
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              {t('jobs.cob.dates', {
                processed: formatDate(dates.cobProcessedDate),
                business: formatDate(dates.cobBusinessDate),
              })}
            </p>
          )}
        </div>
        <div>
          <Button onClick={runCatchUp} disabled={busy || running !== false}>
            {t('jobs.cob.runCatchUp')}
          </Button>
          {statusMissing && retryButton}
        </div>
      </section>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-4">
        <h2 className="font-semibold">{t('jobs.cob.lockedLoans')}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="search"
            className="w-64"
            aria-label={t('jobs.cob.search')}
            placeholder={t('jobs.cob.search')}
            value={search}
            onChange={e => {
              setSearch(e.target.value)
              // Never run COB on a row the search has hidden
              setSelected([])
            }}
          />
          <HasPermission permission="EXECUTE_INLINE_JOB">
            <Button
              onClick={runInlineCob}
              disabled={busy || selected.length === 0}
            >
              {t('jobs.cob.runInline')}
            </Button>
          </HasPermission>
        </div>
      </div>

      <LockedLoansTable
        loans={visible}
        selected={selected}
        onSelect={setSelected}
        onOpen={openLoan}
        empty={empty}
      />

      <div className="mt-4 flex items-center justify-end gap-2">
        <span className="text-sm text-zinc-600 dark:text-zinc-300">
          {t('jobs.cob.page', { page: page + 1 })}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={loading || page === 0}
          onClick={() => setPage(page - 1)}
        >
          {t('common:actions.prev')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          // The endpoint returns no total, so a full page may have a next one
          disabled={loading || loans.length < PAGE_SIZE}
          onClick={() => setPage(page + 1)}
        >
          {t('common:actions.next')}
        </Button>
      </div>
    </div>
  )
}

/** COB under System > Manage Jobs: catch-up and the loans COB has locked */
const CobJobs = () => {
  const [run, setRun] = useState(0)
  return <CobPage key={run} onRestart={() => setRun(run + 1)} />
}

export default CobJobs
