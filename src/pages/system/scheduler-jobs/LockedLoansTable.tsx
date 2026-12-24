/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

import { formatDateTime } from './types'

export type LockedLoan = {
  loanId: number
  lockPlacedOn?: string
  lockOwner?: string
  error?: string
  stacktrace?: string
}

type Props = {
  loans: LockedLoan[]
  selected: number[]
  onSelect: (loanIds: number[]) => void
  onOpen: (loanId: number) => void
  /** Shown in place of the rows when there are none */
  empty: ReactNode
}

const LockedLoansTable = ({
  loans,
  selected,
  onSelect,
  onOpen,
  empty,
}: Props) => {
  const { t, i18n } = useTranslation('organization')
  // The loan stays set while the dialog closes, so its title does not blank
  const [trace, setTrace] = useState<LockedLoan | null>(null)
  const [traceOpen, setTraceOpen] = useState(false)
  const traceTrigger = useRef<HTMLButtonElement | null>(null)
  const container = useRef<HTMLDivElement>(null)

  const allSelected =
    loans.length > 0 && loans.every(l => selected.includes(l.loanId))

  const toggle = (loanId: number) =>
    onSelect(
      selected.includes(loanId)
        ? selected.filter(id => id !== loanId)
        : [...selected, loanId]
    )

  return (
    <div
      ref={container}
      tabIndex={-1}
      className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm overflow-x-auto"
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="px-4 py-3 w-10">
              <Checkbox
                aria-label={t('jobs.cob.selectAll')}
                checked={allSelected}
                disabled={loans.length === 0}
                onCheckedChange={() =>
                  onSelect(allSelected ? [] : loans.map(l => l.loanId))
                }
              />
            </TableHead>
            <TableHead className="px-4 py-3">
              {t('jobs.cob.columns.loanId')}
            </TableHead>
            <TableHead className="px-4 py-3">
              {t('jobs.cob.columns.lockedOn')}
            </TableHead>
            <TableHead className="px-4 py-3">
              {t('jobs.cob.columns.owner')}
            </TableHead>
            <TableHead className="px-4 py-3">
              {t('jobs.cob.columns.error')}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loans.map(loan => (
            <TableRow key={loan.loanId}>
              <TableCell className="px-4 py-3">
                <Checkbox
                  aria-label={t('jobs.cob.selectLoan', { id: loan.loanId })}
                  checked={selected.includes(loan.loanId)}
                  onCheckedChange={() => toggle(loan.loanId)}
                />
              </TableCell>
              <TableCell className="px-4 py-3">
                <Button
                  variant="link"
                  className="h-auto p-0"
                  aria-label={t('jobs.cob.openLoan', { id: loan.loanId })}
                  onClick={() => onOpen(loan.loanId)}
                >
                  {loan.loanId}
                </Button>
              </TableCell>
              <TableCell className="px-4 py-3">
                {formatDateTime(loan.lockPlacedOn, i18n.language)}
              </TableCell>
              <TableCell className="px-4 py-3">
                {loan.lockOwner ?? '—'}
              </TableCell>
              <TableCell className="px-4 py-3 max-w-md">
                <span className="block truncate" title={loan.error}>
                  {loan.error ?? '—'}
                </span>
                {loan.stacktrace && (
                  <Button
                    variant="link"
                    className="h-auto p-0"
                    aria-label={t('jobs.cob.stacktraceTitle', {
                      id: loan.loanId,
                    })}
                    onClick={e => {
                      traceTrigger.current = e.currentTarget
                      setTrace(loan)
                      setTraceOpen(true)
                    }}
                  >
                    {t('jobs.cob.stacktrace')}
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
          {loans.length === 0 && (
            <TableRow>
              <TableCell colSpan={5} className="px-4 py-6 text-center">
                {empty}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      <Dialog open={traceOpen} onOpenChange={setTraceOpen}>
        <DialogContent
          className="sm:max-w-3xl"
          aria-describedby={undefined}
          onCloseAutoFocus={e => {
            e.preventDefault()
            // A finished catch-up reloads the rows, which removes the button
            const trigger = traceTrigger.current
            ;(trigger?.isConnected ? trigger : container.current)?.focus()
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {t('jobs.cob.stacktraceTitle', { id: trace?.loanId })}
            </DialogTitle>
          </DialogHeader>
          <pre
            tabIndex={0}
            className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-words text-xs"
          >
            {trace?.stacktrace}
          </pre>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default LockedLoansTable
