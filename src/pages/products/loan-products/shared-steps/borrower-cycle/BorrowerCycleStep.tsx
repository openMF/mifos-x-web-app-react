/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useId, useRef, useState, type Dispatch, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  CYCLE_LIMITS,
  CYCLE_TERMS,
  CYCLE_VALUES,
  cycleRowErrors,
  MIN_CYCLE_ROWS,
  type CycleAction,
  type CycleRow,
  type CycleState,
  type CycleTerm,
  type CycleValue,
} from './cycleModel'
import { useCycleLabels } from './cycleLabels'

interface BorrowerCycleStepProps {
  cycles: CycleState
  dispatch: Dispatch<CycleAction>
  /** The terms this product can vary; all of them unless told otherwise. */
  terms?: readonly CycleTerm[]
  /** Every error shows, touched or not. */
  showErrors: boolean
}

/**
 * The terms of a borrower's second and later loans: a list each for the
 * principal, the number of repayments and the interest rate. Shared by the
 * classic form and the template wizard; the state lives with the page.
 */
const BorrowerCycleStep = ({
  cycles,
  dispatch,
  terms = CYCLE_TERMS,
  showErrors,
}: BorrowerCycleStepProps) => {
  const { t } = useTranslation('products')
  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {t('loanProductBorrowerCycle.intro')}
      </p>
      {terms.map(term => (
        <CycleList
          key={term}
          term={term}
          rows={cycles.rows[term]}
          nextId={cycles.nextId}
          dispatch={dispatch}
          showErrors={showErrors}
        />
      ))}
    </div>
  )
}

/**
 * Keeps focus where it is until a button's click is done. Leaving a wrong value
 * shows its error, which moves the buttons below it, and a button that moves
 * between press and release gets no click.
 */
const keepFocus = (event: MouseEvent) => event.preventDefault()

/** One row on wide screens: the loan, its three values and Remove. */
const ROW_COLUMNS = 'sm:grid sm:grid-cols-[9rem_1fr_1fr_1fr_2.25rem] sm:gap-3'

interface CycleListProps {
  term: CycleTerm
  rows: readonly CycleRow[]
  nextId: number
  dispatch: Dispatch<CycleAction>
  showErrors: boolean
}

const CycleList = ({
  term,
  rows,
  nextId,
  dispatch,
  showErrors,
}: CycleListProps) => {
  const { t } = useTranslation('products')
  const labels = useCycleLabels()
  const headingId = useId()
  const addButton = useRef<HTMLButtonElement>(null)
  // The row Add just made takes focus as it appears
  const [focusRow, setFocusRow] = useState<number | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const list = labels.list(term)

  const add = () => {
    setFocusRow(nextId)
    dispatch({ type: 'add', term })
  }
  // The button pressed goes away with its row, so focus moves to Add
  const remove = (id: number, loan: string) => {
    dispatch({ type: 'remove', term, id })
    setAnnouncement(t('loanProductBorrowerCycle.removed', { loan, list }))
    addButton.current?.focus()
  }
  const clear = () => {
    dispatch({ type: 'clear', term })
    setAnnouncement(t('loanProductBorrowerCycle.cleared', { list }))
    addButton.current?.focus()
  }

  return (
    <div
      role="group"
      aria-labelledby={headingId}
      className="rounded-md border p-3 sm:p-4"
    >
      <div className="flex min-h-8 items-center justify-between gap-3">
        <h3 id={headingId} className="text-sm font-semibold">
          {list}
        </h3>
        {rows.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={t('loanProductBorrowerCycle.clearList', { list })}
            onMouseDown={keepFocus}
            onClick={clear}
          >
            {t('loanProductBorrowerCycle.clear')}
          </Button>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          {t('loanProductBorrowerCycle.empty')}
        </p>
      ) : (
        <div className="mt-2 flex flex-col gap-3">
          {/* The inputs carry these names themselves */}
          <div
            aria-hidden="true"
            className={`hidden text-sm font-medium text-zinc-500 dark:text-zinc-400 ${ROW_COLUMNS}`}
          >
            <span>{t('loanProductBorrowerCycle.columns.loan')}</span>
            {CYCLE_VALUES.map(value => (
              <span key={value}>
                {labels.column(value)}
                {value === 'default' && ' *'}
              </span>
            ))}
          </div>
          {rows.map((row, index) => (
            <LoanRow
              key={row.id}
              term={term}
              row={row}
              position={index + 1}
              total={rows.length}
              takesFocus={row.id === focusRow}
              showErrors={showErrors}
              onChange={(value, text) =>
                dispatch({ type: 'change', term, id: row.id, value, text })
              }
              onRemove={loan => remove(row.id, loan)}
            />
          ))}
        </div>
      )}

      <Button
        ref={addButton}
        type="button"
        variant="outline"
        size="sm"
        className="mt-3 h-auto min-h-8 max-w-full whitespace-normal"
        aria-label={t('loanProductBorrowerCycle.addTo', { list })}
        onMouseDown={keepFocus}
        onClick={add}
      >
        <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
        {t('loanProductBorrowerCycle.add')}
      </Button>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </div>
  )
}

