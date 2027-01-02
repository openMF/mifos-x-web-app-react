/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useEffect, useState } from 'react'
import { getConfiguration } from '@/lib/fineract-openapi'
import { type GetNotificationsResponse, NotificationApi } from '@/fineract-api'
import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { useTranslation } from 'react-i18next'
import { useOpenNotification } from '@/hooks/use-open-notification'
import {
  formatNotificationTime,
  NOTIFICATIONS_READ_EVENT,
} from '@/lib/notifications'

const notiApi = new NotificationApi(getConfiguration())

const Notifications = () => {
  const { t, i18n } = useTranslation('common')
  const openNotification = useOpenNotification()
  const [notificationData, setNotificationData] =
    useState<GetNotificationsResponse | null>(null)
  const [failed, setFailed] = useState(false)
  const [page, setPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(5)

  useEffect(() => {
    // Ignore a reply that arrives after the user has moved to another page
    let cancelled = false
    const fetchNotificationDetails = async () => {
      setFailed(false)
      try {
        // For Fineract, isRead=true means read and unread ones
        const response = await notiApi.getAllNotifications(
          undefined,
          itemsPerPage,
          (page - 1) * itemsPerPage,
          undefined,
          true
        )
        if (!cancelled) setNotificationData(response.data)
      } catch (err) {
        if (cancelled) return
        console.error('Failed to fetch Notification Data', err)
        setFailed(true)
      }
    }
    fetchNotificationDetails()
    return () => {
      cancelled = true
    }
  }, [page, itemsPerPage])

  // The navbar bell marks the notifications as read while this page is open
  useEffect(() => {
    const showAsRead = () =>
      setNotificationData(
        data =>
          data && {
            ...data,
            pageItems: data.pageItems?.map(item => ({ ...item, isRead: true })),
          }
      )
    window.addEventListener(NOTIFICATIONS_READ_EVENT, showAsRead)
    return () =>
      window.removeEventListener(NOTIFICATIONS_READ_EVENT, showAsRead)
  }, [])

  const notifications = (!failed && notificationData?.pageItems) || []
  const totalItems = notificationData?.totalFilteredRecords ?? 0
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage))

  const handleItemsPerPageChange = (value: string) => {
    setItemsPerPage(parseInt(value))
    setPage(1)
  }

  return (
    <div className="min-h-screen px-6 py-10 max-w-7xl mx-auto text-[15px]">
      <AppBreadCrumbs
        showTitle
        items={[
          { label: t('nav.home'), href: '/home' },
          { label: t('nav.notifications'), current: true },
        ]}
      />

      <div className="flex flex-wrap justify-end items-center gap-6 mb-6">
        <div className="flex items-center gap-2">
          <Select
            value={itemsPerPage.toString()}
            onValueChange={handleItemsPerPageChange}
          >
            <SelectTrigger className="w-[140px] h-11 text-base">
              <SelectValue placeholder={t('pagination.itemsPerPage')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="5">5</SelectItem>
              <SelectItem value="10">10</SelectItem>
              <SelectItem value="25">25</SelectItem>
              <SelectItem value="50">50</SelectItem>
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            size="sm"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            {t('actions.prev')}
          </Button>

          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage(page + 1)}
          >
            {t('actions.next')}
          </Button>
        </div>
      </div>

      <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 shadow-sm">
        <Table>
          <TableCaption className="text-sm text-gray-500 dark:text-gray-400 pt-6 pb-2">
            {t('pagination.showing', {
              current: notifications.length,
              total: totalItems,
              page,
              pages: totalPages,
            })}
          </TableCaption>
          <TableHeader>
            <TableRow className="text-base">
              <TableHead className="px-6 py-4 text-gray-600 dark:text-gray-200">
                {t('nav.notification')}
              </TableHead>
              <TableHead className="px-6 py-4 text-gray-600 dark:text-gray-200">
                {t('fields.createdAt')}
              </TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {notifications.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={2}
                  className="px-6 py-6 text-center text-gray-500 dark:text-gray-400"
                >
                  {failed ? (
                    <span role="alert">{t('notifications.loadFailed')}</span>
                  ) : notificationData ? (
                    t('status.noNotifications')
                  ) : (
                    t('status.loading')
                  )}
                </TableCell>
              </TableRow>
            ) : (
              notifications.map(notification => (
                <TableRow
                  key={notification.id}
                  className="hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors text-base"
                >
                  <TableCell className="px-6 py-4 font-medium text-zinc-800 dark:text-zinc-100">
                    <button
                      type="button"
                      className={`cursor-pointer text-left hover:underline ${notification.isRead ? '' : 'font-bold'}`}
                      onClick={() => openNotification(notification)}
                    >
                      {notification.content || t('status.noContent')}
                    </button>
                    {!notification.isRead && (
                      <span className="ml-2 rounded bg-blue-100 px-1.5 py-0.5 text-xs text-blue-800 dark:bg-blue-900 dark:text-blue-100">
                        {t('notifications.unread')}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="px-6 py-4 text-zinc-700 dark:text-zinc-200">
                    {notification.createdAt
                      ? formatNotificationTime(
                          notification.createdAt,
                          i18n.language
                        )
                      : t('actions.na')}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

export default Notifications
