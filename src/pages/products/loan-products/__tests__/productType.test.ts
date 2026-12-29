/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'

import {
  APP_TABLE,
  productTypeFromParam,
  productTypeQuery,
} from '../productType'

describe('product type', () => {
  it('reads only an explicit working-capital as working capital, like Angular', () => {
    expect(productTypeFromParam('working-capital')).toBe('working-capital')
    for (const value of [null, '', 'loan', 'Working-Capital', 'wc']) {
      expect(productTypeFromParam(value)).toBe('loan')
    }
  })

  it('keeps the product type in a URL only for working capital', () => {
    expect(productTypeQuery('working-capital')).toBe(
      '?productType=working-capital'
    )
    expect(productTypeQuery('loan')).toBe('')
  })

  it('names the data table app table of each product type', () => {
    expect(APP_TABLE).toEqual({
      loan: 'm_product_loan',
      'working-capital': 'm_wc_loan_product',
    })
  })
})
