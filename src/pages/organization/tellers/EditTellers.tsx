/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import AppSelect from '@/components/custom/select/AppSelect'

import {
  TellerCashManagementApi,
  OfficesApi,
  type GetOfficesResponse,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'

const tellersApi = new TellerCashManagementApi(getConfiguration())
const officesApi = new OfficesApi(getConfiguration())

// helper: converts [yyyy, mm, dd] array → yyyy-MM-dd
const toInputDate = (d: unknown): string => {
  if (Array.isArray(d) && d.length >= 3) {
    const [y, m, day] = d
    return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  }
  return typeof d === 'string' ? d : ''
}

const SUPPORTED_STATUS_VALUES = new Set(['100', '300', '400', '600'])

// helper: maps Fineract teller status (enum string or numeric code) -> '100' | '300' | '400' | '600' | ''
const mapTellerStatus = (status: unknown): string => {
  if (status == null) return ''
  const normalized = String(status).trim().toUpperCase()
  if (normalized === 'PENDING' || normalized === '100') return '100'
  if (normalized === 'ACTIVE' || normalized === '300') return '300'
  if (normalized === 'INACTIVE' || normalized === '400') return '400'
  if (normalized === 'CLOSED' || normalized === '600') return '600'
  return ''
}

const EditTellers = () => {
  const { id } = useParams()
  const navigate = useNavigate()

  const [offices, setOffices] = useState<GetOfficesResponse[]>([])
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [retryCount, setRetryCount] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [initialStatus, setInitialStatus] = useState('')
  const [unsupportedStatus, setUnsupportedStatus] = useState<string | null>(
    null
  )
  const submitTokenRef = useRef(0)

  const [formData, setFormData] = useState({
    tellerName: '',
    officeId: '', // office cannot be changed, only displayed
    description: '',
    startDate: '', // yyyy-MM-dd
    endDate: '', // yyyy-MM-dd
    status: '', // ACTIVE | INACTIVE
  })

  const toFineractDate = (isoDate: string): string => {
    const [year, month, day] = isoDate.split('-').map(Number)
    const date = new Date(Date.UTC(year, month - 1, day))
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(date)
  }

  // fetch offices + teller details
  useEffect(() => {
    let cancelled = false
    submitTokenRef.current += 1
    setLoaded(false)
    setLoadError(null)
    setSubmitting(false)
    setInitialStatus('')
    setUnsupportedStatus(null)

    const fetchData = async () => {
      try {
        const offRes = await officesApi.retrieveOffices()
        if (cancelled) return
        setOffices(offRes.data || [])

        if (id) {
          const tRes = await tellersApi.findTeller(Number(id))
          if (cancelled) return
          const t = (tRes.data ?? {}) as typeof tRes.data & {
            description?: string
            endDate?: string
          }
          const mappedStatus = mapTellerStatus(t.status)
          setInitialStatus(mappedStatus)
          setUnsupportedStatus(
            mappedStatus === ''
              ? t.status != null && String(t.status).trim() !== ''
                ? String(t.status)
                : 'Unknown'
              : null
          )
          setFormData({
            tellerName: t.name ?? '',
            officeId: (t.officeId ?? '').toString(),
            description: t.description ?? '',
            startDate: toInputDate(t.startDate),
            endDate: toInputDate(t.endDate),
            status: mappedStatus,
          })
          setLoaded(true)
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Failed to load teller/offices', err)
          setLoadError('Failed to load teller details. Please try again.')
        }
      }
    }
    fetchData()

    return () => {
      cancelled = true
      submitTokenRef.current += 1
    }
  }, [id, retryCount])

  const handleChange = (field: string, value: string) => {
    if (field === 'status' && SUPPORTED_STATUS_VALUES.has(value)) {
      setUnsupportedStatus(null)
    }
    setFormData(p => ({ ...p, [field]: value }))
  }

  const isStatusSupported = SUPPORTED_STATUS_VALUES.has(formData.status)

  const statusOptions = [
    ...(initialStatus === '100' ? [{ id: '100', name: 'Pending' }] : []),
    { id: '300', name: 'Active' },
    { id: '400', name: 'Inactive' },
    ...(initialStatus === '600' ? [{ id: '600', name: 'Closed' }] : []),
  ]

  // submit updated teller
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!id || !loaded || submitting || !isStatusSupported) return

    const submitToken = ++submitTokenRef.current
    setSubmitting(true)
    try {
      await tellersApi.updateTeller(Number(id), {
        name: formData.tellerName,
        officeId: Number(formData.officeId),
        description: formData.description,
        startDate: toFineractDate(formData.startDate),
        endDate: formData.endDate ? toFineractDate(formData.endDate) : null,
        status: Number(formData.status),
        locale: 'en',
        dateFormat: 'dd MMMM yyyy',
      } as Parameters<typeof tellersApi.updateTeller>[1] & {
        status: number
        endDate: string | null
      })
      if (submitToken !== submitTokenRef.current) return
      alert('Teller updated successfully!')
      navigate('/organization/tellers')
    } catch (err) {
      if (submitToken !== submitTokenRef.current) return
      console.error('Failed to update teller', err)
      alert('Failed to update teller')
    } finally {
      if (submitToken === submitTokenRef.current) {
        setSubmitting(false)
      }
    }
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        items={[
          { label: 'Home', href: '/home' },
          { label: 'Organization', href: '/organization' },
          { label: 'Tellers', href: '/organization/tellers' },
          { label: `${id}`, href: `/organization/tellers/${id}` },
          { label: 'Edit', current: true },
        ]}
      />

      <div className="bg-white dark:bg-zinc-900 rounded-md border p-8 shadow max-w-xl mx-auto">
        <h2 className="text-2xl font-semibold mb-6">Edit Tellers</h2>

        {loadError && (
          <div
            role="alert"
            className="mb-6 flex items-center justify-between gap-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
          >
            <span>{loadError}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setRetryCount(c => c + 1)}
            >
              Retry
            </Button>
          </div>
        )}

        <form className="space-y-6" onSubmit={handleSubmit}>
          {/* Teller Name */}
          <div className="w-full space-y-2">
            <Label>Teller Name*</Label>
            <Input
              value={formData.tellerName}
              onChange={e => handleChange('tellerName', e.target.value)}
              required
            />
          </div>

          {/* Office */}
          <div className="w-full space-y-2 opacity-80">
            <AppSelect
              selectLabel="Office"
              selectPlaceholder="Select Office"
              selectValue={formData.officeId}
              selectOnChange={() => {}} // disabled
              selectClassname="w-full space-y-2"
              selectOptions={offices.map(o => ({
                id: o.id?.toString() || '',
                name: o.name || '',
              }))}
            />
          </div>

          {/* Description */}
          <div className="w-full space-y-2">
            <Label>Description</Label>
            <Input
              value={formData.description}
              onChange={e => handleChange('description', e.target.value)}
            />
          </div>

          {/* Start Date */}
          <div className="w-full space-y-2">
            <Label>Start Date*</Label>
            <Input
              type="date"
              value={formData.startDate}
              onChange={e => handleChange('startDate', e.target.value)}
              required
            />
          </div>

          {/* End Date */}
          <div className="w-full space-y-2">
            <Label>End Date</Label>
            <Input
              type="date"
              value={formData.endDate}
              onChange={e => handleChange('endDate', e.target.value)}
            />
          </div>

          {/* Status */}
          <div className="w-full space-y-2">
            <AppSelect
              key={initialStatus}
              selectLabel="Status*"
              selectPlaceholder="Select Status"
              selectValue={formData.status}
              selectOnChange={val => handleChange('status', val)}
              selectClassname="w-full space-y-2"
              selectOptions={statusOptions}
            />
            {unsupportedStatus && (
              <p className="text-sm text-red-600">
                Unsupported teller status ({unsupportedStatus}). Please select
                Active or Inactive before submitting.
              </p>
            )}
          </div>

          {/* Buttons */}
          <div className="flex justify-end gap-4 pt-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate('/organization/tellers')}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!loaded || submitting || !isStatusSupported}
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

export default EditTellers
