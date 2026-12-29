/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { AxiosError } from 'axios'

import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import AppSelect from '@/components/custom/select/AppSelect'
import AppMultiSelect from '@/components/custom/select/AppMultiSelect'

import {
  StaffApi,
  UsersApi,
  type GetUsersResponse,
  type GetUsersTemplateResponse,
  type StaffData,
  type PutUsersUserIdRequest,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  getAuthToken,
  getSignedInUser,
  usernameFromBasicToken,
} from '@/lib/http-client'
import { useLogout } from '@/hooks/use-logout'

const userApi = new UsersApi(getConfiguration())
const staffApi = new StaffApi(getConfiguration())

type UserApiErrorResponse = {
  defaultUserMessage?: string
  developerMessage?: string
  errors?: Array<{
    defaultUserMessage?: string
    developerMessage?: string
  }>
}

// A null staffId unlinks the staff, and Fineract also takes username and
// passwordNeverExpires; the generated type has none of these (see ISSUES.md)
type UserUpdate = Omit<PutUsersUserIdRequest, 'staffId'> & {
  staffId?: number | null
  username?: string
  passwordNeverExpires?: boolean
}

// Radix Select does not allow an empty item, so "None" has its own value
const NO_STAFF = 'none'

const parseId = (value: string) => {
  const parsed = parseInt(value, 10)
  return Number.isNaN(parsed) ? undefined : parsed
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
    'Failed to update user'
  )
}

