/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useNavigate, useParams } from 'react-router-dom'
import { useCallback, useEffect, useState } from 'react'

import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import AppSelect from '@/components/custom/select/AppSelect'

import {
  GeneralLedgerAccountApi,
  type CodeValueData,
  type GLAccountData,
  type PutGLAccountsRequest,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { toast } from 'sonner'
import { useTranslation } from 'react-i18next'
import {
  excludeAccountAndDescendants,
  getGlAccountTypeOptions,
  type ExtendedGLAccountsTemplateResponse,
} from './glAccountTemplateOptions'

//gl accounts base api
const glApi = new GeneralLedgerAccountApi(getConfiguration())

const EditGlAccounts = () => {
  const navigate = useNavigate()
  const { t } = useTranslation('accounting')
  const { id } = useParams()

  //gives a template for editing
  const [template, setTemplate] =
    useState<ExtendedGLAccountsTemplateResponse | null>(null)

  //stores the state for account type and usage
  const [selectedAccountType, setSelectedAccountType] = useState<string>('')
  const [selectedAccountUsage, setSelectedAccountUsage] = useState<string>('')

  //stores the state for parent and tag options
  const [parentOptions, setParentOptions] = useState<GLAccountData[]>([])
  const [tagOptions, setTagOptions] = useState<CodeValueData[]>([])
  const [account, setAccount] = useState<GLAccountData | null>(null)
  const [initialType, setInitialType] = useState<string>('')
  const [hadInitialParent, setHadInitialParent] = useState<boolean>(false)
  const [hadInitialTag, setHadInitialTag] = useState<boolean>(false)

  //stores the state for manual entries

  //stores the data of the form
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

  //gets the data with respect to each ID
  useEffect(() => {
    const fetchGlAccounts = async () => {
      try {
        const response = await glApi.retreiveAccount(Number(id))
        setAccount(response.data)
      } catch (err) {
        console.error('Failed to fetch GL account details', err)
      }
    }
    fetchGlAccounts()
  }, [id])

  //gets the data for the template (ie. dropdowns)
  useEffect(() => {
    const fetchTemplate = async () => {
      try {
        const response = await glApi.retrieveNewAccountDetails()
        setTemplate(response.data)
      } catch (err) {
        console.error('Failed to get gl Template', err)
      }
    }
    fetchTemplate()
  }, [])

  const handleAccountTypeChange = useCallback(
    (value: string) => {
      const { parentOptions: nextParents, tagOptions: nextTags } =
        getGlAccountTypeOptions(template, value)
      const currentAccountId = Number(id)
      setParentOptions(
        excludeAccountAndDescendants(nextParents, currentAccountId)
      )
      setTagOptions(nextTags)
    },
    [id, template]
  )

  // Apply account values only after template options are loaded
  useEffect(() => {
    if (!template || !account) {
      return
    }
    const initialTypeValue = account.type?.id?.toString() ?? ''
    const initialUsageValue = account.usage?.id?.toString() ?? ''
    const initialParentValue = account.parentId?.toString() || ''
    const initialTagValue = account.tagId?.id?.toString() || ''
    const { parentOptions: nextParents, tagOptions: nextTags } =
      getGlAccountTypeOptions(template, initialTypeValue)
    const currentAccountId = Number(id)

    setInitialType(initialTypeValue)
    setHadInitialParent(Boolean(initialParentValue))
    setHadInitialTag(Boolean(initialTagValue))
    setSelectedAccountType(initialTypeValue)
    setSelectedAccountUsage(initialUsageValue)
    setParentOptions(
      excludeAccountAndDescendants(nextParents, currentAccountId)
    )
    setTagOptions(nextTags)
    setFormData({
      type: initialTypeValue,
      usage: initialUsageValue,
      name: account.name ?? '',
      glCode: account.glCode ? account.glCode.toString() : '',
      parentId: initialParentValue,
      tagId: initialTagValue,
      manualEntriesAllowed: account.manualEntriesAllowed ?? false,
      description: account.description || '',
    })
  }, [template, account, id])

  const hasTagOptions = tagOptions.some(
    option => option.id !== undefined && option.name !== undefined
  )
  const requiresNewParent =
    hadInitialParent && Boolean(initialType) && formData.type !== initialType
  const requiresNewTag =
    hadInitialTag &&
    Boolean(initialType) &&
    formData.type !== initialType &&
    hasTagOptions

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.name || !formData.glCode) {
      toast.error(t('messages.requiredFields'))
      return
    }

    if (requiresNewParent && !formData.parentId) {
      toast.error(
        'Please select a new parent account for the selected account type.'
      )
      return
    }

    if (requiresNewTag && !formData.tagId) {
      toast.error('Please select a new tag for the selected account type.')
      return
    }

    try {
      const payload: PutGLAccountsRequest = {
        name: formData.name,
        glCode: formData.glCode,
        type: parseInt(formData.type),
        usage: parseInt(formData.usage),
        manualEntriesAllowed: formData.manualEntriesAllowed,
        description: formData.description,
        parentId: formData.parentId ? Number(formData.parentId) : undefined,
        tagId: formData.tagId
          ? Number(formData.tagId)
          : hadInitialTag && formData.type !== initialType
            ? (null as unknown as number)
            : undefined,
      }
      await glApi.updateGLAccount1(Number(id), payload)
      navigate('/accounting/chart-of-accounts', {
        state: { successMessage: t('messages.glAccountUpdated') },
      })
    } catch (err) {
      console.error('Error in updating GL account', err)
      toast.error(t('messages.glAccountUpdateFailed'))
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
          {
            label: `${formData.name}`,
            href: `/accounting/chart-of-accounts/gl-accounts/view/${id}`,
          },
          { label: 'Edit GL Account', current: true },
        ]}
      />

      {/* Form */}
      <div className="p-8 bg-white dark:bg-zinc-900 rounded-md shadow border max-w-5xl mx-auto">
        <h2 className="text-2xl font-semibold mb-6">Edit GL Account</h2>
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Row 1 */}
          <div className="flex flex-wrap gap-6">
            <AppSelect
              selectLabel="Account Type *"
              selectValue={selectedAccountType}
              selectOnChange={value => {
                if (!value) return
                setSelectedAccountType(value)
                handleAccountTypeChange(value)
                setFormData(prev => ({
                  ...prev,
                  type: value,
                  parentId: value === prev.type ? prev.parentId : '',
                  tagId: value === prev.type ? prev.tagId : '',
                }))
              }}
              selectPlaceholder="Select type"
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
              selectValue={selectedAccountUsage}
              selectOnChange={value => {
                setSelectedAccountUsage(value)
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
              selectLabel={requiresNewParent ? 'Parent *' : 'Parent'}
              selectValue={formData.parentId}
              selectOnChange={value => {
                if (!value) return
                setFormData(prev => ({ ...prev, parentId: value }))
              }}
              selectPlaceholder={
                requiresNewParent
                  ? 'Select a new parent'
                  : 'Select parent (optional)'
              }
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
              selectLabel={requiresNewTag ? 'Tag *' : 'Tag'}
              selectValue={formData.tagId}
              selectOnChange={value => {
                if (!value) return
                setFormData(prev => ({ ...prev, tagId: value }))
              }}
              selectPlaceholder={
                requiresNewTag ? 'Select a new tag' : 'Select tag (optional)'
              }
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

export default EditGlAccounts
