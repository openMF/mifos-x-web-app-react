/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useNavigate, useParams } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faPenToSquare } from '@fortawesome/free-solid-svg-icons'
import { OfficesApi, type GetOfficesResponse } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import { formatDate } from '@/lib/date-utils'
import { datatableErrorMessage } from '@/lib/datatables-api'

import EntityDatatableTab from '@/components/datatables/EntityDatatableTab'
import { useEntityDatatables } from '@/components/datatables/useEntityDatatables'

const officesApi = new OfficesApi(getConfiguration())

/** Fineract sends the parent office; the generated type leaves it out (ISSUES.md) */
type OfficeWithParent = GetOfficesResponse & {
  parentId?: number | null
  parentName?: string | null
}

const ViewOffices = () => {
  const navigate = useNavigate()
  const { id } = useParams()
  const { t } = useTranslation(['organization', 'common'])
  const [office, setOffice] = useState<OfficeWithParent>()
  const [error, setError] = useState<string | null>(null)
  const datatables = useEntityDatatables('m_office')

  // fetch office details
  useEffect(() => {
    const officeId = Number(id)
    // a path like /organization/offices/import would otherwise request /offices/NaN
    if (!Number.isInteger(officeId) || officeId <= 0) {
      setError(t('common:errors.notFound'))
      return
    }
    setError(null)
    const fetchOffice = async () => {
      try {
        const res = await officesApi.retrieveOffice(officeId)
        setOffice(res.data)
      } catch (err) {
        console.error('Failed to fetch office', err)
        setError(datatableErrorMessage(err) ?? t('common:errors.generic'))
      }
    }
    fetchOffice()
  }, [id, t])

  if (error)
    return (
      <div role="alert" className="p-10 text-center text-red-700">
        {error}
      </div>
    )

  if (!office)
    return <div className="p-10 text-center">{t('common:actions.loading')}</div>

  return (
    <div className="min-h-screen px-6 py-10 bg-gray-50 dark:bg-zinc-900">
      <AppBreadCrumbs
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('title'), href: '/organization' },
          { label: t('offices.title'), href: '/organization/offices' },
          { label: `${office.id}`, current: true },
        ]}
      />

      <div className="bg-white dark:bg-zinc-800 shadow-md rounded-lg p-8 max-w-2xl mx-auto">
        {/* edit button */}
        <div className="flex max-w-2xl mx-auto mb-6 gap-4">
          <Button
            className="bg-[#1074b9] hover:bg-[#1074c9] cursor-pointer text-white"
            onClick={() => navigate(`/organization/offices/${office.id}/edit`)}
          >
            <FontAwesomeIcon icon={faPenToSquare} className="mr-2" />
            {t('common:actions.edit')}
          </Button>
        </div>

        <h2 className="text-xl font-semibold mb-6 text-zinc-800 dark:text-zinc-100">
          {t('offices.manageOffice')}
        </h2>

        {/* office details */}
        <div className="grid grid-cols-2 gap-y-5 text-sm text-zinc-700 dark:text-zinc-200">
          <div className="font-medium">{t('offices.fields.parent')}</div>
          <div>{office.parentName || '—'}</div>

          <div className="font-medium">{t('offices.fields.openingDate')}</div>
          <div>{formatDate(office.openingDate)}</div>

          <div className="font-medium">{t('offices.fields.nameDecorated')}</div>
          <div>{office.nameDecorated || '—'}</div>

          <div className="font-medium">{t('offices.fields.externalId')}</div>
          <div>{office.externalId || '—'}</div>
        </div>

        {/*
          Rendered inline rather than as a tab: this page has no tab bar or
          outlet of its own, and giving it one to hang the data tables off
          would rework the office view for no gain here.
        */}
        {datatables.length > 0 && (
          <div className="mt-10 flex flex-col gap-8 border-t border-zinc-200 dark:border-zinc-700 pt-8">
            {datatables.map(datatable => (
              <EntityDatatableTab
                key={datatable.name}
                entityId={office.id}
                datatableName={datatable.name}
                heading={datatable.label}
              />
            ))}
          </div>
        )}

        {/* back button */}
        <div className="flex justify-center mt-8">
          <Button
            variant="outline"
            className="w-28 cursor-pointer"
            onClick={() => navigate('/organization/offices')}
          >
            {t('common:actions.back')}
          </Button>
        </div>
      </div>
    </div>
  )
}

export default ViewOffices
