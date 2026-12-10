/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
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
  toSavingsProductForm,
  toSavingsProductRequest,
} from '../create-saving-products/savings-product-payload'

const savingsProductApi = new SavingsProductApi(getConfiguration())

const EditSavingsProducts = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const viewPath = `/products/saving-products/${id}/general`
  const [template, setTemplate] = useState<GetSavingsProductsTemplateResponse>()
  const [formData, setFormData] = useState<PostSavingsProductsRequest>()
  const [productName, setProductName] = useState<string>()
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string>()

  // Load the product's current values and the template's options together
  useEffect(() => {
    const fetchProduct = async () => {
      try {
        const [productResponse, templateResponse] = await Promise.all([
          savingsProductApi.retrieveOne27(Number(id)),
          savingsProductApi.retrieveTemplate20(),
        ])
        setFormData(toSavingsProductForm(productResponse.data))
        setProductName(productResponse.data.name)
        setTemplate(templateResponse.data)
      } catch (err) {
        console.error('Failed to fetch Savings Product', err)
        setError('Failed to load the savings product.')
      }
    }
    fetchProduct()
  }, [id])

  const handleSubmit = async () => {
    if (!formData) return
    setIsLoading(true)
    setError(undefined)
    try {
      await savingsProductApi.update22(
        Number(id),
        toSavingsProductRequest(
          formData
        ) as unknown as PutSavingsProductsProductIdRequest
      )
      navigate(viewPath)
    } catch (err) {
      console.error('Failed to update Savings Product', err)
      setError('Failed to update the savings product.')
    } finally {
      setIsLoading(false)
    }
  }

  const steps = formData
    ? [
        {
          title: 'Details',
          component: (
            <SavingsProductDetailsStep
              formData={formData}
              onChange={setFormData}
            />
          ),
        },
        {
          title: 'Currency',
          component: (
            <SavingsProductCurrencyStep
              formData={formData}
              onChange={setFormData}
              template={template}
            />
          ),
        },
        {
          title: 'Terms',
          component: (
            <SavingsProductTermsStep
              formData={formData}
              onChange={setFormData}
              template={template}
            />
          ),
        },
        {
          title: 'Charges',
          component: (
            <SavingsProductChargesStep
              formData={formData}
              onChange={setFormData}
              template={template}
            />
          ),
        },
        {
          title: 'Accounting',
          component: (
            <SavingsProductAccountingStep
              formData={formData}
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
        {formData && (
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
