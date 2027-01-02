/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { useAccountBreadcrumbs } from '@/components/custom/breadcrumbs/accountBreadcrumbs'
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table'

const ViewGuarantors = () => {
  const { t } = useTranslation('loans')
  const breadcrumbs = useAccountBreadcrumbs({
    actionLabel: t('actionPages.titles.viewGuarantors'),
  })
  // placeholder values
  const leftRows = [
    { label: t('list.fields.disbursementDate'), value: '' },
    { label: t('list.fields.currency'), value: '' },
    { label: t('list.fields.loanOfficer'), value: '' },
    { label: t('list.fields.externalId'), value: '' },
  ]

  const rightRows = [
    { label: t('actionPages.fields.loanPurpose'), value: '' },
    { label: t('actionPages.fields.approvedAmount'), value: '' },
    { label: t('actionPages.fields.disburseAmount'), value: '' },
    { label: t('actionPages.fields.arrearsBy'), value: '' },
  ]

  return (
    <div className="min-h-screen px-6 py-10 bg-gray-50 dark:bg-zinc-900">
      {/* breadcrumbs */}
      <AppBreadCrumbs items={breadcrumbs} />

      {/* main card */}
      <div className="bg-white dark:bg-zinc-800 shadow-md rounded-lg p-6 max-w-5xl mx-auto">
        <h2 className="text-2xl font-semibold mb-4">
          {t('actionPages.titles.viewGuarantors')}
        </h2>

        {/* two-column table layout */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* left table */}
          <Table className="text-sm border rounded">
            <TableBody>
              {leftRows.map(r => (
                <TableRow key={r.label} className="border-b last:border-0">
                  <TableCell className="w-1/2 p-3">{r.label}</TableCell>
                  <TableCell className="p-3 bg-muted">{r.value}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {/* right table */}
          <Table className="text-sm border rounded">
            <TableBody>
              {rightRows.map(r => (
                <TableRow key={r.label} className="border-b last:border-0">
                  <TableCell className="w-1/2 p-3">{r.label}</TableCell>
                  <TableCell className="p-3 bg-muted">{r.value}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  )
}

export default ViewGuarantors
