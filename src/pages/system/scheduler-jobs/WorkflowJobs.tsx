/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faArrowDown,
  faArrowUp,
  faTrash,
} from '@fortawesome/free-solid-svg-icons'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import fineract from '@/lib/axios'
import { captureTarget, getAuthHeaders, requestTo } from '@/lib/http-client'

import JobsTabs from './JobsTabs'
import { apiErrorDetail } from './types'

type ConfiguredStep = { stepName: string; order: number }
type AvailableStep = { stepName: string; stepDescription?: string }

const errorBox =
  'mb-4 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300'

/** Translated at render */
type PageError = {
  key:
    | 'jobs.workflow.loadFailed'
    | 'jobs.workflow.saveFailed'
    | 'jobs.workflow.targetChanged'
  detail?: string | null
}

/** The steps of one job: add, remove and reorder, then apply or cancel */
const StepEditor = ({
  jobName,
  onBusy,
}: {
  jobName: string
  onBusy: (busy: boolean) => void
}) => {
  const { t } = useTranslation(['organization', 'common'])
  const [saved, setSaved] = useState<string[] | null>(null)
  const [steps, setSteps] = useState<string[]>([])
  const [available, setAvailable] = useState<AvailableStep[]>([])
  const [toAdd, setToAdd] = useState('')
  // The name outlives `confirming` so the dialog keeps it while closing
  const [removing, setRemoving] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  // A save failed and what Fineract now holds could not be read back
  const [unknown, setUnknown] = useState(false)
  const [error, setError] = useState<PageError | null>(null)
  const removeTrigger = useRef<HTMLButtonElement | null>(null)
  const stepPicker = useRef<HTMLButtonElement>(null)
  // The draft belongs to the server and tenant it was loaded from: another tab
  // can switch either, and the same job name can exist in both
  const [target] = useState(captureTarget)

  const fetchSteps = useCallback(async () => {
    const { url, headers } = requestTo(target, `v1/jobs/${jobName}/steps`)
    const res = await fineract.get<{ businessSteps: ConfiguredStep[] }>(url, {
      headers,
    })
    return [...(res.data?.businessSteps ?? [])]
      .sort((a, b) => a.order - b.order)
      .map(s => s.stepName)
  }, [jobName, target])

  useEffect(() => {
    // A superseded load must not overwrite later edits
    let current = true
    const load = async () => {
      try {
        const offered = requestTo(target, `v1/jobs/${jobName}/available-steps`)
        const [names, all] = await Promise.all([
          fetchSteps(),
          fineract.get<{ availableBusinessSteps: AvailableStep[] }>(
            offered.url,
            { headers: offered.headers }
          ),
        ])
        if (!current) return
        setSaved(names)
        setSteps(names)
        setAvailable(all.data?.availableBusinessSteps ?? [])
      } catch (err) {
        if (!current) return
        setError({
          key: 'jobs.workflow.loadFailed',
          detail: apiErrorDetail(err),
        })
      }
    }
    load()
    return () => {
      current = false
    }
  }, [jobName, target, fetchSteps])

  const change = (next: string[]) => {
    setSteps(next)
    setDone(false)
  }

  const move = (index: number, by: -1 | 1, button: HTMLButtonElement) => {
    if (busy || !steps[index + by]) return
    const next = [...steps]
    ;[next[index], next[index + by]] = [next[index + by], next[index]]
    // Reordering the row blurs the pressed button, so give the focus back
    flushSync(() => change(next))
    button.focus()
  }

  const apply = async () => {
    const now = captureTarget()
    if (now.server !== target.server || now.tenant !== target.tenant) {
      setError({ key: 'jobs.workflow.targetChanged' })
      return
    }
    const credential = getAuthHeaders().Authorization
    setBusy(true)
    onBusy(true)
    setError(null)
    try {
      const { url, headers } = requestTo(target, `v1/jobs/${jobName}/steps`)
      await fineract.put(
        url,
        {
          businessSteps: steps.map((stepName, i) => ({
            stepName,
            order: i + 1,
          })),
        },
        { headers }
      )
      setSaved(steps)
      setUnknown(false)
      setDone(true)
    } catch (err) {
      setError({
        key: 'jobs.workflow.saveFailed',
        detail: apiErrorDetail(err),
      })
      // The response may have been lost after the save went through, so Cancel
      // must return to what Fineract holds now
      // Not after another sign-in: the read would carry that credential
      const held =
        getAuthHeaders().Authorization === credential
          ? await fetchSteps().catch(() => null)
          : null
      if (held) setSaved(held)
      setUnknown(!held)
    } finally {
      setBusy(false)
      onBusy(false)
    }
  }

  const describe = (stepName: string) =>
    available.find(s => s.stepName === stepName)?.stepDescription ?? stepName
  const unlinked = available
    .filter(s => !steps.includes(s.stepName))
    .sort((a, b) => describe(a.stepName).localeCompare(describe(b.stepName)))
  const dirty = saved !== null && saved.join() !== steps.join()

  if (saved === null) {
    return error ? (
      <div role="alert" className={errorBox}>
        {error.detail ?? t(error.key)}
      </div>
    ) : (
      <p role="status">{t('jobs.workflow.loading')}</p>
    )
  }

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className={errorBox}>
          {error.detail ?? t(error.key)}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Select value={toAdd} onValueChange={setToAdd}>
          <SelectTrigger
            ref={stepPicker}
            className="w-80"
            aria-label={t('jobs.workflow.step')}
            disabled={unlinked.length === 0}
          >
            <SelectValue
              placeholder={
                unlinked.length
                  ? t('jobs.workflow.step')
                  : t('jobs.workflow.allLinked')
              }
            />
          </SelectTrigger>
          <SelectContent>
            {unlinked.map(s => (
              <SelectItem key={s.stepName} value={s.stepName}>
                {describe(s.stepName)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="outline"
          disabled={!toAdd || busy}
          onClick={() => {
            change([...steps, toAdd])
            setToAdd('')
          }}
        >
          {t('jobs.workflow.addStep')}
        </Button>
      </div>

      {steps.length === 0 ? (
        <p>{t('jobs.workflow.empty')}</p>
      ) : (
        <ol className="divide-y rounded-lg border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-800">
          {steps.map((stepName, index) => {
            const name = describe(stepName)
            return (
              <li key={stepName} className="flex items-center gap-3 px-4 py-2">
                <span className="w-6 text-zinc-500">{index + 1}</span>
                <span className="flex-1">{name}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={t('jobs.workflow.moveUp', { name })}
                  aria-disabled={busy || index === 0}
                  className="aria-disabled:opacity-50"
                  onClick={e => move(index, -1, e.currentTarget)}
                >
                  <FontAwesomeIcon icon={faArrowUp} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={t('jobs.workflow.moveDown', { name })}
                  aria-disabled={busy || index === steps.length - 1}
                  className="aria-disabled:opacity-50"
                  onClick={e => move(index, 1, e.currentTarget)}
                >
                  <FontAwesomeIcon icon={faArrowDown} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={t('jobs.workflow.remove', { name })}
                  disabled={busy}
                  onClick={e => {
                    removeTrigger.current = e.currentTarget
                    setRemoving(stepName)
                    setConfirming(true)
                  }}
                >
                  <FontAwesomeIcon icon={faTrash} />
                </Button>
              </li>
            )
          })}
        </ol>
      )}

      <div className="flex gap-2">
        <Button
          type="button"
          className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
          disabled={(!dirty && !unknown) || busy}
          onClick={apply}
        >
          {t('jobs.workflow.apply')}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!dirty || busy || unknown}
          onClick={() => {
            change(saved)
            setToAdd('')
            setError(null)
          }}
        >
          {t('common:actions.cancel')}
        </Button>
        <p
          role="status"
          className="self-center text-sm text-green-700 dark:text-green-300"
        >
          {done && t('jobs.workflow.saved')}
        </p>
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent
          onCloseAutoFocus={e => {
            e.preventDefault()
            const trigger = removeTrigger.current
            const next = trigger?.isConnected ? trigger : stepPicker.current
            next?.focus()
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('jobs.workflow.removeTitle')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('jobs.workflow.removeBody', {
                name: describe(removing),
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common:actions.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => change(steps.filter(s => s !== removing))}
            >
              {t('jobs.workflow.confirmRemove')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

/** System > Manage Jobs > Workflow Jobs: the business steps each job runs */
const WorkflowJobs = () => {
  const { t } = useTranslation(['organization', 'common'])
  const [jobNames, setJobNames] = useState<string[] | null>(null)
  const [jobName, setJobName] = useState('')
  const [error, setError] = useState<PageError | null>(null)
  // Switching jobs mid-save would reload the steps before the save has landed
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let current = true
    fineract
      .get<{ businessJobs: string[] }>('v1/jobs/names')
      .then(res => {
        if (!current) return
        setJobNames(
          [...(res.data?.businessJobs ?? [])].sort((a, b) => a.localeCompare(b))
        )
      })
      .catch(err => {
        if (!current) return
        setError({
          key: 'jobs.workflow.loadFailed',
          detail: apiErrorDetail(err),
        })
      })
    return () => {
      current = false
    }
  }, [])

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

      {error && (
        <div role="alert" className={errorBox}>
          {error.detail ?? t(error.key)}
        </div>
      )}
      {!error && jobNames === null && (
        <p role="status">{t('jobs.workflow.loading')}</p>
      )}
      {jobNames?.length === 0 && <p>{t('jobs.workflow.noJobs')}</p>}

      {jobNames && jobNames.length > 0 && (
        <>
          <Select value={jobName} onValueChange={setJobName} disabled={saving}>
            <SelectTrigger
              className="mb-6 w-80"
              aria-label={t('jobs.workflow.job')}
            >
              <SelectValue placeholder={t('jobs.workflow.selectJob')} />
            </SelectTrigger>
            <SelectContent>
              {jobNames.map(name => (
                <SelectItem key={name} value={name}>
                  {name.split('_').join(' ')}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {jobName && (
            <StepEditor key={jobName} jobName={jobName} onBusy={setSaving} />
          )}
        </>
      )}
    </div>
  )
}

export default WorkflowJobs
