/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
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
import { BatchAPIApi, ClientApi, type ClientData } from '@/fineract-api'
import { businessDateInputValue } from '@/lib/business-date'
import { inputToFineractDate } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  buildCheckerBatchRequests,
  getApiErrorMessage,
  getBatchErrorMessage,
  matchesNameFilter,
  reconcileSelectedIds,
  toggleSelectAll,
} from '../checker-batch-utils'

const clientsApi = new ClientApi(getConfiguration())
const batchApi = new BatchAPIApi(getConfiguration())

const ClientApproval = () => {
  const { t } = useTranslation(['clients', 'common'])
  const navigate = useNavigate()
  const [filter, setFilter] = useState('')
  const [selected, setSelected] = useState<number[]>([])
  const [groupedClients, setGroupedClients] = useState<
    Record<string, ClientData[]>
  >({})
  const [hasClients, setHasClients] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<'load' | 'refresh' | null>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error'
    message: string
  } | null>(null)
  const fetchIdRef = useRef(0)
  /** The current filter, so a reload can read it without depending on it. */
  const filterRef = useRef('')

  const fetchData = useCallback(
    async (isRefresh = false): Promise<boolean> => {
      const fetchId = ++fetchIdRef.current
      setIsLoading(true)
      setLoadError(null)
      try {
        const res = await clientsApi.retrieveAll21(
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          'PENDING',
          undefined,
          undefined,
          1000
        )
        if (fetchId !== fetchIdRef.current) return false

        const pageItems = res.data.pageItems ?? []
        const grouped = pageItems.reduce(
          (acc: Record<string, ClientData[]>, client) => {
            const group =
              client.officeName || t('clients:checkerTable.unassigned')
            if (!acc[group]) acc[group] = []
            acc[group].push(client)
            return acc
          },
          {}
        )

        setSelected(prev =>
          reconcileSelectedIds(
            prev,
            pageItems
              .filter(client =>
                matchesNameFilter(client.displayName, filterRef.current)
              )
              .map(client => client.id)
          )
        )
        setGroupedClients(grouped)
        setHasClients(pageItems.length > 0)
        return true
      } catch (err) {
        if (fetchId !== fetchIdRef.current) return false
        console.error('Error fetching clients:', err)
        setGroupedClients({})
        setHasClients(false)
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

  /** Rows the new filter hides are unticked, so an action never includes them. */
  const handleFilterChange = (value: string) => {
    setFilter(value)
    filterRef.current = value
    const visibleIds = Object.values(groupedClients)
      .flat()
      .filter(client => matchesNameFilter(client.displayName, value))
      .map(client => client.id)
    setSelected(prev => reconcileSelectedIds(prev, visibleIds))
  }

  const toggle = (id: number) => {
    setSelected(prev =>
      prev.includes(id) ? prev.filter(v => v !== id) : [...prev, id]
    )
  }

  const masterToggle = (clients: ClientData[]) => {
    const visibleIds = clients.map(c => c.id)
    setSelected(prev => toggleSelectAll(prev, visibleIds))
  }

  const handleApprove = async () => {
    if (selected.length === 0) return

    setIsSubmitting(true)
    setFeedback(null)
    setLoadError(null)
    const fallbackError = t('clients:errors.failedApproveClients')

    try {
      const businessDate = await businessDateInputValue()
      const activationDate = inputToFineractDate(businessDate)
      const batchPayload = buildCheckerBatchRequests(
        selected,
        'client-approve',
        activationDate
      )
      const response = await batchApi.handleBatchRequests(batchPayload, true)
      const batchError = getBatchErrorMessage(response.data, fallbackError)
      if (batchError) {
        setFeedback({ type: 'error', message: batchError })
        void fetchData(true)
        return
      }

      setFeedback({
        type: 'success',
        message: t('clients:success.clientsApproved'),
      })
      setSelected([])
      await fetchData(true)
    } catch (error) {
      console.error('Batch approval failed:', error)
      setFeedback({
        type: 'error',
        message: getApiErrorMessage(error, fallbackError),
      })
    } finally {
      setIsSubmitting(false)
      setIsDialogOpen(false)
    }
  }

  const filteredGroups = Object.keys(groupedClients)
    .map(group => ({
      group,
      clients: groupedClients[group].filter(client =>
        matchesNameFilter(client.displayName, filter)
      ),
    }))
    .filter(({ clients }) => clients.length > 0)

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
              ? t('clients:errors.failedRefreshClients')
              : t('clients:errors.failedLoadClients')}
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
      ) : hasClients ? (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <Input
              placeholder={t('clients:checkerTable.filterByName')}
              value={filter}
              onChange={e => handleFilterChange(e.target.value)}
              className="sm:w-1/2"
            />
            <Button
              type="button"
              className="bg-green-600 hover:bg-green-700 text-white transition-all cursor-pointer"
              disabled={selected.length === 0 || isSubmitting}
              onClick={() => setIsDialogOpen(true)}
            >
              {t('common:actions.approve')}
            </Button>
          </div>

          {filteredGroups.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              {t('clients:checkerTable.noMatchingClients')}
            </div>
          ) : (
            filteredGroups.map(({ group, clients }) => (
              <div key={group} className="space-y-4">
                <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-200">
                  {group}
                </h3>

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>
                        <Checkbox
                          checked={
                            clients.length > 0 &&
                            clients.every(c => selected.includes(c.id!))
                          }
                          onCheckedChange={() => masterToggle(clients)}
                        />
                      </TableHead>
                      <TableHead>{t('clients:table.name')}</TableHead>
                      <TableHead>{t('clients:table.accountNo')}</TableHead>
                      <TableHead>{t('clients:checkerTable.staff')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {clients.map(client =>
                      client.id ? (
                        <TableRow
                          key={client.id}
                          className="hover:bg-muted/50 cursor-pointer"
                        >
                          <TableCell>
                            <Checkbox
                              checked={selected.includes(client.id)}
                              onCheckedChange={() => toggle(client.id!)}
                            />
                          </TableCell>
                          <TableCell
                            onClick={() => navigate(`/clients/${client.id}`)}
                          >
                            {client.displayName}
                          </TableCell>
                          <TableCell
                            onClick={() => navigate(`/clients/${client.id}`)}
                          >
                            {client.accountNo}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {client.staffName ?? '-'}
                          </TableCell>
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
            {t('clients:pending.noPendingClients')}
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
              {t('clients:approvalDialog.title')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('clients:approvalDialog.description', {
                count: selected.length,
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
                void handleApprove()
              }}
              disabled={isSubmitting}
            >
              {isSubmitting
                ? t('common:actions.loading')
                : t('common:actions.approve')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default ClientApproval
