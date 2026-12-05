/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faPenToSquare, faTrash } from '@fortawesome/free-solid-svg-icons'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'

import {
  AccountNumberFormatApi,
  type GetAccountNumberFormatsIdResponse,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { datatableErrorMessage } from '@/lib/datatables-api'

const accountNumberApi = new AccountNumberFormatApi(getConfiguration())

const ViewAccountNumberPreferences = () => {
  const navigate = useNavigate()
  const { id } = useParams()
  const [accountPref, setAccountPref] =
    useState<GetAccountNumberFormatsIdResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const requestIdRef = useRef(0)
  const routeIdRef = useRef(id ?? '')
  const deleteTokenRef = useRef(0)

  const fetchAccountNumberPreference = useCallback(async () => {
    const reqId = ++requestIdRef.current
    const expectedId = id ?? ''
    const numericId = Number(id)

    if (!id || !Number.isInteger(numericId) || numericId <= 0) {
      setAccountPref(null)
      setLoadError('Invalid account number preference ID.')
      setIsLoading(false)
      return
    }

    setIsLoading(true)
    setLoadError(null)
    try {
      const res = await accountNumberApi.retrieveOne(numericId)
      if (reqId !== requestIdRef.current || expectedId !== routeIdRef.current)
        return
      setAccountPref(res.data)
    } catch (err) {
      if (reqId !== requestIdRef.current || expectedId !== routeIdRef.current)
        return
      console.error('Failed to fetch account preference details', err)
      setAccountPref(null)
      setLoadError(
        datatableErrorMessage(err) ||
          'Failed to load account number preference details.'
      )
    } finally {
      if (reqId === requestIdRef.current && expectedId === routeIdRef.current) {
        setIsLoading(false)
      }
    }
  }, [id])

  // Fetch details for selected account number preference
  useEffect(() => {
    routeIdRef.current = id ?? ''
    requestIdRef.current += 1
    deleteTokenRef.current += 1
    setAccountPref(null)
    setLoadError(null)
    setDeleteError(null)
    setIsDeleteOpen(false)
    setIsDeleting(false)
    void fetchAccountNumberPreference()
    return () => {
      routeIdRef.current = ''
      requestIdRef.current += 1
      deleteTokenRef.current += 1
    }
  }, [id, fetchAccountNumberPreference])

  const handleDelete = async () => {
    const numericId = Number(id)
    if (!id || !Number.isInteger(numericId) || numericId <= 0 || !accountPref) {
      return
    }
    const expectedId = id ?? ''
    const deleteToken = ++deleteTokenRef.current
    setIsDeleting(true)
    setDeleteError(null)
    try {
      await accountNumberApi._delete(numericId)
      if (deleteToken !== deleteTokenRef.current) {
        if (expectedId === routeIdRef.current) {
          setIsDeleteOpen(false)
          navigate('/system/account-number-preferences')
        }
        return
      }
      setIsDeleteOpen(false)
      navigate('/system/account-number-preferences')
    } catch (err) {
      if (deleteToken !== deleteTokenRef.current) return
      console.error('Failed to delete account preference', err)
      setIsDeleteOpen(false)
      setDeleteError(
        datatableErrorMessage(err) ||
          'Failed to delete account number preference.'
      )
    } finally {
      if (deleteToken === deleteTokenRef.current) {
        setIsDeleting(false)
      }
    }
  }

  const actionsDisabled =
    isLoading || isDeleting || !accountPref || Boolean(loadError)

  return (
    <div className="min-h-screen px-6 py-10 bg-gray-50 dark:bg-zinc-900">
      {/* Breadcrumbs */}
      <AppBreadCrumbs
        items={[
          { label: 'Home', href: '/home' },
          { label: 'System', href: '/system' },
          {
            label: 'Account Number Preferences',
            href: '/system/account-number-preferences',
          },
          {
            label:
              accountPref?.id != null ? String(accountPref.id) : (id ?? '—'),
            current: true,
          },
        ]}
      />

      <div className="bg-white dark:bg-zinc-800 shadow-md rounded-lg p-8 max-w-2xl mx-auto">
        {/* Action buttons */}
        <div className="flex justify-between mb-6">
          <div className="flex gap-4">
            <Button
              type="button"
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white cursor-pointer"
              disabled={actionsDisabled}
              onClick={() =>
                navigate(
                  `/system/account-number-preferences/${accountPref?.id}/edit`
                )
              }
            >
              <FontAwesomeIcon icon={faPenToSquare} /> Edit
            </Button>

            <AlertDialog
              open={isDeleteOpen}
              onOpenChange={open => {
                if (!isDeleting) {
                  if (open) setDeleteError(null)
                  setIsDeleteOpen(open)
                }
              }}
            >
              <AlertDialogTrigger asChild>
                <Button
                  type="button"
                  className="bg-red-600 hover:bg-red-700 text-white cursor-pointer"
                  disabled={actionsDisabled}
                >
                  <FontAwesomeIcon icon={faTrash} /> Delete
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete</AlertDialogTitle>
                  <AlertDialogDescription>
                    Are you sure you want to delete this account number
                    preference?
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel
                    disabled={isDeleting}
                    className="cursor-pointer"
                  >
                    Cancel
                  </AlertDialogCancel>
                  <AlertDialogAction
                    disabled={isDeleting}
                    onClick={e => {
                      e.preventDefault()
                      void handleDelete()
                    }}
                    className="bg-red-600 hover:bg-red-700 text-white cursor-pointer"
                  >
                    {isDeleting ? 'Deleting...' : 'Confirm'}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>

        {deleteError && (
          <div
            role="alert"
            className="mb-4 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
          >
            {deleteError}
          </div>
        )}

        {isLoading ? (
          <p
            role="status"
            className="py-6 text-center text-sm text-zinc-600 dark:text-zinc-400"
          >
            Loading account number preference details...
          </p>
        ) : loadError ? (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-4 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
          >
            <span>{loadError}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isLoading}
              onClick={() => void fetchAccountNumberPreference()}
            >
              Try again
            </Button>
          </div>
        ) : accountPref ? (
          <>
            {/* Title */}
            <h2 className="text-xl font-semibold mb-6 text-zinc-800 dark:text-zinc-100">
              Account Number Preference Details
            </h2>

            {/* Details */}
            <div className="grid grid-cols-2 gap-y-5 text-sm text-zinc-700 dark:text-zinc-200">
              <div className="font-medium">Account Type</div>
              <div className="text-zinc-600 dark:text-zinc-400">
                {accountPref.accountType?.value}
              </div>

              <div className="font-medium">Prefix Type</div>
              <div className="text-zinc-600 dark:text-zinc-400">
                {accountPref.prefixType?.value}
              </div>
            </div>
          </>
        ) : null}

        {/* Back button */}
        <div className="flex justify-center mt-8">
          <Button
            type="button"
            variant="outline"
            className="w-28 cursor-pointer"
            disabled={isDeleting}
            onClick={() => navigate('/system/account-number-preferences')}
          >
            Back
          </Button>
        </div>
      </div>
    </div>
  )
}

export default ViewAccountNumberPreferences
