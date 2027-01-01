/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { captureTarget, type RequestTarget } from '@/lib/http-client'
import BreachForm from './BreachForm'
import { emptyBreachForm, formFromBreach } from './breachFormState'
import {
  getBreach,
  getBreachTemplate,
  type Breach,
  type BreachTemplate,
} from './breachesApi'

const PATH = '/products/breach-configurations'

type Loaded = {
  key?: string
  template?: BreachTemplate
  breach?: Breach
  target?: RequestTarget
  failed?: boolean
}

/** Creates a breach, or edits the one in the URL (/:id/edit) */
const BreachFormPage = () => {
  const { id } = useParams()
  const { t } = useTranslation('products')
  const { t: tc } = useTranslation('common')
  const key = id ?? 'create'
  // Kept with the route it was loaded for, so another breach never shows this one
  const [loaded, setLoaded] = useState<Loaded>({})

  useEffect(() => {
    const controller = new AbortController()
    const target = captureTarget()
    Promise.all([
      getBreachTemplate(controller.signal),
      id ? getBreach(Number(id), controller.signal) : undefined,
    ])
      .then(([template, breach]) => {
        if (!controller.signal.aborted)
          setLoaded({ key, template, breach, target })
      })
      .catch(err => {
        if (controller.signal.aborted) return
        console.error('Failed to load the breach form', err)
        setLoaded({ key, failed: true })
      })
    return () => controller.abort()
  }, [id, key])

  const current = loaded.key === key ? loaded : {}

  return (
    <div className="min-h-screen px-6 py-10 max-w-5xl mx-auto text-[15px]">
      <AppBreadCrumbs
        showTitle
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/products' },
          { label: t('breachConfigurations.title'), href: PATH },
          {
            label: id
              ? t('breachConfigurations.edit')
              : t('breachConfigurations.create'),
            current: true,
          },
        ]}
      />
      {current.failed ? (
        <p role="alert" className="p-10 text-center text-red-600">
          {t('breachConfigurations.form.loadFailed')}
        </p>
      ) : current.template && current.target ? (
        <BreachForm
          key={key}
          template={current.template}
          initial={
            current.breach ? formFromBreach(current.breach) : emptyBreachForm
          }
          breachId={current.breach?.id}
          target={current.target}
        />
      ) : (
        <div className="p-10 text-center">{tc('status.loading')}</div>
      )}
    </div>
  )
}

export default BreachFormPage
