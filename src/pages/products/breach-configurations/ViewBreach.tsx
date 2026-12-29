/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Pencil } from 'lucide-react'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { DataFieldGrid } from '@/components/custom/data-field-grid/DataFieldGrid'
import { Button } from '@/components/ui/button'
import { usePermissions } from '@/hooks/use-permissions'
import { getBreach, type Breach } from './breachesApi'
import { useBreachText } from './useBreachText'

const PATH = '/products/breach-configurations'

const ViewBreach = () => {
  const { id } = useParams()
  const { t } = useTranslation('products')
  const { t: tc } = useTranslation('common')
  const { can } = usePermissions()
  const text = useBreachText()
  // Kept with the id it was loaded for, so another breach never shows this one
  const [loaded, setLoaded] = useState<{
    id?: string
    breach?: Breach
    failed?: boolean
  }>({})

  useEffect(() => {
    const controller = new AbortController()
    getBreach(Number(id), controller.signal)
      .then(breach => {
        if (!controller.signal.aborted) setLoaded({ id, breach })
      })
      .catch(err => {
        if (controller.signal.aborted) return
        console.error('Failed to fetch breach', err)
        setLoaded({ id, failed: true })
      })
    return () => controller.abort()
  }, [id])

  const { breach, failed } = loaded.id === id ? loaded : {}

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/products' },
          { label: t('breachConfigurations.title'), href: PATH },
          { label: breach?.name ?? '…', current: true, literal: true },
        ]}
      />

      <div className="my-6 flex justify-between gap-3">
        <Button asChild variant="outline">
          <Link to={PATH}>
            <ArrowLeft /> {tc('actions.back')}
          </Link>
        </Button>
        {breach && can('UPDATE_WORKINGCAPITALBREACH') && (
          <Button
            asChild
            className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
          >
            <Link to={`${PATH}/${breach.id}/edit`}>
              <Pencil /> {tc('actions.edit')}
            </Link>
          </Button>
        )}
      </div>

      {failed ? (
        <p role="alert" className="p-10 text-center text-red-600">
          {t('breachConfigurations.view.loadFailed')}
        </p>
      ) : breach ? (
        <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm p-6">
          <DataFieldGrid
            fields={[
              {
                key: 'id',
                label: t('breachConfigurations.fields.id'),
                value: breach.id,
              },
              {
                key: 'name',
                label: t('breachConfigurations.fields.name'),
                value: breach.name,
                wide: true,
              },
              {
                key: 'frequency',
                label: t('breachConfigurations.fields.frequency'),
                value: text.count(breach.breachFrequency),
              },
              {
                key: 'frequencyType',
                label: t('breachConfigurations.fields.frequencyType'),
                value: text.frequencyType(breach.breachFrequencyType),
              },
              {
                key: 'calculationType',
                label: t('breachConfigurations.fields.calculationType'),
                value: text.calculationType(breach.breachAmountCalculationType),
              },
              {
                key: 'amount',
                label: t('breachConfigurations.fields.amount'),
                value: text.amount(breach.breachAmount),
              },
            ]}
          />
        </div>
      ) : (
        <div className="p-10 text-center">{tc('status.loading')}</div>
      )}
    </div>
  )
}

export default ViewBreach
