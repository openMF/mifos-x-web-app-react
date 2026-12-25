/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'

/** Shown instead of a charge page whose address has an id that isn't plain digits */
const BadChargeLink = () => {
  const { t } = useTranslation('clients')
  return (
    <div
      role="alert"
      className="m-6 rounded-md bg-destructive/15 p-4 text-sm font-medium text-destructive"
    >
      {t('charge.badLink')}
    </div>
  )
}

export default BadChargeLink
