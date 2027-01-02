/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { listMock } = vi.hoisted(() => ({ listMock: vi.fn() }))

vi.mock('@/fineract-api', () => ({
  NotificationApi: class {
    getAllNotifications = listMock
  },
}))
vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))
vi.mock('@/components/custom/breadcrumbs/AppBreadCrumbs', () => ({
  AppBreadCrumbs: () => null,
}))
vi.mock('react-i18next', () => {
  const t = (key: string) => key
  return { useTranslation: () => ({ t, i18n: { language: 'en-US' } }) }
})

import { NOTIFICATIONS_READ_EVENT } from '@/lib/notifications'
import Notifications from '../Notifications'

/** Serves `total` notifications page by page; the newest one is unread */
const serve = (total: number) =>
  listMock.mockImplementation(async (_orderBy, limit, offset) => ({
    data: {
      totalFilteredRecords: total,
      pageItems: Array.from(
        { length: Math.min(limit, total - offset) },
        (_, i) => ({
          id: total - offset - i,
          objectType: 'client',
          objectId: total - offset - i,
          content: `Notification ${total - offset - i}`,
          isRead: offset + i > 0,
        })
      ),
    },
  }))

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/notifications']}>
      <Routes>
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/clients/:id/general" element={<div>Client page</div>} />
      </Routes>
    </MemoryRouter>
  )

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name })

describe('Notifications', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('reads the notifications page by page, read ones included', async () => {
    serve(7)
    renderPage()
    expect(await screen.findByText('Notification 7')).toBeTruthy()
    expect(screen.getAllByText('notifications.unread')).toHaveLength(1)
    expect(listMock).toHaveBeenLastCalledWith(undefined, 5, 0, undefined, true)
    expect(button('actions.prev').disabled).toBe(true)

    fireEvent.click(button('actions.next'))
    expect(await screen.findByText('Notification 2')).toBeTruthy()
    expect(listMock).toHaveBeenLastCalledWith(undefined, 5, 5, undefined, true)
    expect(screen.queryByText('Notification 7')).toBeNull()
    expect(button('actions.next').disabled).toBe(true)
  })

  it('turns Next off when there are no notifications', async () => {
    serve(0)
    renderPage()
    expect(await screen.findByText('status.noNotifications')).toBeTruthy()
    expect(button('actions.next').disabled).toBe(true)
  })

  it('shows them as read once the bell has marked them', async () => {
    serve(2)
    renderPage()
    expect(await screen.findByText('notifications.unread')).toBeTruthy()

    act(() => {
      window.dispatchEvent(new Event(NOTIFICATIONS_READ_EVENT))
    })
    expect(screen.queryByText('notifications.unread')).toBeNull()
    expect(screen.getByText('Notification 2')).toBeTruthy()
  })

  it('opens what a notification is about', async () => {
    serve(1)
    renderPage()
    fireEvent.click(await screen.findByText('Notification 1'))
    expect(await screen.findByText('Client page')).toBeTruthy()
  })

  it('shows an error instead of an empty list when loading fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    listMock.mockRejectedValue(new Error('Network Error'))
    renderPage()

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'notifications.loadFailed'
      )
    )
    expect(screen.queryByText('status.noNotifications')).toBeNull()
  })
})
