/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import type { PayloadAction } from '@reduxjs/toolkit'
import { loginFineract } from '@/pages/login/loginApi'
import {
  captureTarget,
  clearAuthToken,
  clearOidcToken,
  clearTwoFactorState,
  encodeBasicCredential,
  getAuthToken,
  hasSession,
  setBasicToken,
  setSignedInUser,
  setTwoFactorToken,
  type SignedInUser,
} from '@/lib/http-client'
import {
  clearPendingRenewal,
  getSignInRenewal,
  setPendingRenewal,
} from '@/lib/password-renewal'
import {
  clearPendingVerification,
  getPendingVerification,
  requiresTwoFactor,
  setPendingVerification,
  targetChanged,
  type PendingVerification,
  type TwoFactorAccessToken,
} from '@/lib/two-factor'
import {
  clearStoredUserDetails,
  getStoredUserDetails,
  setStoredUserDetails,
  toUserDetails,
  type UserDetails,
} from '@/lib/user-details'

interface AuthState {
  loading: boolean
  /**
   * Who is signed in, with their permissions. Restored from storage on load,
   * so a reload keeps them; null when signed out, or for a session signed in
   * before the details were stored.
   */
  user: UserDetails | null
  error: string | null
  isAuthenticated: boolean
}

const initialState: AuthState = {
  loading: false,
  user: hasSession() ? getStoredUserDetails() : null,
  error: null,
  isAuthenticated: hasSession(),
}

/** Rejection value when Fineract wants a new password before sign-in. */
export const RENEW_PASSWORD = 'renewPassword'

/** Rejection value when Fineract wants a one-time code before sign-in. */
export const TWO_FACTOR = 'twoFactor'

/** Sign-in rejections that only send the user to the next step. */
const NEXT_STEP = [RENEW_PASSWORD, TWO_FACTOR]

/**
 * Stores what a finished password sign-in needs. It replaces whatever the
 * browser held before, two-factor state and permissions included, so a token
 * or the permissions of a previous user are never applied to this user.
 * With "Remember me" it survives closing the browser; without it, it lasts
 * for this browser session. Returns who signed in, with their permissions.
 */
const storePasswordSession = (
  authKey: string,
  username: string,
  data: Record<string, unknown>,
  rememberMe: boolean
): UserDetails | null => {
  clearPendingRenewal()
  clearPendingVerification()
  clearTwoFactorState()
  setBasicToken(authKey, rememberMe)
  if (typeof data.userId === 'number') {
    setSignedInUser({
      userId: data.userId,
      username: String(data.username ?? username),
      officeName:
        typeof data.officeName === 'string' ? data.officeName : undefined,
      roles: Array.isArray(data.roles)
        ? (data.roles as SignedInUser['roles'])
        : undefined,
    })
  }
  // Password sign-in replaces any OIDC session: getAuthHeaders prefers the
  // OIDC token, so leaving it behind would keep calling Fineract as the
  // previously signed-in user.
  clearOidcToken()

  // Replaced even when this response lists none, so the previous user's
  // permissions are never applied to this user.
  const details = toUserDetails(data)
  if (details) {
    setStoredUserDetails(details)
  } else {
    clearStoredUserDetails()
  }
  return details
}

