/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'

import {
  actionLabel,
  actionRows,
  dayAfter,
  delinquencyKpis,
  isCurrentPause,
  monthStarts,
  resumablePause,
  parseFineractDate,
  sortActions,
  timelineBars,
  timelineYears,
  defaultTimelineYear,
  todayMarker,
  type LoanDelinquencyAction,
} from '../delinquency'

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d)

describe('parseFineractDate', () => {
  it('reads date arrays and yyyy-MM-dd as local dates', () => {
    expect(parseFineractDate([2026, 7, 1])).toEqual(day(2026, 7, 1))
    expect(parseFineractDate('2026-07-01')).toEqual(day(2026, 7, 1))
    expect(parseFineractDate(null)).toBeNull()
    expect(parseFineractDate('not a date')).toBeNull()
  })
})

describe('actionRows', () => {
  const businessDate = day(2026, 7, 10)

  it('counts both boundary days of a pause', () => {
    const [row] = actionRows(
      [
        {
          id: 1,
          action: 'PAUSE',
          startDate: [2026, 7, 1],
          endDate: [2026, 7, 16],
        },
      ],
      businessDate
    )
    expect(row.durationDays).toBe(16)
    expect(row.status).toBe('active')
    expect(row.hasEndDate).toBe(true)
    expect(row.isOngoing).toBe(false)
  })

  it('counts a pause ended early up to its resume date', () => {
    const [row] = actionRows(
      [
        {
          id: 1,
          action: 'PAUSE',
          startDate: [2026, 7, 1],
          endDate: [2026, 7, 16],
          effectiveEndDate: [2026, 7, 5],
        },
      ],
      businessDate
    )
    // End Date keeps the recorded date; the resume shows as the effective end
    expect(row.end).toEqual(day(2026, 7, 16))
    expect(row.effectiveEnd).toEqual(day(2026, 7, 5))
    // as in Fineract, the pause is still in force on the resume date
    expect(row.durationDays).toBe(5)
    expect(row.status).toBe('expired')
  })

  it('counts one day for a pause resumed on its start date', () => {
    const [row] = actionRows(
      [
        {
          id: 1,
          action: 'PAUSE',
          startDate: [2026, 7, 10],
          endDate: [2026, 7, 16],
          effectiveEndDate: [2026, 7, 10],
        },
      ],
      businessDate
    )
    expect(row.durationDays).toBe(1)
  })

  it('ends a pause on a later resume when Fineract sends no effective end date', () => {
    const rows = actionRows(
      [
        {
          id: 1,
          action: 'PAUSE',
          startDate: [2026, 7, 1],
          endDate: [2026, 7, 16],
        },
        { id: 2, action: 'RESUME', startDate: [2026, 7, 5] },
      ],
      businessDate
    )
    // the table keeps the end date the pause was recorded with
    expect(rows[0].end).toEqual(day(2026, 7, 16))
    expect(rows[0].effectiveEnd).toEqual(day(2026, 7, 5))
    expect(rows[0].durationDays).toBe(5)
    expect(rows[0].status).toBe('expired')
    expect(delinquencyKpis(rows, businessDate).activePauses).toBe(0)
    // as in Fineract, the pause is still in force on the resume date and
    // ends the day after
    expect(
      actionRows([rows[0].raw, rows[1].raw], day(2026, 7, 5))[0].status
    ).toBe('active')
    expect(
      actionRows([rows[0].raw, rows[1].raw], day(2026, 7, 6))[0].status
    ).toBe('expired')
  })

  it('marks every action unknown without a business date', () => {
    const rows = actionRows(
      [
        {
          id: 1,
          action: 'PAUSE',
          startDate: [2026, 8, 1],
          endDate: [2026, 8, 5],
        },
      ],
      null
    )
    expect(rows[0].status).toBe('unknown')
    expect(delinquencyKpis(rows, null)).toEqual({
      total: 1,
      activePauses: 0,
      totalDaysPaused: null,
      lastActionDate: null,
    })
  })

  it('gives a resume no end date', () => {
    const [row] = actionRows(
      [{ id: 2, action: 'RESUME', startDate: [2026, 7, 5] }],
      businessDate
    )
    expect(row.end).toBeNull()
    expect(row.hasEndDate).toBe(false)
  })

  it('marks future pauses as scheduled', () => {
    const [row] = actionRows(
      [
        {
          id: 3,
          action: 'PAUSE',
          startDate: [2026, 8, 1],
          endDate: [2026, 8, 5],
        },
      ],
      businessDate
    )
    expect(row.status).toBe('scheduled')
  })
})

describe('sortActions', () => {
  it('sorts oldest first without changing the input', () => {
    const actions: LoanDelinquencyAction[] = [
      { id: 2, action: 'RESUME', startDate: [2026, 7, 5] },
      { id: 1, action: 'PAUSE', startDate: [2026, 7, 1] },
    ]
    expect(sortActions(actions).map(a => a.id)).toEqual([1, 2])
    expect(actions[0].id).toBe(2)
  })
})

