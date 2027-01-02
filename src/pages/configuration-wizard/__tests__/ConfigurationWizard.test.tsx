/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { StrictMode } from 'react'
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { format } from 'date-fns'
import { es as dateFnsEs } from 'date-fns/locale'
import i18next from 'i18next'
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

import commonEn from '@/locales/en-US/common.json'
import commonEs from '@/locales/es-ES/common.json'
import orgEn from '@/locales/en-US/organization.json'
import orgEs from '@/locales/es-ES/organization.json'

const {
  mockState,
  retrieveOfficesMock,
  createOfficeMock,
  retrieveCurrenciesMock,
  updateCurrenciesMock,
  createNewHolidayMock,
  createStaffMock,
  retrieveWorkingDaysMock,
  templateWorkingDaysMock,
  updateWorkingDaysMock,
} = vi.hoisted(() => ({
  mockState: {
    permissions: ['ALL_FUNCTIONS'] as string[] | undefined,
  },
  retrieveOfficesMock: vi.fn(),
  createOfficeMock: vi.fn(),
  retrieveCurrenciesMock: vi.fn(),
  updateCurrenciesMock: vi.fn(),
  createNewHolidayMock: vi.fn(),
  createStaffMock: vi.fn(),
  retrieveWorkingDaysMock: vi.fn(),
  templateWorkingDaysMock: vi.fn(),
  updateWorkingDaysMock: vi.fn(),
}))

vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({
    permissions: mockState.permissions,
    can: (perm?: string) => {
      if (!perm) return true
      if (!mockState.permissions) return true
      if (mockState.permissions.includes('ALL_FUNCTIONS')) return true
      if (
        mockState.permissions.includes('ALL_FUNCTIONS_READ') &&
        perm.startsWith('READ_')
      ) {
        return true
      }
      return mockState.permissions.includes(perm)
    },
  }),
}))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  OfficesApi: class {
    retrieveOffices = retrieveOfficesMock
    createOffice = createOfficeMock
  },
  CurrencyApi: class {
    retrieveCurrencies = retrieveCurrenciesMock
    updateCurrencies = updateCurrenciesMock
  },
  HolidaysApi: class {
    createNewHoliday = createNewHolidayMock
  },
  StaffApi: class {
    create3 = createStaffMock
  },
  WorkingDaysApi: class {
    retrieveAll17 = retrieveWorkingDaysMock
    template4 = templateWorkingDaysMock
    update8 = updateWorkingDaysMock
  },
}))

vi.mock('@/components/custom/select/AppSelect', () => ({
  default: ({
    selectLabel,
    selectValue,
    selectOnChange,
    selectOptions,
    triggerRef,
    selectInvalid,
    selectRequired,
    selectDescribedBy,
  }: {
    selectLabel?: string
    selectValue?: string
    selectOnChange: (val: string) => void
    selectOptions: Array<{ id: string; name: string }>
    triggerRef?: React.Ref<HTMLSelectElement>
    selectInvalid?: boolean
    selectRequired?: boolean
    selectDescribedBy?: string
  }) => {
    const id = `select-${(selectLabel ?? 'field').replace(/\W+/g, '-')}`
    return (
      <div>
        {selectLabel && <label htmlFor={id}>{selectLabel}</label>}
        <select
          id={id}
          ref={triggerRef}
          value={selectValue}
          aria-invalid={selectInvalid}
          aria-required={selectRequired}
          aria-describedby={selectDescribedBy}
          onChange={e => selectOnChange(e.target.value)}
        >
          <option value="">Select</option>
          {selectOptions.map(opt => (
            <option key={opt.id} value={opt.id}>
              {opt.name}
            </option>
          ))}
        </select>
      </div>
    )
  },
}))

import ConfigurationWizard from '../ConfigurationWizard'
import { resetCurrencyWriteLocksForTests } from '../currency-write-lock'
import { RequirePermission } from '@/components/custom/permissions/PermissionGuard'
import { CONFIG_WIZARD_PERMISSION } from '@/lib/route-permissions'
import CreateOffices from '@/pages/organization/offices/CreateOffices'
import ManageCurrencies from '@/pages/organization/currencies/ManageCurrencies'
import ManageHolidays from '@/pages/organization/holidays/ManageHolidays'
import CreateEmployees from '@/pages/organization/employees/CreateEmployees'
import WorkingDays from '@/pages/organization/working-days/WorkingDays'

const CurrentLocation = () => {
  const loc = useLocation()
  return (
    <div data-testid="location">
      {loc.pathname}
      {loc.search}
    </div>
  )
}

const RouteProbes = () => {
  const navigate = useNavigate()
  return (
    <div>
      <button
        type="button"
        data-testid="probe-holidays"
        onClick={() => navigate('/configuration-wizard/holidays')}
      >
        Probe Holidays
      </button>
      <button
        type="button"
        data-testid="probe-summary"
        onClick={() => navigate('/configuration-wizard/summary')}
      >
        Probe Summary
      </button>
      <button
        type="button"
        data-testid="probe-home"
        onClick={() => navigate('/home')}
      >
        Probe Home
      </button>
    </div>
  )
}

const CURRENCY_NAMES: Record<string, string> = {
  USD: 'US Dollar',
  EUR: 'Euro',
  GBP: 'British Pound',
}

const currencyData = (active: string[], inactive: string[]) => {
  const toCurrency = (code: string) => ({ code, name: CURRENCY_NAMES[code] })
  return {
    data: {
      selectedCurrencyOptions: active.map(toCurrency),
      currencyOptions: inactive.map(toCurrency),
    },
  }
}

const renderWizard = (
  initialEntries = ['/configuration-wizard'],
  { withRouteProbes = false }: { withRouteProbes?: boolean } = {}
) =>
  render(
    <MemoryRouter initialEntries={initialEntries}>
      <Routes>
        <Route path="/configuration-wizard" element={<ConfigurationWizard />} />
        <Route
          path="/configuration-wizard/*"
          element={<ConfigurationWizard />}
        />
        <Route path="/home" element={<p>Home screen</p>} />
        <Route path="/organization" element={<p>Organization home</p>} />
      </Routes>
      <CurrentLocation />
      {withRouteProbes && <RouteProbes />}
    </MemoryRouter>
  )

