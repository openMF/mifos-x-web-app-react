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
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { listMock, markReadMock, toastError } = vi.hoisted(() => ({
  listMock: vi.fn(),
  markReadMock: vi.fn(),
  toastError: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  NotificationApi: class {
    getAllNotifications = listMock
    update5 = markReadMock
  },
}))
vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))
vi.mock('sonner', () => ({ toast: { error: toastError } }))
vi.mock('react-i18next', () => {
  const t = (key: string, options?: { unread: number }) =>
    options ? `${key} ${options.unread}` : key
  return { useTranslation: () => ({ t, i18n: { language: 'en-US' } }) }
})

import { NOTIFICATIONS_READ_EVENT } from '@/lib/notifications'
import NotificationBell from '../NotificationBell'

const unreadItem = {
  id: 2,
  objectType: 'client',
  objectId: 7,
  content: 'New client created',
  createdAt: '2027-01-02T10:00:00',
  isRead: false,
}
const readItem = {
  id: 1,
  objectType: 'other',
  objectId: 5,
  content: 'Something else',
  isRead: true,
}

/** Answers both requests the way Fineract does: isRead=true returns everything */
const answerWith = (unread: number, items: object[]) =>
  listMock.mockImplementation(
    async (_orderBy, _limit, _offset, _sortOrder, isRead) => ({
      data: isRead
        ? { totalFilteredRecords: items.length, pageItems: items }
        : { totalFilteredRecords: unread, pageItems: [] },
    })
  )

const Path = () => <div data-testid="path">{useLocation().pathname}</div>

const renderBell = () =>
  render(
    <MemoryRouter initialEntries={['/home']}>
      <NotificationBell />
      <Path />
    </MemoryRouter>
  )

const bellWithUnread = (unread: number) =>
  screen.findByRole('button', { name: `notifications.bellUnread ${unread}` })

describe('NotificationBell', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    answerWith(1, [unreadItem, readItem])
    markReadMock.mockResolvedValue({})
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('shows the unread count, and no count when everything is read', async () => {
    answerWith(120, [])
    const { unmount } = renderBell()
    expect((await bellWithUnread(120)).textContent).toBe('99+')
    unmount()

    answerWith(0, [])
    renderBell()
    await waitFor(() => expect(listMock).toHaveBeenCalledTimes(2))
    const bell = screen.getByRole('button', {
      name: 'accessibility.notifications',
    })
    expect(bell.textContent).toBe('')
  })

  it('reads the count again every minute until it is removed', async () => {
    vi.useFakeTimers()
    const { unmount } = renderBell()
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(listMock).toHaveBeenCalledTimes(1)

    answerWith(4, [])
    await act(() => vi.advanceTimersByTimeAsync(60_000))
    expect(
      screen.getByRole('button', { name: 'notifications.bellUnread 4' })
    ).toBeTruthy()

    unmount()
    await vi.advanceTimersByTimeAsync(120_000)
    expect(listMock).toHaveBeenCalledTimes(2)
  })

  it('marks the notifications as read when the list closes, not before', async () => {
    const onRead = vi.fn()
    window.addEventListener(NOTIFICATIONS_READ_EVENT, onRead, { once: true })
    renderBell()
    fireEvent.click(await bellWithUnread(1))
    expect(await screen.findByText('New client created')).toBeTruthy()
    expect(screen.getAllByText('notifications.unread')).toHaveLength(1)
    expect(markReadMock).not.toHaveBeenCalled()

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    await waitFor(() => expect(onRead).toHaveBeenCalledTimes(1))
    expect(markReadMock).toHaveBeenCalledTimes(1)
    expect(
      await screen.findByRole('button', { name: 'accessibility.notifications' })
    ).toBeTruthy()
  })

  it('keeps the count when Fineract does not mark them as read', async () => {
    markReadMock.mockRejectedValue(new Error('Network Error'))
    renderBell()
    fireEvent.click(await bellWithUnread(1))
    await screen.findByText('New client created')
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })

    await waitFor(() => expect(console.error).toHaveBeenCalled())
    expect(await bellWithUnread(1)).toBeTruthy()
  })

  it('opens the client and marks the notifications as read', async () => {
    renderBell()
    fireEvent.click(await bellWithUnread(1))
    fireEvent.click(await screen.findByText('New client created'))

    await waitFor(() =>
      expect(screen.getByTestId('path').textContent).toBe('/clients/7/general')
    )
    expect(markReadMock).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Something else')).toBeNull()
  })

  it('puts the focus at the top of the list, not on the link below it', async () => {
    renderBell()
    fireEvent.click(await bellWithUnread(1))
    expect(document.activeElement).toBe(await screen.findByRole('dialog'))
  })

  it('says so when a notification cannot be opened', async () => {
    renderBell()
    fireEvent.click(await bellWithUnread(1))
    fireEvent.click(await screen.findByText('Something else'))

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith('notifications.openFailed')
    )
    expect(screen.getByTestId('path').textContent).toBe('/home')
  })

  it('shows an error, and marks nothing as read, when the list fails', async () => {
    renderBell()
    const bell = await bellWithUnread(1)
    listMock.mockRejectedValue(new Error('Network Error'))
    fireEvent.click(bell)

    expect((await screen.findByRole('alert')).textContent).toBe(
      'notifications.loadFailed'
    )
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(markReadMock).not.toHaveBeenCalled()
  })

  it('opens the Notifications page from the empty list', async () => {
    answerWith(0, [])
    renderBell()
    fireEvent.click(
      screen.getByRole('button', { name: 'accessibility.notifications' })
    )
    expect(await screen.findByText('status.noNotifications')).toBeTruthy()

    fireEvent.click(
      screen.getByRole('button', { name: 'notifications.viewAll' })
    )
    expect(screen.getByTestId('path').textContent).toBe('/notifications')
    expect(markReadMock).not.toHaveBeenCalled()
  })
})