export const loginUser = createAsyncThunk(
  'auth/login',
  async (
    {
      username,
      password,
      rememberMe = false,
    }: { username: string; password: string; rememberMe?: boolean },
    thunkAPI
  ) => {
    // Where this sign-in goes, read once: the renewal it may lead to must go
    // to the same server and tenant even if another tab changes them.
    const target = captureTarget()
    let data: Record<string, unknown>
    try {
      data = await loginFineract(username, password, target)
    } catch (err: unknown) {
      const renewal = getSignInRenewal(
        { error: err },
        username,
        password,
        target
      )
      if (renewal) {
        // Kept for the sign-in that follows the renewal.
        setPendingRenewal({ ...renewal, rememberMe })
        return thunkAPI.rejectWithValue(RENEW_PASSWORD)
      }
      return thunkAPI.rejectWithValue('Login failed')
    }

    const renewal = getSignInRenewal({ data }, username, password, target)
    if (renewal) {
      setPendingRenewal({ ...renewal, rememberMe })
      return thunkAPI.rejectWithValue(RENEW_PASSWORD)
    }

    const authKey = encodeBasicCredential(username, password)

    // The password is right, but nothing opens until a one-time code is
    // entered. Nothing is stored yet: the code page finishes the sign-in.
    if (requiresTwoFactor(data)) {
      clearPendingRenewal()
      setPendingVerification({
        username,
        authKey,
        // Where the password was checked, not where another tab may have
        // pointed the stored target meanwhile.
        target,
        rememberMe,
        reason: 'signIn',
        user: data,
      })
      return thunkAPI.rejectWithValue(TWO_FACTOR)
    }

    return storePasswordSession(authKey, username, data, rememberMe)
  }
)

/** Rejection value when the browser moved to another credential meanwhile. */
export const SESSION_CHANGED = 'sessionChanged'

/** Rejection value when another tab changed the server or tenant meanwhile. */
export const TARGET_CHANGED = 'targetChanged'

/**
 * Finishes a sign-in, or resumes a session, with the access token Fineract
 * gave for a valid one-time code.
 */
export const completeTwoFactor = createAsyncThunk(
  'auth/completeTwoFactor',
  async (
    {
      verification,
      accessToken,
    }: {
      verification: PendingVerification
      accessToken: TwoFactorAccessToken
    },
    thunkAPI
  ) => {
    // Checked before anything is stored. The stored server and tenant are
    // what every later request uses, so they must still be the ones the
    // code was checked against.
    if (targetChanged(verification)) {
      clearPendingVerification()
      return thunkAPI.rejectWithValue(TARGET_CHANGED)
    }

    let details: UserDetails | null = null
    if (verification.reason === 'signIn') {
      // Signing out, here or in another tab (see two-factor-sync), cancels a
      // sign-in that is waiting for its code.
      if (getPendingVerification() !== verification) {
        return thunkAPI.rejectWithValue(SESSION_CHANGED)
      }
      details = storePasswordSession(
        verification.authKey,
        verification.username,
        verification.user ?? {},
        verification.rememberMe
      )
    } else if (getAuthToken() !== verification.authKey) {
      // Signed out, or signed in as someone else in another tab, while the
      // code was entered: the token would belong to the wrong credential.
      clearPendingVerification()
      return thunkAPI.rejectWithValue(SESSION_CHANGED)
    }

    clearPendingVerification()
    setTwoFactorToken(
      accessToken.token,
      accessToken.validTo,
      verification.rememberMe
    )
    return details ?? toUserDetails(verification.user)
  }
)

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    logout: state => {
      state.user = null
      state.isAuthenticated = false
      clearAuthToken()
      clearOidcToken()
      clearPendingRenewal()
      clearPendingVerification()
      clearStoredUserDetails()
    },
    /** The OIDC sign-in, which learns who signed in from /userdetails. */
    setUser: (state, action: PayloadAction<UserDetails | null>) => {
      state.user = action.payload
      state.isAuthenticated = true
    },
  },
  extraReducers: builder => {
    builder
      .addCase(loginUser.pending, state => {
        state.loading = true
        state.error = null
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.loading = false
        state.user = action.payload
        state.isAuthenticated = true
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.loading = false
        // Not a failure: the sign-in page moves on to the renewal or code
        // page.
        state.error = NEXT_STEP.includes(action.payload as string)
          ? null
          : (action.payload as string)
      })
      .addCase(completeTwoFactor.fulfilled, (state, action) => {
        state.isAuthenticated = true
        if (action.payload) state.user = action.payload
      })
  },
})

export const { logout, setUser } = authSlice.actions
export default authSlice.reducer
