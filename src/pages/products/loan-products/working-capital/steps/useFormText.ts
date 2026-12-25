/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'

/**
 * Text under workingCapitalProducts.form.<section>. The key is built from the
 * field, so it can't be checked against the typed resources here; the locale
 * parity test and the form tests cover them.
 */
export const useFormText = (section = '') => {
  const { t } = useTranslation('products')
  const translate = t as unknown as (
    key: string,
    options?: Record<string, unknown>
  ) => string
  return (key: string, options?: Record<string, unknown>) =>
    translate(
      `workingCapitalProducts.form.${section ? `${section}.` : ''}${key}`,
      options
    )
}
