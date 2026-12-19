/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Pencil, Plus, Trash2 } from 'lucide-react'

import {
  ClientIdentifierApi,
  type ClientIdentifierData,
  type CodeValueData,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { getFineractErrorMessage } from '@/lib/password-renewal'

import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import EntityDocumentsTab from '@/components/documents/EntityDocumentsTab'
import IdentifierDialog from './IdentifierDialog'

// Built per call so it picks up the current credentials; see EntityDocumentsTab.
const identifierApi = () => new ClientIdentifierApi(getConfiguration())

/** Which identifier the add/edit dialog is open for, if it is open at all. */
type DialogTarget = { identifier?: ClientIdentifierData } | null

/** The document types from the identifier template, once they have loaded. */
type DocumentTypes =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'loaded'; options: CodeValueData[] }

/**
 * The identities tab, started afresh for each client. Without the key, an
 * open dialog, a pending delete or a late response for one client could
 * carry over to the next client when the route changes but the tab stays on
 * screen.
 */
const ClientsIdentitiesTab = () => {
  const { id } = useParams()
  return <ClientIdentities key={id ?? ''} id={id} />
}

const ClientIdentities = ({ id }: { id?: string }) => {
  const { t } = useTranslation('clients')
  const { t: tc } = useTranslation('common')

  const [identifiers, setIdentifiers] = useState<ClientIdentifierData[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  /** Identifies the newest request, so an older, slower response is discarded. */
  const loadIdRef = useRef(0)
  /**
   * False once this client's tab is gone, so a save or delete that finishes
   * after the route moved to another client starts no reload.
   */
  const activeRef = useRef(false)

  /** The document types offered when adding or editing an identifier. */
  const [documentTypes, setDocumentTypes] = useState<DocumentTypes>({
    status: 'loading',
  })
  const templateIdRef = useRef(0)
  const [dialogTarget, setDialogTarget] = useState<DialogTarget>(null)

  const [pendingDelete, setPendingDelete] =
    useState<ClientIdentifierData | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  /** The button that opened a dialog, so focus can go back to it. */
  const openerRef = useRef<HTMLElement | null>(null)
  const addButtonRef = useRef<HTMLButtonElement>(null)
  const retryButtonRef = useRef<HTMLButtonElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  /**
   * The dialogs are opened from code, not by a Radix trigger, so Radix does
   * not put focus back when they close. Return it to the opening button. When
   * that button is gone or disabled (after a delete, say), use Add; while the
   * document types are loading or have failed Add is disabled too, so use
   * Retry, or else the heading.
   */
  const restoreFocus = (event: Event) => {
    event.preventDefault()
    const usable = (el: HTMLElement | null): el is HTMLElement =>
      !!el?.isConnected && !(el as HTMLButtonElement).disabled
    const target = [
      openerRef.current,
      addButtonRef.current,
      retryButtonRef.current,
    ].find(usable)
    ;(target ?? headingRef.current)?.focus()
  }

  useEffect(() => {
    activeRef.current = true
    return () => {
      activeRef.current = false
    }
  }, [])

  const load = useCallback(async () => {
    if (!activeRef.current) return
    const requestId = ++loadIdRef.current
    if (!id) {
      setIdentifiers([])
      setLoading(false)
      return
    }
    setLoading(true)
    setFailed(false)
    try {
      const res = await identifierApi().retrieveAllClientIdentifiers(Number(id))
      if (requestId !== loadIdRef.current) return
      setIdentifiers(res?.data ?? [])
    } catch (e) {
      if (requestId !== loadIdRef.current) return
      console.error('Failed to load client identifiers', e)
      // Distinguished from an empty list: claiming the client has no identifiers when
      // the request simply failed would be misleading. When a reload after a change
      // fails, the sections already on screen stay, so a document draft or an
      // upload in progress under them is not lost; their Edit and Delete wait for
      // a successful Retry.
      setFailed(true)
    } finally {
      if (requestId === loadIdRef.current) setLoading(false)
    }
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  // The template lists the document types the organisation has configured
  // (the "Customer Identifier" code), the same list Angular offers. Add and
  // Edit wait for it, and a failed request can be retried.
  const loadTemplate = useCallback(async () => {
    if (!id) return
    const requestId = ++templateIdRef.current
    setDocumentTypes({ status: 'loading' })
    try {
      const res = await identifierApi().newClientIdentifierDetails(Number(id))
      if (requestId !== templateIdRef.current) return
      setDocumentTypes({
        status: 'loaded',
        options: res?.data?.allowedDocumentTypes ?? [],
      })
    } catch (e) {
      if (requestId !== templateIdRef.current) return
      console.error('Failed to load identifier template', e)
      setDocumentTypes({ status: 'failed' })
    }
  }, [id])

  useEffect(() => {
    loadTemplate()
  }, [loadTemplate])

  const ready = documentTypes.status === 'loaded'

  const confirmDelete = async () => {
    if (!id || !pendingDelete?.id) return
    const deletedId = pendingDelete.id
    setDeleting(true)
    setDeleteError(null)
    try {
      await identifierApi().deleteClientIdentifier(Number(id), deletedId)
      // The Delete button goes with the identifier; focus Add instead.
      openerRef.current = null
      setPendingDelete(null)
      // Take the deleted identifier off the screen at once, with its
      // documents, so nothing can be added to it while the list reloads.
      // The other sections, and any drafts in them, stay as they are.
      setIdentifiers(current => current.filter(i => i.id !== deletedId))
      load()
    } catch (e) {
      console.error('Failed to delete client identifier', e)
      setPendingDelete(null)
      setDeleteError(getFineractErrorMessage(e, t('identities.deleteFailed')))
    } finally {
      setDeleting(false)
    }
  }

  /** Fineract reports the status as a code, such as "clientIdentifierStatusType.active". */
  const statusLabel = (status?: string) =>
    status?.endsWith('inactive')
      ? t('identities.statusInactive')
      : status?.endsWith('active')
        ? t('identities.statusActive')
        : null

  return (
    <div className="bg-transparent space-y-6">
      <div className="flex items-center justify-between p-4">
        <h3
          ref={headingRef}
          tabIndex={-1}
          className="text-lg font-semibold text-black dark:text-white focus:outline-none"
        >
          {t('identities.heading')}
        </h3>
        <Button
          className="bg-[#0e77b7] hover:bg-[#0662a3] text-white rounded-md border-0 shadow-none"
          ref={addButtonRef}
          disabled={!id || !ready}
          onClick={e => {
            openerRef.current = e.currentTarget
            setDialogTarget({})
          }}
        >
          <Plus /> {t('identities.addButton')}
        </Button>
      </div>

      {documentTypes.status === 'failed' && (
        <div
          role="alert"
          className="flex items-center gap-3 px-4 text-sm text-red-600"
        >
          <span>{t('identities.templateFailed')}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            ref={retryButtonRef}
            onClick={() => loadTemplate()}
          >
            {t('identities.retry')}
          </Button>
        </div>
      )}

      {deleteError && (
        <p role="alert" className="px-4 text-sm text-red-600">
          {deleteError}
        </p>
      )}

      {loading && identifiers.length === 0 && (
        <p className="px-4 text-sm text-zinc-500">{tc('documents.loading')}</p>
      )}

      {!loading && failed && (
        <div
          role="alert"
          className="flex items-center gap-3 px-4 text-sm text-red-600"
        >
          <span>{tc('documents.identifiersLoadFailed')}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => load()}
          >
            {t('identities.retry')}
          </Button>
        </div>
      )}

      {!loading && !failed && identifiers.length === 0 && (
        <p className="px-4 text-sm text-zinc-500">
          {tc('documents.noIdentifiers')}
        </p>
      )}

      {/* Each identifier owns its own set of scanned documents. The sections
          stay on screen while the list reloads after a change, so a document
          the officer is filling in under another identifier is not lost. */}
      {identifiers.map(identifier => (
        <section
          key={identifier.id}
          className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-700"
        >
          <header className="mb-3 flex items-start justify-between gap-4">
            <div>
              <h4 className="font-medium text-black dark:text-white">
                {identifier.documentType?.name || tc('documents.identifier')}
              </h4>
              {identifier.documentKey && (
                <p className="text-sm text-zinc-500">
                  {identifier.documentKey}
                </p>
              )}
              {statusLabel(identifier.status) && (
                <p className="text-xs text-zinc-500">
                  {statusLabel(identifier.status)}
                </p>
              )}
              {identifier.description && (
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  {identifier.description}
                </p>
              )}
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                // During a reload, or after one failed, the row may show an
                // identifier as it was before a change, so it waits for the
                // new list.
                disabled={!ready || loading || failed}
                aria-label={t('identities.editIdentifier', {
                  name: identifier.documentType?.name ?? '',
                })}
                onClick={e => {
                  openerRef.current = e.currentTarget
                  setDialogTarget({ identifier })
                }}
              >
                <Pencil /> {t('identities.edit')}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={loading || failed}
                className="bg-red-600 hover:bg-red-700 text-white"
                aria-label={t('identities.deleteIdentifier', {
                  name: identifier.documentType?.name ?? '',
                })}
                onClick={e => {
                  openerRef.current = e.currentTarget
                  setDeleteError(null)
                  setPendingDelete(identifier)
                }}
              >
                <Trash2 /> {t('identities.delete')}
              </Button>
            </div>
          </header>

          <EntityDocumentsTab
            entityType="client_identifiers"
            entityId={identifier.id}
            heading={tc('documents.heading')}
          />
        </section>
      ))}

      {id && ready && (
        <IdentifierDialog
          open={dialogTarget !== null}
          onOpenChange={open => {
            if (!open) setDialogTarget(null)
          }}
          clientId={Number(id)}
          identifier={dialogTarget?.identifier}
          documentTypes={documentTypes.options}
          onSaved={load}
          onCloseAutoFocus={restoreFocus}
        />
      )}

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={open => {
          if (!open && !deleting) setPendingDelete(null)
        }}
      >
        <AlertDialogContent onCloseAutoFocus={restoreFocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('identities.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('identities.deleteConfirm', {
                name: pendingDelete?.documentType?.name ?? '',
                key: pendingDelete?.documentKey ?? '',
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>
              {t('identities.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={e => {
                // Keeps the dialog open until the request finishes.
                e.preventDefault()
                void confirmDelete()
              }}
            >
              {deleting ? t('identities.deleting') : t('identities.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default ClientsIdentitiesTab
