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
  ClientIdentifierApi,
  type ClientIdentifierData,
  type CodeValueData,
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
import { Textarea } from '@/components/ui/textarea'

// Built per call so it picks up the current credentials; see EntityDocumentsTab.
const identifierApi = () => new ClientIdentifierApi(getConfiguration())

/** The values Fineract accepts for a new identifier's status. */
type IdentifierStatus = 'Active' | 'Inactive'

interface FormState {
  documentTypeId: string
  documentKey: string
  status: IdentifierStatus
  description: string
}

const EMPTY_FORM: FormState = {
  documentTypeId: '',
  documentKey: '',
  status: 'Active',
  description: '',
}

/** Fills the form from the identifier being edited, or empties it for a new one. */
const formFor = (identifier?: ClientIdentifierData): FormState =>
  identifier
    ? {
        documentTypeId: identifier.documentType?.id
          ? String(identifier.documentType.id)
          : '',
        documentKey: identifier.documentKey ?? '',
        status: identifier.status?.endsWith('inactive') ? 'Inactive' : 'Active',
        description: identifier.description ?? '',
      }
    : EMPTY_FORM

export interface IdentifierDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  clientId: number
  /** The identifier to edit. Without one the dialog adds a new identifier. */
  identifier?: ClientIdentifierData
  /** The document types the client identifier template allows. */
  documentTypes: CodeValueData[]
  /** Called after the server accepted the change, so the list can reload. */
  onSaved: () => void
  /**
   * Puts focus back when the dialog closes. It has no trigger button, so
   * Radix would otherwise leave focus nowhere.
   */
  onCloseAutoFocus?: (event: Event) => void
}

/**
 * Adds or edits one client identifier (an ID document such as a passport):
 * its document type, document key, status and description.
 */
const IdentifierDialog = ({
  open,
  onOpenChange,
  clientId,
  identifier,
  documentTypes,
  onSaved,
  onCloseAutoFocus,
}: IdentifierDialogProps) => {
  const { t } = useTranslation('clients')
  const isEdit = Boolean(identifier)

  const [form, setForm] = useState<FormState>(() => formFor(identifier))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Every time the dialog opens it starts from the identifier it was opened
  // for, not from what was typed the last time it was open.
  useEffect(() => {
    if (open) {
      setForm(formFor(identifier))
      setError(null)
    }
  }, [open, identifier])

  /** Changes one field. A message about the last attempt no longer applies. */
  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm(f => ({ ...f, [key]: value }))
    setError(null)
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const documentKey = form.documentKey.trim()
    if (!form.documentTypeId || !documentKey) {
      setError(t('identities.requiredFields'))
      return
    }
    setSaving(true)
    setError(null)
    const payload = {
      documentTypeId: Number(form.documentTypeId),
      documentKey,
      description: form.description.trim(),
    }
    try {
      if (identifier?.id) {
        // Fineract fails with a server error when an update carries a status,
        // so the status is only sent when the identifier is created.
        await identifierApi().updateClientIdentifer(
          clientId,
          identifier.id,
          payload
        )
      } else {
        await identifierApi().createClientIdentifier(clientId, {
          ...payload,
          status: form.status,
        })
      }
      onOpenChange(false)
      onSaved()
    } catch (err) {
      console.error('Failed to save client identifier', err)
      // Shows Fineract's reason, such as an active identifier of the same
      // type that already exists for this client.
      setError(getFineractErrorMessage(err, t('identities.saveFailed')))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (!saving) onOpenChange(next)
      }}
    >
      <DialogContent
        className="sm:max-w-[520px]"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>
            {isEdit
              ? t('identities.editDialogTitle')
              : t('identities.addDialogTitle')}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="identifier-document-type">
              {t('identities.labelDocumentType')}
            </Label>
            <Select
              value={form.documentTypeId}
              onValueChange={v => update('documentTypeId', v)}
            >
              <SelectTrigger id="identifier-document-type" className="w-full">
                <SelectValue placeholder={t('identities.selectDocumentType')} />
              </SelectTrigger>
              <SelectContent>
                {documentTypes.map(type => (
                  <SelectItem key={type.id} value={String(type.id)}>
                    {type.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {documentTypes.length === 0 && (
              <p className="text-xs text-zinc-500">
                {t('identities.noDocumentTypes')}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="identifier-document-key">
              {t('identities.labelDocumentKey')}
            </Label>
            <Input
              id="identifier-document-key"
              value={form.documentKey}
              onChange={e => update('documentKey', e.target.value)}
            />
          </div>

          {/* Only a new identifier takes a status; see onSubmit. */}
          {!isEdit && (
            <div className="space-y-2">
              <Label htmlFor="identifier-status">
                {t('identities.labelStatus')}
              </Label>
              <Select
                value={form.status}
                onValueChange={v => update('status', v as IdentifierStatus)}
              >
                <SelectTrigger id="identifier-status" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Active">
                    {t('identities.statusActive')}
                  </SelectItem>
                  <SelectItem value="Inactive">
                    {t('identities.statusInactive')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="identifier-description">
              {t('identities.labelDescription')}
            </Label>
            <Textarea
              id="identifier-description"
              value={form.description}
              onChange={e => update('description', e.target.value)}
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => onOpenChange(false)}
            >
              {t('identities.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="bg-[#0e77b7] hover:bg-[#0662a3] text-white"
            >
              {saving ? t('identities.saving') : t('identities.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default IdentifierDialog
