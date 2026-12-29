/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

import {
  ClientsAddressApi,
  type AddressData,
  type ClientAddressRequest,
  type CodeValueData,
  type FieldConfigurationData,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { getFineractErrorMessage } from '@/lib/password-renewal'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'

// Built per call so it picks up the current credentials; see EntityDocumentsTab.
const addressApi = () => new ClientsAddressApi(getConfiguration())

/** The options GET /client/addresses/template offers. */
export interface AddressTemplate {
  addressTypeIdOptions: CodeValueData[]
  stateProvinceIdOptions: CodeValueData[]
  countryIdOptions: CodeValueData[]
}

/** The text fields of an address, in the order the form shows them. */
const TEXT_FIELDS = [
  'addressLine1',
  'addressLine2',
  'addressLine3',
  'townVillage',
  'city',
  'countyDistrict',
] as const
type TextField = (typeof TEXT_FIELDS)[number]

/** The form fields Fineract's ADDRESS field configuration can switch on or off. */
type ConfigurableField =
  | TextField
  | 'addressType'
  | 'stateProvinceId'
  | 'countryId'
  | 'postalCode'

interface FormState extends Record<TextField, string> {
  addressTypeId: string
  stateProvinceId: string
  countryId: string
  postalCode: string
  isActive: boolean
}

const idText = (id?: number) => (id ? String(id) : '')

/** Fills the form from the address being edited, or empties it for a new one. */
const formFor = (address?: AddressData): FormState => ({
  addressTypeId: idText(address?.addressTypeId),
  addressLine1: address?.addressLine1 ?? '',
  addressLine2: address?.addressLine2 ?? '',
  addressLine3: address?.addressLine3 ?? '',
  townVillage: address?.townVillage ?? '',
  city: address?.city ?? '',
  countyDistrict: address?.countyDistrict ?? '',
  stateProvinceId: idText(address?.stateProvinceId),
  countryId: idText(address?.countryId),
  postalCode: address?.postalCode ?? '',
  // A new address is active unless the officer switches it off.
  isActive: address ? address.isActive !== false : true,
})

export interface AddressDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  clientId: number
  /** The address to edit. Without one the dialog adds a new address. */
  address?: AddressData
  template: AddressTemplate
  /**
   * Fineract's ADDRESS field configuration, which says which fields are used
   * and which are mandatory.
   */
  fieldConfig: FieldConfigurationData[]
  /** Called after the server accepted the change, so the list can reload. */
  onSaved: () => void
  /**
   * Puts focus back when the dialog closes. It has no trigger button, so
   * Radix would otherwise leave focus nowhere.
   */
  onCloseAutoFocus?: (event: Event) => void
}

