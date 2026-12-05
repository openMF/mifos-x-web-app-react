/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  LoansApi,
  BatchAPIApi,
  type GetLoansLoanIdResponse,
} from '@/fineract-api'
import { businessDateInputValue } from '@/lib/business-date'
import { inputToFineractDate } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'
import { useAppSelector } from '@/app/hook'
import { formatDisplayNumber } from '@/lib/number-format'
import {
  buildCheckerBatchRequests,
  getApiErrorMessage,
  getBatchErrorMessage,
  toggleSelectAll,
} from '../checker-batch-utils'

const loanApi = new LoansApi(getConfiguration())
const batchApi = new BatchAPIApi(getConfiguration())

const LoanDisbursal = () => {
  const decimalPlaces = useAppSelector(state => state.settings.decimalPlaces)
  const { t } = useTranslation(['loans', 'common'])
  const [filter, setFilter] = useState('')
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [groupedLoans, setGroupedLoans] = useState<
    Record<string, GetLoansLoanIdResponse[]>
  >({})
  const [hasLoans, setHasLoans] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<'load' | 'refresh' | null>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error'
    message: string
  } | null>(null)
  const fetchIdRef = useRef(0)

  const fetchData = useCallback(
    async (isRefresh = false): Promise<boolean> => {
      const fetchId = ++fetchIdRef.current
      setIsLoading(true)
      setLoadError(null)
      try {
        const res = await loanApi.retrieveAll27(
          undefined,
          undefined,
          1000,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          '200' // status = Approved loans
        )
        if (fetchId !== fetchIdRef.current) return false

        const pageItems = (res.data.pageItems ?? []) as GetLoansLoanIdResponse[]

        const grouped = pageItems.reduce(
          (acc: Record<string, GetLoansLoanIdResponse[]>, loan) => {
            const group = t('loans:checkerTable.unassigned')
            if (!acc[group]) acc[group] = []
            acc[group].push(loan)
            return acc
          },
          {}
        )

        const pendingIds = new Set(
          pageItems
            .map(loan => loan.id)
            .filter((id): id is number => id !== undefined)
        )
        setSelectedIds(prev => prev.filter(id => pendingIds.has(id)))
        setGroupedLoans(grouped)
        setHasLoans(pageItems.length > 0)
        return true
      } catch (err) {
        if (fetchId !== fetchIdRef.current) return false
        console.error('Error fetching loans:', err)
        setGroupedLoans({})
        setHasLoans(false)
        setLoadError(isRefresh ? 'refresh' : 'load')
        return false
      } finally {
        if (fetchId === fetchIdRef.current) {
          setIsLoading(false)
        }
      }
    },
    [t]
  )

  useEffect(() => {
    void fetchData(false)
  }, [fetchData])

  const toggle = (id: number) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(v => v !== id) : [...prev, id]
    )
  }

  const masterToggle = (loans: GetLoansLoanIdResponse[]) => {
    const visibleIds = loans.map(loan => loan.id)
    setSelectedIds(prev => toggleSelectAll(prev, visibleIds))
  }

  const disburseLoans = async () => {
    if (selectedIds.length === 0) return

    setIsSubmitting(true)
    setFeedback(null)
    setLoadError(null)
    const fallbackError = t('loans:errors.failedDisburseLoans')

    try {
      const businessDate = await businessDateInputValue()
      const actualDisbursementDate = inputToFineractDate(businessDate)
      const batchPayload = buildCheckerBatchRequests(
        selectedIds,
        'loan-disburse',
        actualDisbursementDate
      )
      const response = await batchApi.handleBatchRequests(batchPayload, true)
      const batchError = getBatchErrorMessage(response.data, fallbackError)
      if (batchError) {
        setFeedback({ type: 'error', message: batchError })
        return
      }

      setFeedback({
        type: 'success',
        message: t('loans:success.loansDisbursed'),
      })
      setSelectedIds([])
      await fetchData(true)
    } catch (err) {
      console.error('Loan disbursal failed:', err)
      setFeedback({
        type: 'error',
        message: getApiErrorMessage(err, fallbackError),
      })
    } finally {
      setIsSubmitting(false)
      setIsDialogOpen(false)
    }
  }

  const filteredGroups = Object.keys(groupedLoans)
    .map(group => ({
      group,
      loans: groupedLoans[group].filter(
        loan =>
          !filter.trim() ||
          loan.clientName?.toLowerCase().includes(filter.toLowerCase())
      ),
    }))
    .filter(({ loans }) => loans.length > 0)

  return (
    <div className="space-y-8">
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`p-3 rounded-md text-sm ${
            feedback.type === 'success'
              ? 'bg-green-50 text-green-800 dark:bg-green-950/50 dark:text-green-300 border border-green-200 dark:border-green-800'
              : 'bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-300 border border-red-200 dark:border-red-800'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-md text-sm bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-300 border border-red-200 dark:border-red-800"
        >
          <span>
            {loadError === 'refresh'
              ? t('loans:errors.failedRefreshLoans')
              : t('loans:errors.failedLoadLoans')}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isLoading}
            onClick={() => void fetchData(loadError === 'refresh')}
            className="cursor-pointer"
          >
            {t('common:dashboard.retry')}
          </Button>
        </div>
      )}

      {isLoading ? (
        <div className="text-center py-8 text-muted-foreground text-sm">
          {t('common:actions.loading')}
        </div>
      ) : hasLoans ? (
        <>
          <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
            <Input
              placeholder={t('loans:checkerTable.filterByClientName')}
              value={filter}
              onChange={e => setFilter(e.target.value)}
              className="w-full sm:w-1/2"
            />
            <Button
              type="button"
              className="bg-green-600 text-white hover:bg-green-700 cursor-pointer"
              disabled={selectedIds.length === 0 || isSubmitting}
              onClick={() => setIsDialogOpen(true)}
            >
              {t('loans:disburse')}
            </Button>
          </div>

          {filteredGroups.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              {t('loans:checkerTable.noMatchingLoans')}
            </div>
          ) : (
            filteredGroups.map(({ group, loans }) => (
              <div key={group} className="space-y-4">
             <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>
                        <Checkbox
                          checked={
                            loans.length > 0 &&
                            loans.every(loan => selectedIds.includes(loan.id!))
                          }
                          onCheckedChange={() => masterToggle(loans)}
                        />
                      </TableHead>
                      {/* Yahan translations wale labels use karein */}
                      <TableHead>{t('loans:rescheduleTable.client')}</TableHead>
                      <TableHead>
                        {t('loans:checkerTable.loanProduct')}
                      </TableHead>
                      <TableHead>{t('loans:checkerTable.accountNo')}</TableHead>
                      <TableHead>{t('loans:checkerTable.amount')}</TableHead>
                      <TableHead>{t('loans:checkerTable.purpose')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loans.map(loan =>
                      loan.id ? (
                        <TableRow
                          key={loan.id}
                          className="hover:bg-muted/50 cursor-pointer"
                        >
                          <TableCell>
                            <Checkbox
                              checked={selectedIds.includes(loan.id)}
                              onCheckedChange={() => toggle(loan.id!)}
                            />
                          </TableCell>
                          <TableCell>{loan.clientName}</TableCell>
                          <TableCell>{loan.loanProductName}</TableCell>
                          <TableCell>{loan.accountNo}</TableCell>
                          {/* Yahan MXWAR wala number formatting use karein */}
                          <TableCell>
                            {loan.principal === undefined
                              ? ''
                              : formatDisplayNumber(
                                  loan.principal,
                                  undefined,
                                  decimalPlaces
                                )}
                          </TableCell>
                          <TableCell>{loan.loanPurposeName ?? '-'}</TableCell>
                        </TableRow>
                      ) : null
                    )}
                  </TableBody>
                </Table>
              </div>
            ))
          )}
        </>
      ) : (
        !loadError && (
          <div className="text-center py-8 text-muted-foreground text-sm">
            {t('loans:checkerTable.noPendingDisbursal')}
          </div>
        )
      )}

      <AlertDialog
        open={isDialogOpen}
        onOpenChange={open => {
          if (!isSubmitting) setIsDialogOpen(open)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('loans:disbursalDialog.title')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('loans:disbursalDialog.description', {
                count: selectedIds.length,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSubmitting}>
              {t('common:actions.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-green-600 hover:bg-green-700 text-white cursor-pointer"
              onClick={e => {
                e.preventDefault()
                void disburseLoans()
              }}
              disabled={isSubmitting}
            >
              {isSubmitting ? t('common:actions.loading') : t('loans:disburse')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default LoanDisbursal
