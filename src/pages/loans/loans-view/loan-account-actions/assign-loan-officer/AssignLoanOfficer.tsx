/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { useAccountBreadcrumbs } from '@/components/custom/breadcrumbs/accountBreadcrumbs'
import AppSelect from '@/components/custom/select/AppSelect'
import type { RouteSuccessState } from '@/components/custom/route-success-message/RouteSuccessMessage'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { LoansApi } from '@/fineract-api'
import { dateArrayToInputValue, todayInputValue } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  buildAssignLoanOfficerPayload,
  getAssignOfficerErrorMessage,
  getLoanReturnPath,
  mapOfficerOptions,
  type StaffOfficerOption,
} from './assign-loan-officer-utils'

const loansApi = new LoansApi(getConfiguration())

type AssignOfficerTemplate = {
  loanOfficerId?: number
  assignmentDate?: number[]
  loanOfficerOptions?: StaffOfficerOption[]
}

const AssignLoanOfficer = () => {
  const { t } = useTranslation(['loans', 'common'])
  const breadcrumbs = useAccountBreadcrumbs({
    actionLabel: t('loans:assignLoanOfficer'),
  })
  const navigate = useNavigate()
  const params = useParams<{
    clientId?: string
    groupId?: string
    loanId?: string
    id?: string
  }>()
  const loanId = params.loanId ?? params.id

  const [officerOptions, setOfficerOptions] = useState<
    Array<{ id: string; name: string }>
  >([])
  const [fromLoanOfficerId, setFromLoanOfficerId] = useState<
    number | undefined
  >(undefined)
  const [officerId, setOfficerId] = useState('')
  const [assignmentDate, setAssignmentDate] = useState(todayInputValue())
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const submittingRef = useRef(false)

  useEffect(() => {
    if (!loanId) {
      setLoading(false)
      setLoadError(t('loans:assignOfficer.errors.failedLoad'))
      return
    }
    let cancelled = false
    setLoading(true)
    setLoadError(null)

    loansApi
      .retrieveApprovalTemplate(Number(loanId), 'assignloanofficer')
      .then(res => {
        if (cancelled) return
        const tpl = (res.data ?? {}) as AssignOfficerTemplate
        setOfficerOptions(mapOfficerOptions(tpl.loanOfficerOptions))
        setFromLoanOfficerId(tpl.loanOfficerId)
        if (tpl.assignmentDate) {
          setAssignmentDate(prev =>
            prev === todayInputValue()
              ? dateArrayToInputValue(tpl.assignmentDate) || prev
              : prev
          )
        }
      })
      .catch(err => {
        if (cancelled) return
        console.error('Failed to fetch loan officer template:', err)
        setLoadError(
          getAssignOfficerErrorMessage(
            err,
            t('loans:assignOfficer.errors.failedLoad')
          )
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [loanId, t])

  const returnPath = getLoanReturnPath({
    clientId: params.clientId,
    groupId: params.groupId,
    loanId,
  })

  const navigateBack = (state?: RouteSuccessState) => {
    if (returnPath) {
      navigate(returnPath, state ? { state } : undefined)
    } else {
      navigate(-1)
    }
  }

  const canSubmit =
    Boolean(officerId && assignmentDate && loanId) &&
    !loading &&
    !loadError &&
    !saving

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit || submittingRef.current || !loanId) return

    submittingRef.current = true
    setSaving(true)
    setSubmitError(null)

    try {
      const payload = buildAssignLoanOfficerPayload({
        toLoanOfficerId: Number(officerId),
        fromLoanOfficerId,
        assignmentDate,
      })
      await loansApi.stateTransitions(
        Number(loanId),
        payload,
        'assignloanofficer'
      )
      navigateBack({
        successMessage: t('loans:success.officerAssigned'),
      })
    } catch (err) {
      console.error('Failed to assign loan officer:', err)
      setSubmitError(
        getAssignOfficerErrorMessage(
          err,
          t('loans:assignOfficer.errors.failedAssign')
        )
      )
    } finally {
      submittingRef.current = false
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen px-6 py-10 bg-gray-50 dark:bg-zinc-900">
      <AppBreadCrumbs items={breadcrumbs} />

      <div className="bg-white dark:bg-zinc-800 shadow-md rounded-lg p-8 max-w-2xl mx-auto">
        <h2 className="text-2xl font-semibold mb-6">
          {t('loans:assignLoanOfficer')}
        </h2>

        {loadError && (
          <div
            role="alert"
            className="mb-6 p-3 rounded-md text-sm bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-300 border border-red-200 dark:border-red-800"
          >
            {loadError}
          </div>
        )}

        <form onSubmit={e => void onSubmit(e)} className="space-y-6">
          <div className="w-full space-y-2">
            <AppSelect
              selectLabel={t('loans:assignOfficer.toLoanOfficer')}
              selectPlaceholder={
                officerOptions.length === 0 && !loading
                  ? t('loans:assignOfficer.noOfficers')
                  : t('loans:assignOfficer.selectOfficer')
              }
              selectValue={officerId}
              selectOnChange={val => {
                setOfficerId(val)
                setSubmitError(null)
              }}
              selectOptions={officerOptions}
              disabled={loading || Boolean(loadError) || saving}
              selectClassname="w-full space-y-2"
            />
          </div>

          <div className="w-full space-y-2">
            <Label htmlFor="assignment-date">
              {t('loans:assignOfficer.assignmentDate')}
            </Label>
            <Input
              id="assignment-date"
              type="date"
              value={assignmentDate}
              disabled={loading || Boolean(loadError) || saving}
              onChange={e => {
                setAssignmentDate(e.target.value)
                setSubmitError(null)
              }}
            />
          </div>

          {submitError && (
            <div
              role="alert"
              className="p-3 rounded-md text-sm bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-300 border border-red-200 dark:border-red-800"
            >
              {submitError}
            </div>
          )}

          <div className="flex gap-4 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => navigateBack()}
              className="cursor-pointer"
            >
              {t('common:actions.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={!canSubmit}
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white cursor-pointer"
            >
              {saving ? t('common:actions.saving') : t('common:actions.submit')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default AssignLoanOfficer
