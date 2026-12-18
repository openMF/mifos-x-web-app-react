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
  clearAuthSession,
  commitPasswordSession,
  encodeBasicCredential,
  getAuthToken,
  getStoredAuthSessionId,
  readSessionUserDetails,
  hasSession,
  setTwoFactorToken,
  type RequestTarget,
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
import { toUserDetails, type UserDetails } from '@/lib/user-details'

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
  user: hasSession() ? toUserDetails(readSessionUserDetails()) : null,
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
 * Monotonic generation counter for sign-in attempts in this tab. Ensures a
 * late response cannot overwrite a newer attempt or a logout even when the
 * stored session id stayed null.
 */
let latestLoginAttempt = 0
let latestLoginRequestId: string | null = null
let inLogoutReducer = false

/** True while the logout reducer is synchronously clearing storage. */
export const isInLogoutReducer = (): boolean => inLogoutReducer

const toSignedInUser = (
  username: string,
  data: Record<string, unknown>
): SignedInUser | null => {
  if (typeof data.userId !== 'number') return null
  return {
    userId: data.userId,
    username: String(data.username ?? username),
    officeName:
      typeof data.officeName === 'string' ? data.officeName : undefined,
    roles: Array.isArray(data.roles)
      ? (data.roles as SignedInUser['roles'])
      : undefined,
  }
}

/**
 * Stores what a finished password sign-in needs as a single logical session
 * transition. It replaces whatever the browser held before, two-factor state
 * and permissions included, so a token or the permissions of a previous user
 * are never applied to this user. Returns who signed in, with their
 * permissions.
 */
const storePasswordSession = (
  authKey: string,
  username: string,
  target: RequestTarget,
  data: Record<string, unknown>,
  twoFactor?: { token: string; validTo: number; rememberMe: boolean }
): UserDetails | null => {
  clearPendingRenewal()
  clearPendingVerification()

  const details = toUserDetails(data)
  commitPasswordSession({
    authKey,
    target,
    user: toSignedInUser(username, data),
    details: details ? (details as unknown as Record<string, unknown>) : null,
    twoFactor,
  })
  return details
}

