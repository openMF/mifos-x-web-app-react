/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import type { RouteSuccessState } from '@/components/custom/route-success-message/RouteSuccessMessage'
import {
  FloatingRatesApi,
  type FloatingRateData,
  type FloatingRateRequest,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import FloatingRateForm from './FloatingRateForm'

const floatingRateApi = new FloatingRatesApi(getConfiguration())

/**
 * Edits a floating rate and its rate periods (PUT /floatingrates/{id}), the
 * Edit page of the Angular web app.
 */
const EditFloatingRate = () => {
  const { id } = useParams()
  // A different rate needs fresh loading, error and form state.
  return <RateEditor key={id} id={id} />
}

const RateEditor = ({ id }: { id: string | undefined }) => {
  const navigate = useNavigate()
  const { t } = useTranslation(['products', 'common'])

  const [rate, setRate] = useState<FloatingRateData>()
  const [loadFailed, setLoadFailed] = useState(false)

  useEffect(() => {
    let active = true
    floatingRateApi
      .retrieveOne13(Number(id))
      .then(res => {
        if (active) setRate(res.data)
      })
      .catch(() => {
        if (active) setLoadFailed(true)
      })
    return () => {
      active = false
    }
  }, [id])

  const update = async (request: FloatingRateRequest) => {
    await floatingRateApi.updateFloatingRate(Number(id), request)
    const state: RouteSuccessState = {
      successMessage: t('floatingRate.updated'),
    }
    navigate(`/products/floating-rates/${id}`, { state })
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('title'), href: '/products' },
          { label: t('floatingRates'), href: '/products/floating-rates' },
          {
            label: rate?.name ?? `${id}`,
            href: `/products/floating-rates/${id}`,
          },
          { label: t('common:actions.edit'), current: true },
        ]}
      />

      <div className="bg-white dark:bg-zinc-900 rounded-md border p-8 shadow">
        <h2 className="text-2xl font-semibold mb-6">
          {t('floatingRate.editTitle')}
        </h2>
        {loadFailed ? (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {t('floatingRate.errors.loadFailed')}
          </p>
        ) : rate ? (
          <FloatingRateForm
            initial={rate}
            onSubmit={update}
            saveFailedMessage={t('floatingRate.errors.updateFailed')}
          />
        ) : (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {t('common:actions.loading')}
          </p>
        )}
      </div>
    </div>
  )
}

export default EditFloatingRate
