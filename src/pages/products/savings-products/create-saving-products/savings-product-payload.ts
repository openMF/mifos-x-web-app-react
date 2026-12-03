/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { PostSavingsProductsRequest } from '@/fineract-api'

/**
 * The body of POST /savingsproducts. The generated type makes `charges` a Set,
 * which JSON.stringify writes as {}; Fineract reads it as an array.
 */
export const toSavingsProductRequest = (form: PostSavingsProductsRequest) =>
  ({
    ...form,
    charges: form.charges && Array.from(form.charges),
  }) as unknown as PostSavingsProductsRequest
