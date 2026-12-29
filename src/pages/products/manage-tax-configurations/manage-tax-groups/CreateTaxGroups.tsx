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
  TaxGroupApi,
  type PostTaxesGroupTaxComponents,
  type TaxGroupData,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { datatableErrorMessage } from '@/lib/datatables-api'

const taxGroupApi = new TaxGroupApi(getConfiguration())

// The OpenAPI TaxGroupData type does not list the taxComponents options.
type TaxGroupTemplate = TaxGroupData & {
  taxComponents?: Array<{ id?: number; name?: string }>
}

const CreateTaxGroups = () => {
  const navigate = useNavigate()

  const [taxComponentOptions, setTaxComponentOptions] = useState<
    { id: number | string; name: string }[]
  >([])
  const [name, setName] = useState('')
  const [rows, setRows] = useState<
    { taxComponentId: string; startDate: string }[]
  >([])
  const [error, setError] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [retryCount, setRetryCount] = useState(0)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const fetchTemplate = async () => {
      setLoadError(null)
      try {
        const res = await taxGroupApi.retrieveTemplate22()
        setTaxComponentOptions(
          ((res.data as TaxGroupTemplate).taxComponents ?? []).map(option => ({
            id: option.id ?? '',
            name: option.name ?? '',
          }))
        )
      } catch (err) {
        console.error('Failed to fetch tax group template', err)
        setLoadError(
          datatableErrorMessage(err) ?? 'Failed to load tax components'
        )
      }
    }
    fetchTemplate()
  }, [retryCount])

  const updateRow = (
    index: number,
    field: 'taxComponentId' | 'startDate',
    value: string
  ) =>
    setRows(prev =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    )

  const isValid =
    !!name && rows.length > 0 && rows.every(row => !!row.taxComponentId)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await taxGroupApi.createTaxGroup({
        name,
        // The generated type says Set, but a Set would serialize to {}; the API takes an array.
        taxComponents: rows.map(row => ({
          taxComponentId: +row.taxComponentId,
          startDate: row.startDate,
        })) as unknown as Set<PostTaxesGroupTaxComponents>,
        locale: 'en',
        // The date inputs already give yyyy-MM-dd, so the dates are sent as is
        dateFormat: 'yyyy-MM-dd',
      })
      navigate(`/products/tax-configurations/tax-groups/${res.data.resourceId}`)
    } catch (err) {
      console.error('Failed to create tax group', err)
      setError(datatableErrorMessage(err) ?? 'Failed to create tax group')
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
            label: 'Tax Groups',
            href: '/products/tax-configurations/tax-groups',
          },
          { label: 'Create', current: true },
        ]}
      />

      <div className="bg-white dark:bg-zinc-900 rounded-md border p-8 shadow max-w-2xl mx-auto mt-6">
        <h2 className="text-2xl font-semibold mb-6">Create Tax Group</h2>

        <form className="space-y-6" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <Label htmlFor="name">Name*</Label>
            <Input
              id="name"
              placeholder="Name"
              value={name}
              onChange={e => setName(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="font-medium text-sm">Tax Components</span>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setRows(prev => [
                  ...prev,
                  { taxComponentId: '', startDate: '' },
                ])
              }
            >
              Add
            </Button>
          </div>

          {loadError && (
            <div role="alert" className="flex items-center gap-4">
              <p className="text-sm text-red-600">{loadError}</p>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRetryCount(count => count + 1)}
              >
                Retry
              </Button>
            </div>
          )}

          {rows.map((row, index) => (
            <div key={index} className="flex items-end gap-4">
              <AppSelect
                selectLabel="Tax Component*"
                selectPlaceholder="Select Tax Component"
                selectValue={row.taxComponentId}
                selectOnChange={val => updateRow(index, 'taxComponentId', val)}
                selectOptions={taxComponentOptions}
                selectClassname="flex-1 space-y-2"
              />
              <div className="flex-1 space-y-2">
                <Label htmlFor={`startDate-${index}`}>Start Date</Label>
                <Input
                  id={`startDate-${index}`}
                  type="date"
                  value={row.startDate}
                  onChange={e => updateRow(index, 'startDate', e.target.value)}
                />
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setRows(prev => prev.filter((_, i) => i !== index))
                }
              >
                Remove
              </Button>
            </div>
          ))}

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
                navigate('/products/tax-configurations/tax-groups')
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

export default CreateTaxGroups