describe('delinquencyKpis and isCurrentPause', () => {
  const businessDate = day(2026, 7, 10)
  const rows = actionRows(
    sortActions([
      {
        id: 1,
        action: 'PAUSE',
        startDate: [2026, 3, 1],
        endDate: [2026, 3, 10],
      },
      {
        id: 2,
        action: 'PAUSE',
        startDate: [2026, 7, 8],
        endDate: [2026, 7, 20],
      },
    ]),
    businessDate
  )

  it('sums the paused days so far and counts the active pauses', () => {
    // the running pause (Jul 8th to 20th) counts Jul 8th, 9th and 10th
    expect(delinquencyKpis(rows, businessDate)).toEqual({
      total: 2,
      activePauses: 1,
      totalDaysPaused: 10 + 3,
      lastActionDate: day(2026, 7, 8),
    })
  })

  it('leaves a pause that has not started out of the paused days and last action', () => {
    const withScheduled = actionRows(
      sortActions([
        ...rows.map(row => row.raw),
        {
          id: 3,
          action: 'PAUSE',
          startDate: [2026, 8, 1],
          endDate: [2026, 8, 5],
        },
      ]),
      businessDate
    )
    expect(delinquencyKpis(withScheduled, businessDate)).toEqual({
      total: 3,
      activePauses: 1,
      totalDaysPaused: 10 + 3,
      lastActionDate: day(2026, 7, 8),
    })
  })

  it('offers a resume only on the latest pause while it runs', () => {
    expect(isCurrentPause(rows[1], businessDate)).toBe(true)
    expect(isCurrentPause(rows[0], businessDate)).toBe(false)
    expect(isCurrentPause(rows[1], day(2026, 7, 21))).toBe(false)
  })

  it('offers a resume on a running pause with a later pause scheduled', () => {
    const scheduled = actionRows(
      [
        {
          id: 1,
          action: 'PAUSE',
          startDate: [2026, 7, 1],
          endDate: [2026, 7, 16],
        },
        {
          id: 2,
          action: 'PAUSE',
          startDate: [2026, 8, 1],
          endDate: [2026, 8, 5],
        },
      ],
      day(2026, 7, 10)
    )
    expect(isCurrentPause(scheduled[0], day(2026, 7, 10))).toBe(true)
    expect(isCurrentPause(scheduled[1], day(2026, 7, 10))).toBe(false)
  })
})

describe('timeline', () => {
  it('numbers only the pauses and places them in the year', () => {
    const rows = actionRows(
      [
        {
          id: 1,
          action: 'PAUSE',
          startDate: [2026, 1, 1],
          endDate: [2026, 1, 31],
        },
        { id: 2, action: 'RESUME', startDate: [2026, 1, 15] },
        {
          id: 3,
          action: 'PAUSE',
          startDate: [2026, 7, 1],
          endDate: [2026, 7, 2],
        },
      ],
      day(2026, 7, 10)
    )
    const bars = timelineBars(rows, day(2026, 7, 10), 2026)
    expect(bars.map(b => b.label)).toEqual(['P1', 'P2'])
    expect(bars[0].x).toBe(60)
    // a short pause still gets a visible bar
    expect(bars[1].width).toBeGreaterThanOrEqual(8)
  })

  it('leaves out the pauses of other years', () => {
    const rows = actionRows(
      [
        {
          id: 1,
          action: 'PAUSE',
          startDate: [2025, 6, 1],
          endDate: [2025, 6, 10],
        },
        {
          id: 2,
          action: 'PAUSE',
          startDate: [2026, 6, 1],
          endDate: [2026, 6, 10],
        },
        {
          id: 3,
          action: 'PAUSE',
          startDate: [2025, 12, 20],
          endDate: [2026, 1, 10],
        },
      ],
      day(2026, 7, 10)
    )
    // the 2025 timeline keeps the pause that runs into 2026
    expect(
      timelineBars(rows, day(2026, 7, 10), 2025).map(b => b.label)
    ).toEqual(['P1', 'P3'])
    // every year with a pause can be shown, and it opens on today's year
    const years = timelineYears(rows, day(2026, 7, 10))
    expect(years).toEqual([2025, 2026])
    expect(defaultTimelineYear(years, day(2026, 7, 10))).toBe(2026)
    expect(defaultTimelineYear(years, day(2027, 3, 1))).toBe(2026)
    expect(
      timelineBars(rows, day(2026, 7, 10), 2026).map(b => b.label)
    ).toEqual(['P2', 'P3'])
  })

  it('shows today only in the timeline year', () => {
    expect(todayMarker(2026, day(2026, 1, 1))).toBe(60)
    expect(todayMarker(2025, day(2026, 1, 1))).toBeNull()
  })
})

