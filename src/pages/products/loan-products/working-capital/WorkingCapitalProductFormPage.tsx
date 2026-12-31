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
import WorkingCapitalProductForm from './WorkingCapitalProductForm'
import {
  clearedForClone,
  emptyForm,
  formFromProduct,
  type WorkingCapitalFormState,
} from './workingCapitalProductFormUtils'
import {
  getWorkingCapitalProductWithTemplate,
  getWorkingCapitalTemplate,
  type WorkingCapitalProductTemplate,
} from './workingCapitalProductsApi'

type Loaded = {
  key: string
  template?: WorkingCapitalProductTemplate
  initial?: WorkingCapitalFormState
  name?: string
  failed?: boolean
}

/**
 * Loads what the form starts from: the template for a new product, or the
 * product with its template for an edit (/:id/edit) or a clone (/:id/clone).
 */
const WorkingCapitalProductFormPage = ({
  mode,
}: {
  mode: 'create' | 'edit' | 'clone'
}) => {
  const { id } = useParams()
  const { t } = useTranslation('products')
  const { t: tc } = useTranslation('common')
  const key = `${mode}:${id ?? ''}`
  const [loaded, setLoaded] = useState<Loaded>({ key: '' })

  useEffect(() => {
    const controller = new AbortController()
    const load = async (): Promise<Loaded> => {
      if (mode === 'create') {
        const template = await getWorkingCapitalTemplate(controller.signal)
        return { key, template, initial: emptyForm(template) }
      }
      // The product's own template lacks the payment allocation options, so
      // the plain template fills in what it leaves out
      const [product, base] = await Promise.all([
        getWorkingCapitalProductWithTemplate(Number(id), controller.signal),
        getWorkingCapitalTemplate(controller.signal),
      ])
      const template = { ...base, ...product }
      const initial = formFromProduct(product, template)
      return {
        key,
        template,
        name: product.name,
        initial: mode === 'clone' ? clearedForClone(initial) : initial,
      }
    }
    load()
      .then(setLoaded)
      .catch(err => {
        if (controller.signal.aborted) return
        console.error('Failed to load the working capital product form', err)
        setLoaded({ key, failed: true })
      })
    return () => controller.abort()
  }, [mode, id, key])

  // Kept with the route it was loaded for, so another product never shows the last one
  const current = loaded.key === key ? loaded : undefined
  if (current?.failed)
    return (
      <p role="alert" className="p-10 text-center text-red-600">
        {t('workingCapitalProducts.form.loadFailed')}
      </p>
    )
  if (!current?.template || !current.initial)
    return <div className="p-10 text-center">{tc('status.loading')}</div>
  return (
    <WorkingCapitalProductForm
      key={key}
      mode={mode}
      template={current.template}
      initial={current.initial}
      productId={id ? Number(id) : undefined}
      productName={current.name}
    />
  )
}

export default WorkingCapitalProductFormPage
