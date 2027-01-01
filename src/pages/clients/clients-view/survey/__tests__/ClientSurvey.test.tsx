/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import type { ReactNode } from 'react'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import clients from '@/locales/en-US/clients.json'
import ClientSurveys from '../ClientSurveys'
import TakeClientSurvey from '../TakeClientSurvey'

const { retrieveClient, findByClient, fetchAllSurveys, createScorecard } =
  vi.hoisted(() => ({
    retrieveClient: vi.fn(),
    findByClient: vi.fn(),
    fetchAllSurveys: vi.fn(),
    createScorecard: vi.fn(),
  }))

vi.mock('@/fineract-api', () => ({
  ClientApi: class {
    retrieveOne11 = retrieveClient
  },
  ScoreCardApi: class {
    findByClient1 = findByClient
    createScorecard1 = createScorecard
  },
  SpmSurveysApi: class {
    fetchAllSurveys1 = fetchAllSurveys
  },
}))

vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))

// The Radix select does not open in jsdom, so a native select stands in for it.
vi.mock('@/components/ui/select', () => ({
  Select: ({
    value,
    onValueChange,
    disabled,
    children,
  }: {
    value: string
    onValueChange: (value: string) => void
    disabled?: boolean
    children: ReactNode
  }) => (
    <select
      aria-label="Survey Name"
      value={value}
      disabled={disabled}
      onChange={e => onValueChange(e.target.value)}
    >
      <option value="">Select a survey</option>
      {children}
    </select>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: ReactNode }) => (
    <option value={value}>{children}</option>
  ),
}))

beforeAll(() => {
  i18next.addResourceBundle('en-US', 'clients', clients)
})

beforeEach(() => {
  vi.clearAllMocks()
  retrieveClient.mockResolvedValue({ data: { displayName: 'Ana Lima' } })
})

afterEach(() => {
  cleanup()
})

it('lists one row per answer of the surveys the client has taken', async () => {
  findByClient.mockResolvedValue({
    data: [
      {
        id: 1,
        surveyName: 'Poverty Score',
        username: 'mifos',
        scorecardValues: [
          { questionId: 10, responseId: 100, value: 4 },
          { questionId: 11, responseId: 110, value: 7 },
        ],
      },
    ],
  })

  render(
    <MemoryRouter initialEntries={['/clients/3/actions/survey']}>
      <Routes>
        <Route path="/clients/:id/actions/survey" element={<ClientSurveys />} />
      </Routes>
    </MemoryRouter>
  )

  expect(await screen.findByText('4')).toBeTruthy()
  expect(screen.getByText('7')).toBeTruthy()
  expect(screen.getAllByText('Poverty Score')).toHaveLength(2)
  expect(findByClient).toHaveBeenCalledWith(3)
  expect(
    screen.getByRole('link', { name: 'Take Survey' }).getAttribute('href')
  ).toBe('/clients/3/actions/take-survey')
})

it('shows each answer once when Fineract repeats the answers on every record', async () => {
  const scorecardValues = [
    { questionId: 10, responseId: 100, value: 4 },
    { questionId: 11, responseId: 110, value: 7 },
  ]
  // Fineract returns one record per answer, each with the full answer list.
  findByClient.mockResolvedValue({
    data: [
      { id: 1, surveyId: 2, surveyName: 'Poverty Score', scorecardValues },
      { id: 2, surveyId: 2, surveyName: 'Poverty Score', scorecardValues },
    ],
  })

  render(
    <MemoryRouter initialEntries={['/clients/3/actions/survey']}>
      <Routes>
        <Route path="/clients/:id/actions/survey" element={<ClientSurveys />} />
      </Routes>
    </MemoryRouter>
  )

  expect(await screen.findByText('4')).toBeTruthy()
  expect(screen.getAllByText('7')).toHaveLength(1)
  expect(screen.getAllByText('Poverty Score')).toHaveLength(2)
})

it('saves the chosen answers as a scorecard for the client', async () => {
  fetchAllSurveys.mockResolvedValue({
    data: [
      {
        id: 2,
        name: 'Poverty Score',
        questionDatas: [
          {
            id: 10,
            componentKey: 'income',
            text: 'Monthly income?',
            responseDatas: [
              { id: 100, text: 'Low', value: 4 },
              { id: 101, text: 'High', value: 1 },
            ],
          },
          {
            id: 11,
            componentKey: 'income',
            text: 'Own a house?',
            responseDatas: [{ id: 110, text: 'Yes', value: 2 }],
          },
        ],
      },
    ],
  })
  createScorecard.mockResolvedValue({ data: {} })

  render(
    <MemoryRouter initialEntries={['/clients/3/actions/take-survey']}>
      <Routes>
        <Route
          path="/clients/:id/actions/take-survey"
          element={<TakeClientSurvey />}
        />
        <Route path="/clients/:id/general" element={<div>Client page</div>} />
      </Routes>
    </MemoryRouter>
  )

  await screen.findByRole('option', { name: 'Poverty Score' })
  fireEvent.change(screen.getByLabelText('Survey Name'), {
    target: { value: '2' },
  })

  const submit = screen.getByRole('button', { name: 'Submit' })
  expect(submit.hasAttribute('disabled')).toBe(true)

  fireEvent.click(screen.getByRole('radio', { name: 'Low' }))
  expect(screen.getByText('Your answer is: Low')).toBeTruthy()
  fireEvent.click(submit)

  // Only the answered question is sent; Fineract fills in the user and date
  await waitFor(() =>
    expect(createScorecard).toHaveBeenCalledWith(2, {
      clientId: 3,
      surveyId: 2,
      scorecardValues: [{ questionId: 10, responseId: 100, value: 4 }],
    })
  )
  expect(await screen.findByText('Client page')).toBeTruthy()
})
