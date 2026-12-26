/**
 * Copyright since 2026 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/**
 * Browser specs that answer every Fineract call themselves and seed
 * their own session (see `fixtures/mocked-session.ts`), so they need no
 * backend and no `setup` login.
 *
 * `playwright.config.ts` runs these in the `mocked` project and makes
 * the `chromium` project ignore them. Both projects read this one list,
 * so a spec can never run in both or fall out of both.
 *
 * Only add a spec here when it makes no real backend call: no
 * factories, no `request` fixture calls to Fineract and no
 * `route.continue()` that reaches the network.
 */
export const MOCKED_SPECS: string[] = [
  'audit-workspace.spec.ts',
  'checker-inbox-workspace.spec.ts',
  'client-approval-workspace.spec.ts',
  'clients/address-location.spec.ts',
  'copilot-usability.spec.ts',
  'loan-approval-workspace.spec.ts',
  'loans/loan-documents.spec.ts',
  'record-loading.spec.ts',
].map((spec: string) => `**/playwright/tests/${spec}`)
