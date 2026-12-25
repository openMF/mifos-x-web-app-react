/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import AppSelect from '@/components/custom/select/AppSelect'
import { TaxGroupApi, type PutTaxesGroupTaxComponents } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { datatableErrorMessage } from '@/lib/datatables-api'

const taxGroupApi = new TaxGroupApi(getConfiguration())

// The OpenAPI types miss endDate and the template options, and the API
// returns arrays (dates as [year, month, day]) where the types say Set/string.
type TaxGroupWithTemplate = {
  id?: number
  name?: string
  taxAssociations?: Array<{
    id?: number
    startDate?: unknown
    endDate?: unknown
    taxComponent?: { id?: number; name?: string }
  }>
  taxComponents?: Array<{ id?: number; name?: string }>
}

type ExistingRow = {
  id?: number
  taxComponentId?: number
  name?: string
  startDate?: unknown
  currentEndDate?: unknown
  endDate: string
}

const formatDateArray = (date: unknown) => {
  if (!date) return '—'
  if (Array.isArray(date)) {
    return new Date(date[0], date[1] - 1, date[2]).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    })
  }
  return String(date)
}

const EditTaxGroupForm = () => {
  const navigate = useNavigate()
  const { id } = useParams()

  const [taxGroup, setTaxGroup] = useState<TaxGroupWithTemplate | null>(null)
  const [name, setName] = useState('')
  const [existingRows, setExistingRows] = useState<ExistingRow[]>([])
  const [newRows, setNewRows] = useState<
    { taxComponentId: string; startDate: string }[]
  >([])
  const [error, setError] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [retryCount, setRetryCount] = useState(0)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const fetchTaxGroup = async () => {
      setLoadError(null)
      try {
        const res = await taxGroupApi.retrieveTaxGroup(Number(id), {
          params: { template: true },
        })
        const data = res.data as unknown as TaxGroupWithTemplate
        setTaxGroup(data)
        setName(data.name ?? '')
        setExistingRows(
          (data.taxAssociations ?? []).map(association => ({
            id: association.id,
            taxComponentId: association.taxComponent?.id,
            name: association.taxComponent?.name,
            startDate: association.startDate,
            currentEndDate: association.endDate,
            endDate: '',
          }))
        )
      } catch (err) {
        console.error('Failed to fetch tax group', err)
        setLoadError(datatableErrorMessage(err) ?? 'Failed to load tax group')
      }
    }
    fetchTaxGroup()
  }, [id, retryCount])

  const taxComponentOptions = (taxGroup?.taxComponents ?? []).map(option => ({
    id: option.id ?? '',
    name: option.name ?? '',
  }))

  const updateNewRow = (
    index: number,
    field: 'taxComponentId' | 'startDate',
    value: string
  ) =>
    setNewRows(prev =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    )

  const isValid = !!name && newRows.every(row => !!row.taxComponentId)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError(null)
    // Fineract can reject unchanged mappings as overlapping, so only the ones
    // that get a new end date are sent.
    const taxComponents: PutTaxesGroupTaxComponents[] = [
      ...existingRows
        .filter(row => row.endDate)
        .map(row => ({
          id: row.id,
          taxComponentId: row.taxComponentId,
          endDate: row.endDate,
        })),
      ...newRows.map(row => ({
        taxComponentId: +row.taxComponentId,
        startDate: row.startDate,
      })),
    ]
    try {
      await taxGroupApi.updateTaxGroup(Number(id), {
        name,
        // The generated type says Set, but a Set would serialize to {}; the API takes an array.
        taxComponents:
          taxComponents as unknown as Set<PutTaxesGroupTaxComponents>,
        locale: 'en',
        // The date inputs already give yyyy-MM-dd, so the dates are sent as is
        dateFormat: 'yyyy-MM-dd',
      })
      navigate(`/products/tax-configurations/tax-groups/${id}`)
    } catch (err) {
      console.error('Failed to update tax group', err)
      setError(datatableErrorMessage(err) ?? 'Failed to update tax group')
    } finally {
      setSubmitting(false)
    }
  }

  if (loadError)
    return (
      <div role="alert" className="p-10 space-y-4 text-center">
        <p className="text-sm text-red-600">{loadError}</p>
        <div className="flex justify-center gap-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate('/products/tax-configurations/tax-groups')}
          >
            Back to Tax Groups
          </Button>
          <Button
            type="button"
            onClick={() => setRetryCount(count => count + 1)}
          >
            Retry
          </Button>
        </div>
      </div>
    )

  if (!taxGroup) return <div className="p-10 text-center">Loading...</div>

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
          {
            label: taxGroup.name || `${id}`,
            href: `/products/tax-configurations/tax-groups/${id}`,
          },
          { label: 'Edit', current: true },
        ]}
      />

      <div className="bg-white dark:bg-zinc-900 rounded-md border p-8 shadow max-w-2xl mx-auto mt-6">
        <h2 className="text-2xl font-semibold mb-6">Edit Tax Group</h2>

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
                setNewRows(prev => [
                  ...prev,
                  { taxComponentId: '', startDate: '' },
                ])
              }
            >
              Add
            </Button>
          </div>

          {existingRows.map((row, index) => (
            <div key={row.id ?? index} className="flex items-end gap-4">
              <div className="flex-1 space-y-2">
                <Label>Tax Component</Label>
                <Input value={row.name ?? ''} disabled />
              </div>
              <div className="flex-1 space-y-2">
                <Label>Start Date</Label>
                <Input value={formatDateArray(row.startDate)} disabled />
              </div>
              <div className="flex-1 space-y-2">
                <Label htmlFor={`endDate-${index}`}>End Date</Label>
                {row.currentEndDate ? (
                  <Input
                    id={`endDate-${index}`}
                    value={formatDateArray(row.currentEndDate)}
                    disabled
                  />
                ) : (
                  <Input
                    id={`endDate-${index}`}
                    type="date"
                    value={row.endDate}
                    onChange={e =>
                      setExistingRows(prev =>
                        prev.map((r, i) =>
                          i === index ? { ...r, endDate: e.target.value } : r
                        )
                      )
                    }
                  />
                )}
              </div>
            </div>
          ))}

          {newRows.map((row, index) => (
            <div key={index} className="flex items-end gap-4">
              <AppSelect
                selectLabel="Tax Component*"
                selectPlaceholder="Select Tax Component"
                selectValue={row.taxComponentId}
                selectOnChange={val =>
                  updateNewRow(index, 'taxComponentId', val)
                }
                selectOptions={taxComponentOptions}
                selectClassname="flex-1 space-y-2"
              />
              <div className="flex-1 space-y-2">
                <Label htmlFor={`startDate-${index}`}>Start Date</Label>
                <Input
                  id={`startDate-${index}`}
                  type="date"
                  value={row.startDate}
                  onChange={e =>
                    updateNewRow(index, 'startDate', e.target.value)
                  }
                />
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setNewRows(prev => prev.filter((_, i) => i !== index))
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

/** Keyed by id, so rows not saved yet never carry over to another group. */
const EditTaxGroups = () => {
  const { id } = useParams()
  return <EditTaxGroupForm key={id} />
}

export default EditTaxGroups
