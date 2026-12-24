/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

import type { JobParameter, JobRunRequest, SchedulerJob } from './types'
import { useReturnFocus } from './useReturnFocus'

type Props = {
  jobs: SchedulerJob[]
  onCancel: () => void
  onRun: (requests: JobRunRequest[]) => void
}

/** Confirms a manual run: which of the selected jobs, and with what parameters */
const RunJobsDialog = ({ jobs, onCancel, onRun }: Props) => {
  const { t } = useTranslation(['organization', 'common'])
  const [excluded, setExcluded] = useState<number[]>([])
  const [rows, setRows] = useState<Record<number, JobParameter[]>>({})

  const returnFocus = useReturnFocus()

  const included = jobs.filter(j => !excluded.includes(j.jobId ?? -1))

  const setJobRows = (id: number, next: JobParameter[]) =>
    setRows(prev => ({ ...prev, [id]: next }))

  // A value typed without a name would be lost, so it blocks the run
  const unnamed = included.some(job =>
    (rows[job.jobId ?? -1] ?? []).some(
      p => !p.parameterName.trim() && p.parameterValue.trim()
    )
  )

  const run = () =>
    onRun(
      included.map(job => ({
        jobId: job.jobId ?? -1,
        // Empty rows have nothing to send
        parameters: (rows[job.jobId ?? -1] ?? [])
          .map(p => ({ ...p, parameterName: p.parameterName.trim() }))
          .filter(p => p.parameterName),
      }))
    )

  return (
    <Dialog open onOpenChange={open => !open && onCancel()}>
      <DialogContent
        className="max-h-[85vh] overflow-y-auto"
        onCloseAutoFocus={returnFocus}
      >
        <DialogHeader>
          <DialogTitle>{t('jobs.run.title')}</DialogTitle>
          <DialogDescription>{t('jobs.run.description')}</DialogDescription>
        </DialogHeader>

        {jobs.map(job => {
          const id = job.jobId ?? -1
          const name = job.displayName ?? ''
          const parameters = rows[id] ?? []
          const change = (index: number, patch: Partial<JobParameter>) =>
            setJobRows(
              id,
              parameters.map((p, i) => (i === index ? { ...p, ...patch } : p))
            )
          return (
            <fieldset key={id} aria-label={name} className="space-y-2">
              <label className="flex items-center gap-2 font-medium">
                <Checkbox
                  aria-label={t('jobs.list.selectJob', { name })}
                  checked={!excluded.includes(id)}
                  onCheckedChange={v =>
                    setExcluded(prev =>
                      v === true ? prev.filter(x => x !== id) : [...prev, id]
                    )
                  }
                />
                {name}
              </label>
              {parameters.map((parameter, index) => (
                <div key={index} className="flex gap-2">
                  <Input
                    aria-label={t('jobs.run.parameterName')}
                    placeholder={t('jobs.run.parameterName')}
                    value={parameter.parameterName}
                    onChange={e =>
                      change(index, { parameterName: e.target.value })
                    }
                  />
                  <Input
                    aria-label={t('jobs.run.parameterValue')}
                    placeholder={t('jobs.run.parameterValue')}
                    value={parameter.parameterValue}
                    onChange={e =>
                      change(index, { parameterValue: e.target.value })
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() =>
                      setJobRows(
                        id,
                        parameters.filter((_, i) => i !== index)
                      )
                    }
                  >
                    {t('jobs.run.removeParameter')}
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={t('jobs.run.addParameterTo', { name })}
                onClick={() =>
                  setJobRows(id, [
                    ...parameters,
                    { parameterName: '', parameterValue: '' },
                  ])
                }
              >
                {t('jobs.run.addParameter')}
              </Button>
            </fieldset>
          )
        })}

        {unnamed && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {t('jobs.run.nameRequired')}
          </p>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            {t('common:actions.cancel')}
          </Button>
          <Button
            type="button"
            disabled={included.length === 0 || unnamed}
            onClick={run}
          >
            {t('jobs.run.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default RunJobsDialog
