/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'
import ClientStatusDateAction from './ClientStatusDateAction'

/**
 * Reopens a rejected client (POST /clients/{id}?command=undoRejection), as in the
 * Angular web app.
 */
const UndoClientRejection = () => {
  const { t } = useTranslation('clients')

  return (
    <ClientStatusDateAction
      command="undoRejection"
      dateField="reopenedDate"
      requiredStatus={700}
      title={t('undoRejection.title')}
      dateLabel={t('undoRejection.labelDate')}
      dateRequiredError={t('undoRejection.errors.dateRequired')}
      dateInFutureError={t('undoRejection.errors.dateInFuture')}
      successMessage={t('success.clientRejectionUndone')}
      failedSubmitError={t('errors.failedUndoRejection')}
    />
  )
}

export default UndoClientRejection
