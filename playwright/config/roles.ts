/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/**
 * The accounts the browser specs log in with. Same contract as
 * `openMF/web-app:playwright/config/roles.ts`; only the roles this suite
 * uses are listed.
 */
export interface AuthRole {
  id: string
  usernameEnv: string
  passwordEnv: string
  defaultUsername: string
  defaultPassword: string
  storageStateFile: string
  description: string
}

export const ROLES = {
  default: {
    id: 'default',
    usernameEnv: 'E2E_USERNAME',
    passwordEnv: 'E2E_PASSWORD',
    defaultUsername: 'mifos',
    defaultPassword: 'password',
    storageStateFile: 'playwright/.auth/user.json',
    description: 'Default Fineract super-user (mifos/password).',
  },
} as const satisfies Record<string, AuthRole>

export type RoleId = keyof typeof ROLES
