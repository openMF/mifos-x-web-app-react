/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import AppSelect from '@/components/custom/select/AppSelect'

import {
  OfficesApi,
  type GetOfficesResponse,
  type PutOfficesOfficeIdRequest,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { dateArrayToInputValue, inputToFineractDate } from '@/lib/date-utils'

const officesApi = new OfficesApi(getConfiguration())

const EditOffices = () => {
  const { id } = useParams()
  const navigate = useNavigate()

  const officeId = Number(id)
  const isValidId =
    Boolean(id && /^\d+$/.test(id)) &&
    Number.isSafeInteger(officeId) &&
    officeId > 0

  const [offices, setOffices] = useState<GetOfficesResponse[]>([])
  const [formData, setFormData] = useState({
    officeName: '',
    parentOffice: '',
    openedOn: '',
    externalId: '',
  })
  // The head office has no parent and Fineract rejects giving it one, so the
  // Parent Office field is only shown for an office that has a parent
  const [hasParent, setHasParent] = useState(false)
  const [loading, setLoading] = useState(true)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const mountedRef = useRef(true)
  const fetchTokenRef = useRef(0)
  const submitTokenRef = useRef(0)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  // fetch office list + details of office being edited
  const fetchData = useCallback(async () => {
    const token = ++fetchTokenRef.current
    submitTokenRef.current += 1
    setSubmitting(false)

    if (!isValidId) {
      setOffices([])
      setHasParent(false)
      setFormData({
        officeName: '',
        parentOffice: '',
        openedOn: '',
        externalId: '',
      })
      setLoading(false)
      setHasLoaded(false)
      setLoadError('Invalid office ID.')
      setSubmitError(null)
      return
    }

    setLoading(true)
    setHasLoaded(false)
    setLoadError(null)
    setSubmitError(null)

    try {
      const [allOfficesRes, officeRes] = await Promise.all([
        officesApi.retrieveOffices(),
        officesApi.retrieveOffice(officeId),
      ])
      if (!mountedRef.current || fetchTokenRef.current !== token) return

      setOffices(allOfficesRes.data || [])
      // The generated type lacks parentId; the API returns it (ISSUES.md)
      const parentId = (officeRes.data as { parentId?: number | null }).parentId
      setHasParent(Boolean(parentId))
      setFormData({
        officeName: officeRes.data.name ?? '',
        parentOffice: parentId ? String(parentId) : '',
        // openingDate arrives as [year, month, day]; the date input needs yyyy-MM-dd
        openedOn: dateArrayToInputValue(
          officeRes.data.openingDate as unknown as number[] | undefined
        ),
        externalId: officeRes.data.externalId ?? '',
      })
      setHasLoaded(true)
    } catch (err) {
      if (!mountedRef.current || fetchTokenRef.current !== token) return
      console.error('Failed to fetch office data', err)
      setLoadError('Failed to load office.')
    } finally {
      if (mountedRef.current && fetchTokenRef.current === token) {
        setLoading(false)
      }
    }
  }, [isValidId, officeId])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const handleChange = (field: string, value: string) => {
    setSubmitError(null)
    setFormData(prev => ({ ...prev, [field]: value }))
  }

  // update office
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isValidId || !hasLoaded || loading || submitting) return

    const trimmedName = formData.officeName.trim()
    const trimmedExternalId = formData.externalId.trim()
    if (
      !trimmedName ||
      !formData.openedOn ||
      !trimmedExternalId ||
      (hasParent && !formData.parentOffice)
    ) {
      setSubmitError('Please fill all required fields.')
      return
    }

    const formattedDate = inputToFineractDate(formData.openedOn)
    if (!formattedDate) {
      setSubmitError('Please enter a valid opening date.')
      return
    }
    const token = ++submitTokenRef.current
    setSubmitting(true)
    setSubmitError(null)

    try {
      // PUT /offices/{id} accepts parentId; the generated type leaves it out
      const request: PutOfficesOfficeIdRequest & { parentId?: number } = {
        name: trimmedName,
        parentId:
          hasParent && formData.parentOffice
            ? Number(formData.parentOffice)
            : undefined,
        openingDate: formattedDate,
        externalId: trimmedExternalId,
        locale: 'en',
        dateFormat: 'dd MMMM yyyy',
      }
      await officesApi.updateOffice(officeId, request)
      if (!mountedRef.current || submitTokenRef.current !== token) return
      navigate('/organization/offices')
    } catch (err) {
      if (!mountedRef.current || submitTokenRef.current !== token) return
      console.error('Failed to update office', err)
      setSubmitError('Failed to update office.')
    } finally {
      if (mountedRef.current && submitTokenRef.current === token) {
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
          { label: 'Offices', href: '/organization/offices' },
          { label: `${id}`, href: `/organization/offices/${id}` },
          { label: 'Edit Office', current: true },
        ]}
      />

      <div className="bg-white dark:bg-zinc-900 rounded-md border p-8 shadow max-w-xl mx-auto">
        <h2 className="text-2xl font-semibold mb-6">Edit Office</h2>

        {loadError && (
          <div
            role="alert"
            className="mb-6 flex items-center justify-between gap-4 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
          >
            <span>{loadError}</span>
            {isValidId && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={fetchData}
                disabled={loading}
              >
                Retry
              </Button>
            )}
          </div>
        )}

        {submitError && (
          <div
            role="alert"
            className="mb-6 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
          >
            {submitError}
          </div>
        )}

        {loading ? (
          <div className="space-y-6">
            <div className="py-8 text-center text-sm text-muted-foreground">
              Loading office...
            </div>
            <div className="flex justify-end gap-4 pt-6">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate('/organization/offices')}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <form className="space-y-6" onSubmit={handleSubmit}>
            {/* Office Name */}
            <div className="w-full space-y-2">
              <Label htmlFor="office-name">Office Name*</Label>
              <Input
                id="office-name"
                value={formData.officeName}
                onChange={e => handleChange('officeName', e.target.value)}
                disabled={!hasLoaded || submitting}
                required
              />
            </div>

            {/* Parent Office (not for the head office) */}
            {hasParent && (
              <div className="w-full space-y-2">
                <AppSelect
                  selectLabel="Parent Office*"
                  selectPlaceholder="Select Parent Office"
                  selectValue={formData.parentOffice}
                  selectOnChange={val => handleChange('parentOffice', val)}
                  selectClassname="w-full space-y-2"
                  selectOptions={offices
                    // an office cannot be its own parent
                    .filter(o => o.id != null && o.id !== officeId)
                    .map(o => ({
                      id: o.id!.toString(),
                      name: o.name || '',
                    }))}
                  disabled={!hasLoaded || submitting}
                />
              </div>
            )}

            {/* Opened On */}
            <div className="w-full space-y-2">
              <Label htmlFor="office-opened-on">Opened On*</Label>
              <Input
                id="office-opened-on"
                type="date"
                value={formData.openedOn}
                onChange={e => handleChange('openedOn', e.target.value)}
                disabled={!hasLoaded || submitting}
                required
              />
            </div>

            {/* External ID */}
            <div className="w-full space-y-2">
              <Label htmlFor="office-external-id">External ID*</Label>
              <Input
                id="office-external-id"
                value={formData.externalId}
                onChange={e => handleChange('externalId', e.target.value)}
                disabled={!hasLoaded || submitting}
                required
              />
            </div>

            {/* Action Buttons */}
            <div className="flex justify-end gap-4 pt-6">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate('/organization/offices')}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
                disabled={!hasLoaded || loading || submitting}
              >
                {submitting ? 'Submitting...' : 'Submit'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

export default EditOffices
