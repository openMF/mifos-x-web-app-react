/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { useAccountBreadcrumbs } from '@/components/custom/breadcrumbs/accountBreadcrumbs'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { ShareAccountApi } from '@/fineract-api'
import { useBusinessDateState } from '@/lib/business-date'
import { datatableErrorMessage } from '@/lib/datatables-api'
import { getConfiguration } from '@/lib/fineract-openapi'

const shareApi = new ShareAccountApi(getConfiguration())

const ApproveSharesAccount = () => {
  const breadcrumbs = useAccountBreadcrumbs({ actionLabel: 'Approve' })
  const { clientId, sharesAccountId } = useParams()
  const navigate = useNavigate()

  // the date starts as the business date like the other account actions
  const [approvedDate, setApprovedDate] = useBusinessDateState()
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Set while the form is on screen, so a reply that arrives after the user
  // has left (through the breadcrumbs) doesn't pull them back.
  const mountedRef = useRef(false)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const onSubmit = async () => {
    if (!approvedDate || !sharesAccountId) return

    setSaving(true)
    setError(null)
    try {
      // POST /accounts/share/{id}?command=approve, like the Angular web app
      await shareApi.handleCommands2(
        'share',
        Number(sharesAccountId),
        {
          locale: 'en',
          dateFormat: 'yyyy-MM-dd',
          approvedDate,
          ...(note ? { note } : {}),
        } as Record<string, unknown>,
        'approve'
      )
      if (mountedRef.current) {
        navigate(
          `/clients/${clientId}/shares-accounts/${sharesAccountId}/general`
        )
      }
    } catch (e) {
      console.error('approve shares account failed', e)
      setError(datatableErrorMessage(e) ?? 'Approve failed. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen px-6 py-10">
      {/* Breadcrumbs */}
      <AppBreadCrumbs items={breadcrumbs} />

      {/* Card */}
      <div className="max-w-3xl mx-auto">
        <div className="mt-6 bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm p-8">
          <h2 className="text-2xl font-semibold mb-6">Approve</h2>

          <div className="space-y-6">
            {/* Approved On Date */}
            <div className="space-y-2">
              <Label>Approved On Date*</Label>
              <Input
                type="date"
                value={approvedDate}
                onChange={e => {
                  setApprovedDate(e.target.value)
                  setError(null)
                }}
              />
            </div>

            {/* Note */}
            <div className="space-y-2">
              <Label>Note</Label>
              <textarea
                rows={3}
                className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2"
                value={note}
                onChange={e => {
                  setNote(e.target.value)
                  setError(null)
                }}
              />
            </div>

            {error && (
              <div className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300">
                {error}
              </div>
            )}

            {/* Actions */}
            <div className="flex justify-end gap-3">
              <Button
                variant="outline"
                onClick={() => navigate(-1)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button onClick={onSubmit} disabled={!approvedDate || saving}>
                Submit
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default ApproveSharesAccount
