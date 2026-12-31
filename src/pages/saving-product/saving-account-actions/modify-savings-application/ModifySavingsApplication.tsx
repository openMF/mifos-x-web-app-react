/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import AppSelect from '@/components/custom/select/AppSelect'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { useRequestTarget } from '@/hooks/use-request-target'
import fineract from '@/lib/axios'
import { datatableErrorMessage } from '@/lib/datatables-api'
import {
  ErrorMessage,
  LoanActionLayout,
} from '@/pages/loans/loans-view/loan-view-components'

import { useSavingsAccountPath } from '../useSavingsAccountPath'
import { useSavingsActionBreadcrumbs } from '../useSavingsActionBreadcrumbs'
import {
  buildModifyPayload,
  termsFrom,
  validationError,
  valuesFromAccount,
  type SavingsApplicationSource,
  type SavingsApplicationValues,
} from './savings-application-form'

type Option = { id?: number; value?: string; name?: string }

type Account = SavingsApplicationSource & {
  id?: number
  status?: { value?: string; submittedAndPendingApproval?: boolean }
  currency?: { code?: string; decimalPlaces?: number }
}

/** GET /savingsaccounts/template for the account's client or group and product */
type Template = SavingsApplicationSource & {
  currency?: { code?: string; decimalPlaces?: number }
  productOptions?: Array<{ id: number; name: string }>
  fieldOfficerOptions?: Array<{ id: number; displayName: string }>
  interestCompoundingPeriodTypeOptions?: Option[]
  interestPostingPeriodTypeOptions?: Option[]
  interestCalculationTypeOptions?: Option[]
  interestCalculationDaysInYearTypeOptions?: Option[]
  lockinPeriodFrequencyTypeOptions?: Option[]
}

/** The fields the form labels: its values, and the currency it shows */
type FieldName = keyof SavingsApplicationValues | 'currency' | 'decimalPlaces'

/** The field officer choice that leaves the application unassigned */
const NO_OFFICER = 'none'

const toOptions = (options?: Option[]) =>
  (options ?? []).map(o => ({
    id: String(o.id),
    name: o.value ?? o.name ?? '',
  }))

const Field = ({
  label,
  htmlFor,
  children,
}: {
  label: string
  htmlFor?: string
  children: ReactNode
}) => (
  <div className="space-y-2">
    <Label htmlFor={htmlFor}>{label}</Label>
    {children}
  </div>
)

