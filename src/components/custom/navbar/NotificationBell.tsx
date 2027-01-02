/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Bell } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { NotificationApi, type GetNotification } from '@/fineract-api'
import { useOpenNotification } from '@/hooks/use-open-notification'
import { getConfiguration } from '@/lib/fineract-openapi'
import {
  formatNotificationTime,
  NOTIFICATIONS_READ_EVENT,
} from '@/lib/notifications'

/** How often the unread count is read again, the same as in the Angular web app */
const POLL_INTERVAL_MS = 60_000
const LIST_SIZE = 9

const notificationApi = new NotificationApi(getConfiguration())

const NotificationBell = () => {
  const { t, i18n } = useTranslation('common')
  const navigate = useNavigate()
  const openNotification = useOpenNotification()
  const [open, setOpen] = useState(false)
  const [unread, setUnread] = useState(0)
  const [items, setItems] = useState<GetNotification[] | null>(null)
  const [failed, setFailed] = useState(false)

  const fetchUnread = useCallback(async () => {
    try {
      const res = await notificationApi.getAllNotifications(
        undefined,
        1,
        0,
        undefined,
        false
      )
      setUnread(res.data.totalFilteredRecords ?? 0)
    } catch (err) {
      console.error('Failed to fetch the unread notifications', err)
    }
  }, [])

  useEffect(() => {
    fetchUnread()
    const timer = setInterval(fetchUnread, POLL_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [fetchUnread])

  const fetchList = async () => {
    setItems(null)
    setFailed(false)
    try {
      // For Fineract, isRead=true means read and unread ones
      const res = await notificationApi.getAllNotifications(
        undefined,
        LIST_SIZE,
        0,
        undefined,
        true
      )
      setItems(res.data.pageItems ?? [])
    } catch (err) {
      console.error('Failed to fetch notifications', err)
      setFailed(true)
    }
  }

  const markAllAsRead = async () => {
    try {
      await notificationApi.update5()
      setUnread(0)
      window.dispatchEvent(new Event(NOTIFICATIONS_READ_EVENT))
    } catch (err) {
      console.error('Failed to mark the notifications as read', err)
    }
  }

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (nextOpen) fetchList()
    // Only what the user has been shown is marked as read
    else if (items?.some(item => !item.isRead)) markAllAsRead()
  }

  const label = unread
    ? t('notifications.bellUnread', { unread })
    : t('accessibility.notifications')

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <Tooltip>
        <TooltipTrigger asChild aria-describedby={undefined}>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              className="relative hover:text-gray-200 transition-colors hover:bg-transparent dark:hover:bg-transparent cursor-pointer p-2"
              aria-label={label}
            >
              <Bell className="w-5 h-5" aria-hidden="true" />
              {unread > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold leading-none text-white"
                >
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>

      <PopoverContent
        align="end"
        className="w-80 p-0"
        aria-label={t('nav.notifications')}
        // The list is still loading here, so focus would go to "View all"
        // below it. Start at the top instead; Tab then reaches the list first.
        onOpenAutoFocus={event => {
          event.preventDefault()
          ;(event.currentTarget as HTMLElement).focus()
        }}
      >
        <h2 className="border-b px-4 py-3 text-sm font-semibold">
          {t('nav.notifications')}
        </h2>

        {failed ? (
          <p role="alert" className="px-4 py-6 text-center text-sm">
            {t('notifications.loadFailed')}
          </p>
        ) : !items?.length ? (
          <p
            role="status"
            className="px-4 py-6 text-center text-sm text-muted-foreground"
          >
            {items ? t('status.noNotifications') : t('status.loading')}
          </p>
        ) : (
          <ul className="max-h-96 overflow-y-auto">
            {items.map(item => (
              <li key={item.id} className="border-b last:border-b-0">
                <button
                  type="button"
                  className="w-full cursor-pointer px-4 py-3 text-left text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                  onClick={() => {
                    handleOpenChange(false)
                    openNotification(item)
                  }}
                >
                  <span className={item.isRead ? '' : 'font-semibold'}>
                    {item.content || t('status.noContent')}
                  </span>
                  {!item.isRead && (
                    <span className="ml-2 rounded bg-blue-100 px-1.5 py-0.5 text-xs text-blue-800 dark:bg-blue-900 dark:text-blue-100">
                      {t('notifications.unread')}
                    </span>
                  )}
                  {item.createdAt && (
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {formatNotificationTime(item.createdAt, i18n.language)}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="border-t p-2">
          <Button
            variant="ghost"
            className="w-full cursor-pointer"
            onClick={() => {
              handleOpenChange(false)
              navigate('/notifications')
            }}
          >
            {t('notifications.viewAll')}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

export default NotificationBell
