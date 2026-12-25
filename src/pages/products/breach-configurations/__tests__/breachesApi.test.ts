/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

const http = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
}))
vi.mock('@/lib/axios', () => ({ default: http }))

import {
  breachConflict,
  createBreach,
  deleteBreach,
  getBreach,
  getBreachTemplate,
  listBreaches,
  updateBreach,
} from '../breachesApi'

afterEach(() => vi.clearAllMocks())

const payload = {
  name: 'B',
  breachFrequency: 1,
  breachFrequencyType: 'DAYS',
  breachAmountCalculationType: 'FLAT',
  breachAmount: 5,
}

describe('breach API', () => {
  it('reads the template, the list and one breach', async () => {
    const { signal } = new AbortController()
    http.get.mockResolvedValue({ data: null })
    await getBreachTemplate(signal)
    await expect(listBreaches(signal)).resolves.toEqual([])
    await getBreach(4, signal)
    expect(http.get.mock.calls).toEqual([
      ['v1/working-capital/breach/template', { signal }],
      ['v1/working-capital/breach/breaches', { signal }],
      ['v1/working-capital/breach/breaches/4', { signal }],
    ])
  })

  it('creates, updates and deletes', async () => {
    http.post.mockResolvedValue({ data: { resourceId: 4 } })
    http.put.mockResolvedValue({ data: { resourceId: 4 } })
    http.delete.mockResolvedValue({})
    await createBreach(payload)
    await updateBreach(4, payload)
    await deleteBreach(4)
    expect(http.post).toHaveBeenCalledWith(
      'v1/working-capital/breach/breaches',
      payload
    )
    expect(http.put).toHaveBeenCalledWith(
      'v1/working-capital/breach/breaches/4',
      payload
    )
    expect(http.delete).toHaveBeenCalledWith(
      'v1/working-capital/breach/breaches/4'
    )
  })
})

describe('breachConflict', () => {
  const code = (kind: string) => `error.msg.data.integrity.issue.entity.${kind}`

  it('recognises a taken name and a breach in use', () => {
    expect(
      breachConflict({
        response: {
          data: { errors: [{ userMessageGlobalisationCode: code('linked') }] },
        },
      })
    ).toBe('linked')
    expect(
      breachConflict({
        response: {
          data: { userMessageGlobalisationCode: code('duplicated') },
        },
      })
    ).toBe('duplicated')
  })

  it('leaves any other error alone', () => {
    expect(breachConflict(new Error('Network Error'))).toBeNull()
    expect(breachConflict(undefined)).toBeNull()
  })
})
