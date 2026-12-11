/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import ClientFamilyMembersStep from '../ClientFamilyMembersStep'

const renderDialog = () => {
  render(
    <ClientFamilyMembersStep
      members={[]}
      onChange={vi.fn()}
      options={{
        relationshipIdOptions: [{ id: 36, name: 'Spouse' }],
        genderIdOptions: [{ id: 26, name: 'Male' }],
      }}
    />
  )
  fireEvent.click(screen.getByRole('button', { name: 'Add' }))
}

const dialog = () => screen.getByRole('dialog')
const field = (name: string) => within(dialog()).getByRole('textbox', { name })
const select = (name: string) =>
  within(dialog()).getByRole('combobox', { name })
const save = () =>
  fireEvent.click(within(dialog()).getByRole('button', { name: 'Add' }))

describe('ClientFamilyMembersStep family member dialog', () => {
  afterEach(cleanup)

  it('marks the required fields as required', () => {
    renderDialog()
    expect(field('First Name*').getAttribute('aria-required')).toBe('true')
    expect(field('Last Name*').getAttribute('aria-required')).toBe('true')
    expect(select('Relationship*').getAttribute('aria-required')).toBe('true')
    expect(select('Gender*').getAttribute('aria-required')).toBe('true')
    expect(field('Middle Name').hasAttribute('aria-required')).toBe(false)
  })

  it('ties the error to the required fields left blank', () => {
    renderDialog()
    save()

    const alertId = within(dialog()).getByRole('alert').id
    for (const control of [
      field('First Name*'),
      field('Last Name*'),
      select('Relationship*'),
      select('Gender*'),
    ]) {
      expect(control.getAttribute('aria-invalid')).toBe('true')
      expect(control.getAttribute('aria-describedby')).toBe(alertId)
    }

    // Filling the names clears them; the selects stay marked
    fireEvent.change(field('First Name*'), { target: { value: 'Ravi' } })
    fireEvent.change(field('Last Name*'), { target: { value: 'Rao' } })
    save()
    expect(field('First Name*').hasAttribute('aria-invalid')).toBe(false)
    expect(field('Last Name*').hasAttribute('aria-describedby')).toBe(false)
    expect(select('Gender*').getAttribute('aria-invalid')).toBe('true')
  })
})
