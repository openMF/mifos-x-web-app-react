/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const fetchDatatablesFor = vi.hoisted(() => vi.fn())

vi.mock('@/lib/datatables-api', () => ({
  fetchDatatablesFor,
  formatDatatableLabel: (name: string) => `Label of ${name}`,
}))

import {
  useEntityDatatables,
  useEntityDatatablesState,
} from '../useEntityDatatables'

afterEach(() => vi.clearAllMocks())

describe('useEntityDatatablesState', () => {
  it('is not loaded until the registered tables arrive', async () => {
    fetchDatatablesFor.mockResolvedValue([
      { registeredTableName: 'wc_risk' },
      { registeredTableName: '' },
    ])
    const { result } = renderHook(() =>
      useEntityDatatablesState('m_wc_loan_product')
    )

    expect(result.current).toEqual({ datatables: [], loaded: false })
    await waitFor(() => expect(result.current.loaded).toBe(true))
    expect(result.current.datatables).toEqual([
      { name: 'wc_risk', label: 'Label of wc_risk', entitySubType: undefined },
    ])
    expect(fetchDatatablesFor).toHaveBeenCalledWith('m_wc_loan_product')
  })

  it('counts a failed request as loaded, with no tables', async () => {
    fetchDatatablesFor.mockRejectedValue(new Error('500'))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { result } = renderHook(() => useEntityDatatablesState('m_client'))

    await waitFor(() => expect(result.current.loaded).toBe(true))
    expect(result.current.datatables).toEqual([])
  })

  it('does not count another application table as loaded', async () => {
    fetchDatatablesFor.mockResolvedValueOnce([{ registeredTableName: 'a' }])
    const { result, rerender } = renderHook(
      ({ apptable }) => useEntityDatatablesState(apptable),
      { initialProps: { apptable: 'm_client' } }
    )
    await waitFor(() => expect(result.current.loaded).toBe(true))

    fetchDatatablesFor.mockReturnValueOnce(new Promise(() => undefined))
    rerender({ apptable: 'm_group' })

    expect(result.current).toEqual({ datatables: [], loaded: false })
  })
})

describe('useEntityDatatables', () => {
  it('still returns the list alone', async () => {
    fetchDatatablesFor.mockResolvedValue([{ registeredTableName: 'notes' }])
    const { result } = renderHook(() => useEntityDatatables('m_loan'))

    await waitFor(() => expect(result.current).toHaveLength(1))
    expect(result.current[0].name).toBe('notes')
  })
})
