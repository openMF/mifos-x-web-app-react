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
import i18next from 'i18next'
import { useLayoutEffect } from 'react'
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
}))

vi.mock('@/lib/axios', () => ({
  default: {
    get: mocks.get,
    post: mocks.post,
    put: mocks.put,
    delete: mocks.delete,
  },
}))

import commonEs from '@/locales/es-ES/common.json'
import organization from '@/locales/en-US/organization.json'

import CreateHook from '../CreateHook'
import EditHook from '../EditHook'
import HookForm from '../HookForm'
import ViewHook from '../ViewHook'
import type { HooksTemplate } from '../types'

const templateFixture: HooksTemplate = {
  templates: [
    {
      name: 'Web',
      schema: [
        { fieldName: 'Payload URL', optional: false },
        { fieldName: 'Content Type', optional: false },
      ],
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
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const webHook = (id: number, displayName: string, contentType = 'json') => ({
  id,
  name: 'Web',
  displayName,
  isActive: true,
  config: [
    { fieldName: 'Payload URL', fieldValue: `https://${id}.test` },
    { fieldName: 'Content Type', fieldValue: contentType },
  ],
  events: [{ entityName: 'CLIENT', actionName: 'CREATE' }],
})

const options = () => [
  ...document.querySelectorAll<HTMLElement>('[role="option"]'),
]

const openSelect = (label: string) =>
  fireEvent.keyDown(screen.getByLabelText(label), { key: 'Enter' })

const choose = (label: string, option: string) => {
  openSelect(label)
  fireEvent.click(options().find(o => o.textContent === option)!)
}

const JumpButton = ({ to, label }: { to: string; label: string }) => {
  const navigate = useNavigate()
  return (
    <button type="button" onClick={() => navigate(to)}>
      {label}
    </button>
  )
}

beforeAll(() => {
  i18next.addResourceBundle('en-US', 'organization', organization)
  i18next.addResourceBundle('es-ES', 'common', commonEs)
})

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
        return Promise.resolve({ data: webHook(1, 'Hook One') })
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

describe('late answers and id changes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it.each(['succeeds', 'fails'])(
    'EditHook keeps hook 2 when the request for hook 1 %s after it',
    async outcome => {
      const hook1 = deferred<{ data: unknown }>()
      mocks.get.mockImplementation((url: string) => {
        if (url === 'v1/hooks/1') return hook1.promise
        if (url === 'v1/hooks/2') {
          return Promise.resolve({ data: webHook(2, 'Hook Two') })
        }
        return Promise.resolve({ data: templateFixture })
      })

      const { container } = render(
        <MemoryRouter initialEntries={['/system/hooks/1/edit']}>
          <JumpButton to="/system/hooks/2/edit" label="Go Hook 2" />
          <Routes>
            <Route path="/system/hooks/:id/edit" element={<EditHook />} />
          </Routes>
        </MemoryRouter>
      )
      fireEvent.click(screen.getByText('Go Hook 2'))
      await screen.findByDisplayValue('Hook Two')

      await act(async () => {
        if (outcome === 'succeeds') {
          hook1.resolve({ data: webHook(1, 'Hook One') })
        } else {
          hook1.reject(new Error('network'))
        }
      })

      expect(screen.getByDisplayValue('Hook Two')).toBeTruthy()
      expect(screen.queryByText('Hook One')).toBeNull()
      expect(container.querySelector('.text-red-700')).toBeNull()
    }
  )

  it('ViewHook never shows Delete for the previous hook under the new id', async () => {
    mocks.get.mockImplementation((url: string) =>
      url === 'v1/hooks/1'
        ? Promise.resolve({ data: webHook(1, 'View One') })
        : new Promise(() => undefined)
    )
    // Layout effects run before ViewHook's own effect clears its state
    const firstRenders: Record<string, boolean> = {}
    const Probe = () => {
      const { pathname } = useLocation()
      useLayoutEffect(() => {
        firstRenders[pathname] =
          screen.queryByRole('button', { name: 'Delete' }) !== null
      }, [pathname])
      return null
    }

    render(
      <MemoryRouter initialEntries={['/system/hooks/1']}>
        <JumpButton to="/system/hooks/2" label="Go View 2" />
        <Routes>
          <Route path="/system/hooks/:id" element={<ViewHook />} />
        </Routes>
        <Probe />
      </MemoryRouter>
    )
    await screen.findByRole('button', { name: 'Delete' })
    fireEvent.click(screen.getByText('Go View 2'))

    expect(firstRenders['/system/hooks/2']).toBe(false)
  })

  it('translates the loading text', async () => {
    mocks.get.mockReturnValue(new Promise(() => undefined))
    await i18next.changeLanguage('es-ES')
    try {
      for (const page of [<ViewHook />, <EditHook />, <CreateHook />]) {
        const { unmount } = render(<MemoryRouter>{page}</MemoryRouter>)
        expect(screen.getByText('Cargando...')).toBeTruthy()
        unmount()
      }
    } finally {
      await i18next.changeLanguage('en-US')
    }
  })
})

describe('content type', () => {
  afterEach(() => {
    cleanup()
  })

  const renderForm = (contentType?: string) => {
    const onSubmit = vi.fn().mockResolvedValue(null)
    render(
      <MemoryRouter>
        <HookForm
          title="Edit Hook"
          template={templateFixture}
          initial={webHook(1, 'Hook One', contentType)}
          cancelPath="/system/hooks"
          onSubmit={onSubmit}
        />
      </MemoryRouter>
    )
    return onSubmit
  }

  it('offers only json and form, and sends the chosen one', async () => {
    const onSubmit = renderForm('json')
    openSelect('Content Type*')
    expect(options().map(o => o.textContent)).toEqual(['json', 'form'])
    fireEvent.click(options()[1])
    fireEvent.click(screen.getByText('Submit'))

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit.mock.calls[0][0].config).toEqual({
      'Payload URL': 'https://1.test',
      'Content Type': 'form',
    })
  })

  it('asks for a content type when the saved one is not valid', () => {
    const onSubmit = renderForm('application/json')
    fireEvent.click(screen.getByText('Submit'))

    expect(screen.getByText('Please enter Content Type.')).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
  })
})