const EditUsers = () => {
  const [users, setUsers] = useState<GetUsersTemplateResponse>()
  const [staff, setStaff] = useState<StaffData[] | null>(null)
  const [user, setUser] = useState<GetUsersResponse | null>(null)
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    firstName: '',
    lastName: '',
    passwordNeverExpiers: false,
    sendPasswordToEmail: true,
    office: '',
    staff: '',
    roles: [] as string[],
  })
  const [submitting, setSubmitting] = useState(false)

  const { id } = useParams()
  const navigate = useNavigate()
  const logout = useLogout()

  // fetch template
  useEffect(() => {
    userApi
      .template22()
      .then(res => setUsers(res.data))
      .catch(console.error)
  }, [])

  // fetch staff list when office changes
  useEffect(() => {
    if (!formData.office) return
    staffApi
      .retrieveAll16()
      .then(res => setStaff(res.data || []))
      .catch(console.error)
  }, [formData.office])

  const staffOptions = (staff || []).filter(
    option => option.officeId?.toString() === formData.office
  )

  // The template lists only active roles. The user's other roles are disabled
  // ones; they are listed too, so that they can be seen and removed
  const availableRoles = users?.availableRoles || []
  const roleOptions = [
    ...availableRoles,
    ...(user?.selectedRoles || [])
      .filter(role => !availableRoles.some(option => option.id === role.id))
      .map(role =>
        users ? { ...role, name: `${role.name} (disabled)` } : role
      ),
  ]

  // fetch user details for editing
  useEffect(() => {
    if (!id) return
    userApi
      .retrieveOne31(Number(id))
      .then(res => {
        const data = res.data
        setUser(data)
        setFormData(prev => ({
          ...prev,
          username: data.username || '',
          email: data.email || '',
          firstName: data.firstname || '',
          lastName: data.lastname || '',
          office: data.officeId?.toString() || '',
          staff: data.staff?.id?.toString() || '',
          roles: (data.selectedRoles || [])
            .filter(role => role.id !== undefined)
            .map(role => role.id!.toString()),
          passwordNeverExpiers: data.passwordNeverExpires || false,
        }))
      })
      .catch(console.error)
  }, [id])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Without the loaded user the form is empty and a rename can't be checked
    if (!id || !user || submitting) return

    // basic validation
    if (
      !formData.username.trim() ||
      !formData.email.trim() ||
      !formData.firstName.trim() ||
      !formData.lastName.trim() ||
      !formData.office ||
      formData.roles.length === 0
    ) {
      alert('Please fill all required fields.')
      return
    }

    const officeId = parseId(formData.office)
    const roleIds = formData.roles
      .map(parseId)
      .filter((roleId): roleId is number => roleId !== undefined)
    // An empty Staff sends null, which unlinks the old staff (e.g. after an
    // office change)
    const staffId = formData.staff ? parseId(formData.staff) : null

    if (
      !officeId ||
      roleIds.length !== formData.roles.length ||
      (formData.staff && !staffId)
    ) {
      alert('Please select valid office, role, and staff values.')
      return
    }

    const username = formData.username.trim()

    const payload: UserUpdate = {
      username,
      email: formData.email.trim(),
      firstname: formData.firstName.trim(),
      lastname: formData.lastName.trim(),
      officeId,
      roles: roleIds,
      staffId,
      passwordNeverExpires: formData.passwordNeverExpiers,
    }

    setSubmitting(true)
    try {
      await userApi.update26(Number(id), payload as PutUsersUserIdRequest)
      // The stored credential still has the old username, so every request
      // after renaming yourself would fail. Sign-in stores the user id;
      // sessions from before that only have the credential.
      const signedIn = getSignedInUser()
      const tokenUsername = usernameFromBasicToken(getAuthToken() ?? '')
      const isSelf = signedIn
        ? signedIn.userId === Number(id)
        : !!tokenUsername &&
          tokenUsername.toLowerCase() === user.username?.toLowerCase()
      if (isSelf && username !== user?.username) {
        alert('Username changed. Sign in again with the new username.')
        await logout()
        return
      }
      alert('User updated successfully!')
      navigate('/appusers')
    } catch (err) {
      console.error('Failed to update user', err)
      alert(getUserErrorMessage(err))
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen px-4 py-6 bg-gray-50 dark:bg-zinc-900">
      <AppBreadCrumbs
        items={[
          { label: 'Home', href: '/home' },
          { label: 'Users', href: '/appusers' },
          { label: `${id}`, href: `/appusers/${id}` },
          { label: 'Edit User', current: true },
        ]}
      />

      <div className="p-8 bg-white dark:bg-zinc-900 rounded-md shadow border max-w-5xl mx-auto">
        <h2 className="text-2xl font-semibold mb-6">Edit User</h2>
        <form className="space-y-6" onSubmit={handleSubmit}>
          <div className="flex flex-wrap gap-6">
            <div className="w-full md:w-[48%] space-y-2">
              <Label htmlFor="edit-user-username">Username *</Label>
              <Input
                id="edit-user-username"
                placeholder="Enter username"
                className="w-full"
                value={formData.username}
                maxLength={100}
                onChange={e =>
                  setFormData(prev => ({
                    ...prev,
                    username: e.target.value,
                  }))
                }
              />
            </div>
            <div className="w-full md:w-[48%] space-y-2">
              <Label>Email *</Label>
              <Input
                placeholder="Enter email"
                className="w-full"
                value={formData.email}
                onChange={e =>
                  setFormData(prev => ({
                    ...prev,
                    email: e.target.value,
                  }))
                }
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6">
            <div className="w-full md:w-[48%] space-y-2">
              <Label>First Name *</Label>
              <Input
                placeholder="Enter First Name"
                className="w-full"
                value={formData.firstName}
                onChange={e =>
                  setFormData(prev => ({
                    ...prev,
                    firstName: e.target.value,
                  }))
                }
              />
            </div>
            <div className="w-full md:w-[48%] space-y-2">
              <Label>Last Name *</Label>
              <Input
                placeholder="Enter Last Name"
                className="w-full"
                value={formData.lastName}
                onChange={e =>
                  setFormData(prev => ({
                    ...prev,
                    lastName: e.target.value,
                  }))
                }
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6">
            <div className="w-full md:w-[48%] flex items-center gap-2">
              <Checkbox
                id="manual-entries-1"
                checked={formData.passwordNeverExpiers}
                onCheckedChange={value =>
                  setFormData(prev => ({
                    ...prev,
                    passwordNeverExpiers: value === true,
                  }))
                }
              />
              <Label htmlFor="manual-entries-1">Password never expires</Label>
            </div>
          </div>

          <div className="flex flex-wrap gap-6">
            <AppSelect
              selectLabel="Office *"
              selectValue={formData.office}
              // Radix Select can report '' for the prefilled office; a user
              // always has an office, so that is ignored
              selectOnChange={value => {
                if (value)
                  setFormData(prev => ({ ...prev, office: value, staff: '' }))
              }}
              selectPlaceholder="Select office"
              selectOptions={(users?.allowedOffices || [])
                .filter(option => option.id !== undefined)
                .map(option => ({
                  id: option.id!,
                  name: option.name!,
                }))}
            />

            <AppSelect
              selectLabel="Staff"
              selectValue={formData.staff}
              // "None" clears the staff (it is listed when there is staff to
              // pick or to remove); '' can only be Radix reporting the
              // prefilled staff, so it is ignored
              selectOnChange={value => {
                if (value === NO_STAFF)
                  setFormData(prev => ({ ...prev, staff: '' }))
                else if (value) setFormData(prev => ({ ...prev, staff: value }))
              }}
              selectPlaceholder="Select staff"
              selectOptions={[
                ...(staffOptions.length > 0 || formData.staff
                  ? [{ id: NO_STAFF, name: 'None' }]
                  : []),
                ...staffOptions.map(option => ({
                  id: option.id!,
                  name: option.displayName!,
                })),
              ]}
            />
          </div>

          <div className="flex flex-wrap gap-6">
            <AppMultiSelect
              selectLabel="Roles *"
              selectValues={formData.roles}
              selectOnChange={values =>
                setFormData(prev => ({ ...prev, roles: values }))
              }
              selectPlaceholder="Select roles"
              selectOptions={roleOptions
                .filter(option => option.id !== undefined)
                .map(option => ({
                  id: option.id!,
                  name: option.name!,
                }))}
            />
          </div>

          <div className="flex justify-end gap-4 pt-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate(`/appusers/${id}`)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting || !user}
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
            >
              {submitting ? 'Submitting...' : 'Submit'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default EditUsers
