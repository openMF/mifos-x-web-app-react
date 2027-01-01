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
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { encodeBasicCredential } from '@/lib/http-client'

import ViewUsers from '../ViewUsers'

const { mockRetrieveOne31, mockChangePassword, mockDelete23 } = vi.hoisted(
  () => ({
    mockRetrieveOne31: vi.fn(),
    mockChangePassword: vi.fn(),
    mockDelete23: vi.fn(),
  })
)

vi.mock('@/fineract-api', () => ({
  UsersApi: class {
    retrieveOne31 = mockRetrieveOne31
    changePassword = mockChangePassword
    delete23 = mockDelete23
  },
}))

vi.mock('@/lib/fineract-openapi', () => ({
  getConfiguration: vi.fn().mockReturnValue({}),
}))

const RouteNavigator = ({ to }: { to: string }) => {
  const navigate = useNavigate()
  return (
    <button type="button" onClick={() => navigate(to)}>
      Switch User
    </button>
  )
}

const renderViewUsers = (
  initialRoute = '/appusers/1',
  nextRoute = '/appusers/2'
) =>
  render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <RouteNavigator to={nextRoute} />
      <Routes>
        <Route path="/appusers/:id" element={<ViewUsers />} />
        <Route path="/login" element={<div>Login Page</div>} />
      </Routes>
    </MemoryRouter>
  )

