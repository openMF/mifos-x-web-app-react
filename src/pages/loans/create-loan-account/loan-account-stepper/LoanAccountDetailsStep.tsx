/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'
import AppSelect from '@/components/custom/select/AppSelect'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type {
  FieldLabelKey,
  LoanAccountStepProps,
  LoanAccountTemplate,
} from '../loan-account-form'

/** Clears an optional select; Radix Select cannot select an empty value */
const NONE_OPTION_ID = 'none'

type DetailsStepProps = LoanAccountStepProps & {
  template: LoanAccountTemplate
  onProductChange: (productId: number) => void
  loadingProduct: boolean
}

const LoanAccountDetailsStep = ({
  formData,
  onChange,
  productTemplate,
  template,
  onProductChange,
  loadingProduct,
}: DetailsStepProps) => {
  const { t } = useTranslation('clients')
  const field = (name: FieldLabelKey) => t(`loanApplication.fields.${name}`)

  /** Optional selects get a None option, which clears the value */
  const optional = (
    options: Array<{ id: number; name?: string; displayName?: string }> = []
  ) => [
    { id: NONE_OPTION_ID, name: t('loanApplication.none') },
    ...options.map(o => ({ id: o.id, name: o.name ?? o.displayName ?? '' })),
  ]
  const toId = (value: string) =>
    value === NONE_OPTION_ID ? undefined : Number(value)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-6">
        <AppSelect
          selectLabel={`${field('product')}*`}
          selectValue={formData.productId?.toString() ?? ''}
          selectOnChange={value => onProductChange(Number(value))}
          selectPlaceholder={t('loanApplication.select')}
          selectOptions={(template.productOptions ?? []).map(p => ({
            id: p.id,
            name: p.name,
          }))}
          selectEmptyMessage={t('loanApplication.noProducts')}
        />
        {loadingProduct && (
          <p className="w-full text-sm text-muted-foreground">
            {t('loanApplication.loadingProduct')}
          </p>
        )}
      </div>

      {/* the rest needs the product's details */}
      {productTemplate && (
        <>
          <div className="flex flex-wrap gap-6">
            <AppSelect
              selectLabel={field('loanOfficer')}
              selectValue={formData.loanOfficerId?.toString() ?? ''}
              selectOnChange={value =>
                onChange({ ...formData, loanOfficerId: toId(value) })
              }
              selectPlaceholder={t('loanApplication.select')}
              selectOptions={optional(productTemplate.loanOfficerOptions)}
            />
            <AppSelect
              selectLabel={field('loanPurpose')}
              selectValue={formData.loanPurposeId?.toString() ?? ''}
              selectOnChange={value =>
                onChange({ ...formData, loanPurposeId: toId(value) })
              }
              selectPlaceholder={t('loanApplication.select')}
              selectOptions={optional(productTemplate.loanPurposeOptions)}
            />
            <AppSelect
              selectLabel={field('fund')}
              selectValue={formData.fundId?.toString() ?? ''}
              selectOnChange={value =>
                onChange({ ...formData, fundId: toId(value) })
              }
              selectPlaceholder={t('loanApplication.select')}
              selectOptions={optional(productTemplate.fundOptions)}
            />
          </div>

          <div className="flex flex-wrap gap-6">
            <div className="w-full md:w-[48%] space-y-2">
              <Label htmlFor="loan-submitted-on">{field('submittedOn')}*</Label>
              <Input
                id="loan-submitted-on"
                type="date"
                value={formData.submittedOnDate}
                onChange={e =>
                  onChange({ ...formData, submittedOnDate: e.target.value })
                }
              />
            </div>
            <div className="w-full md:w-[48%] space-y-2">
              <Label htmlFor="loan-expected-disbursement">
                {field('expectedDisbursement')}*
              </Label>
              <Input
                id="loan-expected-disbursement"
                type="date"
                value={formData.expectedDisbursementDate}
                onChange={e =>
                  onChange({
                    ...formData,
                    expectedDisbursementDate: e.target.value,
                  })
                }
              />
            </div>
            <div className="w-full md:w-[48%] space-y-2">
              <Label htmlFor="loan-external-id">{field('externalId')}</Label>
              <Input
                id="loan-external-id"
                value={formData.externalId}
                onChange={e =>
                  onChange({ ...formData, externalId: e.target.value })
                }
              />
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export default LoanAccountDetailsStep
