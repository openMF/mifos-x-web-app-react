/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { retrieveAll, retrieveTemplate, createGLAccount, can } = vi.hoisted(
  () => ({
    retrieveAll: vi.fn(),
    retrieveTemplate: vi.fn(),
    createGLAccount: vi.fn(),
    can: vi.fn(),
  })
)

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  MappingFinancialActivitiesToAccountsApi: class {
    retrieveAll = retrieveAll
    retrieveTemplate = retrieveTemplate
    createGLAccount = createGLAccount
  },
}))
vi.mock('@/hooks/use-permissions', () => ({ usePermissions: () => ({ can }) }))

import CreateFinancialActivityMappings from '../CreateFinancialActivityMappings'
import FinancialActivityMappings from '../FinancialActivityMappings'

const fundSource = { id: 103, name: 'fundSource', mappedGLAccountType: 'ASSET' }
const template = {
  financialActivityOptions: [
    fundSource,
    { id: 201, name: 'payableDividends', mappedGLAccountType: 'LIABILITY' },
    { id: 999, name: 'somethingNew', mappedGLAccountType: 'ASSET' },
  ],
  glAccountOptions: {
    assetAccountOptions: [
      { id: 1, name: 'Cash', glCode: '10', manualEntriesAllowed: false },
    ],
    liabilityAccountOptions: [{ id: 2, name: 'Deposits', glCode: '20' }],
  },
}
const mappings = [
  {
    id: 7,
    financialActivityData: fundSource,
    glAccountData: { id: 1, name: 'Cash', glCode: '10' },
  },
]

const show = (page: React.ReactNode, url = '/') =>
  render(<MemoryRouter initialEntries={[url]}>{page}</MemoryRouter>)

beforeEach(() => {
  can.mockReturnValue(true)
  retrieveAll.mockResolvedValue({ data: mappings })
  retrieveTemplate.mockResolvedValue({ data: template })
  createGLAccount.mockResolvedValue({ data: {} })
})
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

describe('FinancialActivityMappings', () => {
  it('lists the activities that are not configured, each with its own link', async () => {
    show(<FinancialActivityMappings />)
    expect(await screen.findByText('1 of 3 activities configured')).toBeTruthy()
    // No translation for this one, so its Fineract name is made readable
    expect(screen.getByText('Something New')).toBeTruthy()
    expect(
      screen
        .getByRole('link', { name: 'Define New Mapping: Payable Dividends' })
        .getAttribute('href')
    ).toBe(
      '/accounting/financial-activity-mappings/create?financialActivityId=201'
    )
  })

  it('shows the account of an activity, and returns the focus on close', async () => {
    show(<FinancialActivityMappings />)
    const activity = await screen.findByRole('button', {
      name: 'Fund Source: (10) Cash',
    })
    fireEvent.click(activity)

    const details = screen.getByRole('complementary', { name: 'Fund Source' })
    expect(within(details).getByText('Manual Entries Allowed')).toBeTruthy()
    expect(within(details).getByText('No')).toBeTruthy()
    expect(
      within(details).getByRole('link', { name: 'Edit' }).getAttribute('href')
    ).toBe('/accounting/financial-activity-mappings/7/edit')

    fireEvent.click(within(details).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('complementary')).toBeNull()
    expect(document.activeElement).toBe(activity)
  })

  it('offers to clear a filter and search that match nothing', async () => {
    show(<FinancialActivityMappings />)
    fireEvent.click(await screen.findByRole('radio', { name: /^Configured/ }))
    expect(screen.queryByText('Payable Dividends')).toBeNull()

    fireEvent.change(screen.getByRole('searchbox'), {
      target: { value: 'dividends' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getByText('Payable Dividends')).toBeTruthy()
    expect(screen.getByText('Fund Source')).toBeTruthy()
  })

  it('hides create and edit from users who cannot do them', async () => {
    can.mockReturnValue(false)
    show(<FinancialActivityMappings />)
    fireEvent.click(await screen.findByRole('button', { name: /Fund Source/ }))
    expect(screen.queryByRole('link', { name: /Define New/ })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull()
    expect(screen.getByRole('link', { name: 'View' })).toBeTruthy()
  })

  it('says when loading fails, and tries again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    retrieveAll.mockRejectedValueOnce(new Error('offline'))
    show(<FinancialActivityMappings />)
    expect((await screen.findByRole('alert')).textContent).toContain(
      "Couldn't load"
    )
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Fund Source')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('CreateFinancialActivityMappings', () => {
  it('starts with the activity of the link, and its type of account', async () => {
    show(<CreateFinancialActivityMappings />, '/?financialActivityId=201')
    const activity = screen.getByLabelText('Financial Activity*')
    await waitFor(() =>
      expect(activity.textContent).toBe('(201) Payable Dividends')
    )

    fireEvent.click(screen.getByLabelText('GL Account*'))
    fireEvent.click(screen.getByRole('option', { name: '(20) Deposits' }))
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await waitFor(() =>
      expect(createGLAccount).toHaveBeenCalledWith({
        financialActivityId: 201,
        glAccountId: 2,
      })
    )
  })

  it('ignores an activity that is not on offer', async () => {
    show(<CreateFinancialActivityMappings />, '/?financialActivityId=5')
    await waitFor(() => expect(retrieveTemplate).toHaveBeenCalled())
    expect(screen.getByLabelText('Financial Activity*').textContent).toBe(
      'Select Financial Activity'
    )
  })
})
