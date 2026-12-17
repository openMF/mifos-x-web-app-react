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
import { Checkbox } from '@/components/ui/checkbox'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'

import { PaymentTypeApi } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'

const paymentTypeApi = new PaymentTypeApi(getConfiguration())

const EditPaymentTypes = () => {
  const { id } = useParams()
  const navigate = useNavigate()

  const paymentTypeId = Number(id)
  const isValidId =
    Boolean(id) && Number.isSafeInteger(paymentTypeId) && paymentTypeId > 0

  const [isSystemDefined, setIsSystemDefined] = useState(false)
  const [loading, setLoading] = useState(true)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const mountedRef = useRef(true)
  const fetchTokenRef = useRef(0)
  const submitTokenRef = useRef(0)

  //form payload
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    isCashPayment: false,
    position: '1',
  })

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const fetchData = useCallback(async () => {
    const token = ++fetchTokenRef.current
    if (!isValidId) {
      setLoading(false)
      setHasLoaded(false)
      setLoadError('Invalid payment type ID.')
      return
    }

    setLoading(true)
    setHasLoaded(false)
    setLoadError(null)
    setSubmitError(null)

    try {
      const res = await paymentTypeApi.retrieveOnePaymentType(paymentTypeId)
      if (!mountedRef.current || fetchTokenRef.current !== token) return
      const p = res.data ?? {}
      setIsSystemDefined(p.isSystemDefined ?? false)
      setFormData({
        name: p.name ?? '',
        description: p.description ?? '',
        isCashPayment: p.isCashPayment ?? false,
        position: p.position != null ? String(p.position) : '1',
      })
      setHasLoaded(true)
    } catch (err) {
      if (!mountedRef.current || fetchTokenRef.current !== token) return
      console.error('Failed to load payment type', err)
      setLoadError('Failed to load payment type.')
    } finally {
      if (mountedRef.current && fetchTokenRef.current === token) {
        setLoading(false)
      }
    }
  }, [isValidId, paymentTypeId])

  useEffect(() => {
    submitTokenRef.current += 1
    setSubmitting(false)
    setSubmitError(null)
    fetchData()
  }, [fetchData])

  const handleChange = (field: string, value: string) => {
    setSubmitError(null)
    setFormData(prev => ({ ...prev, [field]: value }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isValidId || !hasLoaded || loading || submitting) return

    const trimmedName = formData.name.trim()
    if (!trimmedName) {
      setSubmitError('Payment Type is required.')
      return
    }

    const positionNum = Number(formData.position)
    if (
      !isSystemDefined &&
      (!formData.position.trim() ||
        !Number.isSafeInteger(positionNum) ||
        positionNum < 1)
    ) {
      setSubmitError('Position must be a positive whole number.')
      return
    }

    const token = ++submitTokenRef.current
    setSubmitting(true)
    setSubmitError(null)

    try {
      await paymentTypeApi.updatePaymentType(paymentTypeId, {
        name: trimmedName,
        description: formData.description,
        isCashPayment: isSystemDefined ? undefined : formData.isCashPayment,
        position: isSystemDefined ? undefined : positionNum,
      })
      if (!mountedRef.current || submitTokenRef.current !== token) return
      navigate('/organization/payment-types')
    } catch (err) {
      if (!mountedRef.current || submitTokenRef.current !== token) return
      console.error('Failed to update payment type', err)
      setSubmitError('Failed to update payment type.')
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
          { label: 'Payment Types', href: '/organization/payment-types' },
          { label: 'Edit', current: true },
        ]}
      />

      <div className="bg-white dark:bg-zinc-900 rounded-md border p-8 shadow max-w-xl mx-auto">
        <h2 className="text-2xl font-semibold mb-6">Edit Payment Type</h2>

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
          <div className="py-8 text-center text-sm text-muted-foreground">
            Loading payment type...
          </div>
        ) : (
          <form className="space-y-6" onSubmit={handleSubmit}>
            {/* Payment Type Name */}
            <div className="space-y-2">
              <Label htmlFor="payment-type-name">Payment Type*</Label>
              <Input
                id="payment-type-name"
                value={formData.name}
                onChange={e => handleChange('name', e.target.value)}
                disabled={!hasLoaded || submitting}
                required
              />
            </div>

            {/* Description */}
            <div className="space-y-2">
              <Label htmlFor="payment-type-description">Description</Label>
              <Input
                id="payment-type-description"
                value={formData.description}
                onChange={e => handleChange('description', e.target.value)}
                disabled={!hasLoaded || submitting}
              />
            </div>

            {!isSystemDefined && (
              <>
                {/* Is Cash Payment */}
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="payment-type-is-cash"
                    checked={formData.isCashPayment}
                    disabled={!hasLoaded || submitting}
                    onCheckedChange={checked => {
                      setSubmitError(null)
                      setFormData(prev => ({
                        ...prev,
                        isCashPayment: checked === true,
                      }))
                    }}
                  />
                  <Label htmlFor="payment-type-is-cash">Is Cash Payment?</Label>
                </div>

                {/* Position */}
                <div className="space-y-2">
                  <Label htmlFor="payment-type-position">Position*</Label>
                  <Input
                    id="payment-type-position"
                    type="number"
                    min={1}
                    value={formData.position}
                    onChange={e => handleChange('position', e.target.value)}
                    disabled={!hasLoaded || submitting}
                    required
                  />
                </div>
              </>
            )}

            {/* Buttons */}
            <div className="flex justify-center gap-4 pt-6">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate('/organization/payment-types')}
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

export default EditPaymentTypes
