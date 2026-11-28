/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { AxiosError } from 'axios'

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
import { Button } from '@/components/ui/button'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'

import {
  UsersApi,
  type GetUsersResponse as _GetUsersResponse, // Reserved for future use
  type GetUsersUserIdResponse,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  clearAuthToken,
  encodeBasicCredential,
  getAuthToken,
  getOidcToken,
  setBasicToken,
  usernameFromBasicToken,
} from '@/lib/http-client'
import {
  captureSession,
  isSameSession,
  type SessionSnapshot,
} from '@/lib/password-renewal'

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faPenToSquare, faTrash } from '@fortawesome/free-solid-svg-icons'
import ChangePasswordDialog from '@/pages/users/components/ChangePasswordDialog'

const usersApi = new UsersApi(getConfiguration()) // API

type UserApiErrorResponse = {
  defaultUserMessage?: string
  developerMessage?: string
  errors?: Array<{
    defaultUserMessage?: string
    developerMessage?: string
  }>
}

const getUserErrorMessage = (error: unknown) => {
  const axiosError = error as AxiosError<UserApiErrorResponse>
  const responseData = axiosError.response?.data

  return (
    responseData?.errors?.[0]?.defaultUserMessage ||
    responseData?.errors?.[0]?.developerMessage ||
    responseData?.defaultUserMessage ||
    responseData?.developerMessage ||
    axiosError.message ||
    'Failed to delete user'
  )
}

const getBasicAuthUsername = (): string | null => {
  const token = getAuthToken()
  if (!token || getOidcToken()) return null

  return usernameFromBasicToken(token)
}

const sessionUsername = (session: SessionSnapshot): string | null =>
  session.username ??
  (session.token ? usernameFromBasicToken(session.token) : null)

const isSameAccountSession = (
  a: SessionSnapshot,
  b: SessionSnapshot
): boolean =>
  Boolean(a.token) === Boolean(b.token) &&
  a.server === b.server &&
  a.tenant === b.tenant &&
  a.userId === b.userId &&
  sessionUsername(a) === sessionUsername(b)

