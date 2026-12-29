/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import ActivitySearch from '../ActivitySearch'

const renderSearch = () =>
  render(
    <MemoryRouter initialEntries={['/home']}>
      <Routes>
        <Route path="/home" element={<ActivitySearch />} />
        <Route path="/loans" element={<div>Loans page</div>} />
      </Routes>
    </MemoryRouter>
  )

const search = (term: string) => {
  const input = screen.getByRole('combobox')
  fireEvent.change(input, { target: { value: term } })
  return input
}

describe('ActivitySearch', () => {
  it('lists every match, not just the first eight', () => {
    renderSearch()
    search('manage')

    const options = screen.getAllByRole('option')
    expect(options.length).toBeGreaterThan(8)
    expect(options.map(option => option.textContent)).toContain('Manage Hooks')
  })

  it('finds and opens Loans', () => {
    renderSearch()
    search('loans')

    fireEvent.click(screen.getByRole('option', { name: 'Loans' }))
    expect(screen.queryByText('Loans page')).not.toBe(null)
  })

  it('scrolls the option picked with the arrow keys into view', () => {
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    renderSearch()
    const input = search('manage')

    for (let i = 0; i < 9; i++) fireEvent.keyDown(input, { key: 'ArrowDown' })

    const tenth = screen.getAllByRole('option')[9]
    expect(tenth.getAttribute('aria-selected')).toBe('true')
    expect(scrollIntoView.mock.contexts).toContain(tenth)
  })

  it('scrolls the first option into view when the results change', () => {
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    renderSearch()
    search('man')
    scrollIntoView.mockClear()

    search('manage')

    const first = screen.getAllByRole('option')[0]
    expect(first.getAttribute('aria-selected')).toBe('true')
    expect(scrollIntoView.mock.contexts).toContain(first)
  })
})
