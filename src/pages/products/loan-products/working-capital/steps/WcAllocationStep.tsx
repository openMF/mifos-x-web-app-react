/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import AppSelect from '@/components/custom/select/AppSelect'
import {
  addableTypes,
  allocationReducer,
  DEFAULT_TRANSACTION_TYPE,
} from '../workingCapitalAllocation'
import type { StepProps } from './WcDetailsStep'

/**
 * The payment allocation of a working capital product: for each transaction
 * type, the order in which a payment pays penalties, fees and principal. Due
 * and in-advance parts only: unlike a loan product it has no future
 * installment rule and no credit allocation.
 */
const WcAllocationStep = ({ form, update, template }: StepProps) => {
  const { t } = useTranslation('products')
  const loose = t as unknown as (
    key: string,
    options?: Record<string, unknown>
  ) => string
  const [adding, setAdding] = useState('')
  const rulesOf = template.advancedPaymentAllocationTypes ?? []
  const typesOf = template.advancedPaymentAllocationTransactionTypes ?? []
  const ruleName = (code: string) =>
    loose(`loanProductPaymentAllocation.rules.${code}`, {
      defaultValue: rulesOf.find(r => r.code === code)?.value ?? code,
    })
  const typeName = (code: string) =>
    loose(`loanProductPaymentAllocation.transactionTypes.${code}`, {
      defaultValue: typesOf.find(r => r.code === code)?.value ?? code,
    })
  const dispatch = (action: Parameters<typeof allocationReducer>[1]) =>
    update({ allocations: allocationReducer(form.allocations, action) })
  const addable = addableTypes(typesOf, form.allocations)

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground">
        {t('workingCapitalProducts.form.allocation.hint')}
      </p>
      {form.allocations.map(entry => (
        <section
          key={entry.transactionType}
          aria-label={typeName(entry.transactionType)}
          className="rounded-md border p-4"
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-medium">{typeName(entry.transactionType)}</h3>
            {entry.transactionType !== DEFAULT_TRANSACTION_TYPE && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={t('workingCapitalProducts.form.allocation.remove', {
                  type: typeName(entry.transactionType),
                })}
                onClick={() =>
                  dispatch({
                    type: 'remove',
                    transactionType: entry.transactionType,
                  })
                }
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
          <ol className="space-y-2">
            {entry.rules.map((rule, index) => (
              <li
                key={rule}
                className="flex items-center justify-between rounded-md border px-3 py-2"
              >
                <span>
                  {index + 1}. {ruleName(rule)}
                </span>
                <span className="flex gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={index === 0}
                    aria-label={t(
                      'workingCapitalProducts.form.allocation.moveUp',
                      {
                        rule: ruleName(rule),
                      }
                    )}
                    onClick={() =>
                      dispatch({
                        type: 'move',
                        transactionType: entry.transactionType,
                        from: index,
                        to: index - 1,
                      })
                    }
                  >
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={index === entry.rules.length - 1}
                    aria-label={t(
                      'workingCapitalProducts.form.allocation.moveDown',
                      {
                        rule: ruleName(rule),
                      }
                    )}
                    onClick={() =>
                      dispatch({
                        type: 'move',
                        transactionType: entry.transactionType,
                        from: index,
                        to: index + 1,
                      })
                    }
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                </span>
              </li>
            ))}
          </ol>
        </section>
      ))}

      {addable.length > 0 && (
        <div className="flex items-end gap-3">
          <AppSelect
            selectLabel={t('workingCapitalProducts.form.allocation.addType')}
            selectPlaceholder={t(
              'workingCapitalProducts.form.allocation.typePlaceholder'
            )}
            selectValue={adding}
            selectOnChange={setAdding}
            selectOptions={addable.map(code => ({
              id: code,
              name: typeName(code),
            }))}
            selectClassname="w-full md:w-[48%] space-y-2"
          />
          <Button
            type="button"
            variant="outline"
            disabled={adding === ''}
            onClick={() => {
              dispatch({
                type: 'add',
                transactionType: adding,
                // A new type starts in the order the template lists the rules
                rules: rulesOf.map(r => r.code),
              })
              setAdding('')
            }}
          >
            {t('workingCapitalProducts.form.allocation.add')}
          </Button>
        </div>
      )}
    </div>
  )
}

export default WcAllocationStep
