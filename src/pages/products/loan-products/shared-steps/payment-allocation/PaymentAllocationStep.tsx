/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useId, useState, type Dispatch } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowUp, GripVertical, Trash2 } from 'lucide-react'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import AppSelect from '@/components/custom/select/AppSelect'
import { cn } from '@/lib/utils'
import {
  addableTransactionTypes,
  allocationProblems,
  DEFAULT_TRANSACTION_TYPE,
  dueTypeOf,
  type AllocationAction,
  type AllocationState,
  type AllocationTab,
  type AllocationTemplate,
  type CreditAllocationStrategy,
  type DueType,
} from './allocationModel'
import { useAllocationLabels, type AllocationLabels } from './allocationLabels'

interface PaymentAllocationStepProps {
  template: AllocationTemplate
  allocations: AllocationState
  dispatch: Dispatch<AllocationAction>
  /** The product's loan schedule processing type (Horizontal by default). */
  processingType?: string
}

/**
 * The advanced payment allocation of a loan product: for each transaction
 * type, the order in which a payment pays the parts of an installment. Shared
 * by the classic form and the template wizard; the state lives with the page.
 */
const PaymentAllocationStep = ({
  template,
  allocations,
  dispatch,
  processingType,
}: PaymentAllocationStepProps) => {
  const { t } = useTranslation('products')
  const labels = useAllocationLabels(template)
  const [announcement, setAnnouncement] = useState('')
  const [openTabs, setOpenTabs] = useState<string[]>([DEFAULT_TRANSACTION_TYPE])
  const problems = allocationProblems(allocations, processingType)
  const tabsWithProblems = new Set(
    problems.flatMap(problem =>
      'transactionType' in problem ? [problem.transactionType] : []
    )
  )

  const move = (tab: AllocationTab, from: number, to: number) => {
    if (to < 0 || to >= tab.order.length || from === to) return
    dispatch({
      type: 'move',
      transactionType: tab.transactionType,
      from,
      to,
    })
    const ruleName =
      tab.kind === 'payment'
        ? labels.paymentRule(tab.order[from])
        : labels.creditRule(tab.order[from])
    setAnnouncement(
      t('loanProductPaymentAllocation.moved', {
        rule: ruleName,
        position: to + 1,
        total: tab.order.length,
      })
    )
  }

  const add = (code: string) => {
    const transactionType = addableTransactionTypes(allocations, template).find(
      type => type.code === code
    )
    if (!transactionType) return
    dispatch({ type: 'add', transactionType, template })
    setOpenTabs(open => [...open, code])
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="space-y-1">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {t('loanProductPaymentAllocation.intro')}
        </p>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          {t('loanProductPaymentAllocation.reorderHint')}
        </p>
      </div>

      <Accordion
        type="multiple"
        value={openTabs}
        onValueChange={setOpenTabs}
        className="rounded-md border"
      >
        {allocations.map(tab => (
          <AccordionItem
            key={tab.transactionType}
            value={tab.transactionType}
            className="px-4"
          >
            {/* Radix wraps the trigger in an h3: let it take the row */}
            <div className="flex items-center gap-2 [&>h3]:flex-1">
              <AccordionTrigger
                className={cn(
                  'flex-1 hover:no-underline',
                  tabsWithProblems.has(tab.transactionType) &&
                    'text-red-600 dark:text-red-400'
                )}
              >
                <span className="flex flex-1 items-center justify-between gap-4">
                  <span className="font-semibold">
                    {labels.transactionType(tab.transactionType)}
                  </span>
                  <span className="text-sm font-normal text-zinc-500 dark:text-zinc-400">
                    {tab.kind === 'payment'
                      ? labels.futureRule(tab.futureInstallmentRule)
                      : labels.strategy(tab.strategy)}
                  </span>
                </span>
              </AccordionTrigger>
              {tab.transactionType !== DEFAULT_TRANSACTION_TYPE && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('loanProductPaymentAllocation.remove', {
                    type: labels.transactionType(tab.transactionType),
                  })}
                  onClick={() =>
                    dispatch({
                      type: 'remove',
                      transactionType: tab.transactionType,
                    })
                  }
                >
                  <Trash2 className="h-4 w-4 text-red-600" />
                </Button>
              )}
            </div>
            <AccordionContent className="space-y-4">
              {tab.kind === 'payment' ? (
                <>
                  <RuleOrder
                    tab={tab}
                    ruleName={labels.paymentRule}
                    ruleColumn={t(
                      'loanProductPaymentAllocation.columns.paymentRule'
                    )}
                    showDueType
                    onMove={(from, to) => move(tab, from, to)}
                  />
                  <AppSelect
                    selectLabel={t(
                      'loanProductPaymentAllocation.futureInstallmentRule'
                    )}
                    selectPlaceholder={t(
                      'loanProductPaymentAllocation.futureInstallmentRule'
                    )}
                    selectValue={tab.futureInstallmentRule}
                    selectOnChange={rule =>
                      dispatch({
                        type: 'setFutureRule',
                        transactionType: tab.transactionType,
                        rule,
                      })
                    }
                    selectOptions={Array.from(
                      template.advancedPaymentAllocationFutureInstallmentAllocationRules ??
                        []
                    ).flatMap(option =>
                      option.code
                        ? [
                            {
                              id: option.code,
                              name: labels.futureRule(option.code),
                            },
                          ]
                        : []
                    )}
                  />
                </>
              ) : (
                <>
                  <CreditStrategy
                    tab={tab}
                    labels={labels}
                    options={(template.creditAllocationStrategyOptions ?? [])
                      .flatMap(option => (option.code ? [option.code] : []))
                      .filter(
                        (code): code is CreditAllocationStrategy =>
                          code === 'RULE_BASED' || code === 'PRINCIPAL_ONLY'
                      )}
                    onChange={strategy =>
                      dispatch({
                        type: 'setCreditStrategy',
                        transactionType: tab.transactionType,
                        strategy,
                      })
                    }
                  />
                  {tab.strategy === 'RULE_BASED' ? (
                    <RuleOrder
                      tab={tab}
                      ruleName={labels.creditRule}
                      ruleColumn={t(
                        'loanProductPaymentAllocation.columns.creditRule'
                      )}
                      onMove={(from, to) => move(tab, from, to)}
                    />
                  ) : (
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">
                      {t('loanProductPaymentAllocation.principalOnlyHint')}
                    </p>
                  )}
                </>
              )}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>

      <AddTransactionType
        template={template}
        allocations={allocations}
        labels={labels}
        onAdd={add}
      />

      {problems.length > 0 && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          <p className="font-medium">
            {t('loanProductPaymentAllocation.problemsTitle')}
          </p>
          <ul className="mt-1 list-disc pl-5">
            {problems.map(problem => (
              <li
                key={`${problem.kind}-${'transactionType' in problem ? problem.transactionType : ''}`}
              >
                {labels.problem(problem)}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </div>
  )
}

const DUE_TYPE_STYLES: Record<DueType, string> = {
  pastDue: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
  due: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  inAdvance:
    'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
}

interface RuleOrderProps {
  tab: AllocationTab
  ruleName: (code: string) => string
  ruleColumn: string
  showDueType?: boolean
  onMove: (from: number, to: number) => void
}

/**
 * The rules of one allocation in paying order. Rows move by dragging them or
 * with the arrow buttons, which keyboard, touch and screen reader users need.
 */
const RuleOrder = ({
  tab,
  ruleName,
  ruleColumn,
  showDueType = false,
  onMove,
}: RuleOrderProps) => {
  const { t } = useTranslation('products')
  const [dragFrom, setDragFrom] = useState<number | null>(null)
  const [dropOn, setDropOn] = useState<number | null>(null)
  const last = tab.order.length - 1

  const endDrag = () => {
    setDragFrom(null)
    setDropOn(null)
  }

  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b text-left text-zinc-500 dark:text-zinc-400">
          <th className="w-8 py-2" aria-hidden="true" />
          <th className="w-14 py-2 font-medium">
            {t('loanProductPaymentAllocation.columns.order')}
          </th>
          <th className="py-2 font-medium">{ruleColumn}</th>
          {showDueType && (
            <th className="py-2 font-medium">
              {t('loanProductPaymentAllocation.columns.dueType')}
            </th>
          )}
          <th className="w-24 py-2 text-right font-medium">
            {t('loanProductPaymentAllocation.columns.move')}
          </th>
        </tr>
      </thead>
      <tbody>
        {tab.order.map((rule, index) => {
          const name = ruleName(rule)
          const dueType = dueTypeOf(rule)
          return (
            <tr
              key={rule}
              draggable
              onDragStart={event => {
                event.dataTransfer.effectAllowed = 'move'
                event.dataTransfer.setData('text/plain', rule)
                setDragFrom(index)
              }}
              onDragOver={event => {
                event.preventDefault()
                setDropOn(index)
              }}
              onDrop={event => {
                event.preventDefault()
                if (dragFrom !== null) onMove(dragFrom, index)
                endDrag()
              }}
              onDragEnd={endDrag}
              className={cn(
                'border-b last:border-b-0',
                dragFrom === index && 'opacity-50',
                dropOn === index &&
                  dragFrom !== index &&
                  'bg-[#2081C3]/10 outline outline-1 outline-[#2081C3]'
              )}
            >
              <td className="py-1.5 text-zinc-400">
                {/* Dragging is mouse-only; the arrow buttons are the accessible way */}
                <GripVertical
                  className="h-4 w-4 cursor-grab"
                  aria-hidden="true"
                />
              </td>
              <td className="py-1.5 tabular-nums">{index + 1}</td>
              <td className="py-1.5">{name}</td>
              {showDueType && (
                <td className="py-1.5">
                  {dueType && (
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-xs font-medium',
                        DUE_TYPE_STYLES[dueType]
                      )}
                    >
                      {t(`loanProductPaymentAllocation.dueTypes.${dueType}`)}
                    </span>
                  )}
                </td>
              )}
              <td className="py-1.5 text-right">
                {/* aria-disabled, not disabled: the button keeps focus at the ends */}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 aria-disabled:opacity-30"
                  aria-disabled={index === 0}
                  aria-label={t('loanProductPaymentAllocation.moveUp', {
                    rule: name,
                  })}
                  onClick={() => onMove(index, index - 1)}
                >
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 aria-disabled:opacity-30"
                  aria-disabled={index === last}
                  aria-label={t('loanProductPaymentAllocation.moveDown', {
                    rule: name,
                  })}
                  onClick={() => onMove(index, index + 1)}
                >
                  <ArrowDown className="h-4 w-4" />
                </Button>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

interface CreditStrategyProps {
  tab: Extract<AllocationTab, { kind: 'credit' }>
  labels: AllocationLabels
  options: CreditAllocationStrategy[]
  onChange: (strategy: CreditAllocationStrategy) => void
}

const CreditStrategy = ({
  tab,
  labels,
  options,
  onChange,
}: CreditStrategyProps) => {
  const { t } = useTranslation('products')
  const id = useId()
  return (
    <div className="space-y-2">
      <Label id={id}>{t('loanProductPaymentAllocation.creditStrategy')}</Label>
      <RadioGroup
        aria-labelledby={id}
        value={tab.strategy}
        onValueChange={value => onChange(value as CreditAllocationStrategy)}
        className="flex flex-wrap gap-6"
      >
        {options.map(strategy => (
          <div key={strategy} className="flex items-center gap-2">
            <RadioGroupItem value={strategy} id={`${id}-${strategy}`} />
            <Label htmlFor={`${id}-${strategy}`} className="font-normal">
              {labels.strategy(strategy)}
            </Label>
          </div>
        ))}
      </RadioGroup>
    </div>
  )
}

interface AddTransactionTypeProps {
  template: AllocationTemplate
  allocations: AllocationState
  labels: AllocationLabels
  onAdd: (code: string) => void
}

/** Picks a transaction type to give its own allocation. */
const AddTransactionType = ({
  template,
  allocations,
  labels,
  onAdd,
}: AddTransactionTypeProps) => {
  const { t } = useTranslation('products')
  const id = useId()
  const [selected, setSelected] = useState('')
  const addable = addableTransactionTypes(allocations, template)
  if (!addable.length) return null

  const groups = [
    {
      kind: 'payment',
      label: t('loanProductPaymentAllocation.addType.payment'),
    },
    {
      kind: 'credit',
      label: t('loanProductPaymentAllocation.addType.credit'),
    },
  ] as const

  return (
    <div className="flex flex-col gap-2 md:flex-row md:items-end">
      <div className="flex-1 space-y-2 md:max-w-sm">
        <Label htmlFor={id}>
          {t('loanProductPaymentAllocation.addType.label')}
        </Label>
        <Select value={selected} onValueChange={setSelected}>
          <SelectTrigger id={id} className="w-full">
            <SelectValue
              placeholder={t(
                'loanProductPaymentAllocation.addType.placeholder'
              )}
            />
          </SelectTrigger>
          <SelectContent>
            {groups.map(group => {
              const types = addable.filter(type => type.kind === group.kind)
              return types.length ? (
                <SelectGroup key={group.kind}>
                  <SelectLabel>{group.label}</SelectLabel>
                  {types.map(type => (
                    <SelectItem key={type.code} value={type.code}>
                      {labels.transactionType(type.code)}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ) : null
            })}
          </SelectContent>
        </Select>
      </div>
      <Button
        type="button"
        variant="outline"
        disabled={!selected}
        onClick={() => {
          onAdd(selected)
          setSelected('')
        }}
      >
        {t('loanProductPaymentAllocation.addType.add')}
      </Button>
    </div>
  )
}

export default PaymentAllocationStep
