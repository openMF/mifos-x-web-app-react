/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ClientAddressInput } from '@/pages/clients/types'
import ClientAddressStep from '../ClientAddressStep'

/**
 * The pattern check, held open by the test: each call waits until the test
 * settles it, standing in for a worker that is still running.
 */
const pending: Array<(fails: boolean) => void> = []
vi.mock('../client-form', async importOriginal => ({
  ...(await importOriginal<typeof import('../client-form')>()),
  failsValidationRegex: () =>
    new Promise<boolean>(resolve => pending.push(resolve)),
}))

/**
 * City is checked against a pattern. State / Province is an optional
 * dropdown, so a dropdown is on screen without being needed to save.
 */
const fieldConfig = [
  { field: 'city', isEnabled: true, validationRegex: '[a-z]+' },
  { field: 'postalCode', isEnabled: true, isMandatory: true },
  { field: 'stateProvinceId', isEnabled: true },
]

const renderStep = (onChange = vi.fn<(a: ClientAddressInput[]) => void>()) => {
  render(
    <ClientAddressStep
      addresses={[]}
      onChange={onChange}
      template={{
        addressTypeIdOptions: [],
        stateProvinceIdOptions: [{ id: 7, name: 'Tamil Nadu' }],
      }}
      fieldConfig={fieldConfig}
      fieldConfigStatus="loaded"
      onRetryFieldConfig={() => undefined}
    />
  )
  fireEvent.click(screen.getByRole('button', { name: 'Add' }))
  return onChange
}

// Found by role and accessible name, so a label that stops naming its
// control fails the tests
const dialog = () => screen.getByRole('dialog')
const submitButton = () => within(dialog()).getByRole('button', { name: 'Add' })
const city = () => within(dialog()).getByRole('textbox', { name: 'City' })
const postalCode = () =>
  within(dialog()).getByRole('textbox', { name: 'Postal Code*' })
const stateProvince = () =>
  within(dialog()).getByRole('combobox', { name: 'State / Province' })

/** Fills what saving needs besides City: the mandatory postal code */
const fillRequired = () =>
  fireEvent.change(postalCode(), { target: { value: '600001' } })

/** Settles every pending check, as a worker that has finished would */
const finishChecks = async (fails = false) => {
  await act(async () => {
    pending.splice(0).forEach(resolve => resolve(fails))
  })
}

describe('ClientAddressStep address dialog', () => {
  beforeEach(() => {
    pending.length = 0
  })

  afterEach(cleanup)

  it('saves the address once the check passes', async () => {
    const onChange = renderStep()
    fireEvent.change(city(), { target: { value: 'chennai' } })
    fillRequired()
    fireEvent.click(submitButton())
    await finishChecks()

    expect(onChange).toHaveBeenCalledWith([
      expect.objectContaining({ city: 'chennai', isActive: false }),
    ])
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('saves nothing when the dialog is cancelled during the check', async () => {
    const onChange = renderStep()
    fireEvent.change(city(), { target: { value: 'chennai' } })
    fillRequired()
    fireEvent.click(submitButton())
    // Only filled-in fields are checked: City and Postal Code
    expect(pending).toHaveLength(2)

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await finishChecks()

    expect(onChange).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('locks the fields while the check runs', async () => {
    renderStep()
    fireEvent.change(city(), { target: { value: 'chennai' } })
    fillRequired()
    fireEvent.click(submitButton())

    // A disabled fieldset disables every control in it, so no edit can be
    // made that the save would then drop
    expect(city().matches(':disabled')).toBe(true)
    expect(submitButton().matches(':disabled')).toBe(true)
    // A Radix select needs its own disabled state: the fieldset alone does
    // not stop it opening on a pointer press
    expect(stateProvince().hasAttribute('data-disabled')).toBe(true)

    await finishChecks(true)
    expect(city().matches(':disabled')).toBe(false)
    expect(stateProvince().hasAttribute('data-disabled')).toBe(false)
    expect(screen.getByRole('alert').textContent).toMatch(/City/)
  })

  it('tells assistive technology which fields are required', () => {
    renderStep()
    expect(postalCode().getAttribute('aria-required')).toBe('true')
    expect(city().hasAttribute('aria-required')).toBe(false)
    expect(stateProvince().hasAttribute('aria-required')).toBe(false)
  })

  it('ties the error to the fields it is about', async () => {
    renderStep()
    // Postal Code is mandatory and left blank
    fireEvent.change(city(), { target: { value: 'chennai' } })
    fireEvent.click(submitButton())

    const alert = within(dialog()).getByRole('alert')
    expect(postalCode().getAttribute('aria-invalid')).toBe('true')
    expect(postalCode().getAttribute('aria-describedby')).toBe(alert.id)
    expect(city().hasAttribute('aria-invalid')).toBe(false)
    expect(city().hasAttribute('aria-describedby')).toBe(false)

    // Now City fails its pattern and Postal Code passes: only City is marked.
    // The checks run in field order: Postal Code, then City
    fillRequired()
    fireEvent.click(submitButton())
    expect(pending).toHaveLength(2)
    const [postalCheck, cityCheck] = pending.splice(0)
    await act(async () => {
      postalCheck(false)
      cityCheck(true)
    })
    expect(city().getAttribute('aria-invalid')).toBe('true')
    expect(city().getAttribute('aria-describedby')).toBe(
      within(dialog()).getByRole('alert').id
    )
    expect(postalCode().hasAttribute('aria-invalid')).toBe(false)
  })

  it('marks the mandatory fields when the address is left blank', () => {
    renderStep()
    fireEvent.click(submitButton())

    const alert = within(dialog()).getByRole('alert')
    expect(alert.textContent).toMatch(/Postal Code/)
    expect(postalCode().getAttribute('aria-invalid')).toBe('true')
    expect(postalCode().getAttribute('aria-describedby')).toBe(alert.id)
    expect(city().hasAttribute('aria-invalid')).toBe(false)
  })
})
