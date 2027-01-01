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
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import commonLocale from '@/locales/en-US/common.json'
import productsLocale from '@/locales/en-US/products.json'

const permissions = vi.hoisted(() => ({ granted: ['ALL_FUNCTIONS'] }))
const api = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  template: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}))

vi.mock('../breachesApi', async importOriginal => ({
  ...(await importOriginal<typeof import('../breachesApi')>()),
  listBreaches: api.list,
  getBreach: api.get,
  getBreachTemplate: api.template,
  createBreach: api.create,
  updateBreach: api.update,
  deleteBreach: api.remove,
}))
vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => ({
    can: (permission: string) =>
      permissions.granted.includes('ALL_FUNCTIONS') ||
      permissions.granted.includes(permission),
  }),
}))

import Products from '../../Products'
import BreachConfigurations from '../BreachConfigurations'
import BreachFormPage from '../BreachFormPage'
import ViewBreach from '../ViewBreach'

// The first render and the selects are slow on a busy machine
vi.setConfig({ testTimeout: 30000 })

const option = (code: string, value: string) => ({ id: code, code, value })
const DAYS = option('DAYS', 'Days')
const WEEKS = option('WEEKS', 'Weeks')
const PERCENTAGE = option('PERCENTAGE', 'Percentage')
const FLAT = option('FLAT', 'Flat')

const breach = (
  id: number,
  name: string,
  breachFrequency: number,
  breachFrequencyType: typeof DAYS,
  breachAmountCalculationType: typeof DAYS,
  breachAmount: string
) => ({
  id,
  name,
  breachFrequency,
  breachFrequencyType,
  breachAmountCalculationType,
  breachAmount,
})

const rows = [
  breach(1, 'Monthly', 30, DAYS, PERCENTAGE, '9'),
  breach(2, 'Weekly', 1, WEEKS, FLAT, '1500.123456'),
  breach(3, 'Quarterly', 90, DAYS, PERCENTAGE, '20'),
]

const refusal = (kind: string) => ({
  response: {
    data: {
      errors: [
        {
          userMessageGlobalisationCode: `error.msg.data.integrity.issue.entity.${kind}`,
          defaultUserMessage: 'Data integrity issue with resource: 1',
        },
      ],
    },
  },
})

const Location = () => (
  <output data-testid="location">{useLocation().pathname}</output>
)
const location = () => screen.getByTestId('location').textContent

const BASE = '/products/breach-configurations'
const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Location />
      <Routes>
        <Route path="/products" element={<Products />} />
        <Route path={BASE} element={<BreachConfigurations />} />
        <Route path={`${BASE}/create`} element={<BreachFormPage />} />
        <Route path={`${BASE}/:id`} element={<ViewBreach />} />
        <Route path={`${BASE}/:id/edit`} element={<BreachFormPage />} />
      </Routes>
    </MemoryRouter>
  )

const names = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map(row => within(row).getAllByRole('cell')[1].textContent)

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

beforeAll(async () => {
  if (!i18next.isInitialized) await i18next.init({ lng: 'en-US' })
  i18next.addResourceBundle('en-US', 'products', productsLocale, true, true)
  i18next.addResourceBundle('en-US', 'common', commonLocale, true, true)
  await i18next.changeLanguage('en-US')
})

beforeEach(() => {
  permissions.granted = ['ALL_FUNCTIONS']
  api.list.mockResolvedValue(rows)
  api.get.mockResolvedValue(rows[0])
  api.template.mockResolvedValue({
    breachFrequencyTypeOptions: [DAYS, WEEKS],
    breachAmountCalculationTypeOptions: [PERCENTAGE, FLAT],
  })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.resetAllMocks()
})

