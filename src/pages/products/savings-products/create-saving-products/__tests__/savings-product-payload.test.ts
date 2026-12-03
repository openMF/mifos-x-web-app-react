/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'

import { toSavingsProductRequest } from '../savings-product-payload'

describe('toSavingsProductRequest', () => {
  it('sends the added charges as an array', () => {
    const body = JSON.parse(
      JSON.stringify(
        toSavingsProductRequest({
          name: 'Basic savings',
          charges: new Set([{ id: 3 }, { id: 5 }]),
        })
      )
    )

    expect(body.charges).toEqual([{ id: 3 }, { id: 5 }])
    expect(body.name).toBe('Basic savings')
  })

  it('leaves charges out when none were added', () => {
    const body = JSON.parse(
      JSON.stringify(toSavingsProductRequest({ name: 'Basic savings' }))
    )

    expect(body).not.toHaveProperty('charges')
  })
})
