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
  retrieveExternalEventConfiguration,
  updateExternalEventConfigurationsDetails,
} = vi.hoisted(() => ({
  retrieveExternalEventConfiguration: vi.fn(),
  updateExternalEventConfigurationsDetails: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  ExternalEventConfigurationApi: class {
    retrieveExternalEventConfiguration = retrieveExternalEventConfiguration
    updateExternalEventConfigurationsDetails =
      updateExternalEventConfigurationsDetails
  },
}))

import ManageExternalEvents from '../ManageExternalEvents'

const applyButton = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: 'Apply Changes' })

const toggle = async (type: string) => {
  const row = (await screen.findByText(type)).closest('tr')!
  fireEvent.click(within(row).getByRole('switch'))
}

describe('ManageExternalEvents', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(window, 'alert').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    retrieveExternalEventConfiguration.mockResolvedValue({
      data: {
        externalEventConfiguration: [
          { type: 'ClientCreateBusinessEvent', enabled: false },
          { type: 'LoanApprovedBusinessEvent', enabled: true },
          { type: 'SavingsCloseBusinessEvent', enabled: false },
        ],
      },
    })
    updateExternalEventConfigurationsDetails.mockResolvedValue({ data: {} })
    render(
      <MemoryRouter>
        <ManageExternalEvents />
      </MemoryRouter>
    )
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('sends only the changed events to Fineract', async () => {
    await toggle('ClientCreateBusinessEvent')
    await toggle('LoanApprovedBusinessEvent')
    fireEvent.click(applyButton())

    await waitFor(() =>
      expect(window.alert).toHaveBeenCalledWith('External events updated.')
    )
    expect(updateExternalEventConfigurationsDetails).toHaveBeenCalledTimes(1)
    expect(updateExternalEventConfigurationsDetails).toHaveBeenCalledWith({
      externalEventConfigurations: {
        ClientCreateBusinessEvent: true,
        LoanApprovedBusinessEvent: false,
      },
    })
    await waitFor(() => expect(applyButton().disabled).toBe(true))
  })

  it('keeps the changes ready to apply again when saving fails', async () => {
    updateExternalEventConfigurationsDetails.mockRejectedValue(
      new Error('Request failed')
    )
    await toggle('ClientCreateBusinessEvent')
    fireEvent.click(applyButton())

    await waitFor(() =>
      expect(window.alert).toHaveBeenCalledWith('Failed to apply changes.')
    )
    expect(window.alert).not.toHaveBeenCalledWith('External events updated.')
    await waitFor(() => expect(applyButton().disabled).toBe(false))
  })
})
