/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'

import type { GetNotification } from '@/fineract-api'
import { getNotificationPath } from '@/lib/notifications'

/** Opens the page a notification is about, or says that it could not be opened */
export const useOpenNotification = () => {
  const navigate = useNavigate()
  const { t } = useTranslation('common')

  return useCallback(
    async (notification: GetNotification) => {
      try {
        navigate(await getNotificationPath(notification))
      } catch (err) {
        console.error('Failed to open notification', err)
        toast.error(t('notifications.openFailed'))
      }
    },
    [navigate, t]
  )
}
