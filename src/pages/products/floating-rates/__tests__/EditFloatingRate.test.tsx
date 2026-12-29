/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import productsLocale from '@/locales/en-US/products.json'

const { retrieveOneMock, retrieveAllMock, updateMock, businessDateMock } =
  vi.hoisted(() => ({
    retrieveOneMock: vi.fn(),
    retrieveAllMock: vi.fn(),
    updateMock: vi.fn(),
    businessDateMock: vi.fn(),
  }))

vi.mock('@/fineract-api', () => ({
  Configuration: class {},
  FloatingRatesApi: class {
    retrieveOne13 = retrieveOneMock
    retrieveAll22 = retrieveAllMock
    updateFloatingRate = updateMock
  },
}))
vi.mock('@/lib/business-date', () => ({
  currentBusinessDate: businessDateMock,
  businessDateInputValue: vi.fn(),
}))

import EditFloatingRate from '../EditFloatingRate'

const rate = (isDifferential = false) => ({
  id: 1,
  name: 'Prime',
  isBaseLendingRate: false,
  isActive: true,
  ratePeriods: [
    {
      fromDate: [2030, 1, 1],
      interestRate: 5,
      isDifferentialToBaseLendingRate: isDifferential,
    },
  ],
})

const baseRate = (id: number, isActive = true) => ({
  id,
  isBaseLendingRate: true,
  isActive,
})

const renderEdit = () =>
  render(
    <MemoryRouter initialEntries={['/products/floating-rates/1/edit']}>
      <Link to="/products/floating-rates/2/edit">Edit second rate</Link>
      <Routes>
        <Route
          path="/products/floating-rates/:id/edit"
          element={<EditFloatingRate />}
        />
        <Route path="/products/floating-rates/:id" element={<p>view</p>} />
      </Routes>
    </MemoryRouter>
  )

const submitWhenReady = async () => {
  const button = screen.getByRole('button', {
    name: 'Submit',
  }) as HTMLButtonElement
  await vi.waitFor(() => expect(button.disabled).toBe(false))
  fireEvent.click(button)
}

const differentialBox = () =>
  screen.getByRole('checkbox', {
    name: 'Is Differential for period 1',
  }) as HTMLButtonElement

