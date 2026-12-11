/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useMemo } from 'react'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import AppSelect from '@/components/custom/select/AppSelect'
import { useTranslation } from 'react-i18next'
import { todayInputValue } from '@/lib/date-utils'
import { COUNTRY_CALLING_CODES, countryName } from '@/lib/country-calling-codes'
import type {
  ClientFormState,
  ClientNonPersonDetailsRequest,
  ExtendedClientTemplate,
} from '@/pages/clients/types'
import { LEGAL_FORM_ENTITY, LEGAL_FORM_PERSON } from './client-form'

/** Clears an optional select; Radix Select cannot select an empty value */
const NONE_OPTION_ID = 'none'

interface ClientGeneralStepProps {
  formData: ClientFormState
  onChange: (data: ClientFormState) => void
  template: ExtendedClientTemplate
}

const ClientGeneralStep = ({
  formData,
  onChange,
  template,
}: ClientGeneralStepProps) => {
  const { t, i18n } = useTranslation('clients')

  const handleChange = (
    field: keyof ClientFormState,
    value: string | number | boolean | undefined
  ) => {
    onChange({ ...formData, [field]: value })
  }

  const handleEntityChange = (
    field: keyof ClientNonPersonDetailsRequest,
    value: string | number | undefined
  ) => {
    onChange({
      ...formData,
      clientNonPersonDetails: {
        ...formData.clientNonPersonDetails,
        [field]: value,
      },
    })
  }

  /**
   * Code values and staff come from the template (staff is generated as a
   * Set). These fields are optional, so a None entry lets the user clear an
   * accidental pick; a Radix select has no empty value of its own.
   */
  const toOptions = (
    options: Iterable<{ id?: number; name?: string; displayName?: string }> = []
  ) => [
    { id: NONE_OPTION_ID, name: t('form.none') },
    ...Array.from(options).map(o => ({
      id: o.id ?? 0,
      name: o.name ?? o.displayName ?? '',
    })),
  ]

  /** None (or no pick) sends nothing for the field */
  const toId = (value: string) =>
    value && value !== NONE_OPTION_ID ? Number(value) : undefined

  const handleIdChange = (field: keyof ClientFormState) => (value: string) =>
    handleChange(field, toId(value))

  const handleActiveChange = (active: boolean) => {
    onChange({
      ...formData,
      active,
      activationDate: active ? formData.activationDate : undefined,
    })
  }

  const handleAddSavingsChange = (addSavings: boolean) => {
    onChange({
      ...formData,
      addSavings,
      savingsProductId: addSavings ? formData.savingsProductId : undefined,
    })
  }

  // Shown as "India (+91)", sorted by the name in the app's language
  const countryCodeOptions = useMemo(
    () => [
      { id: NONE_OPTION_ID, name: t('form.none') },
      ...COUNTRY_CALLING_CODES.map(code => ({
        id: code.isoCode,
        name: `${countryName(code.isoCode, i18n.language)} (${code.dialCode})`,
      })).sort((a, b) => a.name.localeCompare(b.name, i18n.language)),
    ],
    [i18n.language, t]
  )

  const isEntity = formData.legalFormId === LEGAL_FORM_ENTITY
  const entity = formData.clientNonPersonDetails ?? {}
  const today = todayInputValue()

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap gap-6">
        {/* select office */}
        <AppSelect
          selectLabel={`${t('form.labelOffice')}*`}
          selectValue={formData.officeId?.toString() ?? ''}
          selectOnChange={v =>
            // staff belongs to an office, so a new office clears the pick
            onChange({ ...formData, officeId: Number(v), staffId: undefined })
          }
          selectPlaceholder={t('form.selectOffice')}
          selectOptions={Array.from(template.officeOptions ?? []).map(o => ({
            id: o.id ?? 0,
            name: o.name ?? '',
          }))}
        />

        {/* select legal form */}
        <AppSelect
          selectLabel={`${t('form.labelLegalForm')}*`}
          selectValue={formData.legalFormId?.toString() ?? ''}
          selectOnChange={v => handleChange('legalFormId', Number(v))}
          selectPlaceholder={t('form.selectLegalForm')}
          selectOptions={[
            { id: LEGAL_FORM_PERSON, name: t('form.legalFormPerson') },
            { id: LEGAL_FORM_ENTITY, name: t('form.legalFormEntity') },
          ]}
        />

        {/* input external id */}
        <div className="w-full md:w-[48%] space-y-2">
          <Label htmlFor="externalId">{t('form.labelExternalId')}</Label>
          <Input
            id="externalId"
            value={formData.externalId ?? ''}
            onChange={e =>
              handleChange('externalId', e.target.value || undefined)
            }
          />
        </div>
      </div>

      {/* an entity's name is one fullname; a person's is split in three */}
      {isEntity ? (
        <div className="flex flex-wrap gap-6">
          <div className="w-full md:w-[48%] space-y-2">
            <Label htmlFor="fullname">{t('form.labelEntityName')}*</Label>
            <Input
              id="fullname"
              value={formData.fullname ?? ''}
              onChange={e =>
                handleChange('fullname', e.target.value || undefined)
              }
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-6">
          <div className="w-full md:w-[48%] space-y-2">
            <Label htmlFor="firstname">{t('form.labelFirstName')}*</Label>
            <Input
              id="firstname"
              value={formData.firstname ?? ''}
              onChange={e =>
                handleChange('firstname', e.target.value || undefined)
              }
            />
          </div>

          <div className="w-full md:w-[48%] space-y-2">
            <Label htmlFor="middlename">{t('form.labelMiddleName')}</Label>
            <Input
              id="middlename"
              value={formData.middlename ?? ''}
              onChange={e =>
                handleChange('middlename', e.target.value || undefined)
              }
            />
          </div>

          <div className="w-full md:w-[48%] space-y-2">
            <Label htmlFor="lastname">{t('form.labelLastName')}*</Label>
            <Input
              id="lastname"
              value={formData.lastname ?? ''}
              onChange={e =>
                handleChange('lastname', e.target.value || undefined)
              }
            />
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-6">
        {/* date of birth; an entity's incorporation date goes in the same field */}
        <div className="w-full md:w-[48%] space-y-2">
          <Label htmlFor="dateOfBirth">
            {isEntity
              ? t('form.labelIncorporationDate')
              : t('form.labelDateOfBirth')}
          </Label>
          <Input
            id="dateOfBirth"
            type="date"
            max={today}
            value={formData.dateOfBirth ?? ''}
            onChange={e =>
              handleChange('dateOfBirth', e.target.value || undefined)
            }
          />
        </div>

        {/* select gender (code values from Admin > System > Manage Codes) */}
        {!isEntity && (
          <AppSelect
            selectLabel={t('form.labelGender')}
            selectValue={formData.genderId?.toString() ?? ''}
            selectOnChange={handleIdChange('genderId')}
            selectPlaceholder={t('form.selectGender')}
            selectOptions={toOptions(template.genderOptions)}
          />
        )}
      </div>

      {/* an entity's details (code values: Constitution, Main Business Line) */}
      {isEntity && (
        <div className="flex flex-wrap gap-6">
          <AppSelect
            selectLabel={`${t('form.labelConstitution')}*`}
            selectValue={entity.constitutionId?.toString() ?? ''}
            selectOnChange={v => handleEntityChange('constitutionId', toId(v))}
            selectPlaceholder={t('form.selectConstitution')}
            selectOptions={Array.from(
              template.clientNonPersonConstitutionOptions ?? []
            ).map(o => ({ id: o.id ?? 0, name: o.name ?? '' }))}
          />

          <AppSelect
            selectLabel={t('form.labelMainBusinessLine')}
            selectValue={entity.mainBusinessLineId?.toString() ?? ''}
            selectOnChange={v =>
              handleEntityChange('mainBusinessLineId', toId(v))
            }
            selectPlaceholder={t('form.selectMainBusinessLine')}
            selectOptions={toOptions(
              template.clientNonPersonMainBusinessLineOptions
            )}
          />

          <div className="w-full md:w-[48%] space-y-2">
            <Label htmlFor="incorpValidityTillDate">
              {t('form.labelIncorporationValidityTillDate')}
            </Label>
            <Input
              id="incorpValidityTillDate"
              type="date"
              min={formData.dateOfBirth}
              value={entity.incorpValidityTillDate ?? ''}
              onChange={e =>
                handleEntityChange(
                  'incorpValidityTillDate',
                  e.target.value || undefined
                )
              }
            />
          </div>

          <div className="w-full md:w-[48%] space-y-2">
            <Label htmlFor="incorpNumber">
              {t('form.labelIncorporationNumber')}
            </Label>
            <Input
              id="incorpNumber"
              value={entity.incorpNumber ?? ''}
              onChange={e =>
                handleEntityChange('incorpNumber', e.target.value || undefined)
              }
            />
          </div>

          <div className="w-full md:w-[calc(96%+1.5rem)] space-y-2">
            <Label htmlFor="remarks">{t('form.labelRemarks')}</Label>
            <Textarea
              id="remarks"
              rows={2}
              value={entity.remarks ?? ''}
              onChange={e =>
                handleEntityChange('remarks', e.target.value || undefined)
              }
            />
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-6 items-end">
        {/* select staff (the office's staff, from the template) */}
        <AppSelect
          selectLabel={t('form.labelStaff')}
          selectValue={formData.staffId?.toString() ?? ''}
          selectOnChange={handleIdChange('staffId')}
          selectPlaceholder={t('form.selectStaff')}
          selectOptions={toOptions(template.staffOptions)}
        />

        {/* is staff checkbox; only a person can be a staff member */}
        {!isEntity && (
          <div className="w-full md:w-[48%] flex items-center gap-2">
            <Checkbox
              id="isStaff"
              checked={!!formData.isStaff}
              onCheckedChange={checked =>
                handleChange('isStaff', checked === true)
              }
            />
            <Label htmlFor="isStaff" className="cursor-pointer font-normal">
              {t('form.labelIsStaff')}
            </Label>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-6">
        {/* country calling code and mobile number, joined on submit */}
        <div className="w-full md:w-[48%] flex gap-3">
          <AppSelect
            selectLabel={t('form.labelMobileCountryCode')}
            selectValue={formData.mobileNoCountryCode ?? ''}
            selectOnChange={v =>
              handleChange(
                'mobileNoCountryCode',
                v && v !== NONE_OPTION_ID ? v : undefined
              )
            }
            selectPlaceholder={t('form.selectMobileCountryCode')}
            selectOptions={countryCodeOptions}
            selectClassname="w-[45%] space-y-2"
          />
          <div className="flex-1 space-y-2">
            <Label htmlFor="mobileNo">{t('form.labelMobileNo')}</Label>
            <Input
              id="mobileNo"
              value={formData.mobileNo ?? ''}
              onChange={e =>
                handleChange('mobileNo', e.target.value || undefined)
              }
            />
          </div>
        </div>

        <div className="w-full md:w-[48%] space-y-2">
          {/* input email address */}
          <Label htmlFor="emailAddress">{t('form.labelEmailAddress')}</Label>
          <Input
            id="emailAddress"
            value={formData.emailAddress ?? ''}
            onChange={e =>
              handleChange('emailAddress', e.target.value || undefined)
            }
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-6">
        {/* select client type (code values) */}
        <AppSelect
          selectLabel={t('form.labelClientType')}
          selectValue={formData.clientTypeId?.toString() ?? ''}
          selectOnChange={handleIdChange('clientTypeId')}
          selectPlaceholder={t('form.selectClientType')}
          selectOptions={toOptions(template.clientTypeOptions)}
        />

        {/* select client classification (code values) */}
        <AppSelect
          selectLabel={t('form.labelClientClassification')}
          selectValue={formData.clientClassificationId?.toString() ?? ''}
          selectOnChange={handleIdChange('clientClassificationId')}
          selectPlaceholder={t('form.selectClientClassification')}
          selectOptions={toOptions(template.clientClassificationOptions)}
        />
      </div>

      <div className="flex flex-wrap gap-6 items-end">
        {/* input submitted on date; required, and not in the future */}
        <div className="w-full md:w-[48%] space-y-2">
          <Label htmlFor="submittedOnDate">{t('form.labelSubmittedOn')}*</Label>
          <Input
            id="submittedOnDate"
            type="date"
            required
            max={today}
            value={formData.submittedOnDate ?? ''}
            onChange={e =>
              handleChange('submittedOnDate', e.target.value || undefined)
            }
          />
        </div>

        {/* active checkbox */}
        <div className="w-full md:w-[48%] flex items-center gap-2">
          <Checkbox
            id="active"
            checked={!!formData.active}
            onCheckedChange={checked => handleActiveChange(checked === true)}
          />
          <Label htmlFor="active" className="cursor-pointer font-normal">
            {t('form.labelActive')}
          </Label>
        </div>
      </div>

      {/* Fineract requires an activation date for a client created as active */}
      {formData.active && (
        <div className="flex flex-wrap gap-6">
          <div className="w-full md:w-[48%] space-y-2">
            <Label htmlFor="activationDate">
              {t('form.labelActivationDate')}*
            </Label>
            <Input
              id="activationDate"
              type="date"
              min={formData.submittedOnDate}
              max={today}
              value={formData.activationDate ?? ''}
              onChange={e =>
                handleChange('activationDate', e.target.value || undefined)
              }
            />
          </div>
        </div>
      )}

      {/* open a savings account of the picked product with the client */}
      <div className="flex flex-wrap gap-6 items-end">
        <div className="w-full md:w-[48%] flex items-center gap-2 min-h-9">
          <Checkbox
            id="addSavings"
            checked={!!formData.addSavings}
            onCheckedChange={checked =>
              handleAddSavingsChange(checked === true)
            }
          />
          <Label htmlFor="addSavings" className="cursor-pointer font-normal">
            {t('form.labelOpenSavingsAccount')}
          </Label>
        </div>

        {formData.addSavings && (
          <AppSelect
            selectLabel={`${t('form.labelSavingsProduct')}*`}
            selectValue={formData.savingsProductId?.toString() ?? ''}
            selectOnChange={v => handleChange('savingsProductId', toId(v))}
            selectPlaceholder={t('form.selectSavingsProduct')}
            selectOptions={Array.from(template.savingProductOptions ?? []).map(
              o => ({ id: o.id ?? 0, name: o.name ?? '' })
            )}
          />
        )}
      </div>
    </div>
  )
}

export default ClientGeneralStep
