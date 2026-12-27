/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { PostGroupsGroupIdRequest } from '@/fineract-api'

export type MemberCommand = 'associateClients' | 'disassociateClients'

/** Fineract takes the client ids as clientMembers, which the generated request type lacks */
export const memberCommandBody = (clientId?: number) =>
  ({ clientMembers: [clientId] }) as unknown as PostGroupsGroupIdRequest

/** The message Fineract returned with a refused command, if any */
export const fineractErrorMessage = (error: unknown): string | undefined => {
  const data = (
    error as {
      response?: {
        data?: {
          defaultUserMessage?: string
          errors?: Array<{ defaultUserMessage?: string }>
        }
      }
    }
  )?.response?.data
  return data?.errors?.[0]?.defaultUserMessage ?? data?.defaultUserMessage
}
