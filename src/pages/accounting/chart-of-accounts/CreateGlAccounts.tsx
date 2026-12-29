/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useCallback, useEffect, useState } from 'react'

import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import AppSelect from '@/components/custom/select/AppSelect'

import {
  GeneralLedgerAccountApi,
  type GLAccountData,
  type CodeValueData,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { toast } from 'sonner'
import { useTranslation } from 'react-i18next'
import {
  getGlAccountTypeOptions,
  type ExtendedGLAccountsTemplateResponse,
} from './glAccountTemplateOptions'

//gl accounts base api
const glApi = new GeneralLedgerAccountApi(getConfiguration())

const CreateGlAccounts = () => {
  const navigate = useNavigate()
  const { t } = useTranslation('accounting')
  const [searchParams] = useSearchParams()

  //state to store the gl account template
  const [template, setTemplate] =
    useState<ExtendedGLAccountsTemplateResponse | null>(null)

  //state to maintain the form data
  const [formData, setFormData] = useState({
    type: '',
    name: '',
    usage: '',
    glCode: '',
    parentId: '',
    tagId: '',
    manualEntriesAllowed: false,
    description: '',
  })

  //state needed for subledger accounts
  const [parentOptions, setParentOptions] = useState<GLAccountData[]>([])
  const [tagOptions, setTagOptions] = useState<CodeValueData[]>([])

  //fetch template data
  useEffect(() => {
    const fetchGlAccounts = async () => {
      try {
        const response = await glApi.retrieveNewAccountDetails()
        setTemplate(response.data)
      } catch (err) {
        console.error('Failed to fetch a GL account', err)
      }
    }

    fetchGlAccounts()
  }, [])

  //tests for the subledger accounts
  const handleAccountTypeChange = useCallback(
    (value: string) => {
      const { parentOptions: nextParents, tagOptions: nextTags } =
        getGlAccountTypeOptions(template, value)
      setParentOptions(nextParents)
      setTagOptions(nextTags)
    },
    [template]
  )

  // Handle sub-ledger parameters (parent + accountType) once template options are ready
  useEffect(() => {
    if (!template) {
      return
    }
    const parent = searchParams.get('parent') || ''
    const accountType = searchParams.get('accountType') || ''
    const { parentOptions: nextParents, tagOptions: nextTags } =
      getGlAccountTypeOptions(template, accountType)

    setParentOptions(nextParents)
    setTagOptions(nextTags)
    setFormData(prev => ({
      ...prev,
      parentId: parent,
      type: accountType,
    }))
  }, [template, searchParams])

  //Function to post a gl account form
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (
      !formData.name ||
      !formData.type ||
      !formData.usage ||
      !formData.glCode
    ) {
      toast.error(t('messages.requiredFields'))
      return
    }

    try {
      await glApi.createGLAccount1({
        name: formData.name,
        glCode: formData.glCode,
        type: Number(formData.type),
        usage: Number(formData.usage),
        manualEntriesAllowed: formData.manualEntriesAllowed,
        description: formData.description,
        parentId: formData.parentId ? parseInt(formData.parentId) : undefined,
        tagId: formData.tagId ? parseInt(formData.tagId) : undefined,
      })
      navigate('/accounting/chart-of-accounts', {
        state: { successMessage: t('messages.glAccountCreated') },
      })
    } catch (err) {
      toast.error(t('messages.glAccountCreateFailed'))
      console.error('Failed to create GL account', err)
    }
  }

  return (
    <div className="min-h-screen px-4 py-6 bg-gray-50 dark:bg-zinc-900">
      {/* Breadcrumbs */}

      <AppBreadCrumbs
        items={[
          { label: 'Home', href: '/home' },
          { label: 'Accounting', href: '/accounting' },
          { label: 'Chart of Accounts', href: '/accounting/chart-of-accounts' },
          { label: 'Create GL Account', current: true },
        ]}
      />

      {/* Form */}
      <div className="p-8 bg-white dark:bg-zinc-900 rounded-md shadow border max-w-5xl mx-auto">
        <h2 className="text-2xl font-semibold mb-6">Create GL Account</h2>
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Row 1 */}
          <div className="flex flex-wrap gap-6">
            <AppSelect
              selectLabel="Account Type *"
              selectValue={formData.type}
              selectOnChange={value => {
                if (!value) return
                handleAccountTypeChange(value)
                setFormData(prev => ({
                  ...prev,
                  type: value,
                  parentId: value === prev.type ? prev.parentId : '',
                  tagId: value === prev.type ? prev.tagId : '',
                }))
              }}
              selectPlaceholder="Select Type"
              selectOptions={(template?.accountTypeOptions || [])
                .filter(option => option.id !== undefined)
                .map(option => ({
                  id: option.id!,
                  name: option.value!,
                }))}
            />
            <div className="w-full md:w-[48%] space-y-2">
              <Label>Account Name *</Label>
              <Input
                value={formData.name}
                onChange={e =>
                  setFormData(prev => ({ ...prev, name: e.target.value }))
                }
                placeholder="Enter account name"
                className="w-full"
              />
            </div>
          </div>

          {/* Row 2 */}
          <div className="flex flex-wrap gap-6">
            <AppSelect
              selectLabel="Account Usage *"
              selectValue={formData.usage}
              selectOnChange={value => {
                setFormData(prev => ({ ...prev, usage: value }))
              }}
              selectPlaceholder="Select usage"
              selectOptions={(template?.usageOptions || [])
                .filter(option => option.id !== undefined)
                .map(option => ({
                  id: option.id!,
                  name: option.value!,
                }))}
            />
            <div className="w-full md:w-[48%] space-y-2">
              <Label>GL Code *</Label>
              <Input
                value={formData.glCode}
                onChange={e =>
                  setFormData(prev => ({ ...prev, glCode: e.target.value }))
                }
                placeholder="Enter GL Code"
                className="w-full"
              />
            </div>
          </div>

          {/* Row 3 */}
          <div className="flex flex-wrap gap-6">
            <AppSelect
              selectLabel="Parent"
              selectValue={formData.parentId}
              selectOnChange={value => {
                if (!value) return
                setFormData(prev => ({ ...prev, parentId: value }))
              }}
              selectPlaceholder="Select parent (optional)"
              selectOptions={(parentOptions || [])
                .filter(
                  (
                    option
                  ): option is GLAccountData & { id: number; name: string } =>
                    option.id !== undefined && option.name !== undefined
                )
                .map(option => ({
                  id: option.id,
                  name: option.name,
                }))}
            />

            <AppSelect
              selectLabel="Tag"
              selectValue={formData.tagId}
              selectOnChange={value => {
                if (!value) return
                setFormData(prev => ({ ...prev, tagId: value }))
              }}
              selectPlaceholder="Select tag (optional)"
              selectOptions={(tagOptions || [])
                .filter(
                  (
                    option
                  ): option is CodeValueData & { id: number; name: string } =>
                    option.id !== undefined && option.name !== undefined
                )
                .map(option => ({
                  id: option.id,
                  name: option.name,
                }))}
            />
          </div>

          {/* Row 4 */}
          <div className="flex items-center gap-2">
            <Checkbox
              id="manual-entries"
              checked={formData.manualEntriesAllowed}
              onCheckedChange={val => {
                const allowed = Boolean(val)
                setFormData(prev => ({
                  ...prev,
                  manualEntriesAllowed: allowed,
                }))
              }}
            />
            <Label htmlFor="manual-entries">Manual Entries Allowed</Label>
          </div>

          {/* Row 5 */}
          <div className="space-y-2">
            <Label>Description</Label>
            <Input
              value={formData.description}
              onChange={e =>
                setFormData(prev => ({ ...prev, description: e.target.value }))
              }
              placeholder="Optional description"
              className="w-full"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex justify-end gap-4 pt-6">
            <Button
              type="button"
              variant="outline"
              className="cursor-pointer"
              onClick={() => navigate('/accounting/chart-of-accounts')}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white cursor-pointer"
            >
              Submit
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default CreateGlAccounts
