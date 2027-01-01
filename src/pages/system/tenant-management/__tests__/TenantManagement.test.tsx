/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import i18next from 'i18next'
import { AxiosError, AxiosHeaders } from 'axios'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import organizationEn from '@/locales/en-US/organization.json'
import organizationEs from '@/locales/es-ES/organization.json'
import { invalidateMasterSessions } from '@/lib/tenant-master-logout'

const mocks = vi.hoisted(() => ({
  enableTenantManagement: true,
  apiUrl: '',
  verifyMasterCredentials: vi.fn(),
  fetchAllTenants: vi.fn(),
  fetchTenantById: vi.fn(),
  fetchTenantTemplate: vi.fn(),
  testTenantConnection: vi.fn(),
  updateTenant: vi.fn(),
  createTenant: vi.fn(),
  changeTenantStatus: vi.fn(),
  deleteTenant: vi.fn(),
}))

vi.mock('@/lib/env-config', () => ({
  envConfig: {
    get enableTenantManagement() {
      return mocks.enableTenantManagement
    },
    get apiUrl() {
      return mocks.apiUrl
    },
    apiProvider: '/fineract-provider',
    apiVersion: '/api',
    tenantId: 'default',
    tenantIds: '',
    copilotEnabled: false,
    copilotGatewayUrl: '',
    sessionIdleTimeout: 0,
  },
}))

vi.mock('../tenantManagementApi', () => ({
  verifyMasterCredentials: mocks.verifyMasterCredentials,
  fetchAllTenants: mocks.fetchAllTenants,
  fetchTenantById: mocks.fetchTenantById,
  fetchTenantTemplate: mocks.fetchTenantTemplate,
  testTenantConnection: mocks.testTenantConnection,
  updateTenant: mocks.updateTenant,
  createTenant: mocks.createTenant,
  changeTenantStatus: mocks.changeTenantStatus,
  deleteTenant: mocks.deleteTenant,
}))

import System from '../../System'
import CreateTenant from '../CreateTenant'
import TenantManagementLayout from '../TenantManagementLayout'
import TenantsList from '../TenantsList'
import ViewTenant from '../ViewTenant'
import EditTenant from '../EditTenant'

const TENANT_ACTIVE = {
  id: 1,
  identifier: 'default',
  name: 'Default Tenant',
  timezoneId: 'UTC',
  status: 'ACTIVE' as const,
  createdDate: '2025-01-10',
  connection: {
    id: 1,
    schemaName: 'fineract_default',
    schemaServer: 'db.local',
    schemaServerPort: '5432',
    schemaUsername: 'root',
    schemaConnectionParameters: '',
    autoUpdate: true,
  },
}

const TENANT_INACTIVE = {
  ...TENANT_ACTIVE,
  id: 2,
  identifier: 'branch-two',
  name: 'Branch Two',
  status: 'INACTIVE' as const,
  connection: { ...TENANT_ACTIVE.connection, schemaName: 'fineract_branch2' },
}

const RouteSwitcher = () => {
  const navigate = useNavigate()
  return (
    <>
      <button
        type="button"
        onClick={() => navigate('/system/tenant-management/2')}
      >
        Go to tenant 2
      </button>
      <button
        type="button"
        onClick={() => navigate('/system/tenant-management/2/edit')}
      >
        Go to edit tenant 2
      </button>
    </>
  )
}

const axiosError = (status: number) =>
  new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
    status,
    statusText: '',
    headers: new AxiosHeaders(),
    config: { headers: new AxiosHeaders() },
    data: {},
  })

const renderRoutes = (initialEntry: string) =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <RouteSwitcher />
      <Routes>
        <Route path="/system" element={<System />} />
        <Route
          path="/system/tenant-management"
          element={<TenantManagementLayout />}
        >
          <Route index element={<TenantsList />} />
          <Route path="new" element={<CreateTenant />} />
          <Route path=":id" element={<ViewTenant />} />
          <Route path=":id/edit" element={<EditTenant />} />
        </Route>
      </Routes>
    </MemoryRouter>
  )

const signInAsMaster = async (flush = true) => {
  fireEvent.change(screen.getByLabelText(/Master Username/i), {
    target: { value: 'master' },
  })
  fireEvent.change(screen.getByLabelText(/Master Password/i), {
    target: { value: 'secret' },
  })
  if (flush) {
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Sign In' }))
      await Promise.resolve()
    })
  } else {
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }))
  }
}

