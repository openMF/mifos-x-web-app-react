/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type FormEvent,
} from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { businessDateInputValue } from '@/lib/business-date'
import { datatableErrorMessage } from '@/lib/datatables-api'
import {
  captureTarget,
  isCurrentTarget,
  type RequestTarget,
} from '@/lib/http-client'
import { validateDividend, type DividendForm } from './dividendForm'
import {
  createDividend,
  getDividendProduct,
  hasNoEligibleShares,
  type DividendProduct,
} from './dividendsApi'

type Loaded = {
  product: DividendProduct
  today: string
  /** Where the product was loaded from, the only place to save to */
  target: RequestTarget
}

const DividendFormPage = ({ productId }: { productId: number }) => {
  const navigate = useNavigate()
  const { t } = useTranslation('products')
  const { t: tc } = useTranslation('common')
  const formId = useId()
  const [loaded, setLoaded] = useState<Loaded | 'failed' | null>(null)
  const [form, setForm] = useState<DividendForm>({
    startDate: '',
    endDate: '',
    amount: '',
  })
  // Errors show once Submit has been tried, then follow the typing
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  // A save that finishes after Cancel must not navigate
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const target = captureTarget()
    Promise.all([
      getDividendProduct(productId, controller.signal),
      businessDateInputValue(),
    ])
      .then(([product, today]) => {
        if (!controller.signal.aborted) setLoaded({ product, today, target })
      })
      .catch(() => {
        if (controller.signal.aborted) return
        console.error('Failed to load the share product')
        setLoaded('failed')
      })
    return () => controller.abort()
  }, [productId])

  const productPath = `/products/share-products/${productId}`
  const listPath = `${productPath}/dividends`
  const ready = loaded && loaded !== 'failed' ? loaded : null
  const currency = ready?.product.currency
  const errors =
    ready && submitted ? validateDividend(form, currency, ready.today) : {}

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!ready || saving) return
    setSubmitted(true)
    setSaveError(null)
    if (Object.keys(validateDividend(form, currency, ready.today)).length > 0)
      return
    // Another tab signed in to another tenant, where the id is another product
    if (!isCurrentTarget(ready.target)) {
      setSaveError(t('breachConfigurations.tenantChanged'))
      return
    }
    setSaving(true)
    try {
      const created = await createDividend(productId, {
        dividendPeriodStartDate: form.startDate,
        dividendPeriodEndDate: form.endDate,
        dividendAmount: form.amount.trim(),
      })
      if (mounted.current)
        navigate(listPath, {
          state: {
            successMessage: t(
              created ? 'shareDividends.created' : 'shareDividends.queued'
            ),
          },
        })
    } catch (error) {
      console.error('Failed to create the dividend')
      setSaveError(
        hasNoEligibleShares(error)
          ? t('shareDividends.errors.noEligibleShares')
          : (datatableErrorMessage(error) ?? t('shareDividends.saveFailed'))
      )
      setSaving(false)
    }
  }

  const field = (
    name: keyof DividendForm,
    label: string,
    attributes: ComponentProps<'input'>
  ) => {
    const id = `${formId}-${name}`
    const error = errors[name]
    return (
      <div className="space-y-2">
        <Label htmlFor={id}>{label}*</Label>
        <Input
          id={id}
          value={form[name]}
          disabled={saving}
          aria-required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={e => {
            const { value } = e.target
            setSaveError(null)
            setForm(current => ({ ...current, [name]: value }))
          }}
          {...attributes}
        />
        {error && (
          <p id={`${id}-error`} role="alert" className="text-sm text-red-600">
            {t(`shareDividends.errors.${error}`, {
              decimals: currency?.decimalPlaces,
              multiple: currency?.inMultiplesOf,
            })}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-5xl mx-auto text-[15px]">
      <AppBreadCrumbs
        showTitle
        items={[
          { label: tc('nav.home'), href: '/home' },
          { label: t('title'), href: '/products' },
          { label: t('shareProducts'), href: '/products/share-products' },
          {
            label: ready?.product.name ?? String(productId),
            href: productPath,
          },
          { label: t('shareDividends.title'), href: listPath },
          { label: t('shareDividends.create'), current: true },
        ]}
      />

      {loaded === 'failed' && (
        <p role="alert" className="p-10 text-center text-red-600">
          {t('viewShareProduct.errors.load')}
        </p>
      )}
      {loaded === null && (
        <div className="p-10 text-center">{tc('status.loading')}</div>
      )}
      {ready && (
        <form
          noValidate
          onSubmit={submit}
          className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm p-6 space-y-6"
        >
          <div className="grid gap-6 md:grid-cols-2">
            {field('startDate', t('shareDividends.fields.startDate'), {
              type: 'date',
              max: ready.today,
            })}
            {field('endDate', t('shareDividends.fields.endDate'), {
              type: 'date',
              max: ready.today,
            })}
            {field(
              'amount',
              currency?.code
                ? `${t('shareDividends.fields.amount')} (${currency.code})`
                : t('shareDividends.fields.amount'),
              { inputMode: 'decimal' }
            )}
          </div>

          {saveError && (
            <p role="alert" className="text-sm text-red-600">
              {saveError}
            </p>
          )}

          <div className="flex justify-center gap-4">
            <Button asChild variant="outline">
              <Link to={listPath}>{tc('actions.cancel')}</Link>
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="bg-[#1074b9] hover:bg-[#1074c9] text-white"
            >
              {saving ? tc('actions.saving') : tc('actions.submit')}
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}

/** Starts a dividend for the share product in the URL */
const CreateShareProductDividend = () => {
  const { id } = useParams()
  return <DividendFormPage key={id} productId={Number(id)} />
}

export default CreateShareProductDividend
