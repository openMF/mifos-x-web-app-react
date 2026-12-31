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
 * Rejects a proposed client transfer (POST /clients/{id}?command=rejectTransfer), as
 * in the Angular web app.
 */
const RejectClientTransfer = () => {
  const { t } = useTranslation('clients')

  return (
    <ClientTransferAction
      command="rejectTransfer"
      title={t('rejectTransfer.title')}
      successMessage={t('success.clientTransferRejected')}
      failedSubmitError={t('errors.failedRejectTransfer')}
    />
  )
}

export default RejectClientTransfer