describe('EditFloatingRate', () => {
  beforeEach(() => {
    if (!i18next.hasResourceBundle('en-US', 'products')) {
      i18next.addResourceBundle('en-US', 'products', productsLocale)
    }
    vi.clearAllMocks()
    updateMock.mockResolvedValue({ data: { resourceId: 1 } })
    businessDateMock.mockResolvedValue('2026-12-12')
  })

  afterEach(cleanup)

  it('loads the rate and saves the changes with PUT', async () => {
    retrieveOneMock.mockResolvedValue({ data: rate() })
    retrieveAllMock.mockResolvedValue({ data: [baseRate(2)] })
    renderEdit()

    const name = (await screen.findByLabelText(
      'Floating Rate Name *'
    )) as HTMLInputElement
    expect(name.value).toBe('Prime')
    fireEvent.change(name, { target: { value: 'Prime 2' } })
    fireEvent.change(screen.getByLabelText('Interest Rate for period 1'), {
      target: { value: '7' },
    })
    await submitWhenReady()

    await screen.findByText('view')
    expect(updateMock).toHaveBeenCalledWith(1, {
      name: 'Prime 2',
      isBaseLendingRate: false,
      isActive: true,
      ratePeriods: [
        {
          fromDate: '2030-01-01',
          interestRate: 7,
          isDifferentialToBaseLendingRate: false,
          locale: 'en',
          dateFormat: 'yyyy-MM-dd',
        },
      ],
    })
  })

  it('discards the previous form when navigating to another rate', async () => {
    const second = {
      ...rate(),
      id: 2,
      name: 'Standard',
      ratePeriods: [{ fromDate: [2031, 6, 1], interestRate: 8 }],
    }
    retrieveOneMock
      .mockResolvedValueOnce({ data: rate() })
      .mockResolvedValueOnce({ data: second })
    retrieveAllMock.mockResolvedValue({ data: [] })
    renderEdit()
    fireEvent.change(await screen.findByDisplayValue('Prime'), {
      target: { value: 'Unsaved change' },
    })
    fireEvent.click(screen.getByText('Edit second rate'))
    await screen.findByDisplayValue('Standard')
    expect(screen.queryByDisplayValue('Unsaved change')).toBeNull()
    fireEvent.change(screen.getByLabelText('Interest Rate for period 1'), {
      target: { value: '9' },
    })
    await submitWhenReady()
    await screen.findByText('view')
    expect(updateMock).toHaveBeenCalledWith(
      2,
      expect.objectContaining({
        name: 'Standard',
        ratePeriods: [
          expect.objectContaining({ fromDate: '2031-06-01', interestRate: 9 }),
        ],
      })
    )
  })

  it('clears a load error when navigating to another rate', async () => {
    retrieveOneMock
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({
        data: { ...rate(), id: 2, name: 'Standard' },
      })
    retrieveAllMock.mockResolvedValue({ data: [] })
    renderEdit()
    await screen.findByRole('alert')
    fireEvent.click(screen.getByText('Edit second rate'))
    await screen.findByDisplayValue('Standard')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('offers Is Differential while another rate is an active base lending rate', async () => {
    retrieveOneMock.mockResolvedValue({ data: rate() })
    retrieveAllMock.mockResolvedValue({ data: [baseRate(2)] })
    renderEdit()

    await screen.findByLabelText('Floating Rate Name *')
    await vi.waitFor(() => expect(differentialBox().disabled).toBe(false))
  })

  it.each([
    ['no base lending rate', []],
    ['only an inactive base lending rate', [baseRate(2, false)]],
    ['only the edited rate as base lending rate', [baseRate(1)]],
  ])('keeps Is Differential off with %s', async (_, rates) => {
    retrieveOneMock.mockResolvedValue({ data: rate() })
    retrieveAllMock.mockResolvedValue({ data: rates })
    renderEdit()

    await screen.findByText(productsLocale.floatingRate.periods.noBaseRateNote)
    expect(differentialBox().disabled).toBe(true)
  })

  it('keeps a period that has started as it is and sends only the upcoming ones', async () => {
    retrieveOneMock.mockResolvedValue({
      data: {
        ...rate(),
        ratePeriods: [
          { fromDate: [2026, 6, 25], interestRate: 10 },
          { fromDate: [2030, 1, 1], interestRate: 5 },
        ],
      },
    })
    retrieveAllMock.mockResolvedValue({ data: [] })
    renderEdit()

    await screen.findByText(productsLocale.floatingRate.periods.startedNote)
    const started = screen.getByLabelText(
      'From Date for period 1'
    ) as HTMLInputElement
    expect(started.disabled).toBe(true)
    expect(screen.queryByRole('button', { name: 'Remove period 1' })).toBeNull()
    fireEvent.change(screen.getByLabelText('Interest Rate for period 2'), {
      target: { value: '6' },
    })

    await submitWhenReady()
    await screen.findByText('view')
    expect(updateMock.mock.calls[0][1].ratePeriods).toEqual([
      expect.objectContaining({ fromDate: '2030-01-01', interestRate: 6 }),
    ])
  })

  it('refreshes the business date before sending the upcoming schedule', async () => {
    retrieveOneMock.mockResolvedValue({
      data: {
        ...rate(),
        ratePeriods: [
          { fromDate: [2026, 12, 13], interestRate: 5 },
          { fromDate: [2030, 1, 1], interestRate: 6 },
        ],
      },
    })
    retrieveAllMock.mockResolvedValue({ data: [] })
    renderEdit()
    await screen.findByDisplayValue('Prime')
    fireEvent.change(screen.getByLabelText('Interest Rate for period 2'), {
      target: { value: '7' },
    })
    businessDateMock.mockResolvedValue('2026-12-13')
    await submitWhenReady()
    await screen.findByText('view')
    expect(updateMock.mock.calls[0][1].ratePeriods).toEqual([
      expect.objectContaining({ fromDate: '2030-01-01', interestRate: 7 }),
    ])
  })

  it('warns before saving when an edited period has just started', async () => {
    retrieveOneMock.mockResolvedValue({ data: rate() })
    retrieveAllMock.mockResolvedValue({ data: [] })
    renderEdit()
    const input = (await screen.findByLabelText(
      'Interest Rate for period 1'
    )) as HTMLInputElement
    fireEvent.change(input, { target: { value: '7' } })
    businessDateMock.mockResolvedValue('2030-01-01')
    await submitWhenReady()
    expect((await screen.findByRole('alert')).textContent).toContain('started')
    expect(updateMock).not.toHaveBeenCalled()
    expect(input.disabled).toBe(true)
    expect(input.value).toBe('5')
  })

  it('keeps edits and allows retry when refreshing the date fails', async () => {
    retrieveOneMock.mockResolvedValue({ data: rate() })
    retrieveAllMock.mockResolvedValue({ data: [] })
    renderEdit()
    fireEvent.change(await screen.findByDisplayValue('Prime'), {
      target: { value: 'Renamed' },
    })
    businessDateMock.mockRejectedValueOnce(new Error('offline'))
    await submitWhenReady()
    await screen.findByRole('alert')
    expect(updateMock).not.toHaveBeenCalled()
    await submitWhenReady()
    await screen.findByText('view')
    expect(updateMock).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ name: 'Renamed' })
    )
  })

  it('does not pretend to remove every upcoming period', async () => {
    retrieveOneMock.mockResolvedValue({
      data: {
        ...rate(),
        ratePeriods: [
          { fromDate: [2026, 6, 25], interestRate: 10 },
          { fromDate: [2030, 1, 1], interestRate: 5 },
        ],
      },
    })
    retrieveAllMock.mockResolvedValue({ data: [] })
    renderEdit()

    await screen.findByText(productsLocale.floatingRate.periods.startedNote)
    // The note can show before the business date has loaded
    const remove = screen.getByRole('button', {
      name: 'Remove period 2',
    }) as HTMLButtonElement
    await vi.waitFor(() => expect(remove.disabled).toBe(false))
    fireEvent.click(remove)
    await submitWhenReady()

    expect((await screen.findByRole('alert')).textContent).toBe(
      productsLocale.floatingRate.validation.upcomingPeriodRequired
    )
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('refuses to save a differential period Fineract would reject', async () => {
    retrieveOneMock.mockResolvedValue({ data: rate(true) })
    retrieveAllMock.mockResolvedValue({ data: [] })
    renderEdit()

    await screen.findByText(productsLocale.floatingRate.periods.noBaseRateNote)
    // Changing a period sends the schedule, so it is checked
    fireEvent.change(screen.getByLabelText('Interest Rate for period 1'), {
      target: { value: '6' },
    })
    await submitWhenReady()

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Period 1 cannot be differential'
    )
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('renames a rate without its base lending rate, keeping its saved periods', async () => {
    // An inactive differential rate can outlive its base lending rate
    retrieveOneMock.mockResolvedValue({
      data: { ...rate(true), isActive: false },
    })
    retrieveAllMock.mockResolvedValue({ data: [] })
    renderEdit()

    fireEvent.change(await screen.findByDisplayValue('Prime'), {
      target: { value: 'Prime old' },
    })
    await submitWhenReady()

    await screen.findByText('view')
    expect(updateMock).toHaveBeenCalledWith(1, {
      name: 'Prime old',
      isActive: false,
    })
  })

  it.each([
    ['leaves out the base flag while the rate stays inactive', false],
    ['sends the base flag when the rate is reactivated', true],
  ])('%s', async (_, reactivate) => {
    // Fineract refuses isBaseLendingRate: true while another base is active,
    // and must still get to refuse it when this rate becomes active again
    retrieveOneMock.mockResolvedValue({
      data: { ...rate(), isBaseLendingRate: true, isActive: false },
    })
    retrieveAllMock.mockResolvedValue({ data: [baseRate(2)] })
    renderEdit()

    fireEvent.change(await screen.findByDisplayValue('Prime'), {
      target: { value: 'Old base' },
    })
    if (reactivate)
      fireEvent.click(screen.getByRole('checkbox', { name: 'Active' }))
    await submitWhenReady()

    await screen.findByText('view')
    expect(updateMock).toHaveBeenCalledWith(
      1,
      reactivate
        ? { name: 'Old base', isBaseLendingRate: true, isActive: true }
        : { name: 'Old base', isActive: false }
    )
  })

  it('says the base lending rate check failed instead of reporting none', async () => {
    retrieveOneMock.mockResolvedValue({ data: rate() })
    retrieveAllMock.mockRejectedValue(new Error('offline'))
    renderEdit()

    expect((await screen.findByRole('alert')).textContent).toBe(
      productsLocale.floatingRate.errors.baseRateFailed
    )
    expect(
      screen.queryByText(productsLocale.floatingRate.periods.noBaseRateNote)
    ).toBeNull()
    expect(differentialBox().disabled).toBe(true)
  })

  it('keeps the periods locked until the business date is known', async () => {
    let resolveDate: (date: string) => void = () => {}
    businessDateMock.mockReturnValue(
      new Promise<string>(resolve => {
        resolveDate = resolve
      })
    )
    retrieveOneMock.mockResolvedValue({ data: rate() })
    retrieveAllMock.mockResolvedValue({ data: [baseRate(2)] })
    renderEdit()

    await screen.findByDisplayValue('Prime')
    const interest = screen.getByLabelText(
      'Interest Rate for period 1'
    ) as HTMLInputElement
    const remove = screen.getByRole('button', {
      name: 'Remove period 1',
    }) as HTMLButtonElement
    const baseLendingRate = screen.getByRole('checkbox', {
      name: 'Is Base Lending Rate',
    }) as HTMLButtonElement
    expect(interest.disabled).toBe(true)
    expect(remove.disabled).toBe(true)
    expect(baseLendingRate.disabled).toBe(true)
    expect(differentialBox().disabled).toBe(true)

    resolveDate('2026-12-12')
    await vi.waitFor(() => expect(interest.disabled).toBe(false))
    expect(remove.disabled).toBe(false)
    expect(baseLendingRate.disabled).toBe(false)
  })

  describe('at the tenant date boundary', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-12-15T00:30:00Z'))
      businessDateMock.mockResolvedValue(null)
      retrieveAllMock.mockResolvedValue({ data: [] })
    })
    afterEach(() => vi.useRealTimers())

    const openWithPeriods = async (day: number) => {
      retrieveOneMock.mockResolvedValue({
        data: {
          ...rate(),
          ratePeriods: [
            { fromDate: [2026, 12, day], interestRate: 5 },
            { fromDate: [2026, 12, 16], interestRate: 6 },
          ],
        },
      })
      renderEdit()
      await screen.findByDisplayValue('Prime')
    }

    it('renames a rate without replacing any saved periods at the date boundary', async () => {
      await openWithPeriods(15)
      fireEvent.change(screen.getByLabelText('Floating Rate Name *'), {
        target: { value: 'Renamed' },
      })
      await submitWhenReady()
      await screen.findByText('view')
      expect(updateMock).toHaveBeenCalledWith(1, {
        name: 'Renamed',
        isBaseLendingRate: false,
        isActive: true,
      })
      expect(updateMock.mock.calls[0][1]).not.toHaveProperty('ratePeriods')
    })

    it('does not replace the schedule when a saved period could still be upcoming', async () => {
      await openWithPeriods(15)
      fireEvent.change(screen.getByLabelText('Interest Rate for period 2'), {
        target: { value: '7' },
      })
      await submitWhenReady()
      expect((await screen.findByRole('alert')).textContent).toContain(
        '2026-12-15'
      )
      expect(updateMock).not.toHaveBeenCalled()
    })

    it('uses the configured business date even when the browser may be a day ahead', async () => {
      businessDateMock.mockResolvedValue('2026-12-14')
      await openWithPeriods(15)
      fireEvent.change(screen.getByLabelText('Interest Rate for period 2'), {
        target: { value: '7' },
      })
      await submitWhenReady()
      await screen.findByText('view')
      expect(updateMock.mock.calls[0][1].ratePeriods).toEqual([
        expect.objectContaining({ fromDate: '2026-12-15', interestRate: 5 }),
        expect.objectContaining({ fromDate: '2026-12-16', interestRate: 7 }),
      ])
    })

    it('locks a moved period whose original date arrived overnight', async () => {
      vi.setSystemTime(new Date(2026, 11, 14, 12))
      await openWithPeriods(15)
      const fromDate = screen.getByLabelText(
        'From Date for period 1'
      ) as HTMLInputElement
      await vi.waitFor(() => expect(fromDate.disabled).toBe(false))
      fireEvent.change(fromDate, { target: { value: '2026-12-20' } })

      // The 15th is now over in every time zone
      vi.setSystemTime(new Date('2026-12-16T13:00:00Z'))
      await submitWhenReady()

      expect((await screen.findByRole('alert')).textContent).toContain(
        'started'
      )
      expect(updateMock).not.toHaveBeenCalled()
      expect(fromDate.value).toBe('2026-12-15')
      expect(fromDate.disabled).toBe(true)
    })

    it('keeps an edit while the period may still be upcoming for the tenant', async () => {
      vi.setSystemTime(new Date(2026, 11, 14, 12))
      await openWithPeriods(15)
      const interest = screen.getByLabelText(
        'Interest Rate for period 1'
      ) as HTMLInputElement
      await vi.waitFor(() => expect(interest.disabled).toBe(false))
      fireEvent.change(interest, { target: { value: '7' } })

      // The 15th in the browser, but maybe still the 14th for the tenant
      vi.setSystemTime(new Date(2026, 11, 15, 0, 30))
      await submitWhenReady()

      expect((await screen.findByRole('alert')).textContent).toBe(
        productsLocale.floatingRate.validation.uncertainPeriod.replace(
          '{{date}}',
          '2026-12-15'
        )
      )
      expect(updateMock).not.toHaveBeenCalled()
      expect(interest.value).toBe('7')
      expect(interest.disabled).toBe(false)
    })

    it('updates future periods when the older period has started in every time zone', async () => {
      await openWithPeriods(14)
      fireEvent.change(screen.getByLabelText('Interest Rate for period 2'), {
        target: { value: '7' },
      })
      await submitWhenReady()
      await screen.findByText('view')
      expect(updateMock.mock.calls[0][1].ratePeriods).toEqual([
        expect.objectContaining({ fromDate: '2026-12-16', interestRate: 7 }),
      ])
    })
  })

  it('does not save while the business date cannot be read', async () => {
    // Without it the form cannot tell started periods from upcoming ones
    businessDateMock.mockRejectedValue(new Error('offline'))
    retrieveOneMock.mockResolvedValue({ data: rate() })
    retrieveAllMock.mockResolvedValue({ data: [] })
    renderEdit()

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Could not read the business date, so the floating rate cannot be saved. Reload the page to try again.'
    )
    const submit = screen.getByRole('button', { name: 'Submit' })
    expect((submit as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(submit)
    expect(updateMock).not.toHaveBeenCalled()
  })
})