describe('breach list', () => {
  it('shows each breach with its type names and full amount', async () => {
    renderAt(BASE)
    const row = (await screen.findByText('Weekly')).closest('tr')!
    expect(
      within(row)
        .getAllByRole('cell')
        .slice(0, 5)
        .map(cell => cell.textContent)
    ).toEqual(['2', 'Weekly', '1 Weeks', 'Flat', '1,500.123456'])
  })

  it('filters by any column', async () => {
    renderAt(BASE)
    await screen.findByText('Weekly')
    type('Filter', '90 days')
    expect(names()).toEqual(['Quarterly'])
    type('Filter', 'FLAT')
    expect(names()).toEqual(['Weekly'])
    // as shown, and as Fineract sends it
    type('Filter', '1,500.12')
    expect(names()).toEqual(['Weekly'])
    type('Filter', '1500.12')
    expect(names()).toEqual(['Weekly'])
    type('Filter', '20.00')
    expect(names()).toEqual(['Quarterly'])
    type('Filter', 'nothing like this')
    expect(screen.getByText('No results found.')).toBeTruthy()
  })

  it('sorts numbers as numbers, and by calculation type', async () => {
    renderAt(BASE)
    await screen.findByText('Weekly')
    const amount = screen.getByRole('button', { name: 'Amount' })
    fireEvent.click(amount)
    expect(names()).toEqual(['Monthly', 'Quarterly', 'Weekly'])
    fireEvent.click(amount)
    expect(names()).toEqual(['Weekly', 'Quarterly', 'Monthly'])
    fireEvent.click(screen.getByRole('button', { name: 'Calculation type' }))
    expect(names()).toEqual(['Weekly', 'Monthly', 'Quarterly'])
  })

  it('pages through the breaches', async () => {
    api.list.mockResolvedValue(
      Array.from({ length: 11 }, (_, i) =>
        breach(i + 1, `B${i + 1}`, 1, DAYS, FLAT, '1')
      )
    )
    renderAt(BASE)
    await screen.findByText('B1')
    expect(names()).toHaveLength(10)
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(names()).toEqual(['B11'])
  })

  it('opens a breach from its row', async () => {
    renderAt(BASE)
    fireEvent.click(await screen.findByText('1 Weeks'))
    expect(location()).toBe(`${BASE}/2`)
  })

  it('keeps the filter and the order after a delete', async () => {
    renderAt(BASE)
    await screen.findByText('Weekly')
    type('Filter', 'percentage')
    const amount = screen.getByRole('button', { name: 'Amount' })
    fireEvent.click(amount)
    fireEvent.click(amount)
    expect(names()).toEqual(['Quarterly', 'Monthly'])

    api.list.mockResolvedValue([
      ...rows.slice(0, 2),
      breach(4, 'Yearly', 1, DAYS, PERCENTAGE, '50'),
    ])
    fireEvent.click(screen.getByRole('button', { name: 'Delete Quarterly' }))
    expect(api.remove).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(names()).toEqual(['Yearly', 'Monthly']))
    expect(api.remove).toHaveBeenCalledWith(3)
    expect(location()).toBe(BASE)
  })

  it('says a breach is in use when Fineract refuses the delete', async () => {
    api.remove.mockRejectedValue(refusal('linked'))
    renderAt(BASE)
    await screen.findByText('Monthly')
    fireEvent.click(screen.getByRole('button', { name: 'Delete Monthly' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      '"Monthly" can\'t be deleted because it is in use'
    )
    expect(names()).toContain('Monthly')
  })

  it('deletes nothing once another tab has moved to another tenant', async () => {
    renderAt(BASE)
    await screen.findByText('Monthly')
    fireEvent.click(screen.getByRole('button', { name: 'Delete Monthly' }))
    localStorage.setItem('mifosTenant', 'other-tenant')
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      'another tenant'
    )
    expect(api.remove).not.toHaveBeenCalled()
  })

  it('says when the breaches could not be loaded', async () => {
    api.list.mockRejectedValue(new Error('down'))
    renderAt(BASE)
    expect((await screen.findByRole('alert')).textContent).toBe(
      'The breaches could not be loaded.'
    )
  })
})

