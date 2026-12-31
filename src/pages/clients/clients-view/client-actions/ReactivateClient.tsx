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
 * Reactivates a closed client (POST /clients/{id}?command=reactivate), as in the
 * Angular web app.
 */
const ReactivateClient = () => {
  const { t } = useTranslation('clients')

  return (
    <ClientStatusDateAction
      command="reactivate"
      dateField="reactivationDate"
      requiredStatus={600}
      earliestDate={client => client.timeline?.closedOnDate}
      title={t('reactivate.title')}
      dateLabel={t('reactivate.labelDate')}
      dateRequiredError={t('reactivate.errors.dateRequired')}
      dateInFutureError={t('reactivate.errors.dateInFuture')}
      dateTooEarlyError={t('reactivate.errors.dateTooEarly')}
      successMessage={t('success.clientReactivated')}
      failedSubmitError={t('errors.failedReactivateClient')}
    />
  )
}

export default ReactivateClient
