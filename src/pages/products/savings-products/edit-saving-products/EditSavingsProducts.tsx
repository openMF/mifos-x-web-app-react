/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import MultiStepForm from '@/components/custom/multi-step-form/MultiStepForm'
import SavingsProductDetailsStep from '../create-saving-products/create-saving-products-stepper/SavingsProductDetailsStep'
import SavingsProductCurrencyStep from '../create-saving-products/create-saving-products-stepper/SavingsProductCurrencyStep'
import SavingsProductTermsStep from '../create-saving-products/create-saving-products-stepper/SavingsProductTermsStep'
import SavingsProductChargesStep from '../create-saving-products/create-saving-products-stepper/SavingsProductChargesStep'
import SavingsProductAccountingStep from '../create-saving-products/create-saving-products-stepper/SavingsProductAccountingStep'
import {
  SavingsProductApi,
  type GetSavingsProductsTemplateResponse,
  type PostSavingsProductsRequest,
  type PutSavingsProductsProductIdRequest,
} from '@/fineract-api'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  accountingRuleChangeNeedsMappings,
  toSavingsProductForm,
  toSavingsProductUpdateRequest,
  validateSavingsProductCurrency,
  validateSavingsProductTerms,
} from '../create-saving-products/savings-product-payload'

const savingsProductApi = new SavingsProductApi(getConfiguration())

const EditSavingsProducts = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const viewPath = `/products/saving-products/${id}/general`
  const [template, setTemplate] = useState<GetSavingsProductsTemplateResponse>()
  const [formData, setFormData] = useState<PostSavingsProductsRequest>()
  const [productName, setProductName] = useState<string>()
  // The product the form holds. Until the product in the route has loaded, the form is
  // hidden, so values from the previous product can't be edited or saved to this one.
  const [loadedId, setLoadedId] = useState<string>()
  const [savedAccountingRule, setSavedAccountingRule] = useState<number>()
  const [savedInMultiplesOf, setSavedInMultiplesOf] = useState<number>()
  // The product this editor is open for; cleared when the user leaves it, so a save that
  // finishes afterwards doesn't redirect them back
  const activeId = useRef<string | undefined>(id)

  useEffect(() => {
    activeId.current = id
    return () => {
      activeId.current = undefined
    }
  }, [id])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string>()

  const isLoaded = loadedId !== undefined && loadedId === id
  // Hidden until the product in the route has loaded
  const editableForm = isLoaded ? formData : undefined

  // Load the product's current values and the template's options together
  useEffect(() => {
    // Set when the route moves to another product, so a late response for this one is dropped
    let ignore = false
    const fetchProduct = async () => {
      try {
        const [productResponse, templateResponse] = await Promise.all([
          savingsProductApi.retrieveOne27(Number(id)),
          savingsProductApi.retrieveTemplate20(),
        ])
        if (ignore) return
        const form = toSavingsProductForm(productResponse.data)
        setFormData(form)
        setSavedAccountingRule(form.accountingRule)
        setSavedInMultiplesOf(form.inMultiplesOf)
        setProductName(productResponse.data.name)
        setTemplate(templateResponse.data)
        setError(undefined)
        setLoadedId(id)
      } catch (err) {
        if (ignore) return
        console.error('Failed to fetch Savings Product', err)
        setError('Failed to load the savings product.')
      }
    }
    fetchProduct()
    return () => {
      ignore = true
    }
  }, [id])

  const handleSubmit = async () => {
    if (!editableForm) return
    if (
      accountingRuleChangeNeedsMappings(
        savedAccountingRule,
        editableForm.accountingRule
      )
    ) {
      setError(
        'Changing the accounting rule to Cash or Accrual needs GL account mappings, which this page cannot set yet. Keep the current rule or choose None.'
      )
      return
    }
    setIsLoading(true)
    setError(undefined)
    try {
      await savingsProductApi.update22(
        Number(loadedId),
        toSavingsProductUpdateRequest(
          editableForm,
          savedInMultiplesOf
        ) as unknown as PutSavingsProductsProductIdRequest
      )
      if (activeId.current !== loadedId) return
      navigate(`/products/saving-products/${loadedId}/general`)
    } catch (err) {
      console.error('Failed to update Savings Product', err)
      setError('Failed to update the savings product.')
    } finally {
      setIsLoading(false)
    }
  }

  const steps = editableForm
    ? [
        {
          title: 'Details',
          component: (
            <SavingsProductDetailsStep
              formData={editableForm}
              onChange={setFormData}
            />
          ),
        },
        {
          title: 'Currency',
          validate: () => validateSavingsProductCurrency(editableForm),
          component: (
            <SavingsProductCurrencyStep
              formData={editableForm}
              onChange={setFormData}
              template={template}
            />
          ),
        },
        {
          title: 'Terms',
          validate: () => validateSavingsProductTerms(editableForm),
          component: (
            <SavingsProductTermsStep
              formData={editableForm}
              onChange={setFormData}
              template={template}
            />
          ),
        },
        {
          title: 'Charges',
          component: (
            <SavingsProductChargesStep
              formData={editableForm}
              onChange={setFormData}
              template={template}
            />
          ),
        },
        {
          title: 'Accounting',
          component: (
            <SavingsProductAccountingStep
              formData={editableForm}
              onChange={setFormData}
              template={template}
            />
          ),
        },
      ]
    : []

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px] text-zinc-800 dark:text-zinc-200">
      <div className="mb-8">
        <AppBreadCrumbs
          items={[
            { label: 'Home', href: '/home' },
            { label: 'Products', href: '/products' },
            { label: 'Saving Products', href: '/products/saving-products' },
            { label: productName ?? 'View', href: viewPath },
            { label: 'Edit', current: true },
          ]}
        />
      </div>

      <div className="bg-white dark:bg-zinc-900 border rounded-md shadow-sm p-6">
        <h1 className="text-2xl font-semibold mb-10">Edit Savings Product</h1>
        {error && (
          <p role="alert" className="mb-6 text-sm text-red-600">
            {error}
          </p>
        )}
        {editableForm && (
          <MultiStepForm
            prefix="SAVINGS PRODUCT"
            steps={steps}
            onSubmit={handleSubmit}
            onCancel={() => navigate(viewPath)}
            isLoading={isLoading}
          />
        )}
      </div>
    </div>
  )
}

export default EditSavingsProducts
