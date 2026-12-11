/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Loader2, Pencil, Plus, RotateCw, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import AppSelect from '@/components/custom/select/AppSelect'
import type {
  AddressFieldConfiguration,
  ClientAddressInput,
  ClientAddressTemplate,
  ClientCodeValueOption,
} from '@/pages/clients/types'
import {
  describeAddress,
  failsValidationRegex,
  isAddressEmpty,
  isAddressFieldEnabled,
  isAddressFieldMandatory,
  type AddressFieldConfigStatus,
} from './client-form'

const NONE_OPTION_ID = 'none'

type TextField =
  | 'postalCode'
  | 'street'
  | 'addressLine1'
  | 'addressLine2'
  | 'addressLine3'
  | 'townVillage'
  | 'city'
  | 'countyDistrict'

/** The address field labels, under form.address */
type AddressLabelKey = 'form.address.street'

type SelectField = 'addressTypeId' | 'stateProvinceId' | 'countryId'

/**
 * The fields in the Angular app's order. `config` is the field's name in the
 * address field configuration, which drops the "Id" of a dropdown.
 */
const FIELDS: (
  | { key: TextField; config: string; label: string; kind: 'text' }
  | {
      key: SelectField
      config: string
      label: string
      kind: 'select'
      options: keyof ClientAddressTemplate
    }
)[] = [
  {
    key: 'addressTypeId',
    config: 'addressType',
    label: 'form.address.addressType',
    kind: 'select',
    options: 'addressTypeIdOptions',
  },
  {
    key: 'postalCode',
    config: 'postalCode',
    label: 'form.address.postalCode',
    kind: 'text',
  },
  {
    key: 'street',
    config: 'street',
    label: 'form.address.street',
    kind: 'text',
  },
  {
    key: 'addressLine1',
    config: 'addressLine1',
    label: 'form.address.addressLine1',
    kind: 'text',
  },
  {
    key: 'addressLine2',
    config: 'addressLine2',
    label: 'form.address.addressLine2',
    kind: 'text',
  },
  {
    key: 'addressLine3',
    config: 'addressLine3',
    label: 'form.address.addressLine3',
    kind: 'text',
  },
  {
    key: 'townVillage',
    config: 'townVillage',
    label: 'form.address.townVillage',
    kind: 'text',
  },
  { key: 'city', config: 'city', label: 'form.address.city', kind: 'text' },
  {
    key: 'stateProvinceId',
    config: 'stateProvinceId',
    label: 'form.address.stateProvince',
    kind: 'select',
    options: 'stateProvinceIdOptions',
  },
  {
    key: 'countyDistrict',
    config: 'countyDistrict',
    label: 'form.address.countyDistrict',
    kind: 'text',
  },
  {
    key: 'countryId',
    config: 'countryId',
    label: 'form.address.country',
    kind: 'select',
    options: 'countryIdOptions',
  },
]

interface ClientAddressStepProps {
  addresses: ClientAddressInput[]
  onChange: (addresses: ClientAddressInput[]) => void
  template?: ClientAddressTemplate | null
  fieldConfig: AddressFieldConfiguration[]
  fieldConfigStatus: AddressFieldConfigStatus
  onRetryFieldConfig: () => void
}

interface AddressDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  address?: ClientAddressInput
  template?: ClientAddressTemplate | null
  fieldConfig: AddressFieldConfiguration[]
  onSave: (address: ClientAddressInput) => void
}