const ViewUsers = () => {
  const navigate = useNavigate()
  const { id } = useParams() // route param
  const [users, setUsers] = useState<GetUsersUserIdResponse | null>(null)
  const [loadedSession, setLoadedSession] = useState<SessionSnapshot | null>(
    null
  )
  const [refreshCount, setRefreshCount] = useState(0)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const currentUserInstanceRef = useRef<GetUsersUserIdResponse | null>(null)

  // fetch user by id
  useEffect(() => {
    let active = true
    currentUserInstanceRef.current = null
    setSuccessMessage(null)
    setUsers(null)
    setLoadedSession(null)

    const fetchViewUsers = async () => {
      const sessionAtFetch = captureSession()
      try {
        const response = await usersApi.retrieveOne31(Number(id))
        const latestSession = captureSession()
        if (active && isSameAccountSession(sessionAtFetch, latestSession)) {
          currentUserInstanceRef.current = response.data
          setUsers(response.data)
          setLoadedSession(latestSession)
        }
      } catch (err) {
        console.error('Failed to fetch User details', err)
      }
    }
    fetchViewUsers()

    return () => {
      active = false
      currentUserInstanceRef.current = null
    }
  }, [id, refreshCount])

  const handlePasswordChangeSuccess = (
    targetUser: GetUsersUserIdResponse | null,
    newPassword: string,
    sessionBeforeSubmit: SessionSnapshot
  ) => {
    const isSamePage =
      targetUser !== null && targetUser === currentUserInstanceRef.current

    const currentSession = captureSession()
    const sessionUnchanged = isSameSession(sessionBeforeSubmit, currentSession)
    if (
      targetUser?.username &&
      sessionUnchanged &&
      getBasicAuthUsername() === targetUser.username
    ) {
      try {
        setBasicToken(encodeBasicCredential(targetUser.username, newPassword))
        const nextSession = captureSession()
        setLoadedSession(prev =>
          prev && isSameSession(prev, sessionBeforeSubmit) ? nextSession : prev
        )
        if (!currentUserInstanceRef.current) {
          // A rotated the credential while B's details request was still in flight;
          // restart B's fetch so it loads cleanly under the new credential.
          setRefreshCount(count => count + 1)
        }
      } catch {
        clearAuthToken()
        navigate('/login')
        return
      }
    }

    if (isSamePage && sessionUnchanged) {
      setSuccessMessage('Password changed successfully!')
    }
  }

  const handleDelete = async () => {
    if (!users?.id) return
    try {
      await usersApi.delete23(Number(users.id))
      alert('User deleted successfully!')
      navigate('/appusers')
    } catch (err) {
      console.error('Failed to delete user', err)
      alert(getUserErrorMessage(err))
    }
  }

  return (
    <div className="min-h-screen px-6 py-10 bg-gray-50 dark:bg-zinc-900">
      {/* breadcrumbs */}
      <AppBreadCrumbs
        items={[
          { label: 'Home', href: '/home' },
          { label: 'Users', href: '/appusers' },
          { label: `${users?.id}`, current: true },
        ]}
      />

      <div className="bg-white dark:bg-zinc-800 shadow-md rounded-lg p-8 max-w-2xl mx-auto">
        {successMessage && (
          <div
            role="status"
            className="mb-6 p-4 text-sm text-green-800 bg-green-50 dark:bg-green-950/40 dark:text-green-300 border border-green-200 dark:border-green-800 rounded-lg flex items-center justify-between"
          >
            <span>{successMessage}</span>
            <button
              type="button"
              className="text-green-700 hover:text-green-900 dark:text-green-300 text-base font-bold cursor-pointer"
              onClick={() => setSuccessMessage(null)}
              aria-label="Dismiss"
            >
              ×
            </button>
          </div>
        )}

        <div className="flex justify-between">
          <div className="flex gap-4 mb-6">
            {/* edit */}
            <Button
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white cursor-pointer"
              onClick={() => navigate(`/appusers/${users?.id}/edit`)}
            >
              <FontAwesomeIcon icon={faPenToSquare} />
              Edit
            </Button>

            {/* delete */}
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button className="bg-red-600 hover:bg-red-700 text-white cursor-pointer">
                  <FontAwesomeIcon icon={faTrash} />
                  Delete
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete</AlertDialogTitle>
                  <AlertDialogDescription>
                    Are you sure you want to delete user?
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="cursor-pointer">
                    Cancel
                  </AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-red-600 hover:bg-red-700 text-white cursor-pointer"
                    onClick={handleDelete}
                  >
                    Confirm
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            {/* change password */}
            <ChangePasswordDialog
              key={`${id ?? ''}-${users?.id ?? ''}`}
              userId={users?.id ? Number(users.id) : undefined}
              username={users?.username}
              disabled={!users?.id}
              expectedSession={loadedSession}
              isSelfChange={
                Boolean(users?.username) &&
                getBasicAuthUsername() === users?.username
              }
              onSuccess={(newPassword, sessionBeforeSubmit) =>
                handlePasswordChangeSuccess(
                  users,
                  newPassword,
                  sessionBeforeSubmit
                )
              }
            />
          </div>
        </div>

        <h2 className="text-xl font-semibold mb-6 text-zinc-800 dark:text-zinc-100">
          User Details
        </h2>

        {/* details grid */}
        <div className="grid grid-cols-2 gap-y-5 text-sm text-zinc-700 dark:text-zinc-200">
          <div className="font-medium">Login Name</div>
          <div className="text-zinc-600 dark:text-zinc-400">
            {users?.username}
          </div>

          <div className="font-medium">First Name</div>
          <div className="text-zinc-600 dark:text-zinc-400">
            {users?.firstname}
          </div>

          <div className="font-medium">Last Name</div>
          <div className="text-zinc-600 dark:text-zinc-400">
            {users?.lastname}
          </div>

          <div className="font-medium">Email</div>
          <div className="text-zinc-600 dark:text-zinc-400">{users?.email}</div>

          <div className="font-medium">Roles</div>
          <div className="text-zinc-600 dark:text-zinc-400">
            {users?.selectedRoles?.length
              ? users.selectedRoles.map(role => role.name).join(', ')
              : '—'}
          </div>

          <div className="font-medium">Is Self Service</div>
          <div className="text-zinc-600 dark:text-zinc-400">
            {'Missing in OpenApi'}
          </div>
        </div>

        {/* back button */}
        <div className="flex justify-center mt-8">
          <Button
            variant="outline"
            className="w-28 cursor-pointer"
            onClick={() => navigate('/appusers')}
          >
            Back
          </Button>
        </div>
      </div>
    </div>
  )
}

export default ViewUsers
