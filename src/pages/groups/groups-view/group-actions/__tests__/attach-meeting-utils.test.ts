/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import {
  buildGroupCalendarPayload,
  getAttachMeetingErrorMessage,
  getRepetitionIntervals,
} from '../attach-meeting-utils'

describe('attach-meeting-utils', () => {
  describe('getRepetitionIntervals', () => {
    it('returns expected intervals for daily, weekly, monthly, and yearly', () => {
      expect(getRepetitionIntervals('1')).toEqual(['1', '2', '3'])
      expect(getRepetitionIntervals('2')).toEqual(['1', '2', '3', '4'])
      expect(getRepetitionIntervals('3')).toEqual([
        '1',
        '2',
        '3',
        '4',
        '5',
        '6',
        '7',
        '8',
        '9',
        '10',
        '11',
      ])
      expect(getRepetitionIntervals('4')).toEqual(['1', '2', '3', '4', '5'])
    })
  })

  describe('buildGroupCalendarPayload', () => {
    it('builds non-repeating group calendar payload without frequency fields', () => {
      expect(
        buildGroupCalendarPayload({
          groupId: 42,
          startDate: '2026-11-30',
          repeats: false,
          frequency: '2',
          interval: '1',
          repeatsOnDay: '3',
        })
      ).toEqual({
        title: 'groups_42_CollectionMeeting',
        startDate: '2026-11-30',
        typeId: '1',
        repeating: 'false',
        dateFormat: 'yyyy-MM-dd',
        locale: 'en',
      })
    })

    it('includes frequency and interval for daily repeating meetings without repeatsOnDay', () => {
      expect(
        buildGroupCalendarPayload({
          groupId: 42,
          startDate: '2026-11-30',
          repeats: true,
          frequency: '1',
          interval: '2',
          repeatsOnDay: '1',
        })
      ).toEqual({
        title: 'groups_42_CollectionMeeting',
        startDate: '2026-11-30',
        typeId: '1',
        repeating: 'true',
        dateFormat: 'yyyy-MM-dd',
        locale: 'en',
        frequency: '1',
        interval: '2',
      })
    })

    it('includes repeatsOnDay for weekly repeating meetings', () => {
      expect(
        buildGroupCalendarPayload({
          groupId: 42,
          startDate: '2026-11-30',
          repeats: true,
          frequency: '2',
          interval: '1',
          repeatsOnDay: '5',
        })
      ).toEqual({
        title: 'groups_42_CollectionMeeting',
        startDate: '2026-11-30',
        typeId: '1',
        repeating: 'true',
        dateFormat: 'yyyy-MM-dd',
        locale: 'en',
        frequency: '2',
        interval: '1',
        repeatsOnDay: '5',
      })
    })
  })

  describe('getAttachMeetingErrorMessage', () => {
    it('prefers nested errors[0].defaultUserMessage, then top-level, then fallback', () => {
      expect(
        getAttachMeetingErrorMessage(
          {
            response: {
              data: {
                defaultUserMessage: 'Top error',
                errors: [{ defaultUserMessage: 'Detailed error' }],
              },
            },
          },
          'Fallback'
        )
      ).toBe('Detailed error')

      expect(
        getAttachMeetingErrorMessage(
          { response: { data: { defaultUserMessage: 'Top error' } } },
          'Fallback'
        )
      ).toBe('Top error')

      expect(getAttachMeetingErrorMessage(new Error('fail'), 'Fallback')).toBe(
        'Fallback'
      )
    })
  })
})