describe('actionLabel', () => {
  it('turns the action code into words', () => {
    expect(actionLabel('PAUSE')).toBe('Pause')
    expect(actionLabel('UNDO_RESET')).toBe('Undo reset')
  })
})

describe('review fixes', () => {
  it('does not offer a second resume on the resume date', () => {
    const rows = actionRows(
      [
        {
          id: 1,
          action: 'PAUSE',
          startDate: [2026, 7, 1],
          endDate: [2026, 7, 16],
          effectiveEndDate: [2026, 7, 5],
        },
      ],
      day(2026, 7, 5)
    )
    // still in force that day, so no new pause either
    expect(isCurrentPause(rows[0], day(2026, 7, 5))).toBe(true)
    expect(resumablePause(rows, day(2026, 7, 5))).toBeUndefined()
  })

  it('matches a resume to a pause by date, as Fineract does', () => {
    // pause #3 is recorded after resume #2 but starts on its date, so
    // Fineract counts it as resumed that day too
    const rows = actionRows(
      sortActions([
        {
          id: 1,
          action: 'PAUSE',
          startDate: [2026, 7, 1],
          endDate: [2026, 7, 16],
        },
        { id: 2, action: 'RESUME', startDate: [2026, 7, 5] },
        {
          id: 3,
          action: 'PAUSE',
          startDate: [2026, 7, 5],
          endDate: [2026, 7, 16],
        },
      ]),
      day(2026, 7, 6)
    )
    const later = rows.find(row => row.id === 3)!
    expect(later.resumed).toBe(true)
    expect(later.effectiveEnd).toEqual(day(2026, 7, 5))
    expect(later.status).toBe('expired')
    expect(resumablePause(rows, day(2026, 7, 6))).toBeUndefined()
  })

  it('offers no resume when the date falls in two touching pauses', () => {
    const rows = actionRows(
      [
        {
          id: 1,
          action: 'PAUSE',
          startDate: [2026, 7, 1],
          endDate: [2026, 7, 10],
        },
        {
          id: 2,
          action: 'PAUSE',
          startDate: [2026, 7, 10],
          endDate: [2026, 7, 20],
        },
      ],
      day(2026, 7, 10)
    )
    expect(resumablePause(rows, day(2026, 7, 10))).toBeUndefined()
    expect(resumablePause(rows, day(2026, 7, 11))?.id).toBe(2)
  })

  it('ends a resumed bar and its tooltip on the resume date', () => {
    const rows = actionRows(
      [
        {
          id: 1,
          action: 'PAUSE',
          startDate: [2026, 7, 1],
          endDate: [2026, 7, 16],
          effectiveEndDate: [2026, 7, 5],
        },
      ],
      day(2026, 7, 10)
    )
    expect(timelineBars(rows, day(2026, 7, 10), 2026)[0].end).toEqual(
      day(2026, 7, 5)
    )
  })

  it('puts each month line on the first day of that month', () => {
    const lines = monthStarts(2026)
    expect(lines).toHaveLength(13)
    expect(lines[0]).toBe(60)
    expect(lines[12]).toBe(1200)
    // today's marker on Jul 1st sits on the July line, not in June
    expect(todayMarker(2026, day(2026, 7, 1))).toBeCloseTo(lines[6])
  })

  it('still offers a resume on the last day of a running pause', () => {
    const rows = actionRows(
      [
        {
          id: 1,
          action: 'PAUSE',
          startDate: [2026, 7, 1],
          endDate: [2026, 7, 16],
        },
      ],
      day(2026, 7, 16)
    )
    expect(isCurrentPause(rows[0], day(2026, 7, 16))).toBe(true)
  })

  it('places dates by calendar day', () => {
    // Jul 1st is day 181 of 2026
    expect(todayMarker(2026, day(2026, 7, 1))).toBeCloseTo(
      60 + 181 * (1140 / 365)
    )
  })

  it('keeps a short year-end bar inside the timeline', () => {
    const rows = actionRows(
      [
        {
          id: 1,
          action: 'PAUSE',
          startDate: [2026, 1, 1],
          endDate: [2026, 1, 2],
        },
        {
          id: 2,
          action: 'PAUSE',
          startDate: [2026, 12, 30],
          endDate: [2026, 12, 31],
        },
      ],
      day(2026, 7, 1)
    )
    const bar = timelineBars(rows, day(2026, 7, 1), 2026)[1]
    expect(bar.x + bar.width).toBeLessThanOrEqual(1200)
    expect(bar.width).toBeGreaterThanOrEqual(8)
  })

  it('gives the day after a date for the end date minimum', () => {
    expect(dayAfter('2026-07-10')).toBe('2026-07-11')
    expect(dayAfter('2026-12-31')).toBe('2027-01-01')
    expect(dayAfter('')).toBe('')
  })
})