export const loginUser = createAsyncThunk(
  'auth/login',
  async (
    {
      username,
      password,
      rememberMe = false,
      target: requestedTarget,
    }: {
      username: string
      password: string
      rememberMe?: boolean
      target?: RequestTarget
    },
    thunkAPI
  ) => {
    // Keep the chosen server and tenant with this sign-in attempt only; do not
    // publish them into shared storage until authentication succeeds.
    const attempt = ++latestLoginAttempt
    clearPendingRenewal()
    clearPendingVerification()
    const target = requestedTarget ?? captureTarget()
    const sessionIdAtStart = getStoredAuthSessionId()
    const isAttemptCurrent = () =>
      attempt === latestLoginAttempt &&
      getStoredAuthSessionId() === sessionIdAtStart

    let data: Record<string, unknown>
    try {
      data = await loginFineract(username, password, target)
    } catch (err: unknown) {
      if (!isAttemptCurrent()) {
        return thunkAPI.rejectWithValue(SESSION_CHANGED)
      }
      const renewal = getSignInRenewal(
        { error: err },
        username,
        password,
        target
      )
      if (renewal) {
        // Kept for the sign-in that follows the renewal.
        setPendingRenewal({
          ...renewal,
          rememberMe,
          sessionId: sessionIdAtStart,
        })
        return thunkAPI.rejectWithValue(RENEW_PASSWORD)
      }
      return thunkAPI.rejectWithValue('Login failed')
    }

    if (!isAttemptCurrent()) {
      return thunkAPI.rejectWithValue(SESSION_CHANGED)
    }

    const renewal = getSignInRenewal({ data }, username, password, target)
    if (renewal) {
      setPendingRenewal({
        ...renewal,
        rememberMe,
        sessionId: sessionIdAtStart,
      })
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
        sessionId: sessionIdAtStart,
      })
      return thunkAPI.rejectWithValue(TWO_FACTOR)
    }

    return storePasswordSession(authKey, username, target, data)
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
    if (verification.reason === 'signIn') {
      // Signing out, here or in another tab (see two-factor-sync), or a newer
      // sign-in cancels an attempt waiting for its code.
      if (getPendingVerification() !== verification) {
        return thunkAPI.rejectWithValue(SESSION_CHANGED)
      }
      if (
        verification.sessionId !== undefined &&
        getStoredAuthSessionId() !== verification.sessionId
      ) {
        clearPendingVerification(verification)
        return thunkAPI.rejectWithValue(SESSION_CHANGED)
      }
      latestLoginAttempt += 1
      const details = storePasswordSession(
        verification.authKey,
        verification.username,
        verification.target,
        verification.user ?? {},
        {
          token: accessToken.token,
          validTo: accessToken.validTo,
          rememberMe: verification.rememberMe,
        }
      )
      return details
    }

    // Resuming an existing session whose two-factor token expired: ensure the
    // exact same session and target are still active before attaching the token.
    const currentSessionId = getStoredAuthSessionId()
    if (
      (verification.sessionId && currentSessionId !== verification.sessionId) ||
      getAuthToken() !== verification.authKey
    ) {
      clearPendingVerification(verification)
      return thunkAPI.rejectWithValue(SESSION_CHANGED)
    }
    if (targetChanged(verification)) {
      clearPendingVerification(verification)
      return thunkAPI.rejectWithValue(TARGET_CHANGED)
    }

    clearPendingVerification(verification)
    setTwoFactorToken(
      accessToken.token,
      accessToken.validTo,
      verification.rememberMe,
      currentSessionId ?? undefined
    )
    return toUserDetails(verification.user)
  }
)

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    logout: {
      reducer: (state, action: PayloadAction<string | null | undefined>) => {
        if (
          action.payload !== undefined &&
          getStoredAuthSessionId() !== action.payload
        ) {
          return
        }
        latestLoginAttempt += 1
        latestLoginRequestId = null
        state.loading = false
        state.user = null
        state.isAuthenticated = false
        state.error = null
        inLogoutReducer = true
        try {
          clearAuthSession()
        } finally {
          inLogoutReducer = false
        }
        clearPendingRenewal()
        clearPendingVerification()
      },
      prepare: (expectedSessionId?: string | null) => ({
        payload: expectedSessionId,
      }),
    },
    /**
     * Reconciles Redux auth state with the committed session record after
     * same-tab commits or cross-tab sign-out/replacement.
     */
    syncSession: (
      state,
      action: PayloadAction<{
        isAuthenticated: boolean
        user: UserDetails | null
      }>
    ) => {
      if (!action.payload.isAuthenticated) {
        latestLoginAttempt += 1
        latestLoginRequestId = null
        state.loading = false
        state.user = null
        state.isAuthenticated = false
        state.error = null
        return
      }
      latestLoginAttempt += 1
      state.user = action.payload.user
      state.isAuthenticated = true
    },
    /** The OIDC sign-in, which learns who signed in from /userdetails. */
    setUser: (state, action: PayloadAction<UserDetails | null>) => {
      latestLoginAttempt += 1
      state.user = action.payload
      state.isAuthenticated = true
    },
  },
  extraReducers: builder => {
    builder
      .addCase(loginUser.pending, (state, action) => {
        latestLoginRequestId = action.meta.requestId
        state.loading = true
        state.error = null
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        if (latestLoginRequestId === action.meta.requestId) {
          state.loading = false
        }
        state.user = action.payload
        state.isAuthenticated = true
      })
      .addCase(loginUser.rejected, (state, action) => {
        if (latestLoginRequestId === action.meta.requestId) {
          state.loading = false
        }
        if (action.payload === SESSION_CHANGED) return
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

export const { logout, setUser, syncSession } = authSlice.actions
export default authSlice.reducer
