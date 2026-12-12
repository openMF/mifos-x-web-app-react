/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
}))

vi.mock('@/lib/axios', () => ({
  default: {
    get: mocks.get,
    put: mocks.put,
    delete: mocks.delete,
  },
}))

import EditHook from '../EditHook'
import HookForm from '../HookForm'
import ViewHook from '../ViewHook'
import type { HooksTemplate } from '../types'

const templateFixture: HooksTemplate = {
  templates: [
    {
      name: 'Web',
      schema: [{ fieldName: 'Payload URL', optional: false }],
    },
  ],
  groupings: [
    {
      name: 'portfolio',
      entities: [{ name: 'CLIENT', actions: ['CREATE'] }],
    },
  ],
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(r => {
    resolve = r
  })
  return { promise, resolve }
}

const JumpButton = ({ to, label }: { to: string; label: string }) => {
  const navigate = useNavigate()
  return (
    <button type="button" onClick={() => navigate(to)}>
      {label}
    </button>
  )
}

describe('manage-hooks stale state and error clearing', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('EditHook resets state and ignores late responses when id changes', async () => {
    const hook1 = deferred<{ data: unknown }>()
    const hook2 = deferred<{ data: unknown }>()
    mocks.get.mockImplementation((url: string) => {
      if (url === 'v1/hooks/1') return hook1.promise
      if (url === 'v1/hooks/2') return hook2.promise
      if (url === 'v1/hooks/template') {
        return Promise.resolve({ data: templateFixture })
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`))
    })

    render(
      <MemoryRouter initialEntries={['/system/hooks/1/edit']}>
        <JumpButton to="/system/hooks/2/edit" label="Go Hook 2" />
        <Routes>
          <Route path="/system/hooks/:id/edit" element={<EditHook />} />
        </Routes>
      </MemoryRouter>
    )

    hook1.resolve({
      data: {
        id: 1,
        name: 'Web',
        displayName: 'Hook One',
        isActive: true,
        config: [{ fieldName: 'Payload URL', fieldValue: 'https://one.test' }],
        events: [{ entityName: 'CLIENT', actionName: 'CREATE' }],
      },
    })

    expect(await screen.findByDisplayValue('Hook One')).toBeTruthy()

    fireEvent.click(screen.getByText('Go Hook 2'))
    expect(screen.queryByDisplayValue('Hook One')).toBeNull()

    hook2.resolve({
      data: {
        id: 2,
        name: 'Web',
        displayName: 'Hook Two',
        isActive: false,
        config: [{ fieldName: 'Payload URL', fieldValue: 'https://two.test' }],
        events: [{ entityName: 'CLIENT', actionName: 'CREATE' }],
      },
    })

    expect(await screen.findByDisplayValue('Hook Two')).toBeTruthy()
  })

  it('ViewHook clears previous hook and ignores stale responses when id changes', async () => {
    const hook1 = deferred<{ data: unknown }>()
    const hook2 = deferred<{ data: unknown }>()
    mocks.get.mockImplementation((url: string) => {
      if (url === 'v1/hooks/1') return hook1.promise
      if (url === 'v1/hooks/2') return hook2.promise
      return Promise.reject(new Error(`Unexpected GET ${url}`))
    })

    render(
      <MemoryRouter initialEntries={['/system/hooks/1']}>
        <JumpButton to="/system/hooks/2" label="Go View 2" />
        <Routes>
          <Route path="/system/hooks/:id" element={<ViewHook />} />
        </Routes>
      </MemoryRouter>
    )

    hook1.resolve({
      data: { id: 1, name: 'Web', displayName: 'View One', isActive: true },
    })
    expect((await screen.findAllByText('View One')).length).toBeGreaterThan(0)

    fireEvent.click(screen.getByText('Go View 2'))
    expect(screen.queryAllByText('View One')).toHaveLength(0)

    hook2.resolve({
      data: { id: 2, name: 'Web', displayName: 'View Two', isActive: true },
    })
    expect((await screen.findAllByText('View Two')).length).toBeGreaterThan(0)
  })

  it('HookForm clears the validation error when a config field is edited', async () => {
    const onSubmit = vi.fn().mockResolvedValue(null)
    const { container } = render(
      <MemoryRouter>
        <HookForm
          title="Create Hook"
          template={templateFixture}
          cancelPath="/system/hooks"
          onSubmit={onSubmit}
        />
      </MemoryRouter>
    )

    fireEvent.change(screen.getByLabelText(/name/i), {
      target: { value: 'My Hook' },
    })
    fireEvent.click(container.querySelector('button[type="submit"]')!)

    await waitFor(() => {
      expect(container.querySelector('.text-red-700')).not.toBeNull()
    })

    fireEvent.change(screen.getByLabelText(/Payload URL/i), {
      target: { value: 'https://example.com' },
    })

    await waitFor(() => {
      expect(container.querySelector('.text-red-700')).toBeNull()
    })
  })

  it('EditHook does not navigate when unmounted or switched while PUT is in flight', async () => {
    const putDeferred = deferred<{ data: unknown }>()
    mocks.put.mockReturnValue(putDeferred.promise)
    mocks.get.mockImplementation((url: string) => {
      if (url === 'v1/hooks/1') {
        return Promise.resolve({
          data: {
            id: 1,
            name: 'Web',
            displayName: 'Hook One',
            isActive: true,
            config: [
              { fieldName: 'Payload URL', fieldValue: 'https://one.test' },
            ],
            events: [{ entityName: 'CLIENT', actionName: 'CREATE' }],
          },
        })
      }
      if (url === 'v1/hooks/template') {
        return Promise.resolve({ data: templateFixture })
      }
      return Promise.resolve({ data: {} })
    })

    const { container } = render(
      <MemoryRouter initialEntries={['/system/hooks/1/edit']}>
        <JumpButton to="/system/hooks/2/edit" label="Switch Edit" />
        <Routes>
          <Route path="/system/hooks/:id/edit" element={<EditHook />} />
          <Route path="/system/hooks/1" element={<div>Hook 1 View</div>} />
        </Routes>
      </MemoryRouter>
    )

    expect(await screen.findByDisplayValue('Hook One')).toBeTruthy()
    fireEvent.click(container.querySelector('button[type="submit"]')!)
    await waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(1))

    fireEvent.click(screen.getByText('Switch Edit'))
    await act(async () => {
      putDeferred.resolve({ data: {} })
      await Promise.resolve()
    })

    expect(screen.queryByText('Hook 1 View')).toBeNull()
  })

  it('ViewHook does not navigate when switched while DELETE is in flight', async () => {
    const deleteDeferred = deferred<{ data: unknown }>()
    mocks.delete.mockReturnValue(deleteDeferred.promise)
    mocks.get.mockImplementation((url: string) => {
      if (url === 'v1/hooks/1') {
        return Promise.resolve({
          data: { id: 1, name: 'Web', displayName: 'View One', isActive: true },
        })
      }
      return Promise.resolve({
        data: { id: 2, name: 'Web', displayName: 'View Two', isActive: true },
      })
    })

    render(
      <MemoryRouter initialEntries={['/system/hooks/1']}>
        <JumpButton to="/system/hooks/2" label="Switch View" />
        <Routes>
          <Route path="/system/hooks/:id" element={<ViewHook />} />
          <Route path="/system/hooks" element={<div>Hooks List</div>} />
        </Routes>
      </MemoryRouter>
    )

    expect((await screen.findAllByText('View One')).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: /delete/i }))
    await waitFor(() => {
      expect(document.querySelector('[role="alertdialog"]')).not.toBeNull()
    })
    const dialogBtns = document.querySelectorAll('[role="alertdialog"] button')
    fireEvent.click(dialogBtns[dialogBtns.length - 1])
    await waitFor(() => expect(mocks.delete).toHaveBeenCalledTimes(1))

    fireEvent.click(screen.getByText('Switch View'))
    await act(async () => {
      deleteDeferred.resolve({ data: {} })
      await Promise.resolve()
    })

    expect(screen.queryByText('Hooks List')).toBeNull()
  })
})
