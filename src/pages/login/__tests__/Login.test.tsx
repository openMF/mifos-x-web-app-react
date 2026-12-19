/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { configureStore } from '@reduxjs/toolkit'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { checkConnection, loginFineract, isOidcUsable } = vi.hoisted(() => ({
  checkConnection: vi.fn(),
  loginFineract: vi.fn(),
  isOidcUsable: vi.fn(() => false),
}))

vi.mock('@/lib/fineract-version', () => ({ checkConnection }))
vi.mock('@/pages/login/loginApi', () => ({ loginFineract }))
vi.mock('@/lib/oidc-config', () => ({ isOidcUsable }))
vi.mock('@/pages/login/OidcLoginButton', () => ({
  default: () => <button type="button">Sign in with SSO</button>,
}))

import Login from '@/pages/login/Login'
import authReducer from '@/pages/login/loginSlice'

const renderLogin = () =>
  render(
    <Provider store={configureStore({ reducer: { auth: authReducer } })}>
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    </Provider>
  )

const username = () => screen.getByPlaceholderText('Username / Email')
const password = () => screen.getByPlaceholderText('Password')
const loginButton = () =>
  screen.getByRole('button', { name: 'Login' }) as HTMLButtonElement

const type = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } })

describe('Login', () => {
  beforeEach(() => {
    localStorage.clear()
    loginFineract.mockReset()
    checkConnection.mockReset()
    checkConnection.mockReturnValue(new Promise(() => undefined))
    isOidcUsable.mockReturnValue(false)
  })
  afterEach(() => cleanup())

  it('opens with Login disabled and no field errors', () => {
    renderLogin()

    expect(loginButton().disabled).toBe(true)
    expect(screen.queryByText('Username is required')).toBeNull()
    expect(screen.queryByText('Password is required')).toBeNull()
  })

  it('says a field is required once the user leaves it empty', () => {
    renderLogin()

    fireEvent.blur(username())
    const usernameError = screen.getByText('Username is required')
    expect(username().getAttribute('aria-describedby')).toBe(usernameError.id)
    expect(username().getAttribute('aria-invalid')).toBe('true')
    expect(screen.queryByText('Password is required')).toBeNull()

    fireEvent.blur(password())
    const passwordError = screen.getByText('Password is required')
    expect(password().getAttribute('aria-describedby')).toBe(passwordError.id)
    expect(password().getAttribute('aria-invalid')).toBe('true')
  })

  it('keeps Login disabled while the password is shorter than 8 characters', () => {
    renderLogin()

    type(username(), 'officer')
    type(password(), 'seven77')
    fireEvent.blur(password())

    expect(loginButton().disabled).toBe(true)
    expect(
      screen.getByText('Password must be at least 8 characters')
    ).toBeTruthy()

    type(password(), 'eight888')

    expect(loginButton().disabled).toBe(false)
    expect(
      screen.queryByText('Password must be at least 8 characters')
    ).toBeNull()
    expect(password().getAttribute('aria-invalid')).toBeNull()
  })

  it('does not count a username of only spaces', () => {
    renderLogin()

    type(username(), '   ')
    type(password(), 'eight888')

    expect(loginButton().disabled).toBe(true)
  })

  it('does not sign in when Enter submits an incomplete form', () => {
    renderLogin()

    type(username(), 'officer')
    fireEvent.submit(username().closest('form') as HTMLFormElement)

    expect(loginFineract).not.toHaveBeenCalled()
    expect(screen.getByText('Password is required')).toBeTruthy()
  })

  it('signs in with what was typed once both fields are filled', async () => {
    loginFineract.mockRejectedValue(new Error('refused'))
    renderLogin()

    type(username(), 'officer')
    type(password(), 'eight888')
    fireEvent.click(loginButton())

    await waitFor(() => expect(loginFineract).toHaveBeenCalledTimes(1))
    expect(loginFineract.mock.calls[0].slice(0, 2)).toEqual([
      'officer',
      'eight888',
    ])
    expect(
      await screen.findByText('Login failed. Please check your credentials.')
    ).toBeTruthy()
  })

  it('has no Forgot Password button, which did nothing', () => {
    renderLogin()

    expect(screen.queryByRole('button', { name: /forgot/i })).toBeNull()
  })

  it('shows the selected server and tenant instead of fixed text', () => {
    renderLogin()

    const details = screen.getByRole('region', { name: 'Connection' })
    expect(details.textContent).toContain('localhost:8443')
    expect(details.textContent).toContain('default')
    expect(details.textContent).not.toContain('250518 - cf693b0f')
    expect(checkConnection).toHaveBeenCalledWith('https://localhost:8443')
  })

  describe('choosing another server', () => {
    // Radix Select needs these, which jsdom does not have.
    beforeEach(() => {
      Element.prototype.hasPointerCapture = () => false
      Element.prototype.releasePointerCapture = () => undefined
      Element.prototype.scrollIntoView = () => undefined
    })

    const chooseServer = async (name: string) => {
      fireEvent.pointerDown(screen.getAllByRole('combobox')[0], {
        button: 0,
        ctrlKey: false,
        pointerType: 'mouse',
      })
      fireEvent.click(await screen.findByRole('option', { name }))
    }

    it('describes the chosen server for password sign-in', async () => {
      renderLogin()

      await chooseServer('https://demo.mifos.community')

      const details = screen.getByRole('region', { name: 'Connection' })
      expect(details.textContent).toContain('demo.mifos.community')
      expect(checkConnection).toHaveBeenLastCalledWith(
        'https://demo.mifos.community'
      )
    })

    it('keeps describing the stored server and tenant for single sign-on, which does not save the choice', async () => {
      isOidcUsable.mockReturnValue(true)
      localStorage.setItem('mifosServer', 'https://sandbox.mifos.community')
      renderLogin()

      await chooseServer('https://demo.mifos.community')

      const details = screen.getByRole('region', { name: 'Connection' })
      expect(details.textContent).toContain('sandbox.mifos.community')
      expect(details.textContent).not.toContain('demo.mifos.community')
      expect(details.textContent).toContain('default')
      expect(checkConnection).toHaveBeenCalledWith(
        'https://sandbox.mifos.community'
      )
      expect(checkConnection).not.toHaveBeenCalledWith(
        'https://demo.mifos.community'
      )
    })
  })
})
