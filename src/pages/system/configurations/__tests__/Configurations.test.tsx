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
  waitFor,
  within,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const {
  retrieveConfiguration,
  updateConfiguration1,
  updateConfigurationByName,
} = vi.hoisted(() => ({
  retrieveConfiguration: vi.fn(),
  updateConfiguration1: vi.fn(),
  updateConfigurationByName: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  GlobalConfigurationApi: class {
    retrieveConfiguration = retrieveConfiguration
    updateConfiguration1 = updateConfiguration1
    updateConfigurationByName = updateConfigurationByName
  },
}))

import Configurations from '../Configurations'

const sampleConfigs = [
  {
    id: 1,
    name: 'maker-checker',
    enabled: false,
    value: 0,
    description: 'Enable maker-checker',
  },
  {
    id: 2,
    name: 'password-regex',
    enabled: true,
    stringValue: '^[a-zA-Z0-9]+$',
  },
  {
    id: 3,
    name: 'business-date',
    enabled: true,
    dateValue: '2026-12-01',
  },
]

describe('Configurations', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    retrieveConfiguration.mockResolvedValue({
      data: { globalConfiguration: sampleConfigs },
    })
    updateConfiguration1.mockResolvedValue({ data: {} })
    updateConfigurationByName.mockResolvedValue({ data: {} })
  })

  afterEach(() => {
    cleanup()
  })

  it('persists toggle state via updateConfiguration1 and updates the UI', async () => {
    render(
      <MemoryRouter>
        <Configurations />
      </MemoryRouter>
    )

    const toggle = await screen.findByRole('switch', {
      name: 'Toggle maker-checker',
    })
    expect(toggle.getAttribute('aria-checked')).toBe('false')

    fireEvent.click(toggle)

    await waitFor(() => {
      expect(updateConfiguration1).toHaveBeenCalledWith(1, { enabled: true })
    })
    expect(toggle.getAttribute('aria-checked')).toBe('true')
  })

  it('shows an error alert and preserves state when toggle fails', async () => {
    updateConfiguration1.mockRejectedValueOnce({
      response: {
        data: {
          defaultUserMessage: 'Trap door configuration cannot be disabled',
        },
      },
    })

    render(
      <MemoryRouter>
        <Configurations />
      </MemoryRouter>
    )

    const toggle = await screen.findByRole('switch', {
      name: 'Toggle maker-checker',
    })
    fireEvent.click(toggle)

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(
      'Trap door configuration cannot be disabled'
    )
    expect(toggle.getAttribute('aria-checked')).toBe('false')
  })

  it('edits a numeric configuration value through the dialog and persists it', async () => {
    render(
      <MemoryRouter>
        <Configurations />
      </MemoryRouter>
    )

    const editBtn = await screen.findByRole('button', {
      name: 'Edit maker-checker',
    })
    fireEvent.click(editBtn)

    const input = await screen.findByLabelText('Numeric Value')
    fireEvent.change(input, { target: { value: '42' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(updateConfiguration1).toHaveBeenCalledWith(1, { value: 42 })
    })

    const row = screen.getByText('maker-checker').closest('tr')!
    expect(within(row).getByText('42')).toBeTruthy()
  })

  it('edits a string configuration value and sends stringValue', async () => {
    render(
      <MemoryRouter>
        <Configurations />
      </MemoryRouter>
    )

    const editBtn = await screen.findByRole('button', {
      name: 'Edit password-regex',
    })
    fireEvent.click(editBtn)

    const input = await screen.findByLabelText('String Value')
    fireEvent.change(input, { target: { value: '^[a-z]+$' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(updateConfiguration1).toHaveBeenCalledWith(2, {
        stringValue: '^[a-z]+$',
      })
    })
  })

  it('edits a date configuration value with dateFormat and locale', async () => {
    render(
      <MemoryRouter>
        <Configurations />
      </MemoryRouter>
    )

    const editBtn = await screen.findByRole('button', {
      name: 'Edit business-date',
    })
    fireEvent.click(editBtn)

    const input = await screen.findByLabelText('Date Value')
    fireEvent.change(input, { target: { value: '2026-12-07' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(updateConfiguration1).toHaveBeenCalledWith(3, {
        dateValue: '2026-12-07',
        dateFormat: 'yyyy-MM-dd',
        locale: 'en',
      })
    })
  })

  it('validates empty numeric input without calling the API', async () => {
    render(
      <MemoryRouter>
        <Configurations />
      </MemoryRouter>
    )

    const editBtn = await screen.findByRole('button', {
      name: 'Edit maker-checker',
    })
    fireEvent.click(editBtn)

    const input = await screen.findByLabelText('Numeric Value')
    fireEvent.change(input, { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Please enter a valid number.')
    expect(updateConfiguration1).not.toHaveBeenCalled()
  })

  it('falls back to updateConfigurationByName when id is absent', async () => {
    retrieveConfiguration.mockResolvedValueOnce({
      data: {
        globalConfiguration: [
          {
            name: 'custom-flag',
            enabled: false,
            value: 0,
          },
        ],
      },
    })

    render(
      <MemoryRouter>
        <Configurations />
      </MemoryRouter>
    )

    const toggle = await screen.findByRole('switch', {
      name: 'Toggle custom-flag',
    })
    fireEvent.click(toggle)

    await waitFor(() => {
      expect(updateConfigurationByName).toHaveBeenCalledWith('custom-flag', {
        enabled: true,
      })
    })
  })
})