const CheckField = ({
  id,
  label,
  checked,
  onChange,
}: {
  id: string
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) => (
  <div className="flex items-center gap-3">
    <Checkbox
      id={id}
      checked={checked}
      onCheckedChange={v => onChange(v === true)}
    />
    <Label htmlFor={id}>{label}</Label>
  </div>
)

/**
 * Savings account > Modify Application: changes a savings application that
 * is submitted and pending approval, with the details and terms of the
 * Angular web app's edit page. Choosing another product fills in that
 * product's terms. The charges are changed on the Charges tab.
 */
const ModifySavingsApplication = () => {
  const { accountId } = useParams()
  // keyed by account, so one application's values can't be submitted to
  // another when the route moves to a different account
  return <ModifySavingsApplicationPage key={accountId} />
}

const ModifySavingsApplicationPage = () => {
  const { t } = useTranslation('savings')
  const title = t('menu.modifyApplication')
  const breadcrumbs = useSavingsActionBreadcrumbs(title)
  const { accountId } = useParams()
  const navigate = useNavigate()
  const accountPath = useSavingsAccountPath()

  const { targetChanged, isSameTarget } = useRequestTarget()

  const [account, setAccount] = useState<Account | null>(null)
  const [template, setTemplate] = useState<Template | null>(null)
  const [values, setValues] = useState<SavingsApplicationValues | null>(null)
  // Fineract's message, or which load failed: translated when shown, so a
  // language change doesn't reload the application and lose the edits
  const [loadError, setLoadError] = useState<{
    message?: string
    fallback: 'load' | 'options'
  } | null>(null)
  const [saving, setSaving] = useState(false)
  const [changingProduct, setChangingProduct] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // only the latest product choice may fill in the terms
  const productRequest = useRef(0)

  // false once the user moved on, so a late save doesn't take them back
  const shown = useRef(true)
  useEffect(() => {
    shown.current = true
    return () => {
      shown.current = false
    }
  }, [])

  /** A field's label, with * when it is required */
  const label = (field: FieldName, required = false) =>
    `${t(`modify.fields.${field}`)}${required ? '*' : ''}`

  const owner = account?.groupId
    ? { groupId: account.groupId }
    : { clientId: account?.clientId }

  // the application, filled into the form as it was submitted
  useEffect(() => {
    if (!accountId || !isSameTarget()) return
    let active = true
    fineract
      .get<Account>(`v1/savingsaccounts/${accountId}`)
      .then(res => {
        if (!active) return
        setAccount(res.data)
        setValues(valuesFromAccount(res.data))
      })
      .catch(e => {
        if (active)
          setLoadError({
            message: datatableErrorMessage(e) ?? undefined,
            fallback: 'load',
          })
      })
    return () => {
      active = false
    }
  }, [accountId, isSameTarget])

  // the options for the application's product: products, field officers
  // and terms; changeProduct loads them for another product
  useEffect(() => {
    const productId = account?.savingsProductId
    if (!account || !productId || !isSameTarget()) return
    let active = true
    fineract
      .get<Template>('v1/savingsaccounts/template', {
        params: account.groupId
          ? { groupId: account.groupId, productId }
          : { clientId: account.clientId, productId },
      })
      .then(res => {
        if (active) setTemplate(res.data)
      })
      .catch(e => {
        if (active)
          setLoadError({
            message: datatableErrorMessage(e) ?? undefined,
            fallback: 'options',
          })
      })
    return () => {
      active = false
    }
  }, [account, isSameTarget])

  const update = (patch: Partial<SavingsApplicationValues>) => {
    setValues(prev => (prev ? { ...prev, ...patch } : prev))
    setError(null)
  }

  // another product brings its own terms, and the field officer is chosen
  // again. Submit waits for it, and a later choice wins over an earlier one.
  const changeProduct = async (id: string) => {
    if (!account || !values || id === values.productId) return
    if (!isSameTarget()) return
    const request = ++productRequest.current
    setChangingProduct(true)
    setError(null)
    try {
      const res = await fineract.get<Template>('v1/savingsaccounts/template', {
        params: account.groupId
          ? { groupId: account.groupId, productId: id }
          : { clientId: account.clientId, productId: id },
      })
      if (request !== productRequest.current) return
      setTemplate(res.data)
      // merged into the current values, so edits made meanwhile are kept
      setValues(prev =>
        prev
          ? {
              ...prev,
              productId: id,
              fieldOfficerId: '',
              ...termsFrom(res.data),
            }
          : prev
      )
    } catch (e) {
      if (request !== productRequest.current) return
      setError(datatableErrorMessage(e) ?? t('modify.errors.options'))
    } finally {
      if (request === productRequest.current) setChangingProduct(false)
    }
  }

  const isPending = Boolean(
    account?.status?.submittedAndPendingApproval ||
    account?.status?.value === 'Submitted and pending approval'
  )
  const back = () => navigate(`${accountPath}/general`)

  const submit = async () => {
    if (!values || !accountId || changingProduct) return
    const invalid = validationError(values)
    if (invalid) {
      setError(
        t(`modify.errors.${invalid.rule}`, { field: label(invalid.field) })
      )
      return
    }
    if (!isSameTarget()) return
    setSaving(true)
    setError(null)
    try {
      await fineract.put(
        `v1/savingsaccounts/${accountId}`,
        buildModifyPayload(values, owner)
      )
      // the account's page would open in the other target: the warning stays
      if (isSameTarget() && shown.current) back()
    } catch (e) {
      setError(datatableErrorMessage(e) ?? t('modify.errors.save'))
    } finally {
      setSaving(false)
    }
  }

  const backButton = (
    <div className="flex justify-end">
      <Button variant="outline" onClick={back}>
        {t('buttons.back')}
      </Button>
    </div>
  )

  // no way back to the account from here: its id belongs to the other target
  if (targetChanged)
    return (
      <LoanActionLayout title={title} breadcrumbs={breadcrumbs}>
        <ErrorMessage>{t('view.targetChanged')}</ErrorMessage>
      </LoanActionLayout>
    )

  if (loadError)
    return (
      <LoanActionLayout title={title} breadcrumbs={breadcrumbs}>
        <ErrorMessage>
          {loadError.message ?? t(`modify.errors.${loadError.fallback}`)}
        </ErrorMessage>
        {backButton}
      </LoanActionLayout>
    )

  if (!account || !values || !template)
    return (
      <LoanActionLayout title={title} breadcrumbs={breadcrumbs}>
        <p className="text-sm text-zinc-500">{t('view.loading')}</p>
      </LoanActionLayout>
    )

  if (!isPending)
    return (
      <LoanActionLayout title={title} breadcrumbs={breadcrumbs}>
        <ErrorMessage>{t('modify.notPending')}</ErrorMessage>
        {backButton}
      </LoanActionLayout>
    )

  const currency = template.currency ?? account.currency
  const selectClass = 'w-full space-y-2'

  return (
    <LoanActionLayout title={title} breadcrumbs={breadcrumbs}>
      <h3 className="text-lg font-medium">{t('modify.details')}</h3>
      <AppSelect
        selectLabel={label('productId', true)}
        selectRequired
        selectPlaceholder={t('modify.placeholders.product')}
        selectValue={values.productId}
        selectOnChange={changeProduct}
        selectOptions={(template.productOptions ?? []).map(p => ({
          id: String(p.id),
          name: p.name,
        }))}
        selectClassname={selectClass}
        disabled={saving}
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field
          label={label('submittedOnDate', true)}
          htmlFor="modify-submitted-on"
        >
          <Input
            id="modify-submitted-on"
            aria-required="true"
            type="date"
            value={values.submittedOnDate}
            onChange={e => update({ submittedOnDate: e.target.value })}
          />
        </Field>
        <Field label={label('externalId')} htmlFor="modify-external-id">
          <Input
            id="modify-external-id"
            maxLength={100}
            value={values.externalId}
            onChange={e => update({ externalId: e.target.value })}
          />
        </Field>
      </div>
      <AppSelect
        selectLabel={label('fieldOfficerId')}
        selectPlaceholder={t('modify.placeholders.noFieldOfficer')}
        selectValue={values.fieldOfficerId || NO_OFFICER}
        selectOnChange={id =>
          update({ fieldOfficerId: id === NO_OFFICER ? '' : id })
        }
        selectOptions={[
          { id: NO_OFFICER, name: t('modify.placeholders.noFieldOfficer') },
          ...(template.fieldOfficerOptions ?? []).map(o => ({
            id: String(o.id),
            name: o.displayName,
          })),
        ]}
        selectClassname={selectClass}
      />

      <Separator />
      <h3 className="text-lg font-medium">{t('modify.terms')}</h3>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label={label('currency')}>
          <p className="py-2">{currency?.code ?? '—'}</p>
        </Field>
        <Field label={label('decimalPlaces')}>
          <p className="py-2">{currency?.decimalPlaces ?? '—'}</p>
        </Field>
        <Field
          label={label('nominalAnnualInterestRate', true)}
          htmlFor="modify-interest"
        >
          <Input
            id="modify-interest"
            aria-required="true"
            type="number"
            min="0"
            step="0.01"
            value={values.nominalAnnualInterestRate}
            onChange={e =>
              update({ nominalAnnualInterestRate: e.target.value })
            }
          />
        </Field>
        <AppSelect
          selectLabel={label('interestCompoundingPeriodType', true)}
          selectRequired
          selectPlaceholder={t('modify.placeholders.period')}
          selectValue={values.interestCompoundingPeriodType}
          selectOnChange={id => update({ interestCompoundingPeriodType: id })}
          selectOptions={toOptions(
            template.interestCompoundingPeriodTypeOptions
          )}
          selectClassname={selectClass}
        />
        <AppSelect
          selectLabel={label('interestPostingPeriodType', true)}
          selectRequired
          selectPlaceholder={t('modify.placeholders.period')}
          selectValue={values.interestPostingPeriodType}
          selectOnChange={id => update({ interestPostingPeriodType: id })}
          selectOptions={toOptions(template.interestPostingPeriodTypeOptions)}
          selectClassname={selectClass}
        />
        <AppSelect
          selectLabel={label('interestCalculationType', true)}
          selectRequired
          selectPlaceholder={t('modify.placeholders.method')}
          selectValue={values.interestCalculationType}
          selectOnChange={id => update({ interestCalculationType: id })}
          selectOptions={toOptions(template.interestCalculationTypeOptions)}
          selectClassname={selectClass}
        />
        <AppSelect
          selectLabel={label('interestCalculationDaysInYearType', true)}
          selectRequired
          selectPlaceholder={t('modify.placeholders.daysInYear')}
          selectValue={values.interestCalculationDaysInYearType}
          selectOnChange={id =>
            update({ interestCalculationDaysInYearType: id })
          }
          selectOptions={toOptions(
            template.interestCalculationDaysInYearTypeOptions
          )}
          selectClassname={selectClass}
        />
        <Field
          label={label('minRequiredOpeningBalance')}
          htmlFor="modify-opening-balance"
        >
          <Input
            id="modify-opening-balance"
            type="number"
            min="0"
            step="0.01"
            value={values.minRequiredOpeningBalance}
            onChange={e =>
              update({ minRequiredOpeningBalance: e.target.value })
            }
          />
        </Field>
        <Field label={label('lockinPeriodFrequency')} htmlFor="modify-lockin">
          <Input
            id="modify-lockin"
            type="number"
            min="0"
            value={values.lockinPeriodFrequency}
            onChange={e => update({ lockinPeriodFrequency: e.target.value })}
          />
        </Field>
        <AppSelect
          selectLabel={label('lockinPeriodFrequencyType')}
          selectPlaceholder={t('modify.placeholders.type')}
          selectValue={values.lockinPeriodFrequencyType}
          selectOnChange={id => update({ lockinPeriodFrequencyType: id })}
          selectOptions={toOptions(template.lockinPeriodFrequencyTypeOptions)}
          selectClassname={selectClass}
        />
      </div>

      <CheckField
        id="modify-withdrawal-fee"
        label={label('withdrawalFeeForTransfers')}
        checked={values.withdrawalFeeForTransfers}
        onChange={v => update({ withdrawalFeeForTransfers: v })}
      />
      <CheckField
        id="modify-overdraft"
        label={label('allowOverdraft')}
        checked={values.allowOverdraft}
        onChange={v => update({ allowOverdraft: v })}
      />
      {values.allowOverdraft && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Field
            label={label('overdraftLimit')}
            htmlFor="modify-overdraft-limit"
          >
            <Input
              id="modify-overdraft-limit"
              type="number"
              min="0"
              step="0.01"
              value={values.overdraftLimit}
              onChange={e => update({ overdraftLimit: e.target.value })}
            />
          </Field>
          <Field
            label={label('nominalAnnualInterestRateOverdraft')}
            htmlFor="modify-overdraft-interest"
          >
            <Input
              id="modify-overdraft-interest"
              type="number"
              min="0"
              step="0.01"
              value={values.nominalAnnualInterestRateOverdraft}
              onChange={e =>
                update({ nominalAnnualInterestRateOverdraft: e.target.value })
              }
            />
          </Field>
          <Field
            label={label('minOverdraftForInterestCalculation')}
            htmlFor="modify-overdraft-min"
          >
            <Input
              id="modify-overdraft-min"
              type="number"
              min="0"
              step="0.01"
              value={values.minOverdraftForInterestCalculation}
              onChange={e =>
                update({ minOverdraftForInterestCalculation: e.target.value })
              }
            />
          </Field>
        </div>
      )}
      <CheckField
        id="modify-enforce-min-balance"
        label={label('enforceMinRequiredBalance')}
        checked={values.enforceMinRequiredBalance}
        onChange={v => update({ enforceMinRequiredBalance: v })}
      />
      <Field label={label('minRequiredBalance')} htmlFor="modify-min-balance">
        <Input
          id="modify-min-balance"
          type="number"
          min="0"
          step="0.01"
          value={values.minRequiredBalance}
          onChange={e => update({ minRequiredBalance: e.target.value })}
        />
      </Field>

      <p className="text-sm text-zinc-500">{t('modify.chargesNote')}</p>

      {error && <ErrorMessage>{error}</ErrorMessage>}

      <div className="flex justify-end gap-3">
        <Button variant="outline" onClick={back} disabled={saving}>
          {t('buttons.cancel')}
        </Button>
        <Button onClick={submit} disabled={saving || changingProduct}>
          {saving
            ? t('buttons.saving')
            : changingProduct
              ? t('modify.loadingProduct')
              : t('buttons.submit')}
        </Button>
      </div>
    </LoanActionLayout>
  )
}

export default ModifySavingsApplication
