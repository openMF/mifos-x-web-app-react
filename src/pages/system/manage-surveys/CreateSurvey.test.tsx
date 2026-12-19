/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { act, fireEvent, render, screen, within } from '@testing-library/react'
import i18next from 'i18next'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeAll, expect, it, vi } from 'vitest'

import organization from '@/locales/en-US/organization.json'
import CreateSurvey from './CreateSurvey'

const createSurvey = vi.hoisted(() => vi.fn())

vi.mock('@/fineract-api', () => ({
  SpmSurveysApi: class {
    createSurvey = createSurvey
  },
}))

vi.mock('@/lib/fineract-openapi', () => ({ getConfiguration: () => ({}) }))

beforeAll(() => {
  i18next.addResourceBundle('en-US', 'organization', organization)
})

it('keeps a new draft when a previous creation finishes after cancellation', async () => {
  let finishCreate!: (response: { data: { resourceId: number } }) => void
  createSurvey.mockReturnValueOnce(
    new Promise<{ data: { resourceId: number } }>(resolve => {
      finishCreate = resolve
    })
  )

  render(
    <MemoryRouter initialEntries={['/system/surveys/create']}>
      <Routes>
        <Route path="/system/surveys/create" element={<CreateSurvey />} />
        <Route
          path="/system/surveys"
          element={<Link to="/system/surveys/create">New survey</Link>}
        />
        <Route path="/system/surveys/1" element={<h1>Survey created</h1>} />
      </Routes>
    </MemoryRouter>
  )

  fireEvent.change(screen.getByLabelText('Key *'), {
    target: { value: 'first' },
  })
  fireEvent.change(screen.getByLabelText('Name *'), {
    target: { value: 'First survey' },
  })
  fireEvent.change(screen.getByLabelText('Country Code *'), {
    target: { value: 'IN' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Add Question' }))
  const question = within(screen.getByRole('group', { name: 'Question 1' }))
  fireEvent.change(question.getByLabelText('Key *'), {
    target: { value: 'q1' },
  })
  fireEvent.change(question.getByLabelText('Question *'), {
    target: { value: 'How was your visit?' },
  })
  fireEvent.change(question.getByLabelText('Question 1, option 1 text'), {
    target: { value: 'Good' },
  })
  fireEvent.change(question.getByLabelText('Question 1, option 1 value'), {
    target: { value: '1' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
  expect(createSurvey).toHaveBeenCalledWith(
    expect.objectContaining({ key: 'first' })
  )

  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  fireEvent.click(screen.getByRole('link', { name: 'New survey' }))
  fireEvent.change(screen.getByLabelText('Name *'), {
    target: { value: 'New draft' },
  })

  await act(async () => finishCreate({ data: { resourceId: 1 } }))

  expect(screen.getByDisplayValue('New draft')).toBeTruthy()
})
