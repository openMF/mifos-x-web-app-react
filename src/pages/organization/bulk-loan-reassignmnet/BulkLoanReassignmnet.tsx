/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { AxiosError } from 'axios'

import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import AppSelect from '@/components/custom/select/AppSelect'
import { Checkbox } from '@/components/ui/checkbox'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'

import {
  BulkLoansApi,
  OfficesApi,
  StaffApi,
  type GetOfficesResponse,
  type StaffData,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  applyFieldChange,
  buildReassignmentPayload,
} from './reassignment-payload'

const officesApi = new OfficesApi(getConfiguration())
const staffApi = new StaffApi(getConfiguration())
const bulkLoansApi = new BulkLoansApi(getConfiguration())

type ApiErrorResponse = {
  defaultUserMessage?: string
  errors?: Array<{ defaultUserMessage?: string }>
}

type LoanSummary = {
  id: number
  productName?: string
  accountNo?: string
}

type EntityLoans = {
  id: number
  displayName?: string
  loans?: LoanSummary[]
}

type OfficerTemplate = {
  accountSummaryCollection?: {
    clients?: EntityLoans[]
    groups?: EntityLoans[]
  }
}

type ErrorSource = 'offices' | 'staff' | 'template' | 'submit'

type ErrorFallbackKey =
  | 'bulkLoan.errors.loadOffices'
  | 'bulkLoan.errors.loadLoanOfficers'
  | 'bulkLoan.errors.loadTemplate'
  | 'bulkLoan.errors.sameOfficer'
  | 'bulkLoan.errors.reassign'

type ErrorDetail = {
  message?: string
  fallbackKey: ErrorFallbackKey
}

type ErrorMap = Partial<Record<ErrorSource, ErrorDetail>>

const getApiErrorMessage = (err: unknown) => {
  const data = (err as AxiosError<ApiErrorResponse>).response?.data
  return data?.errors?.[0]?.defaultUserMessage || data?.defaultUserMessage
}

