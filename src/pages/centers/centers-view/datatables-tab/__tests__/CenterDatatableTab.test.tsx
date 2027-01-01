/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { useEffect } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { onMount, onUnmount } = vi.hoisted(() => ({
  onMount: vi.fn(),
  onUnmount: vi.fn(),
}))

vi.mock('@/components/datatables/EntityDatatableTab', () => {
  const MockEntityDatatableTab = ({
    entityId,
    datatableName,
  }: {
    entityId?: number
    datatableName: string
  }) => {
    useEffect(() => {
      onMount(datatableName)
      return () => {
        onUnmount(datatableName)
      }
      // Empty deps so mount/unmount only fires when React remounts this instance
      // via the parent's `key` prop.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    return (
      <div data-testid="entity-datatable-tab">
        {String(entityId)}:{datatableName}
      </div>
    )
  }
  return { default: MockEntityDatatableTab }
})

import CenterDatatableTab from '../CenterDatatableTab'

const Switcher = () => {
  const navigate = useNavigate()
  return (
    <button
      type="button"
      onClick={() => navigate('/centers/4/datatables/second_table')}
    >
      Switch table
    </button>
  )
}

const renderTab = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Switcher />
      <Routes>
        <Route
          path="/centers/:id/datatables/:datatableName"
          element={<CenterDatatableTab />}
        />
      </Routes>
    </MemoryRouter>
  )

describe('CenterDatatableTab', () => {
  beforeEach(() => {
    onMount.mockReset()
    onUnmount.mockReset()
  })

  afterEach(() => {
    cleanup()
  })

  it('passes numeric entityId and router-decoded datatableName without decoding again', () => {
    const rawName = 'center_info_100%'
    renderTab(`/centers/4/datatables/${encodeURIComponent(rawName)}`)

    expect(screen.getByTestId('entity-datatable-tab').textContent).toBe(
      `4:${rawName}`
    )
    expect(onMount).toHaveBeenCalledTimes(1)
    expect(onMount).toHaveBeenCalledWith(rawName)
  })

  it('remounts EntityDatatableTab when switching to a different datatable', () => {
    renderTab('/centers/4/datatables/first_table')

    expect(onMount).toHaveBeenCalledTimes(1)
    expect(onMount).toHaveBeenCalledWith('first_table')
    expect(onUnmount).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Switch table' }))

    expect(screen.getByTestId('entity-datatable-tab').textContent).toBe(
      '4:second_table'
    )
    expect(onUnmount).toHaveBeenCalledTimes(1)
    expect(onUnmount).toHaveBeenCalledWith('first_table')
    expect(onMount).toHaveBeenCalledTimes(2)
    expect(onMount).toHaveBeenLastCalledWith('second_table')
  })
})
