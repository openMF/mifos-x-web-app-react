/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { retrieveChargeMock, updateChargeMock } = vi.hoisted(() => ({
  retrieveChargeMock: vi.fn(),
  updateChargeMock: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ChargesApi: class {
    retrieveCharge = retrieveChargeMock
    updateCharge = updateChargeMock
  },
}))

vi.mock('@/components/custom/select/AppSelect', () => ({
  default: ({
    selectLabel,
    selectValue,
    selectOptions,
  }: {
    selectLabel: string
    selectValue: string
    selectOptions: Array<{ id: string; name: string }>
  }) => (
    <div>
      <label>{selectLabel}</label>
      <select aria-label={selectLabel} value={selectValue} onChange={() => {}}>
        {selectOptions.map(opt => (
          <option key={opt.id} value={opt.id}>
            {opt.name}
          </option>
        ))}
      </select>
    </div>
  ),
}))

import EditCharges from '../EditCharges'

const BASE_TEMPLATE = {
  currencyOptions: [{ code: 'USD', name: 'US Dollar' }],
  chargeAppliesToOptions: [
    { id: 1, value: 'Loan' },
    { id: 2, value: 'Savings' },
    { id: 3, value: 'Client' },
    { id: 4, value: 'Shares' },
  ],
  chargePaymetModeOptions: [{ id: 0, value: 'Regular' }],
  loanChargeTimeTypeOptions: [{ id: 1, value: 'Disbursement' }],
  savingsChargeTimeTypeOptions: [{ id: 5, value: 'Withdrawal Fee' }],
  clientChargeTimeTypeOptions: [{ id: 2, value: 'Specified due date' }],
  shareChargeTimeTypeOptions: [{ id: 14, value: 'Share Account Activate' }],
  loanChargeCalculationTypeOptions: [{ id: 1, value: 'Flat' }],
  savingsChargeCalculationTypeOptions: [{ id: 2, value: '% Amount' }],
  clientChargeCalculationTypeOptions: [{ id: 1, value: 'Flat' }],
  shareChargeCalculationTypeOptions: [{ id: 2, value: '% Amount' }],
  chargeCalculationTypeOptions: [
    { id: 1, value: 'Flat' },
    { id: 2, value: '% Amount' },
  ],
}

const renderEditCharge = () =>
  render(
    <MemoryRouter initialEntries={['/products/charges/42/edit']}>
      <Routes>
        <Route path="/products/charges/:id/edit" element={<EditCharges />} />
      </Routes>
    </MemoryRouter>
  )

const getOptionLabels = (label: string) => {
  const select = screen.getByLabelText(label) as HTMLSelectElement
  return Array.from(select.options).map(o => o.textContent)
}

describe('EditCharges entity-specific options', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it.each([
    {
      entity: 'Loan',
      appliesToId: 1,
      timeTypeId: 1,
      calcTypeId: 1,
      expectedTimeTypes: ['Disbursement'],
      expectedCalcs: ['Flat'],
    },
    {
      entity: 'Savings',
      appliesToId: 2,
      timeTypeId: 5,
      calcTypeId: 2,
      expectedTimeTypes: ['Withdrawal Fee'],
      expectedCalcs: ['% Amount'],
    },
    {
      entity: 'Client',
      appliesToId: 3,
      timeTypeId: 2,
      calcTypeId: 1,
      expectedTimeTypes: ['Specified due date'],
      expectedCalcs: ['Flat'],
    },
    {
      entity: 'Shares',
      appliesToId: 4,
      timeTypeId: 14,
      calcTypeId: 2,
      expectedTimeTypes: ['Share Account Activate'],
      expectedCalcs: ['% Amount'],
    },
  ])(
    'uses $entity time type and calculation options when chargeAppliesTo is $appliesToId',
    async ({
      entity,
      appliesToId,
      timeTypeId,
      calcTypeId,
      expectedTimeTypes,
      expectedCalcs,
    }) => {
      retrieveChargeMock.mockImplementation(
        async (_id: number, config?: { params?: { template?: boolean } }) => {
          if (config?.params?.template) {
            return { data: BASE_TEMPLATE }
          }
          return {
            data: {
              id: 42,
              name: `${entity} Test Charge`,
              currency: { code: 'USD' },
              chargeAppliesTo: { id: appliesToId, value: entity },
              chargeTimeType: { id: timeTypeId },
              chargeCalculationType: { id: calcTypeId },
              chargePaymentMode: { id: 0 },
              amount: 10,
              active: true,
              penalty: false,
            },
          }
        }
      )

      renderEditCharge()

      await screen.findByDisplayValue(`${entity} Test Charge`)
      await waitFor(() => {
        expect(getOptionLabels('Charge Time Type *')).toEqual(expectedTimeTypes)
        expect(getOptionLabels('Charge Calculation *')).toEqual(expectedCalcs)
      })
    }
  )
})