describe('ConfigurationWizard & wizard-enabled forms', () => {
  beforeAll(() => {
    i18next.addResourceBundle('en-US', 'common', commonEn, true, true)
    i18next.addResourceBundle('en-US', 'organization', orgEn, true, true)
    i18next.addResourceBundle('es-ES', 'common', commonEs, true, true)
    i18next.addResourceBundle('es-ES', 'organization', orgEs, true, true)
  })

  beforeEach(() => {
    resetCurrencyWriteLocksForTests()
    localStorage.clear()
    sessionStorage.clear()
    localStorage.setItem('mifosToken', 'tok1')
    localStorage.setItem('mifosTenant', 'default')
    localStorage.setItem('mifosServer', 'https://localhost:3000')
    localStorage.setItem(
      'mifosUserDetails',
      JSON.stringify({ userId: 1, username: 'mifos' })
    )
    mockState.permissions = ['ALL_FUNCTIONS']
    retrieveOfficesMock.mockResolvedValue({
      data: [{ id: 1, name: 'Head Office' }],
    })
    createOfficeMock.mockResolvedValue({ data: { officeId: 2, resourceId: 2 } })
    retrieveCurrenciesMock.mockResolvedValue({
      data: {
        selectedCurrencyOptions: [{ code: 'USD', name: 'US Dollar' }],
        currencyOptions: [
          { code: 'USD', name: 'US Dollar' },
          { code: 'EUR', name: 'Euro' },
        ],
      },
    })
    updateCurrenciesMock.mockResolvedValue({ data: { resourceId: 1 } })
    createNewHolidayMock.mockResolvedValue({ data: { resourceId: 10 } })
    createStaffMock.mockResolvedValue({ data: { resourceId: 20 } })
    retrieveWorkingDaysMock.mockResolvedValue({
      data: {
        recurrence: 'FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,TU,WE,TH,FR',
        repaymentRescheduleType: { id: 2, value: 'move to next working day' },
        extendTermForDailyRepayments: false,
      },
    })
    templateWorkingDaysMock.mockResolvedValue({
      data: {
        repaymentRescheduleOptions: [
          { id: 2, value: 'move to next working day' },
        ],
      },
    })
    updateWorkingDaysMock.mockResolvedValue({ data: { resourceId: 1 } })
  })

  afterEach(async () => {
    vi.useRealTimers()
    resetCurrencyWriteLocksForTests()
    cleanup()
    vi.clearAllMocks()
    vi.restoreAllMocks()
    await i18next.changeLanguage('en-US')
  })

  it('redirects direct deep links on initial mount back to the overview', () => {
    renderWizard(['/configuration-wizard/offices'])
    expect(screen.getByTestId('location').textContent).toBe(
      '/configuration-wizard'
    )
    expect(
      screen.getByRole('heading', { level: 1, name: 'Organization Setup' })
    ).toBeTruthy()
  })

  it('supports Keep existing setup, sequential progression, Create another, Next step, and Reopen', async () => {
    renderWizard()

    expect(screen.getAllByRole('button', { name: 'Open' })).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    expect(screen.getByTestId('location').textContent).toBe(
      '/configuration-wizard/offices'
    )
    expect(
      screen.getByRole('heading', { level: 1, name: 'Create Office' })
    ).toBeTruthy()

    await waitFor(() => expect(retrieveOfficesMock).toHaveBeenCalled())

    // Inline validation blocks empty submit without window.alert
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {})
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Enter an office name.'
    )
    expect(alertSpy).not.toHaveBeenCalled()

    // Optional External ID submits cleanly
    fireEvent.change(screen.getByLabelText('Office Name*'), {
      target: { value: 'North Branch' },
    })
    fireEvent.change(screen.getByLabelText('Parent Office*'), {
      target: { value: '1' },
    })
    fireEvent.change(screen.getByLabelText('Opened On*'), {
      target: { value: '2026-01-15' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        '/configuration-wizard/offices?saved=1'
      )
    )
    expect(createOfficeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'North Branch',
        parentId: 1,
        externalId: '',
      })
    )

    fireEvent.click(screen.getByRole('button', { name: 'Next step' }))
    expect(screen.getByTestId('location').textContent).toBe(
      '/configuration-wizard'
    )
    expect(screen.getByText('Saved')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reopen' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Keep existing setup' }))
    expect(screen.getByText('Kept existing setup')).toBeTruthy()

    fireEvent.click(screen.getAllByRole('button', { name: 'Reopen' })[0])
    expect(screen.getByTestId('location').textContent).toBe(
      '/configuration-wizard/offices'
    )
  })

  it('prevents double submission synchronously in wizard mode', async () => {
    let resolveOffice!: (v: unknown) => void
    createOfficeMock.mockReturnValue(
      new Promise(resolve => {
        resolveOffice = resolve
      })
    )
    const onSuccess = vi.fn()
    const { container } = render(
      <MemoryRouter>
        <CreateOffices wizard={{ embedded: true, onSuccess }} />
      </MemoryRouter>
    )
    await waitFor(() => expect(retrieveOfficesMock).toHaveBeenCalled())
    fireEvent.change(screen.getByLabelText('Office Name*'), {
      target: { value: 'Rapid Office' },
    })
    fireEvent.change(screen.getByLabelText('Parent Office*'), {
      target: { value: '1' },
    })
    fireEvent.change(screen.getByLabelText('Opened On*'), {
      target: { value: '2026-01-15' },
    })

    const form = container.querySelector('form')!
    act(() => {
      fireEvent.submit(form)
      fireEvent.submit(form)
    })
    expect(createOfficeMock).toHaveBeenCalledTimes(1)

    resolveOffice({ data: { officeId: 5 } })
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1))
  })

  it('keeps ordinary CreateOffices browser alert behavior when not in wizard mode', async () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {})
    const { container } = render(
      <MemoryRouter>
        <CreateOffices />
      </MemoryRouter>
    )
    await waitFor(() => expect(retrieveOfficesMock).toHaveBeenCalled())
    fireEvent.submit(container.querySelector('form')!)
    expect(alertSpy).toHaveBeenCalledWith('Please fill all required fields.')
    expect(screen.getByText('External ID*')).toBeTruthy()
  })

  it('handles Currencies keep-existing, delete-only Saved, failed second write acknowledgement, and Maker-Checker lock', async () => {
    renderWizard()
    fireEvent.click(screen.getByRole('button', { name: 'Keep existing setup' }))

    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    expect(screen.getByTestId('location').textContent).toBe(
      '/configuration-wizard/currencies'
    )
    await screen.findByText('USD')

    expect(
      (screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement)
        .disabled
    ).toBe(true)
    expect(
      (
        screen.getByRole('button', {
          name: 'Keep existing setup',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(false)

    // Add EUR cleanly -> Continue enabled, Keep existing disappears
    fireEvent.change(screen.getByLabelText('Currency*'), {
      target: { value: 'EUR' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add currency' }))
    await waitFor(() => expect(updateCurrenciesMock).toHaveBeenCalledTimes(1))
    expect(updateCurrenciesMock).toHaveBeenLastCalledWith({
      currencies: ['USD', 'EUR'],
    })
    expect(
      (screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
    expect(
      screen.queryByRole('button', { name: 'Keep existing setup' })
    ).toBeNull()

    // Failed second write keeps confirmed ['USD', 'EUR'] and blocks Continue until Acknowledge error
    updateCurrenciesMock.mockRejectedValueOnce(new Error('500'))
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0])
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not update currencies'
    )
    expect(screen.getByText('USD')).toBeTruthy()
    expect(
      (screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement)
        .disabled
    ).toBe(true)

    retrieveCurrenciesMock.mockResolvedValueOnce({
      data: {
        selectedCurrencyOptions: [
          { code: 'USD', name: 'US Dollar' },
          { code: 'EUR', name: 'Euro' },
        ],
        currencyOptions: [
          { code: 'USD', name: 'US Dollar' },
          { code: 'EUR', name: 'Euro' },
        ],
      },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Acknowledge error' }))
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement)
          .disabled
      ).toBe(false)
    )

    // Queued Maker-Checker response locks edits and allows Continuing with Awaiting approval
    updateCurrenciesMock.mockResolvedValueOnce({
      data: { commandId: 91, rollbackTransaction: true },
    })
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[1])
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
    expect(await screen.findByText(/awaiting checker approval/i)).toBeTruthy()
    expect(
      (screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByText(/awaiting approval/i)).toBeTruthy()

    fireEvent.click(screen.getAllByRole('button', { name: 'Reopen' })[1])
    expect(await screen.findByText(/awaiting checker approval/i)).toBeTruthy()
    expect(
      (
        screen.getAllByRole('button', {
          name: 'Delete',
        })[0] as HTMLButtonElement
      ).disabled
    ).toBe(true)
  })

  it('validates Holidays and Employees inline in wizard mode and omits standalone chrome in embedded WorkingDays', async () => {
    const onHolidaySuccess = vi.fn()
    render(
      <MemoryRouter>
        <ManageHolidays
          wizard={{ embedded: true, onSuccess: onHolidaySuccess }}
        />
      </MemoryRouter>
    )
    await screen.findByText('Head Office')
    fireEvent.change(screen.getByLabelText('Name*'), {
      target: { value: 'Founders Day' },
    })
    fireEvent.change(screen.getByLabelText('From Date*'), {
      target: { value: '2026-05-10' },
    })
    fireEvent.change(screen.getByLabelText('To Date*'), {
      target: { value: '2026-05-09' },
    })
    fireEvent.change(screen.getByLabelText('Repayment Scheduling Type*'), {
      target: { value: 'RESCHEDULE_TO_NEXT_REPAYMENT' },
    })
    fireEvent.click(screen.getByRole('checkbox', { name: /^Head Office/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      'To Date cannot be before From Date.'
    )

    cleanup()

    const onEmpSuccess = vi.fn()
    render(
      <MemoryRouter>
        <CreateEmployees wizard={{ embedded: true, onSuccess: onEmpSuccess }} />
      </MemoryRouter>
    )
    await screen.findByText('Select')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Select an office.'
    )

    cleanup()

    const onWorkingSuccess = vi.fn()
    render(
      <MemoryRouter>
        <WorkingDays wizard={{ embedded: true, onSuccess: onWorkingSuccess }} />
      </MemoryRouter>
    )
    await screen.findByRole('button', { name: 'Save changes' })
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    updateWorkingDaysMock.mockResolvedValueOnce({
      data: { commandId: 55, rollbackTransaction: true },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() =>
      expect(onWorkingSuccess).toHaveBeenCalledWith({
        pendingApproval: true,
        commandId: 55,
      })
    )
  })

  it('shows disabled Open buttons with reasons for denied steps, offers View summary when all 5 are unavailable, and handles empty or failed GET /offices', async () => {
    mockState.permissions = ['ALL_FUNCTIONS_READ']
    renderWizard()
    const disabledOpens = screen
      .getAllByRole('button', { name: 'Open' })
      .filter(b => (b as HTMLButtonElement).disabled)
    expect(disabledOpens).toHaveLength(5)
    expect(screen.getByRole('button', { name: 'View summary' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'View summary' }))
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Organization Setup Summary',
      })
    ).toBeTruthy()

    cleanup()

    mockState.permissions = ['ALL_FUNCTIONS']
    retrieveOfficesMock.mockRejectedValueOnce(new Error('network'))
    renderWizard()
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not load offices'
    )
    expect(
      screen.getAllByRole('button', { name: 'Back to overview' })
    ).toHaveLength(1)
    retrieveOfficesMock.mockResolvedValueOnce({ data: [] })
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        '/configuration-wizard'
      )
    )
    expect(screen.getByRole('button', { name: 'Recheck offices' })).toBeTruthy()

    retrieveOfficesMock.mockResolvedValueOnce({
      data: [{ id: 1, name: 'Head Office' }],
    })
    fireEvent.click(screen.getByRole('button', { name: 'Recheck offices' }))
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        '/configuration-wizard/offices'
      )
    )
    expect(await screen.findByLabelText('Office Name*')).toBeTruthy()
  })

  it('invalidates the run cleanly on cross-tab tenant or session change', async () => {
    renderWizard()
    fireEvent.click(screen.getByRole('button', { name: 'Keep existing setup' }))
    expect(screen.getByText('Kept existing setup')).toBeTruthy()

    localStorage.setItem('mifosTenant', 'secondary')
    fireEvent(
      window,
      new StorageEvent('storage', { key: 'mifosTenant', newValue: 'secondary' })
    )

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Your sign-in session or tenant changed. This configuration run was reset.'
    )
    expect(screen.queryByText('Kept existing setup')).toBeNull()
  })

  it('allows delete-only in ManageCurrencies to mark Saved', async () => {
    retrieveCurrenciesMock.mockResolvedValue(
      currencyData(['USD', 'EUR'], ['GBP'])
    )
    const onSuccess = vi.fn()
    render(
      <MemoryRouter>
        <ManageCurrencies
          wizard={{
            embedded: true,
            onSuccess,
            hasSavedInRun: true,
          }}
        />
      </MemoryRouter>
    )
    await screen.findByText('USD')
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0])
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
    await waitFor(() =>
      expect(updateCurrenciesMock).toHaveBeenCalledWith({
        currencies: ['EUR'],
      })
    )
    expect(onSuccess).toHaveBeenCalledWith({
      pendingApproval: false,
      confirmedCodes: ['EUR'],
    })
  })

  it.each([
    ['standalone', undefined],
    ['wizard', { embedded: true }],
  ])(
    'does not let the last currency be deleted (%s)',
    async (_mode, wizard) => {
      render(
        <MemoryRouter>
          <ManageCurrencies wizard={wizard} />
        </MemoryRouter>
      )
      await screen.findByText('USD')
      const remove = screen.getByRole('button', {
        name: 'Delete',
      }) as HTMLButtonElement
      expect(remove.disabled).toBe(true)
      const hint = screen.getByText('At least one currency must stay active.')
      expect(remove.getAttribute('aria-describedby')).toBe(hint.id)
    }
  )

  it.each([
    ['standalone', undefined],
    ['wizard', { embedded: true }],
  ])(
    'offers exactly the inactive currencies after each save (%s)',
    async (_mode, wizard) => {
      // Fineract leaves active currencies out of currencyOptions
      retrieveCurrenciesMock.mockResolvedValue(
        currencyData(['USD', 'EUR'], ['GBP'])
      )
      render(
        <MemoryRouter>
          <ManageCurrencies wizard={wizard} />
        </MemoryRouter>
      )
      await screen.findByText('EUR')
      const select = screen.getByLabelText('Currency*') as HTMLSelectElement
      const offered = () =>
        Array.from(select.options)
          .slice(1)
          .map(option => option.textContent)
      expect(offered()).toEqual(['British Pound'])

      fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[1])
      fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
      await waitFor(() => expect(offered()).toEqual(['British Pound', 'Euro']))

      fireEvent.change(select, { target: { value: 'GBP' } })
      fireEvent.click(screen.getByRole('button', { name: 'Add currency' }))
      await waitFor(() => expect(offered()).toEqual(['Euro']))
      expect(select.value).toBe('')
      expect(updateCurrenciesMock).toHaveBeenLastCalledWith({
        currencies: ['USD', 'GBP'],
      })

      // A currency added and then deleted comes back unselected
      fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[1])
      fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
      await waitFor(() => expect(offered()).toEqual(['British Pound', 'Euro']))
      expect(select.value).toBe('')
    }
  )

  it.each([
    ['standalone', undefined],
    ['wizard', { embedded: true }],
  ])(
    'keeps a currency picked while an add is saving (%s)',
    async (_mode, wizard) => {
      retrieveCurrenciesMock.mockResolvedValue(
        currencyData(['USD'], ['EUR', 'GBP'])
      )
      let finishSave!: (v: unknown) => void
      updateCurrenciesMock.mockReturnValueOnce(
        new Promise(resolve => {
          finishSave = resolve
        })
      )
      render(
        <MemoryRouter>
          <ManageCurrencies wizard={wizard} />
        </MemoryRouter>
      )
      await screen.findByText('USD')
      const select = screen.getByLabelText('Currency*') as HTMLSelectElement
      fireEvent.change(select, { target: { value: 'EUR' } })
      fireEvent.click(screen.getByRole('button', { name: 'Add currency' }))
      fireEvent.change(select, { target: { value: 'GBP' } })

      await act(async () => {
        finishSave({ data: {} })
      })

      expect(select.value).toBe('GBP')
    }
  )

  it('serializes Currencies writes across form visits and records delayed Offices completion after leaving', async () => {
    let resolveOffice!: (v: unknown) => void
    createOfficeMock.mockReturnValueOnce(
      new Promise(resolve => {
        resolveOffice = resolve
      })
    )

    renderWizard()
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await waitFor(() => expect(retrieveOfficesMock).toHaveBeenCalled())
    fireEvent.change(screen.getByLabelText('Office Name*'), {
      target: { value: 'Delayed Office' },
    })
    fireEvent.change(screen.getByLabelText('Parent Office*'), {
      target: { value: '1' },
    })
    fireEvent.change(screen.getByLabelText('Opened On*'), {
      target: { value: '2026-01-15' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    // Leave Offices before POST resolves -> overview stays visible, then updates on resolution
    fireEvent.click(screen.getByRole('button', { name: 'Back to overview' }))
    expect(screen.getByTestId('location').textContent).toBe(
      '/configuration-wizard'
    )
    expect(screen.getByText('Current step')).toBeTruthy()

    resolveOffice({ data: { officeId: 99, resourceId: 99 } })
    expect(await screen.findByText('Saved')).toBeTruthy()
    expect(screen.getByTestId('location').textContent).toBe(
      '/configuration-wizard'
    )

    // Currencies delayed PUT #1 -> Back to overview -> Reopen Currencies: blocks concurrent PUT #2
    let resolveCurrencyPut!: (v: unknown) => void
    updateCurrenciesMock.mockReturnValueOnce(
      new Promise(resolve => {
        resolveCurrencyPut = resolve
      })
    )
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await screen.findByText('USD')
    fireEvent.change(screen.getByLabelText('Currency*'), {
      target: { value: 'EUR' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add currency' }))
    expect(updateCurrenciesMock).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Back to overview' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    // Overlapping GET must not publish the stale active list while PUT #1 is still in flight
    expect(screen.getByRole('status').textContent).toContain('Saving')
    expect(screen.queryByText('USD')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Add currency' })).toBeNull()
    expect(updateCurrenciesMock).toHaveBeenCalledTimes(1)

    retrieveCurrenciesMock.mockResolvedValueOnce({
      data: {
        selectedCurrencyOptions: [
          { code: 'USD', name: 'US Dollar' },
          { code: 'EUR', name: 'Euro' },
        ],
        currencyOptions: [
          { code: 'USD', name: 'US Dollar' },
          { code: 'EUR', name: 'Euro' },
        ],
      },
    })
    resolveCurrencyPut({ data: { resourceId: 1 } })
    expect(await screen.findByText('EUR')).toBeTruthy()
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement)
          .disabled
      ).toBe(false)
    )
  })

  it('preserves pending approval alongside subsequent immediate saves and returns from Summary breadcrumb', async () => {
    renderWizard()
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await waitFor(() => expect(retrieveOfficesMock).toHaveBeenCalled())

    // 1st office queued (Maker-Checker)
    createOfficeMock.mockResolvedValueOnce({
      data: { commandId: 401, rollbackTransaction: true },
    })
    fireEvent.change(screen.getByLabelText('Office Name*'), {
      target: { value: 'Queued Branch' },
    })
    fireEvent.change(screen.getByLabelText('Parent Office*'), {
      target: { value: '1' },
    })
    fireEvent.change(screen.getByLabelText('Opened On*'), {
      target: { value: '2026-01-15' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        '/configuration-wizard/offices?saved=1'
      )
    )

    // Create another + 2nd office saved immediately -> neither approval nor save is lost
    fireEvent.click(screen.getByRole('button', { name: 'Create another' }))
    await waitFor(() => expect(retrieveOfficesMock).toHaveBeenCalledTimes(2))
    createOfficeMock.mockResolvedValueOnce({
      data: { officeId: 402, resourceId: 402 },
    })
    fireEvent.change(screen.getByLabelText('Office Name*'), {
      target: { value: 'Confirmed Branch' },
    })
    fireEvent.change(screen.getByLabelText('Parent Office*'), {
      target: { value: '1' },
    })
    fireEvent.change(screen.getByLabelText('Opened On*'), {
      target: { value: '2026-01-16' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        '/configuration-wizard/offices?saved=1'
      )
    )
    fireEvent.click(screen.getByRole('button', { name: 'Next step' }))

    expect(screen.getByText('Saved · Awaiting approval')).toBeTruthy()

    // Complete steps 2..5 via Keep existing setup -> Summary -> click Summary breadcrumb
    for (let i = 0; i < 4; i += 1) {
      fireEvent.click(
        screen.getByRole('button', { name: 'Keep existing setup' })
      )
    }
    fireEvent.click(screen.getByRole('button', { name: 'View summary' }))
    expect(screen.getByTestId('location').textContent).toBe(
      '/configuration-wizard/summary'
    )
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Organization Setup Summary',
      })
    ).toBeTruthy()

    // Breadcrumb anchor ("Configuration Wizard") navigates cleanly back to Overview
    const breadcrumbNav = screen.getByRole('navigation', { name: 'breadcrumb' })
    const breadcrumbLink = Array.from(breadcrumbNav.querySelectorAll('a')).find(
      el => el.textContent === 'Configuration Wizard'
    )
    expect(breadcrumbLink).toBeTruthy()
    fireEvent.click(breadcrumbLink!)
    expect(screen.getByTestId('location').textContent).toBe(
      '/configuration-wizard'
    )
    expect(
      screen.getByRole('heading', { level: 1, name: 'Organization Setup' })
    ).toBeTruthy()
  })

  it('localizes embedded Office and Working Days labels, controls, validation, and save errors in es-ES', async () => {
    await i18next.changeLanguage('es-ES')
    renderWizard()

    // Offices step in Spanish: all labels/actions localized + localized validation error
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }))
    await waitFor(() => expect(retrieveOfficesMock).toHaveBeenCalled())
    expect(screen.getByLabelText('Nombre de la oficina*')).toBeTruthy()
    expect(screen.getByLabelText('Oficina matriz*')).toBeTruthy()
    expect(screen.getByLabelText('Fecha de apertura*')).toBeTruthy()
    expect(screen.getByLabelText('ID externo')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Ingrese un nombre de oficina.'
    )

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    for (let i = 0; i < 4; i += 1) {
      fireEvent.click(
        screen.getByRole('button', { name: 'Mantener configuración actual' })
      )
    }

    // Working Days step in Spanish: section labels, weekdays, save button, and save error
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }))
    await screen.findByText('Semana laboral')
    expect(screen.getByLabelText('Lunes')).toBeTruthy()
    expect(
      screen.getByLabelText('Ampliar plazos de préstamo para pagos diarios')
    ).toBeTruthy()

    updateWorkingDaysMock.mockRejectedValueOnce(new Error('save-fail'))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      'No se pudieron guardar los cambios. Inténtelo de nuevo. Sus selecciones se han conservado.'
    )
  })

  it('reopened Currencies respects fresher server GET and refreshes after overlapping PUT settles before enabling edits', async () => {
    renderWizard()
    fireEvent.click(screen.getByRole('button', { name: 'Keep existing setup' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await screen.findByText('USD')

    fireEvent.change(screen.getByLabelText('Currency*'), {
      target: { value: 'EUR' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add currency' }))
    expect(await screen.findByText('EUR')).toBeTruthy()
    expect(updateCurrenciesMock).toHaveBeenLastCalledWith({
      currencies: ['USD', 'EUR'],
    })

    // Return to overview; another administrator adds GBP before reopening Currencies
    fireEvent.click(screen.getByRole('button', { name: 'Back to overview' }))
    retrieveCurrenciesMock.mockResolvedValueOnce({
      data: {
        selectedCurrencyOptions: [
          { code: 'USD', name: 'US Dollar' },
          { code: 'EUR', name: 'Euro' },
          { code: 'GBP', name: 'British Pound' },
        ],
        currencyOptions: [
          { code: 'USD', name: 'US Dollar' },
          { code: 'EUR', name: 'Euro' },
          { code: 'GBP', name: 'British Pound' },
        ],
      },
    })

    fireEvent.click(screen.getAllByRole('button', { name: 'Reopen' })[1])
    await screen.findByText('GBP')
    expect(screen.getByText('USD')).toBeTruthy()
    expect(screen.getByText('EUR')).toBeTruthy()

    // Removing USD sends EUR and newly fetched GBP rather than stale cached USD/EUR
    const deleteButtons = screen.getAllByRole('button', { name: 'Delete' })
    fireEvent.click(deleteButtons[0])
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
    await waitFor(() =>
      expect(updateCurrenciesMock).toHaveBeenLastCalledWith({
        currencies: ['EUR', 'GBP'],
      })
    )

    // Overlapping read/write: delayed PUT (EUR+GBP+USD) settles before slow GET_1 completes.
    // Edits stay disabled until post-settle refresh GET_2 completes and governs the next whole-list write.
    let resolveDelayedPut!: (v: unknown) => void
    updateCurrenciesMock.mockReturnValueOnce(
      new Promise(resolve => {
        resolveDelayedPut = resolve
      })
    )
    fireEvent.change(screen.getByLabelText('Currency*'), {
      target: { value: 'USD' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add currency' }))
    fireEvent.click(screen.getByRole('button', { name: 'Back to overview' }))

    let resolveOverlappingGet!: (v: unknown) => void
    let resolvePostSettleGet!: (v: unknown) => void
    retrieveCurrenciesMock
      .mockReturnValueOnce(
        new Promise(resolve => {
          resolveOverlappingGet = resolve
        })
      )
      .mockReturnValueOnce(
        new Promise(resolve => {
          resolvePostSettleGet = resolve
        })
      )
    fireEvent.click(screen.getAllByRole('button', { name: 'Reopen' })[1])

    // Delayed PUT resolves first (with cached [EUR, GBP, USD]) -> triggers post-settle refresh GET_2
    await act(async () => {
      resolveDelayedPut({ data: { resourceId: 2 } })
    })
    // Slow overlapping GET_1 resolves (e.g., server had EUR+GBP+USD or admin added JPY -> ignore overlapping GET_1)
    await act(async () => {
      resolveOverlappingGet({
        data: {
          selectedCurrencyOptions: [
            { code: 'EUR', name: 'Euro' },
            { code: 'GBP', name: 'British Pound' },
            { code: 'USD', name: 'US Dollar' },
          ],
          currencyOptions: [
            { code: 'USD', name: 'US Dollar' },
            { code: 'EUR', name: 'Euro' },
            { code: 'GBP', name: 'British Pound' },
            { code: 'JPY', name: 'Japanese Yen' },
          ],
        },
      })
    })
    // Post-settle GET_2 (started after PUT finished) returns USD, EUR, GBP, and admin-added JPY
    expect(screen.getByRole('status').textContent).toContain('Loading')
    await act(async () => {
      resolvePostSettleGet({
        data: {
          selectedCurrencyOptions: [
            { code: 'USD', name: 'US Dollar' },
            { code: 'EUR', name: 'Euro' },
            { code: 'GBP', name: 'British Pound' },
            { code: 'JPY', name: 'Japanese Yen' },
          ],
          currencyOptions: [
            { code: 'USD', name: 'US Dollar' },
            { code: 'EUR', name: 'Euro' },
            { code: 'GBP', name: 'British Pound' },
            { code: 'JPY', name: 'Japanese Yen' },
          ],
        },
      })
    })

    expect(await screen.findByText('JPY')).toBeTruthy()
    await waitFor(() => {
      expect(
        (
          screen.getAllByRole('button', {
            name: 'Delete',
          })[0] as HTMLButtonElement
        ).disabled
      ).toBe(false)
      expect(
        (screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement)
          .disabled
      ).toBe(false)
    })
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0])
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
    await waitFor(() =>
      expect(updateCurrenciesMock).toHaveBeenLastCalledWith({
        currencies: ['EUR', 'GBP', 'JPY'],
      })
    )
  })

  it('invalidates the wizard run on unmount so late Office saves from Home do not redirect back into the wizard', async () => {
    let resolveOffice!: (v: unknown) => void
    createOfficeMock.mockReturnValueOnce(
      new Promise(resolve => {
        resolveOffice = resolve
      })
    )

    renderWizard()
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await waitFor(() => expect(retrieveOfficesMock).toHaveBeenCalled())
    fireEvent.change(screen.getByLabelText('Office Name*'), {
      target: { value: 'Late Redirect Test Office' },
    })
    fireEvent.change(screen.getByLabelText('Parent Office*'), {
      target: { value: '1' },
    })
    fireEvent.change(screen.getByLabelText('Opened On*'), {
      target: { value: '2026-01-15' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    // Leave wizard completely via Home breadcrumb before POST resolves
    const breadcrumbNav = screen.getByRole('navigation', { name: 'breadcrumb' })
    const homeLink = Array.from(breadcrumbNav.querySelectorAll('a')).find(
      el => el.textContent === 'Home'
    )
    expect(homeLink).toBeTruthy()
    fireEvent.click(homeLink!)
    expect(screen.getByTestId('location').textContent).toBe('/home')
    expect(screen.getByText('Home screen')).toBeTruthy()

    await act(async () => {
      resolveOffice({ data: { officeId: 500, resourceId: 500 } })
    })
    expect(screen.getByTestId('location').textContent).toBe('/home')
    expect(screen.getByText('Home screen')).toBeTruthy()
  })

  it('focuses destination heading across step transitions and links Office validation errors to invalid fields', async () => {
    renderWizard()

    // Initial mount should not steal focus onto the overview heading
    const overviewHeading = screen.getByRole('heading', {
      level: 1,
      name: 'Organization Setup',
    })
    expect(document.activeElement).not.toBe(overviewHeading)

    const openBtn = screen.getByRole('button', { name: 'Open' })
    openBtn.focus()
    fireEvent.click(openBtn)
    await waitFor(() => expect(retrieveOfficesMock).toHaveBeenCalled())

    const stepHeading = screen.getByRole('heading', {
      level: 1,
      name: 'Create Office',
    })
    expect(document.activeElement).toBe(stepHeading)

    // Empty submit validates Office Name, focuses it, and links aria-invalid + aria-describedby
    const officeNameInput = screen.getByLabelText('Office Name*')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(document.activeElement).toBe(officeNameInput)
    expect(officeNameInput.getAttribute('aria-required')).toBe('true')
    expect(officeNameInput.getAttribute('aria-invalid')).toBe('true')
    expect(officeNameInput.getAttribute('aria-describedby')).toBe(
      'office-name-error'
    )
    expect(document.getElementById('office-name-error')?.textContent).toBe(
      'Enter an office name.'
    )

    // Filling Name exposes Parent Office validation with focus and aria-describedby
    fireEvent.change(officeNameInput, {
      target: { value: 'Accessible Branch' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    const parentSelect = screen.getByLabelText('Parent Office*')
    expect(document.activeElement).toBe(parentSelect)
    expect(parentSelect.getAttribute('aria-invalid')).toBe('true')
    expect(parentSelect.getAttribute('aria-describedby')).toBe(
      'parent-office-error'
    )

    // Breadcrumb anchor has real href="/configuration-wizard" and focuses Overview heading on return
    const breadcrumbNav = screen.getByRole('navigation', { name: 'breadcrumb' })
    const wizardCrumb = Array.from(breadcrumbNav.querySelectorAll('a')).find(
      el => el.textContent === 'Configuration Wizard'
    )
    expect(wizardCrumb?.getAttribute('href')).toBe('/configuration-wizard')
    fireEvent.click(wizardCrumb!)
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { level: 1, name: 'Organization Setup' })
    )
  })

  it('preserves Saved currency state and blocks later steps and summary on overview across Cancel, Back, breadcrumb, and same-run background PUT failure until acknowledged or retried', async () => {
    // Two active currencies, so one can still be deleted
    retrieveCurrenciesMock.mockResolvedValue(
      currencyData(['USD', 'GBP'], ['EUR'])
    )
    renderWizard(['/configuration-wizard'], { withRouteProbes: true })
    fireEvent.click(screen.getByRole('button', { name: 'Keep existing setup' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await screen.findByText('USD')

    // Confirmed PUT #1 -> Saved
    fireEvent.change(screen.getByLabelText('Currency*'), {
      target: { value: 'EUR' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add currency' }))
    await waitFor(() => expect(updateCurrenciesMock).toHaveBeenCalledTimes(1))

    // Reject PUT #2 and leave via Cancel without clicking Acknowledge error
    updateCurrenciesMock.mockRejectedValueOnce(new Error('500-second'))
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0])
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not update currencies'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByTestId('location').textContent).toBe(
      '/configuration-wizard'
    )

    // Overview keeps Saved on Currencies, displays acknowledgment notice, locks Holidays, hides View summary, and redirects direct URLs
    const currencyItem = screen
      .getByText('2. Currencies')
      .closest('li') as HTMLLIElement
    expect(currencyItem.textContent).toContain('Saved')
    expect(currencyItem.textContent).toContain(
      'Acknowledge or retry the currency error before continuing.'
    )
    expect(currencyItem.getAttribute('aria-current')).toBe('step')
    expect(
      screen.queryByRole('button', { name: 'Keep existing setup' })
    ).toBeNull()
    expect(screen.queryByRole('button', { name: 'View summary' })).toBeNull()
    const holidaysItem = screen
      .getByText('3. Holidays')
      .closest('li') as HTMLLIElement
    expect(holidaysItem.textContent).toContain('Complete earlier steps first')

    // Direct navigation to later steps or summary returns to overview while unacknowledged
    fireEvent.click(screen.getByTestId('probe-holidays'))
    expect(screen.getByTestId('location').textContent).toBe(
      '/configuration-wizard'
    )
    fireEvent.click(screen.getByTestId('probe-summary'))
    expect(screen.getByTestId('location').textContent).toBe(
      '/configuration-wizard'
    )

    // Earlier step (Offices) remains reopenable
    fireEvent.click(screen.getAllByRole('button', { name: 'Reopen' })[0])
    expect(screen.getByTestId('location').textContent).toBe(
      '/configuration-wizard/offices'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Back to overview' }))

    // Reopen Currencies: error and Acknowledge error remain visible, Continue stays disabled
    fireEvent.click(screen.getAllByRole('button', { name: 'Reopen' })[1])
    await screen.findByText('USD')
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not update currencies'
    )
    expect(
      (screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement)
        .disabled
    ).toBe(true)

    // Leaving via breadcrumb retains the same gate and notice on Overview
    const wizardBreadcrumb = Array.from(
      screen
        .getByRole('navigation', { name: 'breadcrumb' })
        .querySelectorAll('a')
    ).find(el => el.textContent === 'Configuration Wizard')
    fireEvent.click(wizardBreadcrumb!)
    expect(screen.getByTestId('location').textContent).toBe(
      '/configuration-wizard'
    )
    expect(screen.getByRole('alert').textContent).toContain(
      'Acknowledge or retry the currency error before continuing.'
    )

    // Reopen and start a Retry while leaving for Overview before it settles: forward progress remains blocked during PUT and re-locks if rejected in background
    fireEvent.click(screen.getAllByRole('button', { name: 'Reopen' })[1])
    await screen.findByText('USD')
    let rejectRetryPut!: (err: Error) => void
    updateCurrenciesMock.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        rejectRetryPut = reject
      })
    )
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0])
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
    fireEvent.click(screen.getByRole('button', { name: 'Back to overview' }))
    expect(screen.getByRole('status').textContent).toBe('Saving…')
    expect(screen.queryByRole('button', { name: 'Open' })).toBeNull()

    await act(async () => {
      rejectRetryPut(new Error('500-background'))
    })
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Acknowledge or retry the currency error before continuing.'
    )

    // Resolution A: Acknowledge error clears gate without a PUT and unlocks Continue -> Holidays -> Summary
    fireEvent.click(screen.getAllByRole('button', { name: 'Reopen' })[1])
    await screen.findByText('USD')
    const putsBeforeAck = updateCurrenciesMock.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'Acknowledge error' }))
    expect(updateCurrenciesMock).toHaveBeenCalledTimes(putsBeforeAck)
    const continueBtn = screen.getByRole('button', {
      name: 'Continue',
    }) as HTMLButtonElement
    expect(continueBtn.disabled).toBe(false)
    fireEvent.click(continueBtn)

    // Complete remaining steps cleanly, then verify View summary still blocks if a later Reopen PUT rejects before Retry succeeds with Maker-Checker
    fireEvent.click(screen.getByRole('button', { name: 'Keep existing setup' })) // Holidays
    fireEvent.click(screen.getByRole('button', { name: 'Keep existing setup' })) // Employees
    fireEvent.click(screen.getByRole('button', { name: 'Keep existing setup' })) // Working Days
    expect(screen.getByRole('button', { name: 'View summary' })).toBeTruthy()

    // Reopen Currencies when all steps resolved, reject a write, leave via Back -> View summary disappears and /summary redirects
    fireEvent.click(screen.getAllByRole('button', { name: 'Reopen' })[1])
    await screen.findByText('USD')
    updateCurrenciesMock.mockRejectedValueOnce(new Error('500-reopen'))
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0])
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not update currencies'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Back to overview' }))
    expect(screen.queryByRole('button', { name: 'View summary' })).toBeNull()
    expect(
      screen.getByText('3. Holidays').closest('li')?.textContent
    ).not.toContain('Reopen')
    fireEvent.click(screen.getByTestId('probe-summary'))
    expect(screen.getByTestId('location').textContent).toBe(
      '/configuration-wizard'
    )

    // Resolution B: Reopen Currencies and retry directly -> queued Maker-Checker clears error gate, locks edits, and unlocks View summary
    fireEvent.click(screen.getAllByRole('button', { name: 'Reopen' })[1])
    await screen.findByText('USD')
    updateCurrenciesMock.mockResolvedValueOnce({
      data: { commandId: 95, rollbackTransaction: true },
    })
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0])
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
    expect(await screen.findByText(/awaiting checker approval/i)).toBeTruthy()
    expect(
      (
        screen.getAllByRole('button', {
          name: 'Delete',
        })[0] as HTMLButtonElement
      ).disabled
    ).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    fireEvent.click(screen.getByRole('button', { name: 'View summary' }))
    expect(screen.getByTestId('location').textContent).toBe(
      '/configuration-wizard/summary'
    )
  })

  it('handles first-write currency failure acknowledgment before Keep existing setup and ignores unmounted or invalidated rejections', async () => {
    // Two active currencies, so one can still be deleted
    retrieveCurrenciesMock.mockResolvedValue(
      currencyData(['USD', 'GBP'], ['EUR'])
    )
    renderWizard(['/configuration-wizard'], { withRouteProbes: true })
    fireEvent.click(screen.getByRole('button', { name: 'Keep existing setup' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await screen.findByText('USD')

    // Reject PUT #1 (no prior Saved in run) -> Cancel -> Overview keeps Open (no Keep existing setup until acknowledged)
    updateCurrenciesMock.mockRejectedValueOnce(new Error('500-first'))
    fireEvent.change(screen.getByLabelText('Currency*'), {
      target: { value: 'EUR' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add currency' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not update currencies'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(
      screen.queryByRole('button', { name: 'Keep existing setup' })
    ).toBeNull()
    expect(screen.getByRole('button', { name: 'Open' })).toBeTruthy()

    // Reopen, acknowledge without write -> Currencies stays unresolved (Keep existing hidden before ack, enabled after ack; Continue disabled)
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await screen.findByText('USD')
    expect(
      screen.queryByRole('button', { name: 'Keep existing setup' })
    ).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Acknowledge error' }))
    expect(
      (
        screen.getByRole('button', {
          name: 'Keep existing setup',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(false)
    expect(
      (screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement)
        .disabled
    ).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Back to overview' }))
    expect(
      screen.getByRole('button', { name: 'Keep existing setup' })
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Open' })).toBeTruthy()

    // Delayed PUT rejection after tenant change ignores failure and shows session reset notice
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await screen.findByText('USD')
    let rejectStaleSessionPut!: (err: Error) => void
    updateCurrenciesMock.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        rejectStaleSessionPut = reject
      })
    )
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0])
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
    localStorage.setItem('mifosTenant', 'other-tenant')
    await act(async () => {
      rejectStaleSessionPut(new Error('500-stale-tenant'))
    })
    expect(screen.getByTestId('location').textContent).toBe(
      '/configuration-wizard'
    )
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Your sign-in session or tenant changed. This configuration run was reset.'
    )

    // Unmounted wizard ignores delayed PUT rejection after navigating away to /home
    localStorage.setItem('mifosTenant', 'default')
    cleanup()
    renderWizard(['/configuration-wizard'], { withRouteProbes: true })
    fireEvent.click(screen.getByRole('button', { name: 'Keep existing setup' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await screen.findByText('USD')
    let rejectUnmountedPut!: (err: Error) => void
    updateCurrenciesMock.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        rejectUnmountedPut = reject
      })
    )
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0])
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
    fireEvent.click(screen.getByTestId('probe-home'))
    expect(screen.getByText('Home screen')).toBeTruthy()
    await act(async () => {
      rejectUnmountedPut(new Error('500-unmounted'))
    })
    expect(screen.getByText('Home screen')).toBeTruthy()
    expect(screen.getByTestId('location').textContent).toBe('/home')
  })

  it('handles Currencies GET load error with a single Back to overview button and Retry recovery', async () => {
    retrieveCurrenciesMock.mockRejectedValueOnce(new Error('load-fail'))
    renderWizard()
    fireEvent.click(screen.getByRole('button', { name: 'Keep existing setup' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not load currencies. Please try again.'
    )
    expect(
      screen.getAllByRole('button', { name: 'Back to overview' })
    ).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('USD')).toBeTruthy()
  })

  it('announces Loading currencies instead of Saving during background GET refresh after PUT settles', async () => {
    renderWizard()
    fireEvent.click(screen.getByRole('button', { name: 'Keep existing setup' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await screen.findByText('USD')

    let resolveDelayedPut!: (v: unknown) => void
    updateCurrenciesMock.mockReturnValueOnce(
      new Promise(resolve => {
        resolveDelayedPut = resolve
      })
    )
    fireEvent.change(screen.getByLabelText('Currency*'), {
      target: { value: 'EUR' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add currency' }))
    fireEvent.click(screen.getByRole('button', { name: 'Back to overview' }))

    let resolveOverlappingGet!: (v: unknown) => void
    let resolvePostSettleGet!: (v: unknown) => void
    retrieveCurrenciesMock
      .mockReturnValueOnce(
        new Promise(resolve => {
          resolveOverlappingGet = resolve
        })
      )
      .mockReturnValueOnce(
        new Promise(resolve => {
          resolvePostSettleGet = resolve
        })
      )
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))

    // Resolve GET_1 while PUT is still in flight -> shows Saving…
    await act(async () => {
      resolveOverlappingGet({
        data: {
          selectedCurrencyOptions: [{ code: 'USD', name: 'US Dollar' }],
          currencyOptions: [
            { code: 'USD', name: 'US Dollar' },
            { code: 'EUR', name: 'Euro' },
          ],
        },
      })
    })
    expect(screen.getByRole('status').textContent).toBe('Saving…')

    // Now settle PUT -> background GET_2 starts -> announces Loading currencies… (not Saving…)
    await act(async () => {
      resolveDelayedPut({ data: { resourceId: 2 } })
    })
    expect(screen.getByRole('status').textContent).toBe('Loading currencies…')

    await act(async () => {
      resolvePostSettleGet({
        data: {
          selectedCurrencyOptions: [
            { code: 'USD', name: 'US Dollar' },
            { code: 'EUR', name: 'Euro' },
            { code: 'GBP', name: 'British Pound' },
          ],
          currencyOptions: [
            { code: 'USD', name: 'US Dollar' },
            { code: 'EUR', name: 'Euro' },
            { code: 'GBP', name: 'British Pound' },
          ],
        },
      })
    })
    expect(await screen.findByText('GBP')).toBeTruthy()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('focuses invalid fields and binds ARIA errors in Holidays & Employees, and localizes Holiday fallback errors and Employee date display', async () => {
    // Embedded ManageHolidays sequential focus + aria-describedby across every required field
    const onHolidaySuccess = vi.fn()
    render(
      <MemoryRouter>
        <ManageHolidays
          wizard={{ embedded: true, onSuccess: onHolidaySuccess }}
        />
      </MemoryRouter>
    )
    await screen.findByText('Head Office')

    const holidayNameInput = screen.getByLabelText('Name*')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(document.activeElement).toBe(holidayNameInput)
    expect(holidayNameInput.getAttribute('aria-required')).toBe('true')
    expect(holidayNameInput.getAttribute('aria-invalid')).toBe('true')
    expect(holidayNameInput.getAttribute('aria-describedby')).toBe(
      'holiday-name-error'
    )

    fireEvent.change(holidayNameInput, { target: { value: 'Founders Day' } })
    const fromDateInput = screen.getByLabelText('From Date*')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(document.activeElement).toBe(fromDateInput)
    expect(fromDateInput.getAttribute('aria-invalid')).toBe('true')
    expect(fromDateInput.getAttribute('aria-describedby')).toBe(
      'holiday-from-date-error'
    )

    fireEvent.change(fromDateInput, { target: { value: '2026-05-10' } })
    const toDateInput = screen.getByLabelText('To Date*')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(document.activeElement).toBe(toDateInput)
    expect(toDateInput.getAttribute('aria-invalid')).toBe('true')
    expect(toDateInput.getAttribute('aria-describedby')).toBe(
      'holiday-to-date-error'
    )

    fireEvent.change(toDateInput, { target: { value: '2026-05-10' } })
    const repaymentTrigger = screen.getByLabelText('Repayment Scheduling Type*')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(document.activeElement).toBe(repaymentTrigger)
    expect(repaymentTrigger.getAttribute('aria-invalid')).toBe('true')
    expect(repaymentTrigger.getAttribute('aria-describedby')).toBe(
      'holiday-repayment-type-error'
    )

    fireEvent.change(repaymentTrigger, {
      target: { value: 'RESCHEDULE_TO_NEXT_REPAYMENT' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(document.activeElement).toBe(screen.getByLabelText('Search offices'))
    const officePicker = screen.getByRole('group', {
      name: 'Select applicable offices*',
    })
    expect(officePicker.getAttribute('aria-invalid')).toBe('true')
    expect(officePicker.getAttribute('aria-describedby')).toContain(
      screen.getByText('Select at least one office.').id
    )
    fireEvent.click(screen.getByRole('checkbox', { name: /^Head Office/ }))
    expect(screen.queryByRole('alert')).toBeNull()

    cleanup()

    // Spanish locale: ManageHolidays generic network/500 failure falls back to translated holidayCreateError
    await i18next.changeLanguage('es-ES')
    createNewHolidayMock.mockRejectedValueOnce(new Error('Network Error'))
    render(
      <MemoryRouter>
        <ManageHolidays
          wizard={{ embedded: true, onSuccess: onHolidaySuccess }}
        />
      </MemoryRouter>
    )
    await screen.findByText('Head Office')
    fireEvent.change(screen.getByLabelText('Nombre*'), {
      target: { value: 'Festivo' },
    })
    fireEvent.change(screen.getByLabelText('Fecha desde*'), {
      target: { value: '2026-05-10' },
    })
    fireEvent.change(screen.getByLabelText('Fecha hasta*'), {
      target: { value: '2026-05-10' },
    })
    fireEvent.change(
      screen.getByLabelText('Tipo de reprogramación de pagos*'),
      {
        target: { value: 'RESCHEDULE_TO_NEXT_REPAYMENT' },
      }
    )
    fireEvent.click(screen.getByRole('checkbox', { name: /^Head Office/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'No se pudo crear el festivo. Se conservaron sus datos.'
    )

    // Structured Fineract domain message still surfaces directly
    createNewHolidayMock.mockRejectedValueOnce({
      response: { data: { defaultUserMessage: 'Holiday date overlaps' } },
      message: 'Request failed with status code 400',
    })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Holiday date overlaps'
    )

    cleanup()

    // Embedded CreateEmployees sequential focus + aria-describedby & es-ES date-fns formatting
    const fixedNow = new Date(2026, 4, 15, 12, 0, 0)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(fixedNow)
    try {
      const onEmployeeSuccess = vi.fn()
      render(
        <MemoryRouter>
          <CreateEmployees
            wizard={{ embedded: true, onSuccess: onEmployeeSuccess }}
          />
        </MemoryRouter>
      )
      await screen.findByText('Head Office')

      const empOfficeTrigger = screen.getByLabelText('Oficina*')
      fireEvent.click(screen.getByRole('button', { name: 'Enviar' }))
      expect(document.activeElement).toBe(empOfficeTrigger)
      expect(empOfficeTrigger.getAttribute('aria-invalid')).toBe('true')
      expect(empOfficeTrigger.getAttribute('aria-describedby')).toBe(
        'employee-office-error'
      )

      fireEvent.change(empOfficeTrigger, { target: { value: '1' } })
      const firstNameInput = screen.getByLabelText('Nombre*')
      fireEvent.click(screen.getByRole('button', { name: 'Enviar' }))
      expect(document.activeElement).toBe(firstNameInput)
      expect(firstNameInput.getAttribute('aria-required')).toBe('true')
      expect(firstNameInput.getAttribute('aria-invalid')).toBe('true')
      expect(firstNameInput.getAttribute('aria-describedby')).toBe(
        'employee-firstname-error'
      )

      fireEvent.change(firstNameInput, { target: { value: 'Ana' } })
      const lastNameInput = screen.getByLabelText('Apellido*')
      fireEvent.click(screen.getByRole('button', { name: 'Enviar' }))
      expect(document.activeElement).toBe(lastNameInput)
      expect(lastNameInput.getAttribute('aria-invalid')).toBe('true')
      expect(lastNameInput.getAttribute('aria-describedby')).toBe(
        'employee-lastname-error'
      )

      const joiningDateBtn = screen.getByLabelText('Fecha de ingreso*')
      const expectedEsDate = format(fixedNow, 'PPP', { locale: dateFnsEs })
      expect(joiningDateBtn.textContent).toContain(expectedEsDate)

      // Open embedded Calendar popup -> month caption and weekday headers use Spanish locale, keyboard navigation and selection update joiningDate with yyyy-MM-dd API payload
      fireEvent.change(lastNameInput, { target: { value: 'López' } })
      fireEvent.click(joiningDateBtn)
      const expectedEsMonth = format(fixedNow, 'LLLL yyyy', {
        locale: dateFnsEs,
      })
      const expectedEnMonth = format(fixedNow, 'LLLL yyyy')
      const calendarRoot = await waitFor(() => {
        const node = document.querySelector('[data-slot="calendar"]')
        expect(node).not.toBeNull()
        return node as HTMLElement
      })
      expect(calendarRoot.textContent?.toLowerCase()).toContain(
        expectedEsMonth.toLowerCase()
      )
      expect(calendarRoot.textContent).not.toContain(expectedEnMonth)
      const weekdayHeaders = Array.from(
        calendarRoot.querySelectorAll('th')
      ).map(el => el.textContent?.trim().toLowerCase())
      expect(weekdayHeaders[0]).toMatch(/^lu/)

      const day15Button = calendarRoot.querySelector(
        'button[aria-label*="15"]'
      ) as HTMLButtonElement
      expect(day15Button.textContent?.trim()).toBe('15')
      fireEvent.focus(day15Button)
      fireEvent.keyDown(day15Button, { key: 'ArrowRight' })
      const day16Button = await waitFor(() => {
        const focusedCell = document.querySelector(
          '[data-slot="calendar"] [data-focused="true"] button'
        )
        expect(focusedCell?.textContent?.trim()).toBe('16')
        return focusedCell as HTMLButtonElement
      })
      fireEvent.click(day16Button)
      expect(joiningDateBtn.textContent).toContain('16')
      fireEvent.click(screen.getByRole('button', { name: 'Enviar' }))
      await waitFor(() => expect(createStaffMock).toHaveBeenCalledTimes(1))
      const expectedSelectedDay = new Date(
        fixedNow.getFullYear(),
        fixedNow.getMonth(),
        16
      )
      expect(createStaffMock).toHaveBeenCalledWith(
        expect.objectContaining({
          joiningDate: format(expectedSelectedDay, 'yyyy-MM-dd'),
          dateFormat: 'yyyy-MM-dd',
          locale: 'en',
        })
      )

      cleanup()

      // Control: standalone CreateEmployees retains English display and English Calendar popup even in es-ES session
      render(
        <MemoryRouter>
          <CreateEmployees />
        </MemoryRouter>
      )
      await screen.findByText('Head Office')
      const standaloneDateBtn = screen
        .getAllByRole('button')
        .find(btn => btn.textContent?.includes(format(fixedNow, 'PPP')))
      expect(standaloneDateBtn).toBeTruthy()
      fireEvent.click(standaloneDateBtn!)
      const standaloneCal = document.querySelector(
        '[data-slot="calendar"]'
      ) as HTMLElement
      expect(standaloneCal.textContent).toContain(expectedEnMonth)
    } finally {
      vi.useRealTimers()
    }
  })

  it('invalidates the wizard run when tenant changes while GET /offices is in flight', async () => {
    let resolveOffices!: (v: unknown) => void
    retrieveOfficesMock.mockReturnValueOnce(
      new Promise(resolve => {
        resolveOffices = resolve
      })
    )

    renderWizard()
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    expect(screen.getByTestId('location').textContent).toBe(
      '/configuration-wizard/offices'
    )

    localStorage.setItem('mifosTenant', 'other-tenant')
    await act(async () => {
      resolveOffices({ data: [{ id: 1, name: 'Head Office' }] })
    })

    expect(screen.getByTestId('location').textContent).toBe(
      '/configuration-wizard'
    )
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Your sign-in session or tenant changed. This configuration run was reset.'
    )
  })

  it('blocks Recheck offices on unavailable later steps during a currency failure until acknowledged and then triggers GET /offices', async () => {
    // Two active currencies, so one can still be deleted
    retrieveCurrenciesMock.mockResolvedValue(
      currencyData(['USD', 'GBP'], ['EUR'])
    )
    renderWizard(['/configuration-wizard'], { withRouteProbes: true })
    fireEvent.click(screen.getByRole('button', { name: 'Keep existing setup' })) // Offices

    // Currencies PUT #1 succeeds
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await screen.findByText('USD')
    fireEvent.change(screen.getByLabelText('Currency*'), {
      target: { value: 'EUR' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add currency' }))
    await waitFor(() => expect(updateCurrenciesMock).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))

    // Holidays hits empty GET /offices -> redirects to Overview with Holidays Unavailable (noUsableOffices) & Recheck offices
    retrieveOfficesMock.mockResolvedValueOnce({ data: [] })
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        '/configuration-wizard'
      )
    )
    expect(
      await screen.findByRole('button', { name: 'Recheck offices' })
    ).toBeTruthy()

    // Reopen Currencies and reject PUT #2 -> return via Cancel without acknowledging
    fireEvent.click(screen.getAllByRole('button', { name: 'Reopen' })[1])
    await screen.findByText('USD')
    updateCurrenciesMock.mockRejectedValueOnce(new Error('500-recheck-block'))
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0])
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not update currencies'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    // Overview retains Holidays Unavailable reason and hides Recheck offices until currency error is acknowledged
    const holidaysRow = screen
      .getByText('3. Holidays')
      .closest('li') as HTMLLIElement
    expect(holidaysRow.textContent).toContain('Unavailable')
    expect(holidaysRow.textContent).toContain(
      'No selectable office is available yet.'
    )
    expect(screen.queryByRole('button', { name: 'Recheck offices' })).toBeNull()

    // Acknowledge currency error -> Recheck offices returns and triggers fresh GET /offices
    fireEvent.click(screen.getAllByRole('button', { name: 'Reopen' })[1])
    await screen.findByText('USD')
    fireEvent.click(screen.getByRole('button', { name: 'Acknowledge error' }))
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))

    const recheckBtn = screen.getByRole('button', { name: 'Recheck offices' })
    const callsBeforeRecheck = retrieveOfficesMock.mock.calls.length
    retrieveOfficesMock.mockResolvedValueOnce({
      data: [{ id: 1, name: 'Head Office' }],
    })
    fireEvent.click(recheckBtn)
    await waitFor(() =>
      expect(retrieveOfficesMock).toHaveBeenCalledTimes(callsBeforeRecheck + 1)
    )
    expect(screen.getByTestId('location').textContent).toBe(
      '/configuration-wizard/holidays'
    )
    expect(
      await screen.findByRole('checkbox', { name: /^Head Office/ })
    ).toBeTruthy()
  })

  it('keeps currency write lock across wizard unmount and reloads before enabling edits in a new run', async () => {
    let resolveFirstPut!: (v: unknown) => void
    updateCurrenciesMock.mockReturnValueOnce(
      new Promise(resolve => {
        resolveFirstPut = resolve
      })
    )
    renderWizard(['/configuration-wizard'], { withRouteProbes: true })
    fireEvent.click(screen.getByRole('button', { name: 'Keep existing setup' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await screen.findByText('USD')

    fireEvent.change(screen.getByLabelText('Currency*'), {
      target: { value: 'EUR' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add currency' }))
    fireEvent.click(screen.getByTestId('probe-home'))
    expect(screen.getByText('Home screen')).toBeTruthy()

    // Start a brand-new wizard run while the first run's currency PUT is still pending
    cleanup()
    let resolveStaleGet!: (v: unknown) => void
    let resolveFreshGet!: (v: unknown) => void
    retrieveCurrenciesMock
      .mockReturnValueOnce(
        new Promise(resolve => {
          resolveStaleGet = resolve
        })
      )
      .mockReturnValueOnce(
        new Promise(resolve => {
          resolveFreshGet = resolve
        })
      )
    renderWizard(['/configuration-wizard'])
    fireEvent.click(screen.getByRole('button', { name: 'Keep existing setup' }))
    expect(screen.getByRole('status').textContent).toBe('Saving…')
    expect(
      screen.queryByRole('button', { name: 'Keep existing setup' })
    ).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await act(async () => {
      resolveStaleGet({
        data: {
          selectedCurrencyOptions: [{ code: 'USD', name: 'US Dollar' }],
          currencyOptions: [
            { code: 'USD', name: 'US Dollar' },
            { code: 'EUR', name: 'Euro' },
            { code: 'GBP', name: 'British Pound' },
          ],
        },
      })
    })
    // Overlapping GET must not publish stale list or clear Saving…
    expect(screen.queryByText('USD')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Saving…')

    await act(async () => {
      resolveFirstPut({ data: { resourceId: 1 } })
    })
    expect(screen.getByRole('status').textContent).toBe('Loading currencies…')

    await act(async () => {
      resolveFreshGet({
        data: {
          selectedCurrencyOptions: [
            { code: 'USD', name: 'US Dollar' },
            { code: 'EUR', name: 'Euro' },
          ],
          currencyOptions: [
            { code: 'USD', name: 'US Dollar' },
            { code: 'EUR', name: 'Euro' },
            { code: 'GBP', name: 'British Pound' },
          ],
        },
      })
    })
    expect(await screen.findByText('EUR')).toBeTruthy()
    expect(
      (
        screen.getAllByRole('button', {
          name: 'Delete',
        })[0] as HTMLButtonElement
      ).disabled
    ).toBe(false)
  })

  it('reloads after an uncertain currency PUT failure, keeps Retry on GET failure, and allows edits on empty list', async () => {
    renderWizard(['/configuration-wizard'])
    fireEvent.click(screen.getByRole('button', { name: 'Keep existing setup' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await screen.findByText('USD')

    updateCurrenciesMock.mockRejectedValueOnce(new Error('network lost'))
    fireEvent.change(screen.getByLabelText('Currency*'), {
      target: { value: 'EUR' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add currency' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not update currencies'
    )
    // Edits stay blocked until fresh GET reconciles state
    expect(
      (screen.getByRole('button', { name: 'Delete' }) as HTMLButtonElement)
        .disabled
    ).toBe(true)

    // Acknowledge triggers GET; simulate GET failure -> Retry stays visible
    retrieveCurrenciesMock.mockRejectedValueOnce(new Error('get-fail'))
    fireEvent.click(screen.getByRole('button', { name: 'Acknowledge error' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not load currencies'
    )
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()

    // Retry returns an empty persisted list -> edits are allowed again
    retrieveCurrenciesMock.mockResolvedValueOnce({
      data: {
        selectedCurrencyOptions: [],
        currencyOptions: [
          { code: 'USD', name: 'US Dollar' },
          { code: 'EUR', name: 'Euro' },
        ],
      },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(
      (
        screen.getByRole('button', {
          name: 'Keep existing setup',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(false)
    fireEvent.change(screen.getByLabelText('Currency*'), {
      target: { value: 'EUR' },
    })
    expect(
      (
        screen.getByRole('button', {
          name: 'Add currency',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(false)
  })

  it('blocks Summary/Finish while a non-currency write is in flight and retains background errors on overview', async () => {
    renderWizard(['/configuration-wizard'], { withRouteProbes: true })
    // Resolve all 5 steps first
    for (let i = 0; i < 5; i += 1) {
      fireEvent.click(
        screen.getByRole('button', { name: 'Keep existing setup' })
      )
    }
    expect(screen.getByRole('button', { name: 'View summary' })).toBeTruthy()

    // Reopen Offices and start a slow write, then return to Overview before it settles
    let rejectOffice!: (err: Error) => void
    createOfficeMock.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        rejectOffice = reject
      })
    )
    fireEvent.click(screen.getAllByRole('button', { name: 'Reopen' })[0])
    await screen.findByText('Head Office')
    fireEvent.change(screen.getByLabelText('Office Name*'), {
      target: { value: 'Async Office' },
    })
    fireEvent.change(screen.getByLabelText('Parent Office*'), {
      target: { value: '1' },
    })
    fireEvent.change(screen.getByLabelText('Opened On*'), {
      target: { value: '2026-01-15' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    fireEvent.click(screen.getByRole('button', { name: 'Back to overview' }))

    // Summary is blocked while the office write is in flight
    expect(screen.queryByRole('button', { name: 'View summary' })).toBeNull()
    fireEvent.click(screen.getByTestId('probe-summary'))
    expect(screen.getByTestId('location').textContent).toBe(
      '/configuration-wizard'
    )

    // When the background write fails after leaving the form, overview retains the error
    await act(async () => {
      rejectOffice(new Error('500-office-bg'))
    })
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not create the office'
    )
    // Summary also flags the unconfirmed latest attempt instead of implying completion
    fireEvent.click(screen.getByRole('button', { name: 'View summary' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Latest attempt could not be confirmed'
    )
    // Reopening the step surfaces the stored failure directly on the form
    fireEvent.click(screen.getByRole('button', { name: 'Back to overview' }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Reopen' })[0])
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not create the office'
    )
  })

  it('surfaces a prior-visit failure on an already reopened form, clears Saving, and clears on edit', async () => {
    renderWizard(['/configuration-wizard'])
    // Resolve Offices so the button reads Reopen, matching the scenario after leaving a resolved step
    fireEvent.click(screen.getByRole('button', { name: 'Keep existing setup' }))

    let rejectOffice!: (err: Error) => void
    createOfficeMock.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        rejectOffice = reject
      })
    )

    fireEvent.click(screen.getAllByRole('button', { name: 'Reopen' })[0])
    await screen.findByText('Head Office')
    fireEvent.change(screen.getByLabelText('Office Name*'), {
      target: { value: 'Slow Office' },
    })
    fireEvent.change(screen.getByLabelText('Parent Office*'), {
      target: { value: '1' },
    })
    fireEvent.change(screen.getByLabelText('Opened On*'), {
      target: { value: '2026-01-15' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    // Leave to overview, then reopen the step while the write is still in flight
    fireEvent.click(screen.getByRole('button', { name: 'Back to overview' }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Reopen' })[0])
    await screen.findByText('Head Office')
    expect(screen.getAllByText('Saving…').length).toBeGreaterThan(0)
    expect(
      (screen.getByRole('button', { name: 'Saving…' }) as HTMLButtonElement)
        .disabled
    ).toBe(true)

    // Fail the prior visit's request while the reopened form is already mounted
    await act(async () => {
      rejectOffice(new Error('500-office-reopened'))
    })

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not create the office'
    )
    expect(screen.queryByText(/Saving/)).toBeNull()
    expect(
      (screen.getByRole('button', { name: 'Submit' }) as HTMLButtonElement)
        .disabled
    ).toBe(false)

    // Next edit clears the stored step error
    fireEvent.change(screen.getByLabelText('Office Name*'), {
      target: { value: 'Retry Office' },
    })
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })

  it('keeps keyboard focus inside the office step when Retry is activated', async () => {
    let rejectFirst!: (err: Error) => void
    let resolveRetry!: (v: unknown) => void
    retrieveOfficesMock
      .mockReturnValueOnce(
        new Promise((_resolve, reject) => {
          rejectFirst = reject
        })
      )
      .mockReturnValueOnce(
        new Promise(resolve => {
          resolveRetry = resolve
        })
      )
    renderWizard(['/configuration-wizard'])
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await act(async () => {
      rejectFirst(new Error('offices-down'))
    })
    const retryBtn = await screen.findByRole('button', { name: 'Retry' })
    retryBtn.focus()
    fireEvent.click(retryBtn)

    const heading = screen.getByRole('heading', {
      level: 1,
      name: 'Create Office',
    })
    expect(document.activeElement).toBe(heading)

    await act(async () => {
      resolveRetry({ data: [{ id: 1, name: 'Head Office' }] })
    })
  })

  it('enforces CONFIG_WIZARD_PERMISSION on encoded wizard routes via RequirePermission', () => {
    mockState.permissions = ['READ_OFFICE']
    render(
      <MemoryRouter initialEntries={['/%63onfiguration-wizard']}>
        <Routes>
          <Route
            path="/configuration-wizard"
            element={
              <RequirePermission permission={CONFIG_WIZARD_PERMISSION}>
                <ConfigurationWizard />
              </RequirePermission>
            }
          />
        </Routes>
      </MemoryRouter>
    )
    expect(screen.getByRole('alert').textContent).toContain(
      'READ_CONFIG_WIZARD'
    )
    expect(
      screen.queryByRole('heading', { level: 1, name: 'Organization Setup' })
    ).toBeNull()
  })

  it('translates WorkingDays repayment policy labels by code in embedded mode with value fallback', async () => {
    await i18next.changeLanguage('es-ES')
    templateWorkingDaysMock.mockResolvedValueOnce({
      data: {
        repaymentRescheduleOptions: [
          {
            id: 1,
            code: 'RepaymentRescheduleType.same.day',
            value: 'same day',
          },
          {
            id: 2,
            code: 'RepaymentRescheduleType.move.to.next.working.day',
            value: 'move to next working day',
          },
          {
            id: 9,
            code: 'RepaymentRescheduleType.custom.unknown',
            value: 'custom policy fallback',
          },
        ],
      },
    })
    render(
      <MemoryRouter>
        <WorkingDays wizard={{ embedded: true }} />
      </MemoryRouter>
    )
    const optionLabels = await waitFor(() => {
      const options = Array.from(document.querySelectorAll('option')).map(el =>
        el.textContent?.trim()
      )
      expect(options.length).toBeGreaterThan(0)
      return options
    })
    expect(optionLabels).toEqual([
      'Mismo día',
      'Mover al siguiente día laborable',
      'custom policy fallback',
    ])
  })

  it('validates holiday dates against supported calendar dates before ordering', async () => {
    render(
      <MemoryRouter>
        <ManageHolidays wizard={{ embedded: true }} />
      </MemoryRouter>
    )
    await screen.findByText('Head Office')
    fireEvent.change(screen.getByLabelText('Name*'), {
      target: { value: 'Far Future Holiday' },
    })
    fireEvent.change(screen.getByLabelText('From Date*'), {
      target: { value: '9999-12-31' },
    })
    fireEvent.change(screen.getByLabelText('To Date*'), {
      target: { value: '10000-01-01' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(screen.queryByText('To Date cannot be before From Date.')).toBeNull()
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Enter a valid date with a year from 0001 to 9999.'
    )
    expect(document.activeElement).toBe(screen.getByLabelText('To Date*'))

    // Invalid calendar day like Feb 30 is rejected cleanly (missing/sanitized or unsupported)
    fireEvent.change(screen.getByLabelText('From Date*'), {
      target: { value: '2026-02-30' },
    })
    fireEvent.change(screen.getByLabelText('To Date*'), {
      target: { value: '2026-03-01' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    const feb30Alert = (await screen.findByRole('alert')).textContent
    expect(
      feb30Alert === 'Enter both From Date and To Date.' ||
        feb30Alert === 'Enter a valid date with a year from 0001 to 9999.'
    ).toBe(true)
    expect(document.activeElement).toBe(screen.getByLabelText('From Date*'))
  })

  it('creates a wizard holiday for an office and the offices below it', async () => {
    retrieveOfficesMock.mockResolvedValue({
      data: [
        { id: 1, name: 'Head Office' },
        { id: 2, name: 'North Branch', parentId: 1 },
        { id: 3, name: 'North Village', parentId: 2 },
      ],
    })
    const onSuccess = vi.fn()
    render(
      <MemoryRouter>
        <ManageHolidays wizard={{ embedded: true, onSuccess }} />
      </MemoryRouter>
    )
    await screen.findByText('North Branch')
    fireEvent.change(screen.getByLabelText('Name*'), {
      target: { value: 'Founders Day' },
    })
    fireEvent.change(screen.getByLabelText('From Date*'), {
      target: { value: '2026-05-10' },
    })
    fireEvent.change(screen.getByLabelText('To Date*'), {
      target: { value: '2026-05-10' },
    })
    fireEvent.change(screen.getByLabelText('Repayment Scheduling Type*'), {
      target: { value: 'RESCHEDULE_TO_NEXT_REPAYMENT' },
    })
    fireEvent.click(screen.getByRole('checkbox', { name: /^North Branch/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1))
    expect(createNewHolidayMock.mock.lastCall?.[0].offices).toEqual([
      { officeId: 2 },
      { officeId: 3 },
    ])
  })

  it('loads the offices again on the Create Holiday page after a failure', async () => {
    retrieveOfficesMock.mockRejectedValueOnce(new Error('offices down'))
    render(
      <MemoryRouter>
        <ManageHolidays />
      </MemoryRouter>
    )
    expect(screen.getByText('Loading offices…')).toBeTruthy()
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not load the offices.'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(
      await screen.findByRole('checkbox', { name: /^Head Office/ })
    ).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('coordinates standalone ManageCurrencies with an in-flight wizard currency PUT', async () => {
    // A server picked at sign-in, different from the configured one. Both views
    // must key the pending write on it.
    localStorage.setItem('mifosServer', 'https://chosen.example')
    let resolveWizardPut!: (v: unknown) => void
    updateCurrenciesMock.mockReturnValueOnce(
      new Promise(resolve => {
        resolveWizardPut = resolve
      })
    )
    renderWizard(['/configuration-wizard'], { withRouteProbes: true })
    fireEvent.click(screen.getByRole('button', { name: 'Keep existing setup' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    await screen.findByText('USD')

    fireEvent.change(screen.getByLabelText('Currency*'), {
      target: { value: 'EUR' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add currency' }))
    cleanup()

    // Now open standalone ManageCurrencies while the wizard PUT is still pending
    let resolveStaleGet!: (v: unknown) => void
    let resolveFreshGet!: (v: unknown) => void
    retrieveCurrenciesMock
      .mockReturnValueOnce(
        new Promise(resolve => {
          resolveStaleGet = resolve
        })
      )
      .mockReturnValueOnce(
        new Promise(resolve => {
          resolveFreshGet = resolve
        })
      )
    render(
      <MemoryRouter>
        <ManageCurrencies />
      </MemoryRouter>
    )
    await act(async () => {
      resolveStaleGet({
        data: {
          selectedCurrencyOptions: [{ code: 'USD', name: 'US Dollar' }],
          currencyOptions: [
            { code: 'USD', name: 'US Dollar' },
            { code: 'EUR', name: 'Euro' },
          ],
        },
      })
    })
    expect(screen.queryByText('USD')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Saving…')

    await act(async () => {
      resolveWizardPut({ data: { resourceId: 1 } })
    })
    await act(async () => {
      resolveFreshGet({
        data: {
          selectedCurrencyOptions: [
            { code: 'USD', name: 'US Dollar' },
            { code: 'EUR', name: 'Euro' },
          ],
          currencyOptions: [
            { code: 'USD', name: 'US Dollar' },
            { code: 'EUR', name: 'Euro' },
          ],
        },
      })
    })
    expect(await screen.findByText('EUR')).toBeTruthy()
    expect(
      (
        screen.getAllByRole('button', {
          name: 'Delete',
        })[0] as HTMLButtonElement
      ).disabled
    ).toBe(false)
  })

  it('ignores stale WorkingDays load failures after a newer load succeeds', async () => {
    let rejectFirstLoad!: (err: Error) => void
    retrieveWorkingDaysMock
      .mockReturnValueOnce(
        new Promise((_resolve, reject) => {
          rejectFirstLoad = reject
        })
      )
      .mockResolvedValueOnce({
        data: {
          recurrence: 'FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,TU,WE,TH,FR',
          repaymentRescheduleType: {
            id: 2,
            value: 'move to next working day',
          },
          extendTermForDailyRepayments: false,
        },
      })

    render(
      <StrictMode>
        <MemoryRouter>
          <WorkingDays />
        </MemoryRouter>
      </StrictMode>
    )
    await waitFor(() =>
      expect(retrieveWorkingDaysMock).toHaveBeenCalledTimes(2)
    )
    expect(await screen.findByText('Working week')).toBeTruthy()
    await act(async () => {
      rejectFirstLoad(new Error('stale-load-fail'))
    })
    expect(screen.getByText('Working week')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('reconciles standalone ManageCurrencies cleanly after a failed Add PUT without getting stuck loading', async () => {
    render(
      <MemoryRouter>
        <ManageCurrencies />
      </MemoryRouter>
    )
    expect(await screen.findByText('USD')).toBeTruthy()

    updateCurrenciesMock.mockRejectedValueOnce(new Error('network lost'))
    retrieveCurrenciesMock.mockResolvedValueOnce({
      data: {
        selectedCurrencyOptions: [
          { code: 'USD', name: 'US Dollar' },
          { code: 'EUR', name: 'Euro' },
        ],
        currencyOptions: [
          { code: 'USD', name: 'US Dollar' },
          { code: 'EUR', name: 'Euro' },
        ],
      },
    })

    fireEvent.change(screen.getByLabelText('Currency*'), {
      target: { value: 'EUR' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add currency' }))

    expect(await screen.findByText('EUR')).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
    expect(
      (
        screen.getAllByRole('button', {
          name: 'Delete',
        })[0] as HTMLButtonElement
      ).disabled
    ).toBe(false)
  })

  it('rejects malformed GET /currencies payloads missing selectedCurrencyOptions instead of wiping state', async () => {
    retrieveCurrenciesMock.mockResolvedValueOnce({
      data: { currencyOptions: [{ code: 'USD', name: 'US Dollar' }] },
    })
    renderWizard(['/configuration-wizard'])
    fireEvent.click(screen.getByRole('button', { name: 'Keep existing setup' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not load currencies. Please try again.'
    )
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()
  })
})
