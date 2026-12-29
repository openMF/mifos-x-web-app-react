/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

const get = vi.hoisted(() => vi.fn())

vi.mock('@/lib/axios', () => ({ default: { get } }))

import {
  getWorkingCapitalProduct,
  listWorkingCapitalProducts,
} from '../workingCapitalProductsApi'

afterEach(() => vi.clearAllMocks())

describe('working capital products API', () => {
  it('lists the products, passing the abort signal on', async () => {
    const signal = new AbortController().signal
    get.mockResolvedValue({ data: [{ id: 1, name: 'WC' }] })

    await expect(listWorkingCapitalProducts(signal)).resolves.toEqual([
      { id: 1, name: 'WC' },
    ])
    expect(get).toHaveBeenCalledWith('v1/working-capital-loan-products', {
      signal,
    })
  })

  it('lists no products when Fineract sends no body', async () => {
    get.mockResolvedValue({ data: null })

    await expect(listWorkingCapitalProducts()).resolves.toEqual([])
  })

  it('reads one product by id', async () => {
    get.mockResolvedValue({ data: { id: 7, name: 'WC' } })

    await expect(getWorkingCapitalProduct(7)).resolves.toEqual({
      id: 7,
      name: 'WC',
    })
    expect(get).toHaveBeenCalledWith('v1/working-capital-loan-products/7', {
      signal: undefined,
    })
  })
})
