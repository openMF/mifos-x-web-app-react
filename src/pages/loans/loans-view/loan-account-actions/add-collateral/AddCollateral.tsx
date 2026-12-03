/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Loader2 } from 'lucide-react'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { useAccountBreadcrumbs } from '@/components/custom/breadcrumbs/accountBreadcrumbs'
import AppSelect from '@/components/custom/select/AppSelect'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import {
  LoanCollateralApi,
  type LoansLoanIdCollateralsRequest,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import fineract from '@/lib/axios'

const loanCollateralApi = () =>
  new LoanCollateralApi(getConfiguration(), undefined, fineract)

const AddCollateral = () => {
  const { loanId } = useParams()
  const breadcrumbs = useAccountBreadcrumbs({ actionLabel: 'Add Collateral' })
  const navigate = useNavigate()
  const { t } = useTranslation('loans')
  const { t: tc } = useTranslation('common')

  // form state
  const [collateralOptions, setCollateralOptions] = useState<
    { id: number | string; name: string }[]
  >([])
  const [templateLoading, setTemplateLoading] = useState(Boolean(loanId))
  const [templateLoaded, setTemplateLoaded] = useState(false)
  const [templateError, setTemplateError] = useState<string | null>(null)
  const [collateralTypeId, setCollateralTypeId] = useState('')
  const [value, setValue] = useState('')
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  // fetch collateral template options
  useEffect(() => {
    if (!loanId) {
      setCollateralOptions([])
      setCollateralTypeId('')
      setTemplateLoaded(false)
      setTemplateLoading(false)
      setTemplateError(null)
      return
    }

    let active = true
    setTemplateLoading(true)
    setTemplateLoaded(false)
    setTemplateError(null)
    setCollateralOptions([])
    setCollateralTypeId('')

    const fetchTemplate = async () => {
      try {
        const res = await loanCollateralApi().newCollateralTemplate(
          Number(loanId)
        )
        if (!active) return

        const types = res?.data?.allowedCollateralTypes ?? []
        const apiOptions = types
          .filter(item => item.id != null && item.name)
          .map(item => ({ id: String(item.id), name: item.name as string }))

        setCollateralOptions(apiOptions)
        setCollateralTypeId(prev =>
          apiOptions.some(opt => String(opt.id) === prev) ? prev : ''
        )
        setTemplateLoaded(true)
      } catch (err) {
        if (!active) return
        console.error('Failed to load collateral template', err)
        setCollateralOptions([])
        setCollateralTypeId('')
        setTemplateLoaded(false)
        setTemplateError(
          t('collateral.loadTypesFailed', 'Failed to load collateral types.')
        )
      } finally {
        if (active) {
          setTemplateLoading(false)
        }
      }
    }

    fetchTemplate()
    return () => {
      active = false
    }
  }, [loanId, t])

  // validation
  const hasValidCollateralType = collateralOptions.some(
    opt => String(opt.id) === collateralTypeId
  )
  const parsedValue = Number(value)
  const canSubmit = Boolean(
    loanId &&
    templateLoaded &&
    !templateLoading &&
    !templateError &&
    hasValidCollateralType &&
    value.trim() !== '' &&
    Number.isFinite(parsedValue) &&
    parsedValue >= 0
  )

  // handle submit
  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!loanId || !canSubmit || submitting) return

    setSubmitting(true)
    setSubmitError(null)

    try {
      await loanCollateralApi().createCollateral(Number(loanId), {
        collateralTypeId: Number(collateralTypeId),
        value: parsedValue,
        description: description.trim() || undefined,
      } as LoansLoanIdCollateralsRequest)
      navigate(-1)
    } catch (err: unknown) {
      console.error('createCollateral failed', err)
      const axiosErr = err as {
        response?: {
          data?: {
            defaultUserMessage?: string
            errors?: Array<{ defaultUserMessage?: string }>
          }
        }
      }
      const message =
        axiosErr?.response?.data?.defaultUserMessage ||
        axiosErr?.response?.data?.errors?.[0]?.defaultUserMessage ||
        t('collateral.addFailed', 'Failed to add collateral. Please try again.')
      setSubmitError(message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen px-6 py-10 bg-gray-50 dark:bg-zinc-900">
      {/* breadcrumbs */}
      <AppBreadCrumbs items={breadcrumbs} />

      {/* form card */}
      <div className="bg-white dark:bg-zinc-800 shadow-md rounded-lg p-8 max-w-2xl mx-auto">
        <h2 className="text-2xl font-semibold mb-6">
          {t('collateral.addCollateral', 'Add Collateral')}
        </h2>

        {templateError && (
          <div className="mb-6 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300">
            {templateError}
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-6">
          {/* collateral type */}
          <div className="w-full space-y-2">
            <AppSelect
              selectLabel={t('collateral.collateralType', 'Collateral Type*')}
              selectPlaceholder={t(
                'collateral.selectCollateralType',
                'Select collateral type'
              )}
              selectValue={collateralTypeId}
              selectOnChange={val => {
                setCollateralTypeId(val)
                if (submitError) setSubmitError(null)
              }}
              selectOptions={collateralOptions}
              selectEmptyMessage={
                templateLoading
                  ? t('collateral.loadingTypes', 'Loading collateral types...')
                  : t(
                      'collateral.noTypesAvailable',
                      'No collateral types available'
                    )
              }
              disabled={templateLoading || submitting}
              selectClassname="w-full space-y-2"
            />
            {templateLoaded &&
              !templateLoading &&
              !templateError &&
              collateralOptions.length === 0 && (
                <p className="text-sm text-zinc-500">
                  {t(
                    'collateral.noTypesAvailable',
                    'No collateral types available'
                  )}
                </p>
              )}
          </div>

          {/* value */}
          <div className="w-full space-y-2">
            <Label>{t('collateral.valueLabel', 'Value*')}</Label>
            <Input
              type="number"
              value={value}
              onChange={e => {
                setValue(e.target.value)
                if (submitError) setSubmitError(null)
              }}
              min="0"
              step="0.01"
              placeholder={t('collateral.enterValue', 'Enter value')}
            />
          </div>

          {/* description */}
          <div className="w-full space-y-2">
            <Label>{t('collateral.description', 'Description')}</Label>
            <Input
              value={description}
              onChange={e => {
                setDescription(e.target.value)
                if (submitError) setSubmitError(null)
              }}
              placeholder={t(
                'collateral.enterDescription',
                'Enter description'
              )}
            />
          </div>

          {submitError && (
            <div className="text-sm text-red-600 dark:text-red-400">
              {submitError}
            </div>
          )}

          {/* actions */}
          <div className="flex gap-4 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => navigate(-1)}
            >
              {tc('actions.cancel', 'Cancel')}
            </Button>
            <Button
              type="submit"
              disabled={!canSubmit || submitting}
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
            >
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {tc('actions.submit', 'Submit')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default AddCollateral