describe('SMS Provider Id', () => {
  afterEach(() => {
    cleanup()
  })

  it('refuses text on edit, and sends a number', async () => {
    const onSubmit = vi.fn().mockResolvedValue(null)
    render(
      <MemoryRouter>
        <HookForm
          title="Edit Hook"
          template={{
            ...templateFixture,
            templates: [
              {
                id: 4,
                name: 'Message Gateway',
                schema: [{ fieldName: 'SMS Provider Id', optional: false }],
              },
            ],
          }}
          initial={{
            ...webHook(1, 'Gateway'),
            name: 'Message Gateway',
            config: [{ fieldName: 'SMS Provider Id', fieldValue: 'abc' }],
          }}
          cancelPath="/system/hooks"
          onSubmit={onSubmit}
        />
      </MemoryRouter>
    )
    fireEvent.click(screen.getByText('Submit'))
    expect(
      screen.getByText('SMS Provider Id must be a positive whole number.')
    ).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('SMS Provider Id*'), {
      target: { value: '7' },
    })
    fireEvent.click(screen.getByText('Submit'))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit.mock.calls[0][0].config).toEqual({ 'SMS Provider Id': '7' })
  })
})

describe('CreateHook', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.get.mockResolvedValue({ data: templateFixture })
  })

  afterEach(() => {
    cleanup()
  })

  const submitNewHook = async () => {
    const post = deferred<{ data: unknown }>()
    mocks.post.mockReturnValue(post.promise)
    render(
      <MemoryRouter initialEntries={['/system/hooks/create']}>
        <Routes>
          <Route path="/system/hooks/create" element={<CreateHook />} />
          <Route path="/system/hooks/:id" element={<div>New Hook View</div>} />
          <Route path="/system/hooks" element={<div>Hooks List</div>} />
        </Routes>
      </MemoryRouter>
    )
    fireEvent.change(await screen.findByLabelText('Hook Name*'), {
      target: { value: 'My Hook' },
    })
    fireEvent.change(screen.getByLabelText('Payload URL*'), {
      target: { value: 'https://example.com' },
    })
    choose('Content Type*', 'json')
    choose('Group', 'Portfolio')
    choose('Entity', 'Client')
    choose('Action', 'Create')
    fireEvent.click(screen.getByText('Add'))
    fireEvent.click(screen.getByText('Submit'))
    await waitFor(() => expect(mocks.post).toHaveBeenCalledTimes(1))
    return post
  }

  it('sends the hook and opens it', async () => {
    const post = await submitNewHook()
    expect(mocks.post).toHaveBeenCalledWith('v1/hooks', {
      name: 'Web',
      displayName: 'My Hook',
      isActive: true,
      events: [{ entityName: 'CLIENT', actionName: 'CREATE' }],
      config: { 'Payload URL': 'https://example.com', 'Content Type': 'json' },
    })
    await act(async () => post.resolve({ data: { resourceId: 7 } }))

    expect(screen.getByText('New Hook View')).toBeTruthy()
  })

  it('stays where the user went when they cancelled while it was saving', async () => {
    const post = await submitNewHook()
    fireEvent.click(screen.getByText('Cancel'))
    expect(screen.getByText('Hooks List')).toBeTruthy()
    await act(async () => post.resolve({ data: { resourceId: 7 } }))

    expect(screen.getByText('Hooks List')).toBeTruthy()
    expect(screen.queryByText('New Hook View')).toBeNull()
  })
})
