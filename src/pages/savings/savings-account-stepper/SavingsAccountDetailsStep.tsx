/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'
import AppSelect from '@/components/custom/select/AppSelect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type {
  SavingsAccountStepProps,
  SavingsAccountTemplate,
} from '../savings-account-form'

type DetailsStepProps = SavingsAccountStepProps & {
  /** The client or group template, which lists the products */
  template: SavingsAccountTemplate
  onProductChange: (productId: number) => void
  loadingProduct: boolean
  productError: boolean
}

/** The select cannot hold an empty value, so this one clears the officer */
const NO_OFFICER = 'none'

const SavingsAccountDetailsStep = ({
  formData,
  onChange,
  template,
  productTemplate,
  onProductChange,
  loadingProduct,
  productError,
}: DetailsStepProps) => {
  const { t } = useTranslation('savings')
  const { t: tc } = useTranslation('common')

  const productOptions = (template.productOptions ?? []).map(product => ({
    id: product.id.toString(),
    name: product.name ?? product.id.toString(),
  }))
  const fieldOfficerOptions = (productTemplate?.fieldOfficerOptions ?? []).map(
    officer => ({
      id: officer.id.toString(),
      name: officer.displayName ?? officer.id.toString(),
    })
  )

  if (formData.fieldOfficerId !== undefined) {
    fieldOfficerOptions.unshift({
      id: NO_OFFICER,
      name: t('application.noFieldOfficer'),
    })
  }

  return (
    <div className="flex flex-col gap-6">
      <AppSelect
        selectLabel={`${t('application.fields.product')}*`}
        selectPlaceholder={t('application.select')}
        selectValue={formData.productId?.toString() ?? ''}
        selectOnChange={value => onProductChange(Number(value))}
        selectOptions={productOptions}
        selectEmptyMessage={t('application.noProducts')}
      />

      {loadingProduct && (
        <p className="text-sm text-muted-foreground">
          {t('application.loadingProduct')}
        </p>
      )}

      {/* Picking the same product again does not count as a change, so the
          request is repeated from here */}
      {productError && formData.productId && (
        <div className="flex items-center gap-4 text-sm text-destructive">
          <p>{t('application.errors.productFailed')}</p>
          <Button
            type="button"
            variant="outline"
            onClick={() => onProductChange(Number(formData.productId))}
          >
            {tc('dashboard.retry')}
          </Button>
        </div>
      )}

      {formData.productId && (
        <>
          <div className="flex flex-col md:flex-row gap-6">
            <div className="flex-1 space-y-2">
              <Label htmlFor="savings-submitted-on">
                {`${t('application.fields.submittedOn')}*`}
              </Label>
              <Input
                id="savings-submitted-on"
                type="date"
                value={formData.submittedOnDate}
                onChange={e =>
                  onChange({ ...formData, submittedOnDate: e.target.value })
                }
              />
            </div>
            <div className="flex-1 space-y-2">
              <Label htmlFor="savings-external-id">
                {t('application.fields.externalId')}
              </Label>
              <Input
                id="savings-external-id"
                maxLength={100}
                placeholder={t('application.fields.externalId')}
                value={formData.externalId}
                onChange={e =>
                  onChange({ ...formData, externalId: e.target.value })
                }
              />
            </div>
          </div>

          <AppSelect
            selectLabel={t('application.fields.fieldOfficer')}
            selectPlaceholder={t('application.select')}
            selectValue={formData.fieldOfficerId?.toString() ?? ''}
            selectOnChange={value =>
              onChange({
                ...formData,
                fieldOfficerId:
                  value === NO_OFFICER ? undefined : Number(value),
              })
            }
            selectOptions={fieldOfficerOptions}
            selectEmptyMessage={t('application.noFieldOfficers')}
          />
        </>
      )}
    </div>
  )
}

export default SavingsAccountDetailsStep