const AddressDialog = ({
  open,
  onOpenChange,
  address,
  template,
  fieldConfig,
  onSave,
}: AddressDialogProps) => {
  const { t } = useTranslation('clients')
  const { t: tc } = useTranslation('common')
  const [form, setForm] = useState<ClientAddressInput>(address ?? {})
  const [error, setError] = useState<string | null>(null)
  /**
   * The fields the error is about, marked aria-invalid and pointed at the
   * message, so a screen reader can find what is wrong from the field itself
   */
  const [invalidKeys, setInvalidKeys] = useState<Set<string>>(new Set())
  const errorId = useId()
  /** While the configured patterns are tested, which can take a moment */
  const [checking, setChecking] = useState(false)
  /**
   * Counts submissions. A check that finishes after the dialog was closed
   * (Cancel, Escape, the X) finds the count moved on and saves nothing.
   */
  const submissionRef = useRef(0)

  // The dialog unmounts when it closes, which drops a pending check
  useEffect(
    () => () => {
      submissionRef.current++
    },
    []
  )

  const close = () => {
    submissionRef.current++
    onOpenChange(false)
  }

  const fields = FIELDS.filter(f =>
    isAddressFieldEnabled(fieldConfig, f.config)
  )

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (checking) return
    const missing = fields.filter(f => {
      if (!isAddressFieldMandatory(fieldConfig, f.config)) return false
      const value = form[f.key]
      return value === undefined || String(value).trim() === ''
    })
    // Mandatory fields first, so a blank address names and marks them
    if (missing.length > 0) {
      setInvalidKeys(new Set(missing.map(f => f.key)))
      setError(
        t('form.errors.addressFieldsRequired', {
          fields: missing.map(f => t(f.label as AddressLabelKey)).join(', '),
        })
      )
      return
    }
    // Defensive, when no field is mandatory: Fineract would store an
    // address with nothing in it
    if (isAddressEmpty(form)) {
      setInvalidKeys(new Set())
      setError(t('form.errors.addressEmpty'))
      return
    }
    // Fineract rejects the whole client for a value that fails the field's
    // pattern, so catch it here rather than at the end of the wizard. The
    // fields are locked meanwhile, so what is checked is what gets saved
    const submission = ++submissionRef.current
    setChecking(true)
    const results = await Promise.all(
      fields.map(f => {
        const value = form[f.key]
        if (value === undefined || String(value) === '') return false
        const pattern = fieldConfig.find(
          c => c.field === f.config
        )?.validationRegex
        return failsValidationRegex(String(value), pattern)
      })
    )
    // Closed while checking: the user cancelled, so nothing is saved
    if (submission !== submissionRef.current) return
    setChecking(false)
    const mismatched = fields.filter((_, index) => results[index])
    if (mismatched.length > 0) {
      setInvalidKeys(new Set(mismatched.map(f => f.key)))
      setError(
        t('form.errors.addressFieldsInvalid', {
          fields: mismatched.map(f => t(f.label as AddressLabelKey)).join(', '),
        })
      )
      return
    }
    setInvalidKeys(new Set())
    setError(null)
    onSave({ ...form, isActive: address?.isActive ?? false })
    onOpenChange(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={next => (next ? onOpenChange(true) : close())}
    >
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {address ? t('form.editAddressTitle') : t('address.addDialogTitle')}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-wrap gap-4">
          {/* Disabled while checking, so an edit cannot be lost to the save */}
          <fieldset
            disabled={checking}
            aria-busy={checking}
            className="contents"
          >
            {fields.map(field => {
              const mandatory = isAddressFieldMandatory(
                fieldConfig,
                field.config
              )
              const label = `${t(field.label as AddressLabelKey)}${
                mandatory ? '*' : ''
              }`
              const invalid = invalidKeys.has(field.key)
              if (field.kind === 'select') {
                const options = (template?.[field.options] ??
                  []) as ClientCodeValueOption[]
                return (
                  <AppSelect
                    key={field.key}
                    selectLabel={label}
                    selectValue={form[field.key]?.toString() ?? ''}
                    selectOnChange={v =>
                      setForm(f => ({
                        ...f,
                        [field.key]:
                          v && v !== NONE_OPTION_ID ? Number(v) : undefined,
                      }))
                    }
                    selectPlaceholder={t('address.selectTypePlaceholder')}
                    selectRequired={mandatory}
                    selectInvalid={invalid}
                    selectDescribedBy={invalid ? errorId : undefined}
                    // The fieldset does not stop a Radix select: browsers
                    // still send pointer events to a disabled button, and
                    // Radix opens on those unless told it is disabled
                    disabled={checking}
                    selectOptions={[
                      ...(mandatory
                        ? []
                        : [{ id: NONE_OPTION_ID, name: t('form.none') }]),
                      ...options.map(o => ({
                        id: o.id ?? 0,
                        name: o.name ?? '',
                      })),
                    ]}
                  />
                )
              }
              return (
                <div key={field.key} className="w-full md:w-[48%] space-y-2">
                  <Label htmlFor={`address-${field.key}`}>{label}</Label>
                  <Input
                    id={`address-${field.key}`}
                    aria-required={mandatory || undefined}
                    aria-invalid={invalid || undefined}
                    aria-describedby={invalid ? errorId : undefined}
                    value={form[field.key] ?? ''}
                    onChange={e =>
                      setForm(f => ({
                        ...f,
                        [field.key]: e.target.value || undefined,
                      }))
                    }
                  />
                </div>
              )
            })}
          </fieldset>

          {error && (
            <p
              id={errorId}
              role="alert"
              className="w-full text-sm text-destructive"
            >
              {error}
            </p>
          )}

          <DialogFooter className="w-full">
            <Button type="button" variant="outline" onClick={close}>
              {tc('actions.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={checking}
              className="bg-[#0e77b7] hover:bg-[#0662a3] text-white"
            >
              {checking && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
              {address ? tc('actions.save') : t('address.addButton')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** The client's addresses, when addresses are turned on */
const ClientAddressStep = ({
  addresses,
  onChange,
  template,
  fieldConfig,
  fieldConfigStatus,
  onRetryFieldConfig,
}: ClientAddressStepProps) => {
  const { t } = useTranslation('clients')
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  /**
   * The Add or Edit button that opened the dialog. The dialog has no
   * DialogTrigger, so Radix cannot return focus to it on close.
   */
  const openerRef = useRef<HTMLElement | null>(null)

  const openDialog =
    (target: number | 'new') => (event: MouseEvent<HTMLElement>) => {
      openerRef.current = event.currentTarget
      setEditing(target)
    }

  const closeDialog = () => {
    setEditing(null)
    // After the dialog's own focus handling on unmount
    requestAnimationFrame(() => openerRef.current?.focus())
  }

  // The dialog's fields come from the address field configuration, so an
  // address can only be added or edited once it has loaded with fields on
  const hasFields =
    fieldConfigStatus === 'loaded' &&
    FIELDS.some(f => isAddressFieldEnabled(fieldConfig, f.config))

  const save = (address: ClientAddressInput) => {
    if (editing === 'new') {
      onChange([...addresses, address])
    } else if (editing !== null) {
      onChange(addresses.map((a, i) => (i === editing ? address : a)))
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold">{t('address.heading')}</h3>
        <Button
          type="button"
          onClick={openDialog('new')}
          disabled={!hasFields}
          className="bg-[#0e77b7] hover:bg-[#0662a3] text-white"
        >
          <Plus className="w-4 h-4 mr-1" />
          {t('address.addButton')}
        </Button>
      </div>

      {fieldConfigStatus === 'loading' && (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-muted-foreground"
        >
          <Loader2 className="w-4 h-4 animate-spin" />
          {t('form.loadingAddressFields')}
        </p>
      )}

      {fieldConfigStatus === 'error' && (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-600"
        >
          <span>{t('form.errors.addressFieldsFailed')}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetryFieldConfig}
          >
            <RotateCw className="w-4 h-4 mr-1" />
            {t('form.retry')}
          </Button>
        </div>
      )}

      {fieldConfigStatus === 'loaded' && !hasFields && (
        <p role="alert" className="text-sm text-red-600">
          {t('form.errors.noAddressFieldsEnabled')}
        </p>
      )}

      {addresses.length === 0 ? (
        fieldConfigStatus === 'loaded' &&
        hasFields && (
          <p className="text-sm text-muted-foreground">
            {t('form.noAddresses')}
          </p>
        )
      ) : (
        <ul className="flex flex-col gap-2">
          {addresses.map((address, index) => {
            const { type, text } = describeAddress(address, template)
            return (
              <li
                key={index}
                className="flex items-center justify-between gap-4 rounded-md border px-4 py-3"
              >
                <div className="text-sm">
                  <p className="font-medium">{type}</p>
                  <p className="text-muted-foreground">{text}</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <Switch
                      id={`address-active-${index}`}
                      checked={!!address.isActive}
                      onCheckedChange={checked =>
                        onChange(
                          addresses.map((a, i) =>
                            i === index ? { ...a, isActive: checked } : a
                          )
                        )
                      }
                    />
                    <Label
                      htmlFor={`address-active-${index}`}
                      className="font-normal"
                    >
                      {t('form.labelAddressActive')}
                    </Label>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t('familyMembers.editButton')}
                    disabled={!hasFields}
                    onClick={openDialog(index)}
                  >
                    <Pencil className="w-4 h-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t('familyMembers.deleteButton')}
                    onClick={() =>
                      onChange(addresses.filter((_, i) => i !== index))
                    }
                  >
                    <Trash2 className="w-4 h-4 text-red-600" />
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {editing !== null && (
        <AddressDialog
          open
          onOpenChange={open => !open && closeDialog()}
          address={editing === 'new' ? undefined : addresses[editing]}
          template={template}
          fieldConfig={fieldConfig}
          onSave={save}
        />
      )}
    </div>
  )
}

export default ClientAddressStep