describe('ViewUsers', () => {
  let storage: Record<string, string>

  beforeEach(() => {
    vi.clearAllMocks()
    storage = {}
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage[key] ?? null,
      setItem: (key: string, value: string) => {
        storage[key] = value
      },
      removeItem: (key: string) => {
        delete storage[key]
      },
    })
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('updates stored Basic credential when signed-in user changes their own password', async () => {
    storage.mifosToken = btoa('mifos:oldpass')
    mockRetrieveOne31.mockResolvedValueOnce({
      data: { id: 1, username: 'mifos', firstname: 'App', lastname: 'User' },
    })
    mockChangePassword.mockResolvedValueOnce({ data: { resourceId: 1 } })

    renderViewUsers('/appusers/1')

    await waitFor(() => {
      expect(screen.getByText('mifos')).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: /change password/i }))
    fireEvent.change(screen.getByLabelText(/new password \*/i), {
      target: { value: 'newpass123' },
    })
    fireEvent.change(screen.getByLabelText(/repeat password \*/i), {
      target: { value: 'newpass123' },
    })

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /^change password$/i })
      )
    })

    await waitFor(() => {
      expect(screen.getByText('Password changed successfully!')).toBeTruthy()
    })
    expect(mockDelete23).not.toHaveBeenCalled()
    expect(storage.mifosToken).toBe(btoa('mifos:newpass123'))
  })

  it('keeps stored Basic credential unchanged when changing another user password', async () => {
    storage.mifosToken = btoa('mifos:oldpass')
    mockRetrieveOne31.mockResolvedValueOnce({
      data: { id: 2, username: 'alice', firstname: 'Alice', lastname: 'Smith' },
    })
    mockChangePassword.mockResolvedValueOnce({ data: { resourceId: 2 } })

    renderViewUsers('/appusers/2')

    await waitFor(() => {
      expect(screen.getByText('alice')).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: /change password/i }))
    fireEvent.change(screen.getByLabelText(/new password \*/i), {
      target: { value: 'alicepass123' },
    })
    fireEvent.change(screen.getByLabelText(/repeat password \*/i), {
      target: { value: 'alicepass123' },
    })

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /^change password$/i })
      )
    })

    await waitFor(() => {
      expect(screen.getByText('Password changed successfully!')).toBeTruthy()
    })
    expect(mockDelete23).not.toHaveBeenCalled()
    expect(storage.mifosToken).toBe(btoa('mifos:oldpass'))
  })

  it('resets dialog state and success banner when navigating to a different user', async () => {
    mockRetrieveOne31
      .mockResolvedValueOnce({
        data: { id: 1, username: 'user1', firstname: 'User', lastname: 'One' },
      })
      .mockResolvedValueOnce({
        data: { id: 2, username: 'user2', firstname: 'User', lastname: 'Two' },
      })
    mockChangePassword.mockResolvedValueOnce({ data: { resourceId: 1 } })

    renderViewUsers('/appusers/1', '/appusers/2')

    await waitFor(() => {
      expect(screen.getByText('user1')).toBeTruthy()
    })

    // Show success banner on user 1
    fireEvent.click(screen.getByRole('button', { name: /change password/i }))
    fireEvent.change(screen.getByLabelText(/new password \*/i), {
      target: { value: 'password123' },
    })
    fireEvent.change(screen.getByLabelText(/repeat password \*/i), {
      target: { value: 'password123' },
    })
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /^change password$/i })
      )
    })

    await waitFor(() => {
      expect(screen.getByText('Password changed successfully!')).toBeTruthy()
    })

    // Open dialog again and type partial input for user 1 before switching
    fireEvent.click(screen.getByRole('button', { name: /change password/i }))
    fireEvent.change(screen.getByLabelText(/new password \*/i), {
      target: { value: 'stale-pwd' },
    })

    // Switch route to user 2 (simulating browser back/forward navigation while dialog is open)
    fireEvent.click(screen.getByText('Switch User'))

    await waitFor(() => {
      expect(screen.getByText('user2')).toBeTruthy()
    })

    // Banner and open dialog must be cleared
    expect(screen.queryByText('Password changed successfully!')).toBeNull()
    expect(
      screen.queryByRole('heading', { name: 'Change Password' })
    ).toBeNull()
  })

  it('encodes UTF-8 passwords using encodeBasicCredential without logging out', async () => {
    storage.mifosToken = encodeBasicCredential('mifos', 'oldpass')
    mockRetrieveOne31.mockResolvedValueOnce({
      data: { id: 1, username: 'mifos', firstname: 'App', lastname: 'User' },
    })
    mockChangePassword.mockResolvedValueOnce({ data: { resourceId: 1 } })

    renderViewUsers('/appusers/1')

    await waitFor(() => {
      expect(screen.getByText('mifos')).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: /change password/i }))
    fireEvent.change(screen.getByLabelText(/new password \*/i), {
      target: { value: 'abcde€é' },
    })
    fireEvent.change(screen.getByLabelText(/repeat password \*/i), {
      target: { value: 'abcde€é' },
    })

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /^change password$/i })
      )
    })

    await waitFor(() => {
      expect(screen.getByText('Password changed successfully!')).toBeTruthy()
    })
    expect(storage.mifosToken).toBe(encodeBasicCredential('mifos', 'abcde€é'))
    expect(screen.queryByText('Login Page')).toBeNull()
  })

  it('suppresses success banner on new user page if previous user request resolves after navigation', async () => {
    storage.mifosToken = encodeBasicCredential('mifos', 'oldpass')
    let resolvePendingChange!: (value: unknown) => void
    mockChangePassword.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolvePendingChange = resolve
        })
    )
    mockRetrieveOne31
      .mockResolvedValueOnce({
        data: { id: 1, username: 'mifos', firstname: 'App', lastname: 'User' },
      })
      .mockResolvedValueOnce({
        data: {
          id: 2,
          username: 'alice',
          firstname: 'Alice',
          lastname: 'Smith',
        },
      })

    renderViewUsers('/appusers/1', '/appusers/2')

    await waitFor(() => {
      expect(screen.getByText('mifos')).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: /change password/i }))
    fireEvent.change(screen.getByLabelText(/new password \*/i), {
      target: { value: 'newpass123' },
    })
    fireEvent.change(screen.getByLabelText(/repeat password \*/i), {
      target: { value: 'newpass123' },
    })
    fireEvent.click(screen.getByRole('button', { name: /^change password$/i }))

    // Navigate to user 2 before user 1's request finishes
    fireEvent.click(screen.getByText('Switch User'))

    await waitFor(() => {
      expect(screen.getByText('alice')).toBeTruthy()
    })

    // Resolve user 1's password change after user 2 has loaded
    await act(async () => {
      resolvePendingChange({ data: { resourceId: 1 } })
    })

    expect(storage.mifosToken).toBe(
      encodeBasicCredential('mifos', 'newpass123')
    )
    expect(mockDelete23).not.toHaveBeenCalled()
    expect(screen.queryByText('Password changed successfully!')).toBeNull()

    // User B's form should remain usable after User A rotated the credential
    mockChangePassword.mockResolvedValueOnce({ data: { resourceId: 2 } })
    fireEvent.click(screen.getByRole('button', { name: /change password/i }))
    fireEvent.change(screen.getByLabelText(/new password \*/i), {
      target: { value: 'alicepass123' },
    })
    fireEvent.change(screen.getByLabelText(/repeat password \*/i), {
      target: { value: 'alicepass123' },
    })

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /^change password$/i })
      )
    })

    await waitFor(() => {
      expect(mockChangePassword).toHaveBeenCalledWith(
        2,
        {
          password: 'alicepass123',
          repeatPassword: 'alicepass123',
        },
        expect.objectContaining({
          headers: expect.objectContaining({
            'Fineract-Platform-TenantId': 'default',
          }),
        })
      )
    })
    await waitFor(() => {
      expect(screen.getByText('Password changed successfully!')).toBeTruthy()
    })
    expect(mockDelete23).not.toHaveBeenCalled()
  })

  it('blocks submission if tenant changes after user details are loaded', async () => {
    storage.mifosTenant = 'default'
    storage.mifosToken = encodeBasicCredential('mifos', 'oldpass')
    mockRetrieveOne31.mockResolvedValueOnce({
      data: { id: 1, username: 'mifos', firstname: 'App', lastname: 'User' },
    })

    renderViewUsers('/appusers/1')

    await waitFor(() => {
      expect(screen.getByText('mifos')).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: /change password/i }))
    fireEvent.change(screen.getByLabelText(/new password \*/i), {
      target: { value: 'newpass123' },
    })
    fireEvent.change(screen.getByLabelText(/repeat password \*/i), {
      target: { value: 'newpass123' },
    })

    // Simulate another tab switching tenant before submit
    storage.mifosTenant = 'tenant2'

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /^change password$/i })
      )
    })

    expect(mockChangePassword).not.toHaveBeenCalled()
    expect(mockDelete23).not.toHaveBeenCalled()
    expect(
      screen.getByText(
        'Your session or tenant has changed. Please reload the page and try again.'
      )
    ).toBeTruthy()
  })

  it('does not overwrite stored credentials if another tab signs in to a different tenant while request is pending', async () => {
    storage.mifosTenant = 'default'
    storage.mifosToken = encodeBasicCredential('mifos', 'oldpass')
    let resolvePendingChange!: (value: unknown) => void
    mockChangePassword.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolvePendingChange = resolve
        })
    )
    mockRetrieveOne31.mockResolvedValueOnce({
      data: { id: 1, username: 'mifos', firstname: 'App', lastname: 'User' },
    })

    renderViewUsers('/appusers/1')

    await waitFor(() => {
      expect(screen.getByText('mifos')).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: /change password/i }))
    fireEvent.change(screen.getByLabelText(/new password \*/i), {
      target: { value: 'newpass123' },
    })
    fireEvent.change(screen.getByLabelText(/repeat password \*/i), {
      target: { value: 'newpass123' },
    })
    fireEvent.click(screen.getByRole('button', { name: /^change password$/i }))

    // Another tab signs in with the same username under a different tenant
    const newerSessionToken = encodeBasicCredential('mifos', 'other-tenant-pwd')
    storage.mifosTenant = 'tenant2'
    storage.mifosToken = newerSessionToken

    await act(async () => {
      resolvePendingChange({ data: { resourceId: 1 } })
    })

    expect(screen.queryByText('Password changed successfully!')).toBeNull()
    expect(mockDelete23).not.toHaveBeenCalled()
    expect(storage.mifosToken).toBe(newerSessionToken)
  })

  it('redirects to login if persisting rotated credential fails even after navigating to another user', async () => {
    storage.mifosToken = encodeBasicCredential('mifos', 'oldpass')
    let resolvePendingChange!: (value: unknown) => void
    mockChangePassword.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolvePendingChange = resolve
        })
    )
    mockRetrieveOne31
      .mockResolvedValueOnce({
        data: { id: 1, username: 'mifos', firstname: 'App', lastname: 'User' },
      })
      .mockResolvedValueOnce({
        data: {
          id: 2,
          username: 'alice',
          firstname: 'Alice',
          lastname: 'Smith',
        },
      })

    renderViewUsers('/appusers/1', '/appusers/2')

    await waitFor(() => {
      expect(screen.getByText('mifos')).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: /change password/i }))
    fireEvent.change(screen.getByLabelText(/new password \*/i), {
      target: { value: 'newpass123' },
    })
    fireEvent.change(screen.getByLabelText(/repeat password \*/i), {
      target: { value: 'newpass123' },
    })
    fireEvent.click(screen.getByRole('button', { name: /^change password$/i }))

    fireEvent.click(screen.getByText('Switch User'))

    await waitFor(() => {
      expect(screen.getByText('alice')).toBeTruthy()
    })

    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage[key] ?? null,
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
      removeItem: (key: string) => {
        delete storage[key]
      },
    })

    await act(async () => {
      resolvePendingChange({ data: { resourceId: 1 } })
    })

    expect(storage.mifosToken).toBeUndefined()
    expect(screen.getByText('Login Page')).toBeTruthy()
  })

  it('restarts active user fetch if local credential rotation completes while next user fetch is still pending', async () => {
    storage.mifosToken = encodeBasicCredential('mifos', 'oldpass')
    let resolvePendingChange!: (value: unknown) => void
    mockChangePassword.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolvePendingChange = resolve
        })
    )

    let resolveInitialUserB!: (value: unknown) => void
    mockRetrieveOne31
      .mockResolvedValueOnce({
        data: { id: 1, username: 'mifos', firstname: 'App', lastname: 'User' },
      })
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveInitialUserB = resolve
          })
      )
      .mockResolvedValueOnce({
        data: {
          id: 2,
          username: 'alice',
          firstname: 'Alice',
          lastname: 'Smith',
        },
      })

    renderViewUsers('/appusers/1', '/appusers/2')

    await waitFor(() => {
      expect(screen.getByText('mifos')).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: /change password/i }))
    fireEvent.change(screen.getByLabelText(/new password \*/i), {
      target: { value: 'newpass123' },
    })
    fireEvent.change(screen.getByLabelText(/repeat password \*/i), {
      target: { value: 'newpass123' },
    })
    fireEvent.click(screen.getByRole('button', { name: /^change password$/i }))

    // Navigate to B while A's password request is pending; B's details fetch is also still pending
    fireEvent.click(screen.getByText('Switch User'))

    // A resolves and rotates credential before B's initial fetch returns
    await act(async () => {
      resolvePendingChange({ data: { resourceId: 1 } })
    })

    // Resolve the superseded initial B fetch — must be ignored while restarted fetch loads B
    await act(async () => {
      resolveInitialUserB({
        data: {
          id: 2,
          username: 'stale-alice',
          firstname: 'Stale',
          lastname: 'User',
        },
      })
    })

    await waitFor(() => {
      expect(screen.getByText('alice')).toBeTruthy()
    })
    expect(screen.queryByText('stale-alice')).toBeNull()

    // B's Change Password dialog should now work with the rotated credential
    mockChangePassword.mockResolvedValueOnce({ data: { resourceId: 2 } })
    fireEvent.click(screen.getByRole('button', { name: /change password/i }))
    fireEvent.change(screen.getByLabelText(/new password \*/i), {
      target: { value: 'alicepass123' },
    })
    fireEvent.change(screen.getByLabelText(/repeat password \*/i), {
      target: { value: 'alicepass123' },
    })

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /^change password$/i })
      )
    })

    await waitFor(() => {
      expect(mockChangePassword).toHaveBeenCalledWith(
        2,
        {
          password: 'alicepass123',
          repeatPassword: 'alicepass123',
        },
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: `Basic ${encodeBasicCredential('mifos', 'newpass123')}`,
          }),
        })
      )
    })
    expect(mockDelete23).not.toHaveBeenCalled()
  })

  it('accepts user details read when same-account Basic token rotates in another tab while fetch is pending', async () => {
    storage.mifosTenant = 'default'
    storage.mifosToken = encodeBasicCredential('mifos', 'oldpass')

    let resolveFetch!: (value: unknown) => void
    mockRetrieveOne31.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveFetch = resolve
        })
    )

    renderViewUsers('/appusers/2')

    // Another tab rotates the same user's Basic token while details fetch is in flight
    storage.mifosToken = encodeBasicCredential('mifos', 'rotated-in-other-tab')

    await act(async () => {
      resolveFetch({
        data: {
          id: 2,
          username: 'alice',
          firstname: 'Alice',
          lastname: 'Smith',
        },
      })
    })

    await waitFor(() => {
      expect(screen.getByText('alice')).toBeTruthy()
    })

    // Password change on this page should use the rotated baseline rather than failing
    mockChangePassword.mockResolvedValueOnce({ data: { resourceId: 2 } })
    fireEvent.click(screen.getByRole('button', { name: /change password/i }))
    fireEvent.change(screen.getByLabelText(/new password \*/i), {
      target: { value: 'alicepass123' },
    })
    fireEvent.change(screen.getByLabelText(/repeat password \*/i), {
      target: { value: 'alicepass123' },
    })

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /^change password$/i })
      )
    })

    await waitFor(() => {
      expect(screen.getByText('Password changed successfully!')).toBeTruthy()
    })
    expect(mockDelete23).not.toHaveBeenCalled()
  })
})