interface LoanRowProps {
  term: CycleTerm
  row: CycleRow
  position: number
  total: number
  takesFocus: boolean
  showErrors: boolean
  onChange: (value: CycleValue, text: string) => void
  onRemove: (loan: string) => void
}

/** One loan's values: a row on wide screens, a card on narrow ones. */
const LoanRow = ({
  term,
  row,
  position,
  total,
  takesFocus,
  showErrors,
  onChange,
  onRemove,
}: LoanRowProps) => {
  const { t } = useTranslation('products')
  const labels = useCycleLabels()
  const id = useId()
  const [touched, setTouched] = useState<ReadonlySet<CycleValue>>(new Set())
  const errors = cycleRowErrors(term, row)
  const loan = labels.loan(position, total)
  const wholeNumbers = CYCLE_LIMITS[term].decimals === 0

  return (
    <div
      role="group"
      aria-label={loan}
      className={`relative space-y-3 rounded-md border p-3 sm:space-y-0 sm:rounded-none sm:border-0 sm:p-0 ${ROW_COLUMNS}`}
    >
      <p className="pr-9 text-sm font-medium sm:pt-2 sm:pr-0">{loan}</p>
      {CYCLE_VALUES.map((value, column) => {
        const error = errors[value]
        const shown = error && (showErrors || touched.has(value))
        const inputId = `${id}-${value}`
        const required = value === 'default'
        return (
          <div key={value} className="space-y-1">
            <Label htmlFor={inputId} className="sm:hidden">
              {labels.column(value)}
              {required && ' *'}
            </Label>
            <Input
              id={inputId}
              type="number"
              inputMode={wholeNumbers ? 'numeric' : 'decimal'}
              step={wholeNumbers ? 1 : 'any'}
              min={CYCLE_LIMITS[term].min}
              max={CYCLE_LIMITS[term].max}
              aria-label={labels.input(term, position, total, value)}
              aria-required={required || undefined}
              aria-invalid={shown ? true : undefined}
              aria-describedby={shown ? `${inputId}-error` : undefined}
              autoFocus={takesFocus && column === 0}
              value={row[value]}
              onChange={event => onChange(value, event.target.value)}
              onBlur={() => setTouched(prev => new Set(prev).add(value))}
            />
            {shown && (
              <p
                id={`${inputId}-error`}
                className="text-xs text-red-600 dark:text-red-400"
              >
                {labels.error(term, error)}
              </p>
            )}
          </div>
        )
      })}
      {total > MIN_CYCLE_ROWS && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute top-1 right-1 sm:static"
          aria-label={t('loanProductBorrowerCycle.remove', {
            loan,
            list: labels.list(term),
          })}
          onMouseDown={keepFocus}
          onClick={() => onRemove(loan)}
        >
          <Trash2 className="h-4 w-4 text-red-600" aria-hidden="true" />
        </Button>
      )}
    </div>
  )
}

export default BorrowerCycleStep
