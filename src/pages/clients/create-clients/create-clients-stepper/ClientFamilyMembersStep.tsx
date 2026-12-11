/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useId, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import AppSelect from '@/components/custom/select/AppSelect'
import { formatDate, todayInputValue } from '@/lib/date-utils'
import type {
  ClientCodeValueOption,
  ClientFamilyMemberInput,
  ClientFamilyMemberOptions,
} from '@/pages/clients/types'
import { ageFromDateOfBirth, codeValueName } from './client-form'

const NONE_OPTION_ID = 'none'

interface ClientFamilyMembersStepProps {
  members: ClientFamilyMemberInput[]
  onChange: (members: ClientFamilyMemberInput[]) => void
  options?: ClientFamilyMemberOptions
}

const toOptions = (options: ClientCodeValueOption[] = []) =>
  options.map(o => ({ id: o.id ?? 0, name: o.name ?? '' }))

interface FamilyMemberDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  member?: ClientFamilyMemberInput
  options?: ClientFamilyMemberOptions
  onSave: (member: ClientFamilyMemberInput) => void
}

/** Add or edit one family member; nothing is saved until the client is */
const FamilyMemberDialog = ({
  open,
  onOpenChange,
  member,
  options,
  onSave,
}: FamilyMemberDialogProps) => {
  const { t } = useTranslation('clients')
  const { t: tc } = useTranslation('common')
  const [form, setForm] = useState<ClientFamilyMemberInput>(member ?? {})
  const [error, setError] = useState<string | null>(null)
  /** The required fields left blank, marked aria-invalid and tied to the error */
  const [invalidKeys, setInvalidKeys] = useState<
    Set<keyof ClientFamilyMemberInput>
  >(new Set())
  const errorId = useId()

  /** aria attributes of a field: required always, invalid after a failed save */
  const ariaFor = (field: keyof ClientFamilyMemberInput) => {
    const invalid = invalidKeys.has(field)
    return {
      'aria-required': true,
      'aria-invalid': invalid || undefined,
      'aria-describedby': invalid ? errorId : undefined,
    }
  }
  const selectAriaFor = (field: keyof ClientFamilyMemberInput) => {
    const invalid = invalidKeys.has(field)
    return {
      selectRequired: true,
      selectInvalid: invalid,
      selectDescribedBy: invalid ? errorId : undefined,
    }
  }

  const set = (field: keyof ClientFamilyMemberInput, value: unknown) =>
    setForm(current => ({ ...current, [field]: value }))

  const idOf = (value: string) =>
    value && value !== NONE_OPTION_ID ? Number(value) : undefined

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const missing = new Set<keyof ClientFamilyMemberInput>()
    if (!form.firstName?.trim()) missing.add('firstName')
    if (!form.lastName?.trim()) missing.add('lastName')
    if (!form.relationshipId) missing.add('relationshipId')
    if (!form.genderId) missing.add('genderId')
    setInvalidKeys(missing)
    // The name checks repeat `missing` so TypeScript knows both are set
    if (missing.size > 0 || !form.firstName || !form.lastName) {
      setError(t('form.errors.familyMemberRequired'))
      return
    }
    setError(null)
    onSave({
      ...form,
      firstName: form.firstName.trim(),
      middleName: form.middleName?.trim() || undefined,
      lastName: form.lastName.trim(),
      qualification: form.qualification?.trim() || undefined,
      age: form.dateOfBirth ? ageFromDateOfBirth(form.dateOfBirth) : undefined,
      isDependent: !!form.isDependent,
    })
    onOpenChange(false)
  }

  const age = form.dateOfBirth ? ageFromDateOfBirth(form.dateOfBirth) : ''

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {member
              ? t('form.editFamilyMemberTitle')
              : t('form.addFamilyMemberTitle')}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-wrap gap-4">
          <div className="w-full md:w-[48%] space-y-2">
            <Label htmlFor="fm-firstName">
              {t('familyMembers.labelFirstName')}
            </Label>
            <Input
              id="fm-firstName"
              {...ariaFor('firstName')}
              value={form.firstName ?? ''}
              onChange={e => set('firstName', e.target.value)}
            />
          </div>
          <div className="w-full md:w-[48%] space-y-2">
            <Label htmlFor="fm-middleName">
              {t('familyMembers.labelMiddleName')}
            </Label>
            <Input
              id="fm-middleName"
              value={form.middleName ?? ''}
              onChange={e => set('middleName', e.target.value)}
            />
          </div>
          <div className="w-full md:w-[48%] space-y-2">
            <Label htmlFor="fm-lastName">
              {t('familyMembers.labelLastName')}
            </Label>
            <Input
              id="fm-lastName"
              {...ariaFor('lastName')}
              value={form.lastName ?? ''}
              onChange={e => set('lastName', e.target.value)}
            />
          </div>
          <div className="w-full md:w-[48%] space-y-2">
            <Label htmlFor="fm-qualification">
              {t('familyMembers.labelQualification')}
            </Label>
            <Input
              id="fm-qualification"
              value={form.qualification ?? ''}
              onChange={e => set('qualification', e.target.value)}
            />
          </div>
          <AppSelect
            selectLabel={t('familyMembers.labelRelationship')}
            selectValue={form.relationshipId?.toString() ?? ''}
            selectOnChange={v => set('relationshipId', idOf(v))}
            {...selectAriaFor('relationshipId')}
            selectPlaceholder={t('familyMembers.selectPlaceholder')}
            selectOptions={toOptions(options?.relationshipIdOptions)}
          />
          <AppSelect
            selectLabel={t('familyMembers.labelGender')}
            selectValue={form.genderId?.toString() ?? ''}
            selectOnChange={v => set('genderId', idOf(v))}
            {...selectAriaFor('genderId')}
            selectPlaceholder={t('familyMembers.selectPlaceholder')}
            selectOptions={toOptions(options?.genderIdOptions)}
          />
          <AppSelect
            selectLabel={t('familyMembers.labelProfession')}
            selectValue={form.professionId?.toString() ?? ''}
            selectOnChange={v => set('professionId', idOf(v))}
            selectPlaceholder={t('familyMembers.selectPlaceholder')}
            selectOptions={[
              { id: NONE_OPTION_ID, name: t('form.none') },
              ...toOptions(options?.professionIdOptions),
            ]}
          />
          <AppSelect
            selectLabel={t('familyMembers.labelMaritalStatus')}
            selectValue={form.maritalStatusId?.toString() ?? ''}
            selectOnChange={v => set('maritalStatusId', idOf(v))}
            selectPlaceholder={t('familyMembers.selectPlaceholder')}
            selectOptions={[
              { id: NONE_OPTION_ID, name: t('form.none') },
              ...toOptions(options?.maritalStatusIdOptions),
            ]}
          />
          <div className="w-full md:w-[48%] space-y-2">
            <Label htmlFor="fm-dateOfBirth">{t('form.labelDateOfBirth')}</Label>
            <Input
              id="fm-dateOfBirth"
              type="date"
              max={todayInputValue()}
              value={form.dateOfBirth ?? ''}
              onChange={e => set('dateOfBirth', e.target.value || undefined)}
            />
          </div>
          {/* worked out from the date of birth, as in the Angular app */}
          <div className="w-full md:w-[48%] space-y-2">
            <Label htmlFor="fm-age">{t('form.labelAge')}</Label>
            <Input id="fm-age" value={age} disabled readOnly />
          </div>
          <div className="w-full flex items-center gap-2">
            <Checkbox
              id="fm-isDependent"
              checked={!!form.isDependent}
              onCheckedChange={checked => set('isDependent', checked === true)}
            />
            <Label htmlFor="fm-isDependent" className="font-normal">
              {t('familyMembers.labelIsDependent')}
            </Label>
          </div>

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
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              {tc('actions.cancel')}
            </Button>
            <Button
              type="submit"
              className="bg-[#0e77b7] hover:bg-[#0662a3] text-white"
            >
              {member ? tc('actions.save') : t('familyMembers.addButton')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** The family members to add with the client */
const ClientFamilyMembersStep = ({
  members,
  onChange,
  options,
}: ClientFamilyMembersStepProps) => {
  const { t } = useTranslation('clients')
  /** The member being edited, 'new' when adding, null when closed */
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

  const save = (member: ClientFamilyMemberInput) => {
    if (editing === 'new') {
      onChange([...members, member])
    } else if (editing !== null) {
      onChange(members.map((m, i) => (i === editing ? member : m)))
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold">
          {t('familyMembers.heading')}
        </h3>
        <Button
          type="button"
          onClick={openDialog('new')}
          className="bg-[#0e77b7] hover:bg-[#0662a3] text-white"
        >
          <Plus className="w-4 h-4 mr-1" />
          {t('familyMembers.addButton')}
        </Button>
      </div>

      {members.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t('form.noFamilyMembers')}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {members.map((member, index) => (
            <li
              key={index}
              className="flex items-center justify-between gap-4 rounded-md border px-4 py-3"
            >
              <div className="text-sm">
                <p className="font-medium">
                  {[member.firstName, member.middleName, member.lastName]
                    .filter(Boolean)
                    .join(' ')}
                </p>
                <p className="text-muted-foreground">
                  {[
                    codeValueName(
                      options?.relationshipIdOptions,
                      member.relationshipId
                    ),
                    codeValueName(options?.genderIdOptions, member.genderId),
                    member.dateOfBirth && formatDate(member.dateOfBirth),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <div className="flex gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('familyMembers.editButton')}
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
                    onChange(members.filter((_, i) => i !== index))
                  }
                >
                  <Trash2 className="w-4 h-4 text-red-600" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing !== null && (
        <FamilyMemberDialog
          open
          onOpenChange={open => !open && closeDialog()}
          member={editing === 'new' ? undefined : members[editing]}
          options={options}
          onSave={save}
        />
      )}
    </div>
  )
}

export default ClientFamilyMembersStep
