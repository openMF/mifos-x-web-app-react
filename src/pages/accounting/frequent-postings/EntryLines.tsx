/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { MinusCircle, PlusCircle } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import AppSelect from '@/components/custom/select/AppSelect'
import type { GLAccountDataForLookup } from '@/fineract-api'
import {
  newEntryLine,
  type EntryLine,
} from '@/pages/accounting/frequent-postings/journal-lines'

const LABELS = {
  debit: {
    account: 'Affected GL Entry (Debit) *',
    placeholder: 'Select Debit Account',
    amount: 'Debit Amount *',
    add: 'frequentPostingLines.addDebit',
    remove: 'frequentPostingLines.removeDebit',
  },
  credit: {
    account: 'Affected GL Entry (Credit) *',
    placeholder: 'Select Credit Account',
    amount: 'Credit Amount *',
    add: 'frequentPostingLines.addCredit',
    remove: 'frequentPostingLines.removeCredit',
  },
} as const

/**
 * The debit or the credit lines. The first line can add more when the
 * accounting rule allows several entries on that side; every other line
 * can be removed, as in the web app.
 */
const EntryLines = ({
  side,
  lines,
  accounts,
  allowMultiple,
  onChange,
}: {
  side: 'debit' | 'credit'
  lines: EntryLine[]
  accounts: GLAccountDataForLookup[]
  allowMultiple: boolean
  onChange: (lines: EntryLine[]) => void
}) => {
  const { t } = useTranslation('accounting')
  const idPrefix = useId()
  const labels = LABELS[side]

  const accountOptions = accounts
    .filter(account => account.id !== undefined)
    .map(account => ({ id: account.id!, name: account.name ?? '' }))

  const updateLine = (key: number, change: Partial<EntryLine>) =>
    onChange(
      lines.map(line => (line.key === key ? { ...line, ...change } : line))
    )

  return (
    <>
      {lines.map((line, index) => {
        const amountId = `${idPrefix}-amount-${line.key}`
        return (
          <div key={line.key} className="flex flex-wrap gap-6">
            <AppSelect
              selectLabel={labels.account}
              selectValue={line.glAccountId}
              selectOnChange={value =>
                updateLine(line.key, { glAccountId: value })
              }
              selectPlaceholder={labels.placeholder}
              selectOptions={accountOptions}
            />

            <div className="w-full md:w-[48%] space-y-2">
              <Label htmlFor={amountId}>{labels.amount}</Label>
              <div className="flex items-center gap-2">
                <Input
                  id={amountId}
                  value={line.amount}
                  onChange={e =>
                    updateLine(line.key, { amount: e.target.value })
                  }
                  placeholder="Enter amount"
                />
                {index === 0 && allowMultiple && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t(labels.add)}
                    title={t(labels.add)}
                    className="text-[#1074b9] hover:text-[#1074b9]"
                    onClick={() => onChange([...lines, newEntryLine()])}
                  >
                    <PlusCircle className="size-5" />
                  </Button>
                )}
                {index > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t(labels.remove, { number: index + 1 })}
                    title={t(labels.remove, { number: index + 1 })}
                    onClick={() => {
                      onChange(lines.filter(other => other.key !== line.key))
                      // The clicked button goes away, so keyboard focus moves
                      // to the amount of the line above instead of the page.
                      document
                        .getElementById(
                          `${idPrefix}-amount-${lines[index - 1].key}`
                        )
                        ?.focus()
                    }}
                  >
                    <MinusCircle className="size-5" />
                  </Button>
                )}
              </div>
            </div>
          </div>
        )
      })}
    </>
  )
}

export default EntryLines
