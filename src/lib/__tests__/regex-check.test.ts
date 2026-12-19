/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  REGEX_DEADLINE_MS,
  REGEX_WORKER_START_MS,
  runRegexInWorker,
} from '../regex-check'

/**
 * Stands in for the worker: it loads (posts ready) unless told not to, then
 * answers a job by testing the pattern, unless told to hang like a pattern
 * that backtracks for a long time.
 */
class FakeWorker {
  static instances: FakeWorker[] = []
  static behaviour: 'answer' | 'hang' | 'never-load' = 'answer'

  onmessage: ((event: { data: unknown }) => void) | null = null
  onerror: (() => void) | null = null
  terminated = false

  constructor() {
    FakeWorker.instances.push(this)
    if (FakeWorker.behaviour !== 'never-load') {
      queueMicrotask(() => this.onmessage?.({ data: { ready: true } }))
    }
  }

  postMessage({ pattern, value }: { pattern: string; value: string }) {
    if (FakeWorker.behaviour === 'hang') return
    const matches = new RegExp(pattern).test(value)
    queueMicrotask(() => this.onmessage?.({ data: { matches } }))
  }

  terminate() {
    this.terminated = true
  }
}

describe('runRegexInWorker', () => {
  beforeEach(() => {
    FakeWorker.instances = []
    FakeWorker.behaviour = 'answer'
    vi.stubGlobal('Worker', FakeWorker)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('returns the result and stops the worker', async () => {
    expect(await runRegexInWorker('^[0-9]{6}$', '560001')).toBe(true)
    expect(await runRegexInWorker('^[0-9]{6}$', 'abc')).toBe(false)
    expect(FakeWorker.instances.every(worker => worker.terminated)).toBe(true)
  })

  it('stops a test that runs past the deadline', async () => {
    vi.useFakeTimers()
    FakeWorker.behaviour = 'hang'

    const result = runRegexInWorker('^([a-z]+ ?)*$', 'aaaaaaaaaaaaaaaaaaaaaaa!')
    await vi.advanceTimersByTimeAsync(REGEX_DEADLINE_MS)

    expect(await result).toBeUndefined()
    expect(FakeWorker.instances[0].terminated).toBe(true)
  })

  it('gives up on a worker that does not load', async () => {
    vi.useFakeTimers()
    FakeWorker.behaviour = 'never-load'

    const result = runRegexInWorker('^a$', 'a')
    await vi.advanceTimersByTimeAsync(REGEX_WORKER_START_MS)

    expect(await result).toBeUndefined()
    expect(FakeWorker.instances[0].terminated).toBe(true)
  })

  it('leaves the check to the server without Worker support', async () => {
    vi.stubGlobal('Worker', undefined)
    expect(await runRegexInWorker('^a$', 'a')).toBeUndefined()
  })
})
