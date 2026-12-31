/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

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
import type { RouteSuccessState } from '@/components/custom/route-success-message/RouteSuccessMessage'
import { clientApi, fineractMessage } from './use-client-action'

interface DeleteClientDialogProps {
  clientId?: number
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Asks before deleting a pending client (DELETE /clients/{id}) */
const DeleteClientDialog = ({
  clientId,
  open,
  onOpenChange,
}: DeleteClientDialogProps) => {
  const navigate = useNavigate()
  const { t } = useTranslation('clients')
  const { t: tc } = useTranslation('common')
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  // A delete that ends after the user has left the client must not move them
  const isOpen = useRef(true)
  useEffect(() => {
    isOpen.current = true
    return () => {
      isOpen.current = false
    }
  }, [])

  const onDelete = async () => {
    setDeleting(true)
    setError(null)
    try {
      await clientApi.delete8(Number(clientId))
      if (!isOpen.current) return
      const state: RouteSuccessState = {
        successMessage: t('success.clientDeleted'),
      }
      navigate('/clients', { state })
    } catch (err) {
      setError(fineractMessage(err, t('errors.failedDeleteClient')))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={next => {
        if (deleting) return
        setError(null)
        onOpenChange(next)
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('delete.title')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('delete.description')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <div role="alert" className="text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>
            {tc('actions.cancel')}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={deleting}
            className="bg-red-600 hover:bg-red-700 text-white"
            onClick={e => {
              e.preventDefault()
              void onDelete()
            }}
          >
            {tc('actions.delete')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export default DeleteClientDialog
