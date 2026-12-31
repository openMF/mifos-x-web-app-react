/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useFormText } from './useFormText'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Trash2 } from 'lucide-react'
import { NONE } from './FormField'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import AppSelect from '@/components/custom/select/AppSelect'
import { glAccountLabel } from '../../loanProductAccounting'
import {
  ACCOUNT_SECTIONS,
  ADVANCED_TABLES,
  emptyTables,
  type AccountList,
  type AccountingRule,
  type AdvancedTableKey,
} from '../workingCapitalProductFormUtils'
import type { WorkingCapitalProductTemplate } from '../workingCapitalProductsApi'
import type { StepProps } from './WcDetailsStep'

const accountsOf = (
  template: WorkingCapitalProductTemplate,
  list: AccountList
) => {
  const o = template.accountingMappingOptions ?? {}
  const assets = o.assetAccountOptions ?? []
  switch (list) {
    case 'asset':
      return assets
    case 'income':
      return o.incomeAccountOptions ?? []
    case 'expense':
      return o.expenseAccountOptions ?? []
    case 'liability':
      return o.liabilityAccountOptions ?? []
    case 'assetOrLiability':
      return (
        o.assetAndLiabilityAccountOptions ?? [
          ...assets,
          ...(o.liabilityAccountOptions ?? []),
        ]
      )
  }
}

const asOptions = (accounts: { id: number; name: string; glCode?: string }[]) =>
  accounts.map(a => ({ id: a.id, name: glAccountLabel(a) }))

const WcAccountingStep = ({
  form,
  update,
  template,
  showErrors,
}: StepProps) => {
  const { t } = useTranslation('products')
  const ruleId = useId()
  const advancedId = useId()
  const errorId = useId()
  const label = useFormText('accounting')
  const on = form.accountingRule !== 'NONE'
  const rules = (template.accountingRuleOptions ?? []).map(o => o.id)
  const setRule = (accountingRule: AccountingRule) =>
    // Leaving accounting off drops every account chosen so far, as Angular does
    update(
      accountingRule === 'NONE'
        ? {
            accountingRule,
            accounts: {},
            advancedAccounting: false,
            advancedTables: emptyTables(),
          }
        : { accountingRule }
    )

  const rows = (key: AdvancedTableKey) => form.advancedTables[key]
  const setRows = (
    key: AdvancedTableKey,
    next: { value: string; account: string }[]
  ) => update({ advancedTables: { ...form.advancedTables, [key]: next } })
  const tableOptions = (key: AdvancedTableKey) =>
    key === 'paymentChannelToFundSourceMappings'
      ? (template.paymentTypeOptions ?? [])
      : key === 'chargeOffReasonToExpenseAccountMappings'
        ? (template.chargeOffReasonOptions ?? [])
        : (template.writeOffReasonOptions ?? [])

  return (
    <div className="flex flex-col gap-6">
      <div className="space-y-2">
        <Label id={ruleId}>{label('rule')}</Label>
        <RadioGroup
          aria-labelledby={ruleId}
          className="flex gap-6"
          value={form.accountingRule}
          onValueChange={v => setRule(v as AccountingRule)}
        >
          {(rules.length ? rules : ['NONE', 'ACC_DEF_REV_AM']).map(rule => (
            <div key={rule} className="flex items-center gap-2">
              <RadioGroupItem value={String(rule)} id={`${ruleId}-${rule}`} />
              <Label htmlFor={`${ruleId}-${rule}`} className="font-normal">
                {label(`rules.${rule}`, { defaultValue: String(rule) })}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </div>

      {on &&
        ACCOUNT_SECTIONS.map(({ section, fields }) => (
          <section key={section} className="space-y-4">
            <h3 className="text-base font-semibold">
              {label(`sections.${section}`)}
            </h3>
            <div className="grid gap-6 md:grid-cols-2">
              {fields.map(field => {
                const value = form.accounts[field.key] ?? ''
                const missing = showErrors && field.required && value === ''
                return (
                  <div key={field.key} className="space-y-1">
                    <AppSelect
                      selectLabel={`${label(`fields.${field.key}`)}${field.required ? '*' : ''}`}
                      selectPlaceholder={label('accountPlaceholder')}
                      selectValue={value}
                      selectOnChange={v =>
                        update({
                          accounts: {
                            ...form.accounts,
                            [field.key]: v === NONE ? '' : v,
                          },
                        })
                      }
                      selectOptions={[
                        // An optional account can be taken back off
                        ...(!field.required && value !== ''
                          ? [{ id: NONE, name: label('noAccount') }]
                          : []),
                        ...asOptions(accountsOf(template, field.list)),
                      ]}
                      selectClassname="space-y-2"
                      selectRequired={field.required}
                      selectInvalid={missing}
                      selectDescribedBy={
                        missing ? `${errorId}-${field.key}` : undefined
                      }
                    />
                    {missing && (
                      <p
                        id={`${errorId}-${field.key}`}
                        role="alert"
                        className="text-sm text-red-600"
                      >
                        {t('workingCapitalProducts.form.errors.required')}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        ))}

      {on && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <Checkbox
              id={advancedId}
              checked={form.advancedAccounting}
              onCheckedChange={v => update({ advancedAccounting: v === true })}
            />
            <Label htmlFor={advancedId} className="cursor-pointer font-normal">
              {label('advanced')}
            </Label>
          </div>

          {form.advancedAccounting &&
            ADVANCED_TABLES.map(table => {
              const options = tableOptions(table.key)
              // The working capital template sends no charge-off or write-off
              // reasons, so those tables only show once there is something to pick
              if (
                table.key !== 'paymentChannelToFundSourceMappings' &&
                options.length === 0 &&
                rows(table.key).length === 0
              )
                return null
              const accounts = asOptions(accountsOf(template, table.list))
              return (
                <div
                  key={table.key}
                  className="space-y-2 rounded-md border p-4"
                >
                  <h4 className="font-medium">
                    {label(`tables.${table.key}`)}
                  </h4>
                  {rows(table.key).map((row, i) => (
                    <div key={i} className="flex items-end gap-3">
                      <AppSelect
                        selectLabel={label(`tableColumns.${table.key}`)}
                        selectPlaceholder={label('valuePlaceholder')}
                        selectValue={row.value}
                        selectOnChange={value =>
                          setRows(
                            table.key,
                            rows(table.key).map((r, j) =>
                              j === i ? { ...r, value } : r
                            )
                          )
                        }
                        selectOptions={options.map(o => ({
                          id: o.id,
                          name: o.name,
                        }))}
                        selectClassname="flex-1 space-y-2"
                      />
                      <AppSelect
                        selectLabel={label('account')}
                        selectPlaceholder={label('accountPlaceholder')}
                        selectValue={row.account}
                        selectOnChange={account =>
                          setRows(
                            table.key,
                            rows(table.key).map((r, j) =>
                              j === i ? { ...r, account } : r
                            )
                          )
                        }
                        selectOptions={accounts}
                        selectClassname="flex-1 space-y-2"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={label('removeRow')}
                        onClick={() =>
                          setRows(
                            table.key,
                            rows(table.key).filter((_, j) => j !== i)
                          )
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setRows(table.key, [
                        ...rows(table.key),
                        { value: '', account: '' },
                      ])
                    }
                  >
                    <Plus className="mr-1 h-4 w-4" />
                    {label('addRow')}
                  </Button>
                </div>
              )
            })}
        </div>
      )}
    </div>
  )
}

export default WcAccountingStep
