/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/roboto/300.css'
import '@fontsource/roboto/400.css'
import '@fontsource/roboto/500.css'
import '@fontsource/roboto/700.css'
import './index.css'
import './lib/i18n'
import App from './App.tsx'
import { store } from './app/store'
import { Provider } from 'react-redux'
import { startTwoFactorSync } from './lib/two-factor-sync'
import { requestSharedSession, startSessionShare } from './lib/session-share'
import { getStoredUserDetails } from './lib/user-details'
import { setUser } from './pages/login/loginSlice'

startTwoFactorSync()
startSessionShare(() => window.location.reload())

const render = () =>
  createRoot(document.getElementById('root')!).render(
    <Provider store={store}>
      <StrictMode>
        <Suspense
          fallback={
            <div className="flex items-center justify-center h-screen">
              Loading...
            </div>
          }
        >
          <App />
        </Suspense>
      </StrictMode>
    </Provider>
  )

// A new tab of a session signed in without "Remember me" has no sign-in of
// its own yet. The store read the sign-in when it loaded, so it is told about
// a shared one before the first render.
void requestSharedSession().then(shared => {
  if (shared) store.dispatch(setUser(getStoredUserDetails()))
  render()
})
