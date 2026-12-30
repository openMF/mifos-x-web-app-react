/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faArrowDown, faArrowUp } from '@fortawesome/free-solid-svg-icons'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import AppSelect from '@/components/custom/select/AppSelect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { CurrencyApi, TellerCashManagementApi } from '@/fineract-api'
import { usePermissions } from '@/hooks/use-permissions'
import { formatDate } from '@/lib/date-utils'
import { getConfiguration } from '@/lib/fineract-openapi'

import {
  apiErrorMessage,
  formatCashAmount,
  formatCurrencyOptionLabel,
  isCashierTxnColumn,
  type CashierTransactionsSummary,
  type CurrencyOption,
} from './types'

const tellersApi = new TellerCashManagementApi(getConfiguration())
const currencyApi = new CurrencyApi(getConfiguration())

const PAGE_SIZE_OPTIONS = ['10', '25', '50']

const CashierTransactions = () => {
  const { id, cashierId } = useParams<{ id: string; cashierId: string }>()
  const location = useLocation()
  const { t, i18n } = useTranslation(['organization', 'common'])
  const resolvedLanguage = i18n.resolvedLanguage
  const navigate = useNavigate()
  const { can } = usePermissions()
  const preferredCurrency = (location.state as { currencyCode?: string } | null)
    ?.currencyCode
  const preferredCurrencyRef = useRef(preferredCurrency)
  preferredCurrencyRef.current = preferredCurrency

  const [currencies, setCurrencies] = useState<CurrencyOption[]>([])
  const [currencyCode, setCurrencyCode] = useState('')
  const [loadingCurrencies, setLoadingCurrencies] = useState(true)
  const [currencyError, setCurrencyError] = useState<string | null>(null)

  const [summary, setSummary] = useState<CashierTransactionsSummary | null>(
    null
  )
  const [summaryCurrency, setSummaryCurrency] = useState('')
  const [loadingTxns, setLoadingTxns] = useState(false)
  const [txnError, setTxnError] = useState<string | null>(null)
  const [filterText, setFilterText] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const requestSeqRef = useRef(0)
  const tRef = useRef(t)
  tRef.current = t

  // Load configured currencies once on mount / route change
  useEffect(() => {
    let cancelled = false
    setLoadingCurrencies(true)
    setCurrencyError(null)
    setSummary(null)
    setSummaryCurrency('')
    setTxnError(null)
    setFilterText('')
    setPage(1)

    currencyApi
      .retrieveCurrencies()
      .then(res => {
        if (cancelled) return
        const data = (res.data ?? {}) as {
          selectedCurrencyOptions?: CurrencyOption[]
        }
        const options = (data.selectedCurrencyOptions ?? []).filter(c =>
          Boolean(c.code)
        )
        setCurrencies(options)
        const matched = preferredCurrencyRef.current
          ? options.find(c => c.code === preferredCurrencyRef.current)?.code
          : undefined
        setCurrencyCode(matched ?? options[0]?.code ?? '')
      })
      .catch(err => {
        if (cancelled) return
        setCurrencies([])
        setCurrencyCode('')
        setCurrencyError(
          apiErrorMessage(
            err,
            tRef.current('cashiers.vault.errors.loadCurrencies')
          )
        )
      })
      .finally(() => {
        if (!cancelled) setLoadingCurrencies(false)
      })

    return () => {
      cancelled = true
    }
  }, [id, cashierId])

  // Load summary & transactions when currency / pagination / cashier changes
  useEffect(() => {
    const seq = ++requestSeqRef.current
    setTxnError(null)

    const tellerIdNum = Number(id)
    const cashierIdNum = Number(cashierId)
    if (
      !id ||
      !cashierId ||
      !Number.isInteger(tellerIdNum) ||
      tellerIdNum <= 0 ||
      !Number.isInteger(cashierIdNum) ||
      cashierIdNum <= 0
    ) {
      setSummary(null)
      setSummaryCurrency('')
      setLoadingTxns(false)
      setTxnError(tRef.current('cashiers.errors.load'))
      return
    }

    if (!currencyCode) {
      setSummary(null)
      setSummaryCurrency('')
      setLoadingTxns(false)
      return
    }

    setLoadingTxns(true)
    const offset = (page - 1) * pageSize

    tellersApi
      .getTransactionsWithSummaryForCashier(
        tellerIdNum,
        cashierIdNum,
        currencyCode,
        offset,
        pageSize
      )
      .then(res => {
        if (seq !== requestSeqRef.current) return
        setSummary((res.data ?? {}) as CashierTransactionsSummary)
        setSummaryCurrency(currencyCode)
      })
      .catch(err => {
        if (seq !== requestSeqRef.current) return
        setSummary(null)
        setSummaryCurrency('')
        setTxnError(
          apiErrorMessage(
            err,
            tRef.current('cashiers.vault.errors.loadTransactions')
          )
        )
      })
      .finally(() => {
        if (seq === requestSeqRef.current) setLoadingTxns(false)
      })
  }, [id, cashierId, currencyCode, page, pageSize])

  const currencySelectOptions = useMemo(
    () =>
      currencies
        .filter((c): c is { code: string } & CurrencyOption => Boolean(c.code))
        .map(c => ({
          id: c.code,
          name: formatCurrencyOptionLabel(c),
        })),
    [currencies]
  )

  const activeSummary =
    summary && summaryCurrency === currencyCode ? summary : null

  const selectedCurrencyDecimalPlaces = useMemo(
    () => currencies.find(c => c.code === currencyCode)?.decimalPlaces,
    [currencies, currencyCode]
  )

  const pageItems = useMemo(
    () => activeSummary?.cashierTransactions?.pageItems ?? [],
    [activeSummary]
  )
  const totalRecords =
    activeSummary?.cashierTransactions?.totalFilteredRecords ?? pageItems.length
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize))

  const filteredItems = useMemo(() => {
    const query = filterText.trim().toLowerCase()
    if (!query) return pageItems
    return pageItems.filter(row => {
      const dateStr = formatDate(row.txnDate, resolvedLanguage).toLowerCase()
      const typeStr = (row.txnType?.value ?? '').toLowerCase()
      const noteStr = (row.txnNote ?? '').toLowerCase()
      const amtStr = row.txnAmount != null ? String(row.txnAmount) : ''
      const formattedAmtStr = formatCashAmount(
        row.txnAmount,
        selectedCurrencyDecimalPlaces
      ).toLowerCase()
      return (
        dateStr.includes(query) ||
        typeStr.includes(query) ||
        noteStr.includes(query) ||
        amtStr.includes(query) ||
        formattedAmtStr.includes(query)
      )
    })
  }, [pageItems, filterText, resolvedLanguage, selectedCurrencyDecimalPlaces])

  const canAllocate = can('ALLOCATECASHTOCASHIER_TELLER')
  const canSettle = can('SETTLECASHFROMCASHIER_TELLER')

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('title'), href: '/organization' },
          {
            label: t('cashiers.breadcrumbs.tellers'),
            href: '/organization/tellers',
          },
          {
            label: t('cashiers.title'),
            href: `/organization/tellers/${id}/cashiers`,
          },
          {
            label: summary?.cashierName ?? cashierId ?? '',
            href: `/organization/tellers/${id}/cashiers/${cashierId}`,
            literal: true,
          },
          { label: t('cashiers.vault.transactions'), current: true },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <h1 className="text-2xl font-semibold">
          {t('cashiers.vault.transactions')}
        </h1>
        <div className="flex flex-wrap gap-3">
          {canAllocate && (
            <Button
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white cursor-pointer"
              onClick={() =>
                navigate(
                  `/organization/tellers/${id}/cashiers/${cashierId}/allocate`
                )
              }
            >
              <FontAwesomeIcon icon={faArrowUp} className="mr-2" />
              {t('cashiers.vault.allocateCash')}
            </Button>
          )}
          {canSettle && (
            <Button
              className="bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
              onClick={() =>
                navigate(
                  `/organization/tellers/${id}/cashiers/${cashierId}/settle`
                )
              }
            >
              <FontAwesomeIcon icon={faArrowDown} className="mr-2" />
              {t('cashiers.vault.settleCash')}
            </Button>
          )}
        </div>
      </div>

      {currencyError && (
        <div
          role="alert"
          className="mb-6 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {currencyError}
        </div>
      )}

      {activeSummary && (
        <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm p-6 mb-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div>
              <div className="text-zinc-500 dark:text-zinc-400">
                {t('cashiers.vault.branch')}
              </div>
              <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                {activeSummary.officeName || '—'}
              </div>
            </div>
            <div>
              <div className="text-zinc-500 dark:text-zinc-400">
                {t('cashiers.fields.teller')}
              </div>
              <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                {activeSummary.tellerName || '—'}
              </div>
            </div>
            <div>
              <div className="text-zinc-500 dark:text-zinc-400">
                {t('cashiers.fields.cashier')}
              </div>
              <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                {activeSummary.cashierName || '—'}
              </div>
            </div>
            <div>
              <div className="text-zinc-500 dark:text-zinc-400">
                {t('cashiers.vault.netCash')}
              </div>
              <div
                data-testid="cashier-net-cash"
                className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5"
              >
                {formatCashAmount(
                  activeSummary.netCash,
                  selectedCurrencyDecimalPlaces
                )}{' '}
                {summaryCurrency ? `[${summaryCurrency}]` : ''}
              </div>
            </div>
            <div>
              <div className="text-zinc-500 dark:text-zinc-400">
                {t('cashiers.vault.columns.allocation')}
              </div>
              <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                {formatCashAmount(
                  activeSummary.sumCashAllocation,
                  selectedCurrencyDecimalPlaces
                )}
              </div>
            </div>
            <div>
              <div className="text-zinc-500 dark:text-zinc-400">
                {t('cashiers.vault.columns.cashIn')}
              </div>
              <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                {formatCashAmount(
                  activeSummary.sumInwardCash,
                  selectedCurrencyDecimalPlaces
                )}
              </div>
            </div>
            <div>
              <div className="text-zinc-500 dark:text-zinc-400">
                {t('cashiers.vault.columns.cashOut')}
              </div>
              <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                {formatCashAmount(
                  activeSummary.sumOutwardCash,
                  selectedCurrencyDecimalPlaces
                )}
              </div>
            </div>
            <div>
              <div className="text-zinc-500 dark:text-zinc-400">
                {t('cashiers.vault.columns.settlement')}
              </div>
              <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                {formatCashAmount(
                  activeSummary.sumCashSettlement,
                  selectedCurrencyDecimalPlaces
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div className="space-y-2">
            <label
              htmlFor="cashier-txns-filter"
              className="text-sm font-medium"
            >
              {t('common:actions.filter')}
            </label>
            <Input
              id="cashier-txns-filter"
              placeholder={t('cashiers.vault.filterPlaceholder')}
              value={filterText}
              onChange={e => setFilterText(e.target.value)}
            />
          </div>

          <AppSelect
            selectLabel={t('cashiers.vault.currency')}
            selectPlaceholder={
              loadingCurrencies
                ? t('common:actions.loading')
                : currencySelectOptions.length
                  ? t('cashiers.vault.selectCurrency')
                  : t('cashiers.vault.noCurrencies')
            }
            selectValue={currencyCode}
            selectOnChange={val => {
              setCurrencyCode(val)
              setPage(1)
            }}
            selectOptions={currencySelectOptions}
            disabled={loadingCurrencies || currencySelectOptions.length === 0}
            selectClassname="w-full space-y-2"
          />

          <AppSelect
            selectLabel={t('cashiers.vault.itemsPerPage')}
            selectPlaceholder="10"
            selectValue={String(pageSize)}
            selectOnChange={val => {
              setPageSize(Number(val))
              setPage(1)
            }}
            selectOptions={PAGE_SIZE_OPTIONS.map(size => ({
              id: size,
              name: size,
            }))}
            selectClassname="w-full space-y-2"
          />
        </div>

        {txnError && (
          <div
            role="alert"
            className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300"
          >
            {txnError}
          </div>
        )}

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="px-4 py-3">
                {t('cashiers.vault.columns.date')}
              </TableHead>
              <TableHead className="px-4 py-3">
                {t('cashiers.vault.columns.transactions')}
              </TableHead>
              <TableHead className="px-4 py-3 text-right">
                {t('cashiers.vault.columns.allocation')}
              </TableHead>
              <TableHead className="px-4 py-3 text-right">
                {t('cashiers.vault.columns.cashIn')}
              </TableHead>
              <TableHead className="px-4 py-3 text-right">
                {t('cashiers.vault.columns.cashOut')}
              </TableHead>
              <TableHead className="px-4 py-3 text-right">
                {t('cashiers.vault.columns.settlement')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loadingTxns ? (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center">
                  {t('common:actions.loading')}
                </TableCell>
              </TableRow>
            ) : !currencyCode ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-8 text-center text-zinc-500 dark:text-zinc-400"
                >
                  {t('cashiers.vault.selectCurrencyPrompt')}
                </TableCell>
              </TableRow>
            ) : filteredItems.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-8 text-center text-zinc-500 dark:text-zinc-400"
                >
                  {filterText.trim() && pageItems.length > 0
                    ? t('cashiers.vault.noMatchingTransactionsOnPage')
                    : t('cashiers.vault.noTransactions')}
                </TableCell>
              </TableRow>
            ) : (
              filteredItems.map((row, idx) => (
                <TableRow key={row.id ?? `${row.txnType?.id ?? 'txn'}-${idx}`}>
                  <TableCell className="px-4 py-3">
                    {formatDate(row.txnDate, resolvedLanguage)}
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    <div className="font-medium">
                      {row.txnType?.value || '—'}
                    </div>
                    {row.txnNote && (
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        {row.txnNote}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    {isCashierTxnColumn(row.txnType, 'allocation')
                      ? formatCashAmount(
                          row.txnAmount,
                          selectedCurrencyDecimalPlaces
                        )
                      : '—'}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    {isCashierTxnColumn(row.txnType, 'cashIn')
                      ? formatCashAmount(
                          row.txnAmount,
                          selectedCurrencyDecimalPlaces
                        )
                      : '—'}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    {isCashierTxnColumn(row.txnType, 'cashOut')
                      ? formatCashAmount(
                          row.txnAmount,
                          selectedCurrencyDecimalPlaces
                        )
                      : '—'}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    {isCashierTxnColumn(row.txnType, 'settlement')
                      ? formatCashAmount(
                          row.txnAmount,
                          selectedCurrencyDecimalPlaces
                        )
                      : '—'}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        <div className="flex items-center justify-between pt-2 text-sm">
          <div className="text-zinc-500 dark:text-zinc-400">
            {t('cashiers.vault.pageInfo', {
              page,
              totalPages,
              total: totalRecords,
            })}
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page <= 1 || loadingTxns}
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className="cursor-pointer"
            >
              {t('common:actions.previous')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page >= totalPages || loadingTxns}
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              className="cursor-pointer"
            >
              {t('common:actions.next')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default CashierTransactions
