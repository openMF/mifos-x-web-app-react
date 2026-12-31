/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { useState } from 'react'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import organization from '@/locales/en-US/organization.json'
import type { OfficeWithParent } from '@/lib/office-tree'

import OfficeTreePicker from '../OfficeTreePicker'

const OFFICES: OfficeWithParent[] = [
  { id: 1, name: 'Head Office' },
  { id: 2, name: 'Branch A', parentId: 1, externalId: 'EXT-A' },
  { id: 3, name: 'Branch B', parentId: 1 },
  { id: 4, name: 'Sub A1', parentId: 2 },
]

const Picker = ({ error }: { error?: string }) => {
  const [selected, setSelected] = useState<number[]>([])
  return (
    <OfficeTreePicker
      offices={OFFICES}
      selected={selected}
      onChange={setSelected}
      error={error}
    />
  )
}

const office = (name: string) =>
  screen.getByRole('checkbox', { name: new RegExp(`^${name}`) })

const search = (value: string) =>
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search offices' }), {
    target: { value },
  })

const selectedNames = () =>
  within(screen.getByRole('list', { name: 'Selected offices' }))
    .getAllByRole('listitem')
    .map(item => item.textContent)

describe('OfficeTreePicker', () => {
  beforeAll(() => {
    i18next.addResourceBundle('en-US', 'organization', organization)
  })
  afterEach(() => cleanup())

  it('shows the office hierarchy with its labels and the selected count', () => {
    render(<Picker />)

    expect(office('Head Office').closest('div')?.textContent).toContain(
      'Head office'
    )
    expect(screen.getByText('2 sub-offices')).toBeTruthy()
    expect(screen.getByText('1 sub-office')).toBeTruthy()
    expect(screen.getByText('0 of 4 offices selected')).toBeTruthy()
    expect(
      screen.getByText('Selecting an office also selects its sub-offices.')
    ).toBeTruthy()
  })

  it('selects the offices below an office and marks its parent as partly selected', () => {
    render(<Picker />)

    fireEvent.click(office('Branch A'))

    expect(office('Branch A').getAttribute('aria-checked')).toBe('true')
    expect(office('Sub A1').getAttribute('aria-checked')).toBe('true')
    expect(office('Head Office').getAttribute('aria-checked')).toBe('mixed')
    expect(office('Branch B').getAttribute('aria-checked')).toBe('false')
    expect(screen.getByText('2 of 4 offices selected')).toBeTruthy()

    fireEvent.click(office('Branch A'))

    expect(office('Sub A1').getAttribute('aria-checked')).toBe('false')
    expect(office('Head Office').getAttribute('aria-checked')).toBe('false')
  })

  it('selects every office below the head office in one click', () => {
    render(<Picker />)

    fireEvent.click(office('Head Office'))

    expect(screen.getByText('4 of 4 offices selected')).toBeTruthy()
  })

  it('searches by name and selects or clears only the matching offices', () => {
    render(<Picker />)

    search('a1')

    expect(office('Sub A1')).toBeTruthy()
    expect(office('Branch A')).toBeTruthy()
    expect(screen.queryByRole('checkbox', { name: /^Branch B/ })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Select All' }))
    expect(screen.getByText('1 of 4 offices selected')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(screen.getByText('0 of 4 offices selected')).toBeTruthy()
  })

  it('finds an office by its external ID and opens the branches above it', () => {
    render(<Picker />)

    fireEvent.click(screen.getByRole('button', { name: 'Collapse All' }))
    expect(screen.queryByRole('checkbox', { name: /^Branch A/ })).toBeNull()

    search('ext-a')

    expect(office('Branch A')).toBeTruthy()
    expect(screen.queryByRole('checkbox', { name: /^Branch B/ })).toBeNull()
  })

  it('says when no office matches the search', () => {
    render(<Picker />)

    search('nowhere')

    expect(screen.getByText('No offices match "nowhere".')).toBeTruthy()
  })

  it('opens and closes one office', () => {
    render(<Picker />)

    fireEvent.click(screen.getByRole('button', { name: 'Collapse Branch A' }))
    expect(screen.queryByRole('checkbox', { name: /^Sub A1/ })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Expand Branch A' }))
    expect(office('Sub A1')).toBeTruthy()
  })

  it('names the selected offices, so a parent and its sub-office can be told apart', () => {
    render(<Picker />)
    expect(screen.queryByText('Selected offices')).toBeNull()

    // only the parent
    search('ext-a')
    fireEvent.click(screen.getByRole('button', { name: 'Select All' }))
    search('')
    expect(office('Branch A').getAttribute('aria-checked')).toBe('mixed')
    expect(selectedNames()).toEqual(['Branch A'])

    // only the sub-office
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    fireEvent.click(office('Sub A1'))
    expect(office('Branch A').getAttribute('aria-checked')).toBe('mixed')
    expect(selectedNames()).toEqual(['Sub A1'])
  })

  it('offers a retry when the offices could not be loaded', () => {
    const onRetry = vi.fn()
    render(
      <OfficeTreePicker
        offices={[]}
        selected={[]}
        onChange={() => {}}
        loadFailed
        onRetry={onRetry}
      />
    )

    expect(screen.getByText('Could not load the offices.')).toBeTruthy()
    expect(screen.queryByText('No offices found.')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it('shows the error it is given', () => {
    render(<Picker error="Select at least one office." />)

    expect(screen.getByRole('alert').textContent).toBe(
      'Select at least one office.'
    )
  })
})
