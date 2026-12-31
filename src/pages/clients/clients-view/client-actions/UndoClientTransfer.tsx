/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'
import ClientTransferAction from './ClientTransferAction'

/**
 * Withdraws a proposed client transfer (POST /clients/{id}?command=withdrawTransfer), as
 * in the Angular web app.
 */
const UndoClientTransfer = () => {
  const { t } = useTranslation('clients')

  return (
    <ClientTransferAction
      command="withdrawTransfer"
      title={t('undoTransfer.title')}
      successMessage={t('success.clientTransferUndone')}
      failedSubmitError={t('errors.failedUndoTransfer')}
    />
  )
}

export default UndoClientTransfer
