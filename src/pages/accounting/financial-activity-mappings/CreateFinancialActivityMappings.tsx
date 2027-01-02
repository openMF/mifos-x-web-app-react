/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import AppSelect from '@/components/custom/select/AppSelect'
import { Button } from '@/components/ui/button'
import {
  MappingFinancialActivitiesToAccountsApi,
  type FinancialActivityAccountData,
  type FinancialActivityData,
  type GLAccountData,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useTranslation } from 'react-i18next'

// API client
const financialApi = new MappingFinancialActivitiesToAccountsApi(
  getConfiguration()
)

const glAccountOptionKeys: Record<
  NonNullable<FinancialActivityData['mappedGLAccountType']>,
  string
> = {
  ASSET: 'assetAccountOptions',
  LIABILITY: 'liabilityAccountOptions',
  EQUITY: 'equityAccountOptions',
  INCOME: 'incomeAccountOptions',
  EXPENSE: 'expenseAccountOptions',
}

const CreateFinancialActivityMappings = () => {
  const navigate = useNavigate()
  const { t } = useTranslation('accounting')
  // The activity to configure, when the list page opened this form for one
  const [searchParams] = useSearchParams()
  const requestedActivityId = searchParams.get('financialActivityId')

  // Template from server
  const [template, setTemplate] = useState<FinancialActivityAccountData>({})

  // Controlled form state
  const [formData, setFormData] = useState({
    financialActivityId: '',
    glAccountId: '',
  })

  // Helper: format identifiers to title-like labels
  const toTitle = (s?: string) =>
    (s || '')
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, c => c.toUpperCase())

  // Load template on mount
  useEffect(() => {
    ;(async () => {
      try {
        const res = await financialApi.retrieveTemplate()
        const data = res?.data ?? {}
        setTemplate(data)
        // Only an activity on offer, so a stale link can't submit another one
        if (
          data.financialActivityOptions?.some(
            fa => String(fa.id) === requestedActivityId
          )
        ) {
          setFormData(p =>
            p.financialActivityId
              ? p
              : { ...p, financialActivityId: requestedActivityId ?? '' }
          )
        }
      } catch (err) {
        console.error("Couldn't fetch template", err)
      }
    })()
  }, [requestedActivityId])

  // A GL account of the previous activity may not suit the new one
  const handleFAChange = (val: string) => {
    // Radix sends '' while the options are loading; keep the requested one
    if (!val) return
    setFormData(p => ({ ...p, financialActivityId: val, glAccountId: '' }))
  }

  // GL accounts of the type the chosen FA needs
  const accountType = template.financialActivityOptions?.find(
    fa => String(fa.id) === formData.financialActivityId
  )?.mappedGLAccountType
  const glList =
    (accountType &&
      template.glAccountOptions?.[glAccountOptionKeys[accountType]]) ||
    []

  // GL select handler
  const handleGLChange = (val: string) => {
    setFormData(p => ({ ...p, glAccountId: val }))
  }

  // Build select options for FA and GL
  const faOptions = (template?.financialActivityOptions || []).map(
    (o: FinancialActivityData) => ({
      id: String(o.id),
      name: `(${o.id}) ${toTitle(o.name)}`,
    })
  )

  const glSelectOptions = glList.map((o: GLAccountData) => ({
    id: String(o.id),
    name: o.glCode ? `(${o.glCode}) ${o.name}` : (o.name ?? ''),
  }))

  // Submit mapping: validate then create
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.financialActivityId || !formData.glAccountId) {
      toast.error(t('messages.selectBothFields'))
      return
    }
    try {
      await financialApi.createGLAccount({
        financialActivityId: Number(formData.financialActivityId),
        glAccountId: Number(formData.glAccountId),
      })
      navigate('/accounting/financial-activity-mappings', {
        state: { successMessage: t('messages.mappingCreated') },
      })
    } catch (err) {
      console.error('Failed to create mapping', err)
      toast.error(t('messages.mappingCreateFailed'))
    }
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      {/* Breadcrumbs */}
      <AppBreadCrumbs
        items={[
          { label: 'Home', href: '/home' },
          { label: 'Accounting', href: '/accounting' },
          {
            label: 'Financial Activity Mappings',
            href: '/accounting/financial-activity-mappings',
          },
          { label: 'Create', current: true },
        ]}
      />

      {/* Form card */}
      <div className="bg-white dark:bg-zinc-900 rounded-md border p-8 shadow max-w-xl mx-auto">
        <h2 className="text-2xl font-semibold mb-6">
          Create Financial Activity Mapping
        </h2>

        {/* Create mapping form */}
        <form className="space-y-6" onSubmit={handleSubmit}>
          {/* Financial Activity select */}
          <AppSelect
            selectLabel="Financial Activity*"
            selectPlaceholder="Select Financial Activity"
            selectValue={formData.financialActivityId}
            selectOnChange={handleFAChange}
            selectOptions={faOptions}
            selectClassname="w-full space-y-2"
          />

          {/* GL Account select */}
          <AppSelect
            selectLabel="GL Account*"
            selectPlaceholder="Select GL Account"
            selectValue={formData.glAccountId}
            selectOnChange={handleGLChange}
            selectOptions={glSelectOptions}
            selectClassname="w-full space-y-2"
          />

          {/* Actions */}
          <div className="flex justify-center gap-4 pt-6">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                navigate('/accounting/financial-activity-mappings')
              }
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
            >
              Submit
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default CreateFinancialActivityMappings