/** Adds or edits one client address, showing the fields Fineract has switched on. */
const AddressDialog = ({
  open,
  onOpenChange,
  clientId,
  address,
  template,
  fieldConfig,
  onSaved,
  onCloseAutoFocus,
}: AddressDialogProps) => {
  const { t } = useTranslation('clients')
  const isEdit = Boolean(address)

  const [form, setForm] = useState<FormState>(() => formFor(address))
  // The form is locked while this is set, as a change made then would not be
  // in the request and would be lost when the dialog closes. Text fields turn
  // read-only rather than disabled, so a refused save leaves focus in place.
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Every time the dialog opens it starts from the address it was opened for.
  useEffect(() => {
    if (open) {
      setForm(formFor(address))
      setError(null)
    }
  }, [open, address])

  const isEnabled = (field: ConfigurableField | 'isActive') =>
    fieldConfig.some(f => f.field === field && f.isEnabled)
  const isMandatory = (field: ConfigurableField) =>
    fieldConfig.some(f => f.field === field && f.isMandatory)

  // Fineract refuses isActive when the organisation has switched it off, yet
  // an update without it makes the address inactive. An active address
  // therefore cannot be edited safely in that set-up, so it is not saved.
  const activeEnabled = isEnabled('isActive')
  const wouldDeactivate =
    isEdit && !activeEnabled && address?.isActive !== false

  const labels: Record<ConfigurableField, string> = {
    addressType: t('address.labelAddressType'),
    addressLine1: t('address.labelAddressLine1'),
    addressLine2: t('address.labelAddressLine2'),
    addressLine3: t('address.labelAddressLine3'),
    townVillage: t('address.labelTownVillage'),
    city: t('address.labelCity'),
    countyDistrict: t('address.labelCountyDistrict'),
    stateProvinceId: t('address.labelStateProvinceId'),
    countryId: t('address.labelCountryId'),
    postalCode: t('address.labelPostalCode'),
  }
  const label = (field: ConfigurableField) => labels[field]

  /** Changes one field. A message about the last attempt no longer applies. */
  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm(f => ({ ...f, [key]: value }))
    setError(null)
  }

  /** The value of a form field, for the mandatory check. */
  const valueOf = (field: ConfigurableField) =>
    field === 'addressType' ? form.addressTypeId : form[field].trim()

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (wouldDeactivate) return
    // The type is part of the request URL, so a new address cannot be saved
    // without one, whatever the field configuration says.
    const fields: ConfigurableField[] = [
      'addressType',
      ...TEXT_FIELDS,
      'stateProvinceId',
      'postalCode',
      'countryId',
    ]
    const missing = fields.filter(
      field =>
        (field === 'addressType'
          ? !isEdit
          : isEnabled(field) && isMandatory(field)) && !valueOf(field)
    )
    if (missing.length > 0) {
      setError(
        t('address.requiredFields', { fields: missing.map(label).join(', ') })
      )
      return
    }

    // Fineract skips an empty value on update, so a value that was deleted
    // would come back. Ask for a new value instead of reporting a save that
    // did not happen.
    if (address) {
      const cleared = [...TEXT_FIELDS, 'postalCode' as const].filter(
        field =>
          isEnabled(field) && address[field]?.trim() && !form[field].trim()
      )
      if (cleared.length > 0) {
        setError(
          t('address.cannotClear', { fields: cleared.map(label).join(', ') })
        )
        return
      }
    }

    // Only the fields that are switched on are sent.
    const body: ClientAddressRequest = {}
    for (const field of TEXT_FIELDS) {
      if (isEnabled(field)) body[field] = form[field].trim()
    }
    if (isEnabled('postalCode')) body.postalCode = form.postalCode.trim()
    if (isEnabled('stateProvinceId') && form.stateProvinceId) {
      body.stateProvinceId = Number(form.stateProvinceId)
    }
    if (isEnabled('countryId') && form.countryId) {
      body.countryId = Number(form.countryId)
    }
    setSaving(true)
    setError(null)
    try {
      if (address?.addressId) {
        // The address keeps its type and its active state, which the switch
        // on the list changes. The state must be sent: Fineract makes an
        // address inactive when an update leaves it out.
        await addressApi().updateClientAddress(clientId, {
          ...body,
          addressId: address.addressId,
          ...(activeEnabled && { isActive: address.isActive !== false }),
        })
      } else {
        await addressApi().addClientAddress(
          clientId,
          { ...body, ...(activeEnabled && { isActive: form.isActive }) },
          Number(form.addressTypeId)
        )
      }
      onOpenChange(false)
      onSaved()
    } catch (err) {
      console.error('Failed to save client address', err)
      setError(getFineractErrorMessage(err, t('address.saveFailed')))
    } finally {
      setSaving(false)
    }
  }

  const codeSelect = (
    field: 'stateProvinceId' | 'countryId',
    options: CodeValueData[],
    placeholder: string
  ) => (
    <div className="space-y-2">
      <Label htmlFor={`address-${field}`}>{label(field)}</Label>
      <Select
        value={form[field]}
        onValueChange={v => update(field, v)}
        disabled={saving}
      >
        <SelectTrigger id={`address-${field}`} className="w-full">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map(option => (
            <SelectItem key={option.id} value={String(option.id)}>
              {option.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (!saving) onOpenChange(next)
      }}
    >
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-[520px]"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>
            {isEdit
              ? t('address.editDialogTitle')
              : t('address.addDialogTitle')}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {wouldDeactivate && (
            <p
              role="alert"
              className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200"
            >
              {t('address.editWouldDeactivate')}
            </p>
          )}

          {isEdit ? (
            // The type picks the address in the request URL, so it is shown
            // but not changed, as in Angular.
            <p className="text-sm">
              <span className="font-medium">{label('addressType')}: </span>
              {address?.addressType || '—'}
            </p>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="address-addressType">
                {label('addressType')}
              </Label>
              <Select
                value={form.addressTypeId}
                onValueChange={v => update('addressTypeId', v)}
                disabled={saving}
              >
                <SelectTrigger id="address-addressType" className="w-full">
                  <SelectValue
                    placeholder={t('address.selectTypePlaceholder')}
                  />
                </SelectTrigger>
                <SelectContent>
                  {template.addressTypeIdOptions.map(type => (
                    <SelectItem key={type.id} value={String(type.id)}>
                      {type.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {template.addressTypeIdOptions.length === 0 && (
                <p className="text-xs text-zinc-500">
                  {t('address.noAddressTypes')}
                </p>
              )}
            </div>
          )}

          {TEXT_FIELDS.filter(isEnabled).map(field => (
            <div key={field} className="space-y-2">
              <Label htmlFor={`address-${field}`}>{label(field)}</Label>
              <Input
                id={`address-${field}`}
                value={form[field]}
                readOnly={saving}
                onChange={e => update(field, e.target.value)}
              />
            </div>
          ))}

          {isEnabled('stateProvinceId') &&
            codeSelect(
              'stateProvinceId',
              template.stateProvinceIdOptions,
              t('address.selectStatePlaceholder')
            )}

          {isEnabled('postalCode') && (
            <div className="space-y-2">
              <Label htmlFor="address-postalCode">{label('postalCode')}</Label>
              <Input
                id="address-postalCode"
                value={form.postalCode}
                readOnly={saving}
                onChange={e => update('postalCode', e.target.value)}
              />
            </div>
          )}

          {isEnabled('countryId') &&
            codeSelect(
              'countryId',
              template.countryIdOptions,
              t('address.selectCountryPlaceholder')
            )}

          {/* On the list, a switch on each address changes this later. */}
          {!isEdit && isEnabled('isActive') && (
            <div className="flex items-center gap-3">
              <Switch
                id="address-isActive"
                checked={form.isActive}
                disabled={saving}
                onCheckedChange={v => update('isActive', v)}
              />
              <Label htmlFor="address-isActive">
                {t('address.labelIsActive')}
              </Label>
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}

          <DialogFooter className="mt-2">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => onOpenChange(false)}
            >
              {t('address.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={saving || wouldDeactivate}
              className="bg-[#0e77b7] hover:bg-[#0662a3] text-white"
            >
              {saving ? t('address.saving') : t('address.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default AddressDialog