describe('Tenant Management', () => {
  beforeAll(() => {
    i18next.addResourceBundle(
      'en-US',
      'organization',
      organizationEn,
      true,
      true
    )
    i18next.addResourceBundle(
      'es-ES',
      'organization',
      organizationEs,
      true,
      true
    )
  })

  beforeEach(async () => {
    await i18next.changeLanguage('en-US')
    sessionStorage.clear()
    localStorage.clear()
    mocks.enableTenantManagement = true
    mocks.apiUrl = ''
    mocks.verifyMasterCredentials.mockResolvedValue({
      timezones: ['UTC'],
      statuses: ['ACTIVE', 'INACTIVE', 'SUSPENDED'],
    })
    mocks.fetchTenantTemplate.mockResolvedValue({
      timezones: ['UTC', 'Asia/Kolkata'],
      statuses: ['ACTIVE', 'INACTIVE', 'SUSPENDED'],
    })
    mocks.fetchAllTenants.mockResolvedValue([TENANT_ACTIVE, TENANT_INACTIVE])
    mocks.fetchTenantById.mockResolvedValue(TENANT_ACTIVE)
  })

  afterEach(async () => {
    cleanup()
    invalidateMasterSessions({ broadcast: false })
    await i18next.changeLanguage('en-US')
    sessionStorage.clear()
    localStorage.clear()
    vi.clearAllMocks()
  })

  it('hides the System menu item when enableTenantManagement is false', () => {
    mocks.enableTenantManagement = false
    renderRoutes('/system')
    expect(screen.queryByText('Tenant Management')).toBeNull()
  })

  it('shows the System menu item when enableTenantManagement is true', () => {
    mocks.enableTenantManagement = true
    renderRoutes('/system')
    expect(screen.getByText('Tenant Management')).toBeTruthy()
  })

  it('redirects direct tenant-management visits to /system when disabled', () => {
    mocks.enableTenantManagement = false
    renderRoutes('/system/tenant-management')
    expect(screen.queryByText('Tenant Management Sign In')).toBeNull()
    expect(screen.queryByText('Tenant Management')).toBeNull()
    expect(screen.getByRole('heading', { name: 'System' })).toBeTruthy()
  })

  it('refuses first master sign-in if server changed after the login screen opened', async () => {
    mocks.apiUrl = 'https://server-a.example'
    renderRoutes('/system/tenant-management')
    expect(screen.getByText(/server-a\.example/i)).toBeTruthy()

    // Another tab switches servers before the admin clicks Sign In
    mocks.apiUrl = 'https://server-b.example'
    await signInAsMaster()

    expect(mocks.verifyMasterCredentials).not.toHaveBeenCalled()
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByText(/server-b\.example/i)).toBeTruthy()
  })

  it('keeps master credentials in memory only, renders keyboard links, and reacts to logout invalidation', async () => {
    renderRoutes('/system/tenant-management')

    expect(screen.getByText('Tenant Management Sign In')).toBeTruthy()
    await signInAsMaster()

    expect(await screen.findByText('Default Tenant')).toBeTruthy()
    expect(sessionStorage.getItem('mifosXTenantMasterCredentials')).toBeNull()
    expect(localStorage.getItem('mifosXTenantMasterCredentials')).toBeNull()

    const link = screen.getByRole('link', { name: 'branch-two' })
    expect(link.getAttribute('href')).toBe('/system/tenant-management/2')

    fireEvent.change(
      screen.getByPlaceholderText('Search by identifier or name...'),
      { target: { value: 'branch' } }
    )
    expect(screen.getByText('Branch Two')).toBeTruthy()
    expect(screen.queryByText('Default Tenant')).toBeNull()

    // App logout signal immediately clears the live mounted master session
    act(() => {
      invalidateMasterSessions()
    })
    expect(await screen.findByText('Tenant Management Sign In')).toBeTruthy()
  })

  it('does not restore master session if logout invalidates a pending sign-in', async () => {
    let resolveVerify!: (v: unknown) => void
    mocks.verifyMasterCredentials.mockImplementation(
      () =>
        new Promise(resolve => {
          resolveVerify = resolve
        })
    )

    renderRoutes('/system/tenant-management')
    await signInAsMaster(false)

    // Logout occurs before verification completes
    act(() => {
      invalidateMasterSessions()
    })
    await act(async () => {
      resolveVerify({ timezones: ['UTC'], statuses: ['ACTIVE'] })
      await Promise.resolve()
    })

    expect(screen.getByText('Tenant Management Sign In')).toBeTruthy()
    expect(mocks.fetchAllTenants).not.toHaveBeenCalled()
  })

  it('hides Delete and Activate on an ACTIVE tenant view', async () => {
    renderRoutes('/system/tenant-management/1')
    await signInAsMaster()

    expect(await screen.findByText('fineract_default')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Activate' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Deactivate' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Suspend' })).toBeTruthy()
  })

  it('ignores obsolete tenant responses when route id changes mid-load', async () => {
    let resolveFirst!: (v: unknown) => void
    mocks.fetchTenantById.mockImplementation((_auth, id) => {
      if (String(id) === '1') {
        return new Promise(resolve => {
          resolveFirst = resolve
        })
      }
      return Promise.resolve(TENANT_INACTIVE)
    })

    renderRoutes('/system/tenant-management/1')
    await signInAsMaster()

    expect(await screen.findByText('Loading...')).toBeTruthy()

    // Switch to tenant 2 before tenant 1 resolves
    fireEvent.click(screen.getByRole('button', { name: 'Go to tenant 2' }))
    expect(await screen.findByText('fineract_branch2')).toBeTruthy()

    // Now tenant 1's stale response arrives — must NOT overwrite tenant 2
    await act(async () => {
      resolveFirst(TENANT_ACTIVE)
      await Promise.resolve()
    })
    expect(screen.getByText('fineract_branch2')).toBeTruthy()
    expect(screen.queryByText('fineract_default')).toBeNull()

    // Confirming Delete targets tenant 2 (the displayed/route tenant), never 1
    mocks.deleteTenant.mockResolvedValue({ resourceId: 2 })
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    const dialog = await screen.findByRole('alertdialog')
    const confirmButtons = dialog.querySelectorAll('button')
    const confirmDelete = confirmButtons[confirmButtons.length - 1]
    await act(async () => {
      fireEvent.click(confirmDelete)
      await Promise.resolve()
    })
    expect(mocks.deleteTenant).toHaveBeenCalledWith(
      expect.objectContaining({ token: expect.any(String) }),
      2
    )
  })

  it('preserves unsaved EditTenant form values when language changes', async () => {
    renderRoutes('/system/tenant-management/1/edit')
    await signInAsMaster()

    const nameInput = (await screen.findByLabelText(
      /^Name\*/i
    )) as HTMLInputElement
    fireEvent.change(nameInput, { target: { value: 'Unsaved name' } })

    await act(async () => {
      await i18next.changeLanguage('es-ES')
    })

    // Re-query the currently rendered Spanish input rather than keeping the
    // pre-switch DOM reference (which could be detached on reload).
    const spanishNameInput = screen.getByLabelText(
      /^Nombre\*/i
    ) as HTMLInputElement
    expect(spanishNameInput.value).toBe('Unsaved name')
  })

  it('ignores an obsolete EditTenant save completion after switching routes', async () => {
    let resolveSave!: (v: unknown) => void
    mocks.fetchTenantById.mockImplementation((_auth, id) =>
      Promise.resolve(String(id) === '2' ? TENANT_INACTIVE : TENANT_ACTIVE)
    )
    mocks.updateTenant.mockImplementation(
      () =>
        new Promise(resolve => {
          resolveSave = resolve
        })
    )

    renderRoutes('/system/tenant-management/1/edit')
    await signInAsMaster()

    const nameInput = (await screen.findByLabelText(
      /^Name\*/i
    )) as HTMLInputElement
    fireEvent.change(nameInput, { target: { value: 'Tenant One Updated' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    // Switch to tenant 2 edit form before tenant 1 save resolves
    fireEvent.click(screen.getByRole('button', { name: 'Go to edit tenant 2' }))
    const tenantTwoName = (await screen.findByLabelText(
      /^Name\*/i
    )) as HTMLInputElement
    expect(tenantTwoName.value).toBe('Branch Two')
    fireEvent.change(tenantTwoName, { target: { value: 'Unsaved Two' } })

    await act(async () => {
      resolveSave(TENANT_ACTIVE)
      await Promise.resolve()
    })

    // Must remain on tenant 2's edit form with its unsaved edits intact
    expect((screen.getByLabelText(/^Name\*/i) as HTMLInputElement).value).toBe(
      'Unsaved Two'
    )
  })

  it('signs out the current session if an obsolete EditTenant save returns 401', async () => {
    let rejectSave!: (err: unknown) => void
    mocks.fetchTenantById.mockImplementation((_auth, id) =>
      Promise.resolve(String(id) === '2' ? TENANT_INACTIVE : TENANT_ACTIVE)
    )
    mocks.updateTenant.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          rejectSave = reject
        })
    )

    renderRoutes('/system/tenant-management/1/edit')
    await signInAsMaster()

    const nameInput = (await screen.findByLabelText(
      /^Name\*/i
    )) as HTMLInputElement
    fireEvent.change(nameInput, { target: { value: 'Tenant One Updated' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    // Switch routes under the same master session before the 401 returns
    fireEvent.click(screen.getByRole('button', { name: 'Go to edit tenant 2' }))
    expect(await screen.findByDisplayValue('Branch Two')).toBeTruthy()

    await act(async () => {
      rejectSave(axiosError(401))
      await Promise.resolve()
    })

    expect(await screen.findByText('Tenant Management Sign In')).toBeTruthy()
  })

  it('ignores a delayed CreateTenant redirect after leaving the form', async () => {
    let resolveCreate!: (v: unknown) => void
    mocks.fetchTenantById.mockResolvedValue(TENANT_INACTIVE)
    mocks.createTenant.mockImplementation(
      () =>
        new Promise(resolve => {
          resolveCreate = resolve
        })
    )

    renderRoutes('/system/tenant-management/new')
    await signInAsMaster()

    const identifierInput = await screen.findByLabelText(/Tenant Identifier\*/i)
    fireEvent.change(identifierInput, { target: { value: 'new-tenant' } })
    fireEvent.change(screen.getByLabelText(/^Name\*/i), {
      target: { value: 'New Tenant' },
    })
    fireEvent.click(screen.getByRole('combobox', { name: /Time Zone\*/i }))
    fireEvent.click(await screen.findByRole('option', { name: 'UTC' }))
    fireEvent.change(screen.getByLabelText(/Schema Name\*/i), {
      target: { value: 'fineract_new' },
    })
    fireEvent.change(screen.getByLabelText(/Schema Server\*/i), {
      target: { value: 'db.local' },
    })
    fireEvent.change(screen.getByLabelText(/Schema Username\*/i), {
      target: { value: 'root' },
    })
    fireEvent.change(screen.getByLabelText(/Schema Password\*/i), {
      target: { value: 'secret' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create Tenant' }))
    expect(mocks.createTenant).toHaveBeenCalledTimes(1)

    // Leave CreateTenant before provisioning resolves
    fireEvent.click(screen.getByRole('button', { name: 'Go to edit tenant 2' }))
    expect(await screen.findByDisplayValue('Branch Two')).toBeTruthy()

    await act(async () => {
      resolveCreate({ ...TENANT_ACTIVE, id: 99 })
      await Promise.resolve()
    })

    expect(screen.getByDisplayValue('Branch Two')).toBeTruthy()
  })

  it('does not let a delayed 401 from an old session sign out a replacement session', async () => {
    let rejectFirstCommand!: (err: unknown) => void
    mocks.changeTenantStatus.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          rejectFirstCommand = reject
        })
    )

    renderRoutes('/system/tenant-management/1')
    await signInAsMaster()

    expect(await screen.findByText('fineract_default')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }))
    const dialog = await screen.findByRole('alertdialog')
    const buttons = dialog.querySelectorAll('button')
    fireEvent.click(buttons[buttons.length - 1])

    // Sign out of session A and sign in as session B before A's 401 arrives
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }))
      await Promise.resolve()
    })
    await signInAsMaster()
    expect(await screen.findByText('fineract_default')).toBeTruthy()

    await act(async () => {
      rejectFirstCommand(axiosError(401))
      await Promise.resolve()
    })

    // Session B must stay signed in
    expect(screen.queryByText('Tenant Management Sign In')).toBeNull()
    expect(screen.getByText('fineract_default')).toBeTruthy()
  })

  it('warns on master sign-in when target uses plain HTTP on a non-loopback host', () => {
    mocks.apiUrl = 'http://fineract.example.com'
    renderRoutes('/system/tenant-management')

    expect(screen.getByRole('status').textContent).toContain('not using HTTPS')
  })

  it('requires a passing Test Connection before saving changed connection fields on Edit', async () => {
    mocks.testTenantConnection.mockResolvedValue({
      reachable: true,
      serverReachable: true,
      credentialsAccepted: true,
      schemaPresent: true,
    })
    mocks.updateTenant.mockResolvedValue(TENANT_ACTIVE)

    renderRoutes('/system/tenant-management/1/edit')
    await signInAsMaster()

    const serverInput = await screen.findByLabelText(/Schema Server\*/i)
    const submitBtn = screen.getByRole('button', {
      name: 'Submit',
    }) as HTMLButtonElement
    expect(submitBtn.disabled).toBe(false)

    fireEvent.change(serverInput, { target: { value: 'db2.local' } })
    expect(submitBtn.disabled).toBe(true)

    fireEvent.change(screen.getByLabelText(/Schema Password/i), {
      target: { value: 'dbpass' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Test Connection' }))

    expect(await screen.findByText('Tenant database answered.')).toBeTruthy()
    expect(submitBtn.disabled).toBe(false)

    fireEvent.click(submitBtn)
    expect(await screen.findByText('fineract_default')).toBeTruthy()
    expect(mocks.updateTenant).toHaveBeenCalledWith(
      expect.objectContaining({ token: expect.any(String) }),
      1,
      expect.objectContaining({
        schemaServer: 'db2.local',
        schemaPassword: 'dbpass',
      })
    )
  })
})
