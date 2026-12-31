/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'

import accounting from '@/locales/en-US/accounting.json'
import auth from '@/locales/en-US/auth.json'
import clients from '@/locales/en-US/clients.json'
import common from '@/locales/en-US/common.json'
import copilot from '@/locales/en-US/copilot.json'
import datatables from '@/locales/en-US/datatables.json'
import organization from '@/locales/en-US/organization.json'

/**
 * Setup for component tests (`*.test.tsx`, run in jsdom).
 *
 * Strings load synchronously in English, so tests can find elements by the
 * words an officer reads. Add a namespace here when a tested component
 * needs one.
 */
void i18next.use(initReactI18next).init({
  lng: 'en-US',
  fallbackLng: 'en-US',
  ns: [
    'accounting',
    'auth',
    'clients',
    'common',
    'copilot',
    'datatables',
    'organization',
  ],
  defaultNS: 'common',
  resources: {
    'en-US': {
      accounting,
      auth,
      clients,
      common,
      copilot,
      datatables,
      organization,
    },
  },
  interpolation: { escapeValue: false },
})

// Browser features jsdom does not have. Each stands in with the quietest
// answer: no media query matches, nothing is ever resized, no pointer is
// captured and nothing scrolls (Radix Select uses the last two).
if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }) as MediaQueryList
}

if (typeof window.ResizeObserver === 'undefined') {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

if (!Element.prototype.hasPointerCapture) {
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.releasePointerCapture = () => undefined
}

if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => undefined
}
