/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Trash } from 'lucide-react'

import AppSelect from '@/components/custom/select/AppSelect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  toAccountCharge,
  type SharesAccountCharge,
  type SharesAccountProductTemplate,
} from './shares-account-charges'

interface SharesAccountChargesStepProps {
  charges: SharesAccountCharge[]
  onChange: (charges: SharesAccountCharge[]) => void
  productTemplate?: SharesAccountProductTemplate
}

const SharesAccountChargesStep = ({
  charges,
  onChange,
  productTemplate,
}: SharesAccountChargesStepProps) => {
  const { t } = useTranslation('clients')
  const { t: tc } = useTranslation('common')
  const [selectedChargeId, setSelectedChargeId] = useState('')

  // Fineract rejects a charge whose currency differs from the product's
  const availableCharges = (productTemplate?.chargeOptions ?? []).filter(
    option =>
      option.currency?.code === productTemplate?.currency?.code &&
      !charges.some(charge => charge.chargeId === option.id)
  )
  // The selection may belong to a product the user has since changed
  const selectedCharge = availableCharges.find(
    option => option.id === Number(selectedChargeId)
  )

  const handleAdd = () => {
    if (!selectedCharge) return
    onChange([...charges, toAccountCharge(selectedCharge.id, selectedCharge)])
    setSelectedChargeId('')
  }

  const handleAmountChange = (chargeId: number, value: string) =>
    onChange(
      charges.map(charge =>
        charge.chargeId === chargeId
          ? { ...charge, amount: value === '' ? undefined : Number(value) }
          : charge
      )
    )

  const handleRemove = (chargeId: number) =>
    onChange(charges.filter(charge => charge.chargeId !== chargeId))

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col md:flex-row md:items-end gap-4">
        <AppSelect
          selectLabel={t('sharesAccountApplication.fields.charge')}
          selectPlaceholder={t('sharesAccountApplication.select')}
          selectValue={selectedCharge ? selectedChargeId : ''}
          selectOnChange={setSelectedChargeId}
          selectOptions={availableCharges.map(option => ({
            id: option.id.toString(),
            name: option.name ?? option.id.toString(),
          }))}
          selectClassname="flex-1 space-y-2"
          selectEmptyMessage={t('sharesAccountApplication.noChargeOptions')}
        />
        <Button
          type="button"
          variant="outline"
          onClick={handleAdd}
          disabled={!selectedCharge}
        >
          <Plus className="w-4 h-4 mr-1" />
          {t('sharesAccountApplication.addCharge')}
        </Button>
      </div>

      {charges.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t('sharesAccountApplication.noCharges')}
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('sharesAccountApplication.fields.name')}</TableHead>
              <TableHead>{t('sharesAccountApplication.fields.type')}</TableHead>
              <TableHead>
                {t('sharesAccountApplication.fields.amount')}
              </TableHead>
              <TableHead>
                {t('sharesAccountApplication.fields.collectedOn')}
              </TableHead>
              <TableHead className="text-right">
                {t('sharesAccountApplication.actions')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {charges.map(charge => (
              <TableRow key={charge.chargeId}>
                <TableCell>{charge.name}</TableCell>
                <TableCell>{charge.calculationType}</TableCell>
                <TableCell>
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    aria-label={`${t('sharesAccountApplication.fields.amount')} ${charge.name ?? ''}`.trim()}
                    className="w-28"
                    value={charge.amount ?? ''}
                    onChange={e =>
                      handleAmountChange(charge.chargeId, e.target.value)
                    }
                  />
                </TableCell>
                <TableCell>{charge.timeType}</TableCell>
                <TableCell className="text-right">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`${tc('actions.delete')} ${charge.name ?? ''}`.trim()}
                    onClick={() => handleRemove(charge.chargeId)}
                  >
                    <Trash className="h-4 w-4 text-red-600" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}

export default SharesAccountChargesStep
