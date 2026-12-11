/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import AppSelect from '@/components/custom/select/AppSelect'
import {
  TaxComponentsApi,
  type PostTaxesComponentsRequest,
  type TaxComponentData,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { datatableErrorMessage } from '@/lib/datatables-api'

const taxComponentsApi = new TaxComponentsApi(getConfiguration())

// The OpenAPI request type misses the debit fields and misspells creditAccountId.
type CreateTaxComponentRequest = PostTaxesComponentsRequest & {
  debitAccountType?: number
  debitAccountId?: number
  creditAccountId?: number
}

// glAccountOptions in the template is keyed by GL account type.
const accountOptionsKey: Record<string, string> = {
  '1': 'assetAccountOptions',
  '2': 'liabilityAccountOptions',
  '3': 'equityAccountOptions',
  '4': 'incomeAccountOptions',
  '5': 'expenseAccountOptions',
}

const CreateTaxComponents = () => {
  const navigate = useNavigate()

  const [template, setTemplate] = useState<TaxComponentData | null>(null)
  const [formData, setFormData] = useState({
    name: '',
    percentage: '',
    debitAccountType: '',
    debitAccountId: '',
    creditAccountType: '',
    creditAccountId: '',
    startDate: '',
  })
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const fetchTemplate = async () => {
      try {
        const res = await taxComponentsApi.retrieveTemplate21()
        setTemplate(res.data)
      } catch (err) {
        console.error('Failed to fetch tax component template', err)
      }
    }
    fetchTemplate()
  }, [])

  const accountTypeOptions = (template?.glAccountTypeOptions ?? []).map(
    option => ({ id: option.id ?? '', name: option.value ?? '' })
  )

  const accountOptions = (accountType: string) =>
    (template?.glAccountOptions?.[accountOptionsKey[accountType]] ?? []).map(
      account => ({
        id: account.id ?? '',
        name: `(${account.glCode}) ${account.name}`,
      })
    )

  const percentage = Number(formData.percentage)
  const isValid =
    !!formData.name &&
    formData.percentage !== '' &&
    percentage > 0 &&
    percentage <= 100 &&
    !!formData.startDate &&
    (!formData.debitAccountType || !!formData.debitAccountId) &&
    (!formData.creditAccountType || !!formData.creditAccountId)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError(null)
    const payload: CreateTaxComponentRequest = {
      name: formData.name,
      percentage,
      // The date input already gives yyyy-MM-dd, so it is sent as is
      startDate: formData.startDate,
      locale: 'en',
      dateFormat: 'yyyy-MM-dd',
    }
    if (formData.debitAccountType) {
      payload.debitAccountType = +formData.debitAccountType
      payload.debitAccountId = +formData.debitAccountId
    }
    if (formData.creditAccountType) {
      payload.creditAccountType = +formData.creditAccountType
      payload.creditAccountId = +formData.creditAccountId
    }
    try {
      const res = await taxComponentsApi.createTaxComponent(payload)
      navigate(
        `/products/tax-configurations/tax-components/${res.data.resourceId}`
      )
    } catch (err) {
      console.error('Failed to create tax component', err)
      setError(datatableErrorMessage(err) ?? 'Failed to create tax component')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        items={[
          { label: 'Home', href: '/home' },
          { label: 'Products', href: '/products' },
          {
            label: 'Manage Tax Configurations',
            href: '/products/tax-configurations',
          },
          {
            label: 'Tax Components',
            href: '/products/tax-configurations/tax-components',
          },
          { label: 'Create', current: true },
        ]}
      />

      <div className="bg-white dark:bg-zinc-900 rounded-md border p-8 shadow max-w-2xl mx-auto mt-6">
        <h2 className="text-2xl font-semibold mb-6">Create Tax Component</h2>

        <form className="space-y-6" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <Label htmlFor="name">Name*</Label>
            <Input
              id="name"
              placeholder="Name"
              value={formData.name}
              onChange={e =>
                setFormData(prev => ({ ...prev, name: e.target.value }))
              }
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="percentage">Percentage*</Label>
            <Input
              id="percentage"
              type="number"
              min={0}
              max={100}
              step={0.01}
              placeholder="Percentage"
              value={formData.percentage}
              onChange={e =>
                setFormData(prev => ({ ...prev, percentage: e.target.value }))
              }
            />
          </div>

          <AppSelect
            selectLabel="Debit Account Type"
            selectPlaceholder="Select Debit Account Type"
            selectValue={formData.debitAccountType}
            selectOnChange={val =>
              setFormData(prev => ({
                ...prev,
                debitAccountType: val,
                debitAccountId: '',
              }))
            }
            selectOptions={accountTypeOptions}
            selectClassname="space-y-2"
          />

          {formData.debitAccountType && (
            <Button
              type="button"
              variant="link"
              className="h-auto p-0 -mt-4"
              onClick={() =>
                setFormData(prev => ({
                  ...prev,
                  debitAccountType: '',
                  debitAccountId: '',
                }))
              }
            >
              Clear debit account
            </Button>
          )}

          {formData.debitAccountType && (
            <AppSelect
              selectLabel="Debit Account*"
              selectPlaceholder="Select Debit Account"
              selectValue={formData.debitAccountId}
              selectOnChange={val =>
                setFormData(prev => ({ ...prev, debitAccountId: val }))
              }
              selectOptions={accountOptions(formData.debitAccountType)}
              selectClassname="space-y-2"
            />
          )}

          <AppSelect
            selectLabel="Credit Account Type"
            selectPlaceholder="Select Credit Account Type"
            selectValue={formData.creditAccountType}
            selectOnChange={val =>
              setFormData(prev => ({
                ...prev,
                creditAccountType: val,
                creditAccountId: '',
              }))
            }
            selectOptions={accountTypeOptions}
            selectClassname="space-y-2"
          />

          {formData.creditAccountType && (
            <Button
              type="button"
              variant="link"
              className="h-auto p-0 -mt-4"
              onClick={() =>
                setFormData(prev => ({
                  ...prev,
                  creditAccountType: '',
                  creditAccountId: '',
                }))
              }
            >
              Clear credit account
            </Button>
          )}

          {formData.creditAccountType && (
            <AppSelect
              selectLabel="Credit Account*"
              selectPlaceholder="Select Credit Account"
              selectValue={formData.creditAccountId}
              selectOnChange={val =>
                setFormData(prev => ({ ...prev, creditAccountId: val }))
              }
              selectOptions={accountOptions(formData.creditAccountType)}
              selectClassname="space-y-2"
            />
          )}

          <div className="space-y-2">
            <Label htmlFor="startDate">Start Date*</Label>
            <Input
              id="startDate"
              type="date"
              value={formData.startDate}
              onChange={e =>
                setFormData(prev => ({ ...prev, startDate: e.target.value }))
              }
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-4 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                navigate('/products/tax-configurations/tax-components')
              }
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
              disabled={!isValid || submitting}
            >
              {submitting ? 'Saving...' : 'Submit'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default CreateTaxComponents
