/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import type { RouteSuccessState } from '@/components/custom/route-success-message/RouteSuccessMessage'
import { FloatingRatesApi, type FloatingRateRequest } from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import FloatingRateForm from './FloatingRateForm'

const floatingRateApi = new FloatingRatesApi(getConfiguration())

/** Creates a floating rate (POST /floatingrates), as in the Angular web app. */
const CreateFloatingRate = () => {
  const navigate = useNavigate()
  const { t } = useTranslation(['products', 'common'])

  const create = async (request: FloatingRateRequest) => {
    const res = await floatingRateApi.createFloatingRate(request)
    const id = res.data?.resourceId
    const state: RouteSuccessState = {
      successMessage: t('floatingRate.created'),
    }
    navigate(
      id ? `/products/floating-rates/${id}` : '/products/floating-rates',
      { state }
    )
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        items={[
          { label: t('common:nav.home'), href: '/home' },
          { label: t('title'), href: '/products' },
          { label: t('floatingRates'), href: '/products/floating-rates' },
          { label: t('common:actions.create'), current: true },
        ]}
      />

      <div className="bg-white dark:bg-zinc-900 rounded-md border p-8 shadow">
        <h2 className="text-2xl font-semibold mb-6">
          {t('floatingRate.createTitle')}
        </h2>
        <FloatingRateForm
          onSubmit={create}
          saveFailedMessage={t('floatingRate.errors.createFailed')}
        />
      </div>
    </div>
  )
}

export default CreateFloatingRate
