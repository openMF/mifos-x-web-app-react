/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import CreateAdhocQuery from '../CreateAdhocQuery'

const create = vi.hoisted(() => vi.fn())

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  AdhocQueryApiApi: class {
    createAdHocQuery = create
  },
}))

function renderForm() {
  render(
    <MemoryRouter initialEntries={['/create']}>
      <Routes>
        <Route path="/create" element={<CreateAdhocQuery />} />
        <Route
          path="/organization/adhoc-query"
          element={<div>Query list</div>}
        />
      </Routes>
    </MemoryRouter>
  )
  const fields = screen.getAllByRole('textbox')
  ;['Balances', 'select 1', 'balances', 'amount'].forEach((value, index) =>
    fireEvent.change(fields[index], { target: { value } })
  )
}

describe('CreateAdhocQuery', () => {
  afterEach(() => {
    create.mockReset()
    vi.restoreAllMocks()
  })

  it.each([
    ['Daily', 1],
    ['Weekly', 2],
    ['Monthly', 3],
  ] as const)('submits the numeric ID for %s', async (name, id) => {
    renderForm()
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowDown' })
    fireEvent.click(await screen.findByRole('option', { name }))
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ reportRunFrequency: id })
    )
    expect(await screen.findByText('Query list')).toBeTruthy()
  })

  it('leaves the frequency unset when no schedule is selected', async () => {
    renderForm()
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(await screen.findByText('Query list')).toBeTruthy()
    expect(create.mock.calls[0][0].reportRunFrequency).toBeUndefined()
  })

  it('stays on the form if creation fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {})
    create.mockRejectedValueOnce(new Error('Failed'))
    renderForm()
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await vi.waitFor(() => expect(alert).toHaveBeenCalled())
    expect(screen.queryByText('Query list')).toBeNull()
  })
})
