/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { act, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import organization from '@/locales/en-US/organization.json'
import ManageSurveys from './ManageSurveys'
import type { Survey } from './types'

const { fetchAllSurveys, changeStatus } = vi.hoisted(() => ({
  fetchAllSurveys: vi.fn(),
  changeStatus: vi.fn(),
}))

vi.mock('@/fineract-api', () => ({
  SpmSurveysApi: class {
    fetchAllSurveys1 = fetchAllSurveys
    activateOrDeactivateSurvey = changeStatus
  },
}))

vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))

beforeAll(() => {
  i18next.addResourceBundle('en-US', 'organization', organization)
})

afterEach(async () => {
  vi.resetAllMocks()
  vi.useRealTimers()
  await i18next.changeLanguage('en-US')
})

const renderList = () =>
  render(
    <MemoryRouter initialEntries={['/system/surveys']}>
      <ManageSurveys />
    </MemoryRouter>
  )

it('only shows surveys with IDs and sends the status action shown on the button', async () => {
  vi.setSystemTime(new Date('2026-06-12T23:59:00Z'))
  fetchAllSurveys.mockResolvedValue({
    data: [
      { key: 'missing-id', name: 'Missing ID' },
      {
        id: 7,
        key: 'survey-7',
        validFrom: '2026-06-01',
        validTo: '2026-06-12',
      },
    ],
  })
  changeStatus.mockResolvedValue({})
  renderList()

  expect(screen.getByText('Loading...')).toBeTruthy()
  const deactivate = await screen.findByRole('button', { name: 'Deactivate' })
  expect(screen.queryByText('Missing ID')).toBeNull()
  expect(
    screen.getByRole('link', { name: 'survey-7' }).getAttribute('href')
  ).toBe('/system/surveys/7')

  vi.setSystemTime(new Date('2026-06-13T00:00:00Z'))
  await act(async () => fireEvent.click(deactivate))

  expect(changeStatus).toHaveBeenCalledWith(7, 'deactivate')
})

it.each(['success', 'failure'])(
  'ignores a stale list %s after a status refresh',
  async outcome => {
    const survey: Survey = {
      id: 7,
      key: 'survey-7',
      name: 'Survey before refresh',
    }
    let settleOldRequest!: () => void
    const oldRequest = new Promise<{ data: Survey[] }>((resolve, reject) => {
      settleOldRequest = () => {
        if (outcome === 'success') resolve({ data: [survey] })
        else reject(new Error('Old list request failed'))
      }
    })
    fetchAllSurveys
      .mockResolvedValueOnce({ data: [survey] })
      .mockReturnValueOnce(oldRequest)
      .mockResolvedValueOnce({
        data: [{ ...survey, name: 'Refreshed survey' }],
      })
    changeStatus.mockResolvedValue({})
    renderList()
    await screen.findByText('Survey before refresh')

    await act(async () => {
      await i18next.changeLanguage('es-ES')
    })
    expect(fetchAllSurveys).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getByRole('button', { name: 'Activate' }))
    expect(await screen.findByText('Refreshed survey')).toBeTruthy()

    await act(async () => settleOldRequest())

    expect(screen.getByText('Refreshed survey')).toBeTruthy()
    expect(screen.queryByText('Survey before refresh')).toBeNull()
    expect(
      screen.queryByText(organization.surveys.messages.loadListError)
    ).toBeNull()
  }
)

it('clears a load failure when the list reloads successfully', async () => {
  fetchAllSurveys
    .mockRejectedValueOnce(new Error('List unavailable'))
    .mockResolvedValueOnce({ data: [{ id: 1, key: 'survey-1' }] })
  renderList()
  const error = organization.surveys.messages.loadListError
  await screen.findByText(error)

  await act(async () => i18next.changeLanguage('es-ES'))

  expect(await screen.findByRole('link', { name: 'survey-1' })).toBeTruthy()
  expect(screen.queryByText(error)).toBeNull()
})

it('keeps a failed status command visible after a successful list reload', async () => {
  fetchAllSurveys.mockResolvedValue({ data: [{ id: 1, key: 'survey-1' }] })
  changeStatus.mockRejectedValueOnce(new Error('Status unavailable'))
  renderList()
  fireEvent.click(await screen.findByRole('button', { name: 'Activate' }))
  const error = organization.surveys.messages.statusError
  await screen.findByText(error)

  await act(async () => i18next.changeLanguage('es-ES'))

  expect(fetchAllSurveys).toHaveBeenCalledTimes(2)
  expect(screen.getByText(error)).toBeTruthy()
})

it('moves to the last available page when the survey list shrinks', async () => {
  const surveys = Array.from({ length: 11 }, (_, i) => ({
    id: i + 1,
    key: `survey-${i + 1}`,
  }))
  fetchAllSurveys
    .mockResolvedValueOnce({ data: surveys })
    .mockResolvedValueOnce({ data: surveys.slice(0, 10) })
    .mockResolvedValueOnce({ data: surveys })
  changeStatus.mockResolvedValue({})
  renderList()
  await screen.findByRole('link', { name: 'survey-1' })
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(screen.getByRole('link', { name: 'survey-11' })).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Activate' }))

  expect(await screen.findByText(/Page 1 of 1/)).toBeTruthy()
  expect(screen.getByRole('link', { name: 'survey-1' })).toBeTruthy()
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: 'Next' }).disabled
  ).toBe(true)

  await act(async () => i18next.changeLanguage('es-ES'))
  expect(screen.getByRole('link', { name: 'survey-1' })).toBeTruthy()
  expect(screen.queryByRole('link', { name: 'survey-11' })).toBeNull()
})
