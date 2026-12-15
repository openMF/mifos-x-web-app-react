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
  getFrequencyTranslationKey,
  getMeetingFrequencyKey,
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
    it('always sets repeating to true and includes frequency and interval for daily meetings without repeatsOnDay', () => {
      expect(
        buildGroupCalendarPayload({
          groupId: 42,
          startDate: '2026-11-30',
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

  describe('getFrequencyTranslationKey', () => {
    it('gives a key for the frequency id Fineract sends', () => {
      expect(getFrequencyTranslationKey({ id: 1 })).toBe(
        'attachMeeting.frequency.daily'
      )
      expect(getFrequencyTranslationKey({ id: 2 })).toBe(
        'attachMeeting.frequency.weekly'
      )
      expect(getFrequencyTranslationKey({ id: 3 })).toBe(
        'attachMeeting.frequency.monthly'
      )
      expect(getFrequencyTranslationKey({ id: 4 })).toBe(
        'attachMeeting.frequency.yearly'
      )
    })

    it('gives a key when only the value or the code is sent', () => {
      // the meeting calendar sends no id, only the value
      expect(getFrequencyTranslationKey({ value: 'Weekly' })).toBe(
        'attachMeeting.frequency.weekly'
      )
      expect(
        getFrequencyTranslationKey({ code: 'calendarFrequencyType.daily' })
      ).toBe('attachMeeting.frequency.daily')
    })

    it('gives nothing for a frequency it does not know', () => {
      expect(getFrequencyTranslationKey({ value: 'Hourly' })).toBeUndefined()
      expect(getFrequencyTranslationKey(undefined)).toBeUndefined()
      expect(getFrequencyTranslationKey({})).toBeUndefined()
    })
  })

  describe('getMeetingFrequencyKey', () => {
    it('gives the plain frequency for every 1 week or no interval', () => {
      expect(getMeetingFrequencyKey({ value: 'Weekly' }, 1)).toBe(
        'attachMeeting.frequency.weekly'
      )
      expect(getMeetingFrequencyKey({ value: 'Weekly' })).toBe(
        'attachMeeting.frequency.weekly'
      )
    })

    it('gives the every N key when the interval is more than one', () => {
      expect(getMeetingFrequencyKey({ value: 'Weekly' }, 2)).toBe(
        'view.meetingEvery.weekly'
      )
      expect(getMeetingFrequencyKey({ id: 3 }, 3)).toBe(
        'view.meetingEvery.monthly'
      )
    })

    it('gives nothing for a frequency it does not know', () => {
      expect(getMeetingFrequencyKey({ value: 'Hourly' }, 2)).toBeUndefined()
    })
  })
})