const BulkLoanReassignment = () => {
  const navigate = useNavigate()
  const { t } = useTranslation(['organization', 'common'])

  const [offices, setOffices] = useState<GetOfficesResponse[]>([])
  const [loanOfficers, setLoanOfficers] = useState<StaffData[]>([])
  const [staffOfficeId, setStaffOfficeId] = useState('')
  const [officerTemplate, setOfficerTemplate] = useState<OfficerTemplate>()
  // The office and officer whose loans officerTemplate holds; loans can be ticked only when they match the form
  const [templateKey, setTemplateKey] = useState('')
  const [errors, setErrors] = useState<ErrorMap>({})
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)
  const isMountedRef = useRef(true)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const clearErrors = (...sources: ErrorSource[]) => {
    setErrors(prev => {
      if (!sources.some(source => prev[source])) return prev
      const next = { ...prev }
      for (const source of sources) {
        delete next[source]
      }
      return next
    })
  }

  const setSourceError = (source: ErrorSource, detail: ErrorDetail) => {
    setErrors(prev => ({ ...prev, [source]: detail }))
  }

  // form state
  const [formData, setFormData] = useState({
    officeId: '',
    assignmentDate: '',
    fromLoanOfficerId: '',
    toLoanOfficerId: '',
    selectedLoans: [] as number[],
  })

  // fetch offices
  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const res = await officesApi.retrieveOffices()
        if (active) {
          setOffices(res.data || [])
          clearErrors('offices')
        }
      } catch (err) {
        if (active) {
          setSourceError('offices', {
            message: getApiErrorMessage(err),
            fallbackKey: 'bulkLoan.errors.loadOffices',
          })
        }
      }
    })()
    return () => {
      active = false
    }
  }, [])

  // fetch loan officers when office changes
  useEffect(() => {
    setLoanOfficers([])
    setStaffOfficeId('')
    clearErrors('staff', 'template', 'submit')
    if (!formData.officeId) {
      return
    }
    let active = true
    ;(async () => {
      try {
        const res = await staffApi.retrieveAll16(
          Number(formData.officeId),
          undefined,
          true
        )
        if (active) {
          setLoanOfficers(res.data ?? [])
          setStaffOfficeId(formData.officeId)
          clearErrors('staff')
        }
      } catch (err) {
        if (active) {
          setLoanOfficers([])
          setStaffOfficeId('')
          setFormData(prev => ({
            ...prev,
            fromLoanOfficerId: '',
            toLoanOfficerId: '',
            selectedLoans: [],
          }))
          setSourceError('staff', {
            message: getApiErrorMessage(err),
            fallbackKey: 'bulkLoan.errors.loadLoanOfficers',
          })
        }
      }
    })()
    return () => {
      active = false
    }
  }, [formData.officeId])

  // fetch reassignment template when fromLoanOfficer changes
  useEffect(() => {
    clearErrors('template', 'submit')
    setTemplateKey('')
    if (!formData.officeId || !formData.fromLoanOfficerId) {
      setOfficerTemplate(undefined)
      return
    }
    // officerTemplate keeps the previous list until the new one arrives; templateKey keeps its loans from being ticked
    let active = true
    ;(async () => {
      try {
        const res = await bulkLoansApi.loanReassignmentTemplate(
          Number(formData.officeId),
          Number(formData.fromLoanOfficerId)
        )
        const data =
          typeof res.data === 'string' ? JSON.parse(res.data) : res.data
        if (active) {
          const template = data as OfficerTemplate
          const availableLoanIds = new Set(
            [
              ...(template.accountSummaryCollection?.clients ?? []),
              ...(template.accountSummaryCollection?.groups ?? []),
            ].flatMap(entity => (entity.loans ?? []).map(loan => loan.id))
          )
          setOfficerTemplate(template)
          setFormData(prev => ({
            ...prev,
            selectedLoans: prev.selectedLoans.filter(id =>
              availableLoanIds.has(id)
            ),
          }))
          setTemplateKey(`${formData.officeId}:${formData.fromLoanOfficerId}`)
          clearErrors('template')
        }
      } catch (err) {
        if (active) {
          setOfficerTemplate(undefined)
          setTemplateKey('')
          setFormData(prev => ({
            ...prev,
            selectedLoans: [],
          }))
          setSourceError('template', {
            message: getApiErrorMessage(err),
            fallbackKey: 'bulkLoan.errors.loadTemplate',
          })
        }
      }
    })()
    return () => {
      active = false
    }
  }, [formData.officeId, formData.fromLoanOfficerId])

  // handle form field updates
  const handleChange = (field: string, value: string) => {
    if (submitting) return
    clearErrors('submit')
    setFormData(prev => applyFieldChange(prev, field, value))
  }

  const staffLoaded = !!formData.officeId && staffOfficeId === formData.officeId

  const toLoanOfficers = loanOfficers.filter(
    o => o.id?.toString() !== formData.fromLoanOfficerId
  )

  const validFromOfficer =
    staffLoaded &&
    loanOfficers.some(o => o.id?.toString() === formData.fromLoanOfficerId)

  const validToOfficer =
    staffLoaded &&
    toLoanOfficers.some(o => o.id?.toString() === formData.toLoanOfficerId)

  const loansSelectable =
    validFromOfficer &&
    templateKey === `${formData.officeId}:${formData.fromLoanOfficerId}` &&
    !submitting

  const isSameOfficer =
    !!formData.fromLoanOfficerId &&
    formData.fromLoanOfficerId === formData.toLoanOfficerId

  const canSubmit =
    !!formData.officeId &&
    !!formData.assignmentDate &&
    validFromOfficer &&
    validToOfficer &&
    !isSameOfficer &&
    loansSelectable &&
    formData.selectedLoans.length > 0 &&
    !submitting

  const activeError =
    errors.offices ?? errors.staff ?? errors.template ?? errors.submit

  const clientsWithLoans = (
    officerTemplate?.accountSummaryCollection?.clients ?? []
  ).filter(client => (client.loans?.length ?? 0) > 0)

  const groupsWithLoans = (
    officerTemplate?.accountSummaryCollection?.groups ?? []
  ).filter(group => (group.loans?.length ?? 0) > 0)

  // toggle loan selection (clients/groups)
  const handleLoanToggle = (loanId: number, checked: boolean) => {
    if (!loansSelectable || submitting) return
    clearErrors('submit')
    setFormData(prev => ({
      ...prev,
      selectedLoans: checked
        ? prev.selectedLoans.includes(loanId)
          ? prev.selectedLoans
          : [...prev.selectedLoans, loanId]
        : prev.selectedLoans.filter(id => id !== loanId),
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submittingRef.current) return
    if (isSameOfficer) {
      setSourceError('submit', {
        fallbackKey: 'bulkLoan.errors.sameOfficer',
      })
      return
    }
    if (!canSubmit) return
    clearErrors('submit')
    submittingRef.current = true
    setSubmitting(true)
    try {
      await bulkLoansApi.loanReassignment(buildReassignmentPayload(formData))
      if (isMountedRef.current) {
        navigate('/organization')
      }
    } catch (err) {
      if (isMountedRef.current) {
        setSourceError('submit', {
          message: getApiErrorMessage(err),
          fallbackKey: 'bulkLoan.errors.reassign',
        })
      }
    } finally {
      submittingRef.current = false
      if (isMountedRef.current) {
        setSubmitting(false)
      }
    }
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('title'), href: '/organization' },
          { label: t('bulkLoanReassignment'), current: true },
        ]}
      />

      <div className="bg-white dark:bg-zinc-900 rounded-md border p-8 shadow max-w-xl mx-auto">
        <h2 className="text-2xl font-semibold mb-6">
          {t('bulkLoanReassignment')}
        </h2>

        {activeError && (
          <div
            role="alert"
            className="mb-6 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
          >
            {activeError.message || t(activeError.fallbackKey)}
          </div>
        )}

        <form className="space-y-6" onSubmit={handleSubmit}>
          {/* Office selection */}
          <div className="w-full space-y-2">
            <AppSelect
              selectLabel={t('bulkLoan.office')}
              selectPlaceholder={t('bulkLoan.selectOffice')}
              selectValue={formData.officeId}
              selectOnChange={val => handleChange('officeId', val)}
              selectClassname="w-full space-y-2"
              disabled={submitting}
              selectOptions={offices
                .filter(o => o.id != null)
                .map(o => ({
                  id: o.id!.toString(),
                  name: o.name || '',
                }))}
            />
          </div>

          {/* Assignment Date */}
          <div className="w-full space-y-2">
            <Label>{t('bulkLoan.assignmentDate')}</Label>
            <Input
              type="date"
              value={formData.assignmentDate}
              onChange={e => handleChange('assignmentDate', e.target.value)}
              disabled={submitting}
              required
            />
          </div>

          {/* From Loan Officer */}
          <div className="w-full space-y-2">
            <AppSelect
              selectLabel={t('bulkLoan.fromLoanOfficer')}
              selectPlaceholder={t('bulkLoan.selectLoanOfficer')}
              selectValue={formData.fromLoanOfficerId}
              selectOnChange={val => handleChange('fromLoanOfficerId', val)}
              selectClassname="w-full space-y-2"
              disabled={!staffLoaded || submitting}
              selectOptions={loanOfficers
                .filter(o => o.id != null)
                .map(o => ({
                  id: o.id!.toString(),
                  name: o.displayName ?? '',
                }))}
            />
          </div>

          {/* To Loan Officer */}
          <div className="w-full space-y-2">
            <AppSelect
              selectLabel={t('bulkLoan.toLoanOfficer')}
              selectPlaceholder={t('bulkLoan.selectLoanOfficer')}
              selectValue={formData.toLoanOfficerId}
              selectOnChange={val => handleChange('toLoanOfficerId', val)}
              selectClassname="w-full space-y-2"
              disabled={!staffLoaded || submitting}
              selectOptions={toLoanOfficers
                .filter(o => o.id != null)
                .map(o => ({
                  id: o.id!.toString(),
                  name: o.displayName ?? '',
                }))}
            />
          </div>

          {/* Loan selection (Clients & Groups) */}
          {officerTemplate && (
            <div className="flex flex-col gap-6">
              {/* Clients */}
              <div className="w-full space-y-2">
                <Label>{t('bulkLoan.clients')}</Label>
                <div className="rounded-md border p-4 space-y-3">
                  {clientsWithLoans.length === 0 ? (
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">
                      {t('bulkLoan.noClientLoans')}
                    </p>
                  ) : (
                    clientsWithLoans.map(client => (
                      <div key={client.id}>
                        <div className="font-semibold">
                          {client.displayName}
                        </div>
                        <div className="mt-1 space-y-1 pl-2">
                          {(client.loans ?? []).map(loan => (
                            <label
                              key={loan.id}
                              className="flex items-center gap-2 text-sm"
                            >
                              <Checkbox
                                disabled={!loansSelectable}
                                checked={formData.selectedLoans.includes(
                                  loan.id
                                )}
                                onCheckedChange={c =>
                                  handleLoanToggle(loan.id, !!c)
                                }
                              />
                              <span>
                                {loan.productName} ({loan.accountNo})
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Groups */}
              <div className="w-full space-y-2">
                <Label>{t('bulkLoan.groups')}</Label>
                <div className="rounded-md border p-4 space-y-3">
                  {groupsWithLoans.length === 0 ? (
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">
                      {t('bulkLoan.noGroupLoans')}
                    </p>
                  ) : (
                    groupsWithLoans.map(group => (
                      <div key={group.id}>
                        <div className="font-semibold">{group.displayName}</div>
                        <div className="mt-1 space-y-1 pl-2">
                          {(group.loans ?? []).map(loan => (
                            <label
                              key={loan.id}
                              className="flex items-center gap-2 text-sm"
                            >
                              <Checkbox
                                disabled={!loansSelectable}
                                checked={formData.selectedLoans.includes(
                                  loan.id
                                )}
                                onCheckedChange={c =>
                                  handleLoanToggle(loan.id, !!c)
                                }
                              />
                              <span>
                                {loan.productName} ({loan.accountNo})
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex justify-center gap-4 pt-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate('/organization')}
            >
              {t('common:actions.cancel')}
            </Button>
            <Button
              type="submit"
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
              disabled={!canSubmit}
            >
              {t('common:actions.submit')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default BulkLoanReassignment