describe('breach permissions', () => {
  it('offers only what the role allows', async () => {
    permissions.granted = ['READ_WORKINGCAPITALBREACH']
    renderAt(BASE)
    await screen.findByText('Monthly')
    expect(screen.queryByText('Create Breach')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Delete/ })).toBeNull()
    cleanup()

    renderAt(`${BASE}/1`)
    await screen.findByText('Percentage')
    expect(screen.queryByText('Edit')).toBeNull()
  })

  it('lists the page under Products only for a role that can read breaches', () => {
    renderAt('/products')
    // Links, so the menu works from the keyboard
    fireEvent.click(screen.getByRole('link', { name: 'Breach Configuration' }))
    expect(location()).toBe(BASE)
    cleanup()

    permissions.granted = []
    renderAt('/products')
    expect(screen.queryByText('Breach Configuration')).toBeNull()
  })
})

describe('breach form', () => {
  it('asks for every field before it saves', async () => {
    renderAt(`${BASE}/create`)
    fireEvent.click(await screen.findByRole('button', { name: 'Submit' }))
    expect(screen.getAllByText('This field is required.')).toHaveLength(5)
    expect(api.create).not.toHaveBeenCalled()
  })

  it('creates a breach and returns to the list', async () => {
    api.create.mockResolvedValue({ resourceId: 4 })
    renderAt(`${BASE}/create`)
    await screen.findByLabelText('Name*')
    type('Name*', 'New breach')
    type('Frequency*', '2')
    type('Amount*', '7.5')
    for (const [label, name] of [
      ['Frequency type*', 'Weeks'],
      ['Calculation type*', 'Flat'],
    ]) {
      fireEvent.keyDown(screen.getByLabelText(label), { key: 'ArrowDown' })
      fireEvent.click(await screen.findByRole('option', { name }))
    }
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await waitFor(() => expect(location()).toBe(BASE))
    expect(api.create).toHaveBeenCalledWith({
      name: 'New breach',
      breachFrequency: 2,
      breachFrequencyType: 'WEEKS',
      breachAmountCalculationType: 'FLAT',
      breachAmount: '7.5',
    })
  })

  it('edits a breach, sending every field, and returns to it', async () => {
    api.update.mockResolvedValue({ resourceId: 1 })
    renderAt(`${BASE}/1/edit`)
    await screen.findByLabelText('Name*')
    type('Amount*', '10')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await waitFor(() => expect(location()).toBe(`${BASE}/1`))
    expect(api.update).toHaveBeenCalledWith(1, {
      name: 'Monthly',
      breachFrequency: 30,
      breachFrequencyType: 'DAYS',
      breachAmountCalculationType: 'PERCENTAGE',
      breachAmount: '10',
    })
  })

  it('stays where the user went when a save finishes after Cancel', async () => {
    let finish = (_: unknown) => {}
    api.update.mockReturnValue(new Promise(resolve => (finish = resolve)))
    renderAt(`${BASE}/1/edit`)
    await screen.findByLabelText('Name*')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    fireEvent.click(screen.getByRole('link', { name: 'Cancel' }))
    fireEvent.click(await screen.findByRole('link', { name: 'Back' }))
    expect(location()).toBe(BASE)
    await act(async () => finish({ resourceId: 1 }))
    expect(location()).toBe(BASE)
  })

  it('saves nothing once another tab has moved to another tenant', async () => {
    renderAt(`${BASE}/1/edit`)
    await screen.findByLabelText('Name*')
    localStorage.setItem('mifosTenant', 'other-tenant')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      'another tenant'
    )
    expect(api.update).not.toHaveBeenCalled()
  })

  it('keeps the form and says the name is taken', async () => {
    api.update.mockRejectedValue(refusal('duplicated'))
    renderAt(`${BASE}/1/edit`)
    await screen.findByLabelText('Name*')
    type('Name*', 'Weekly')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'A breach named "Weekly" already exists.'
    )
    expect(location()).toBe(`${BASE}/1/edit`)
  })
})
