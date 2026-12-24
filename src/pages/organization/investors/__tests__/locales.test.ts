/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import i18next from 'i18next'
import { describe, expect, it } from 'vitest'

import en from '@/locales/en-US/organization.json'
import es from '@/locales/es-ES/organization.json'
import fr from '@/locales/fr-FR/organization.json'
import it_ from '@/locales/it-IT/organization.json'

const locales = { 'es-ES': es, 'fr-FR': fr, 'it-IT': it_ }
const english = en.investorSearch as Record<string, string>

/** The {{names}} a string interpolates, in a fixed order. */
const placeholders = (text: string) =>
  [...text.matchAll(/\{\{\s*(\w+)[^{}]*\}\}/g)].map(match => match[1]).sort()

describe('Investors strings', () => {
  it.each(Object.entries(locales))(
    '%s has every investorSearch key, none empty or left in English',
    (_name, bundle) => {
      const translated = bundle.investorSearch as Record<string, string>
      expect(Object.keys(translated).sort()).toEqual(
        Object.keys(english).sort()
      )
      for (const [key, value] of Object.entries(translated)) {
        expect(value.trim(), key).not.toBe('')
        expect(value, key).not.toBe(english[key])
      }
    }
  )

  it.each(Object.entries(locales))(
    '%s interpolates the same values as English in every string',
    (_name, bundle) => {
      const translated = bundle.investorSearch as Record<string, string>
      for (const key of Object.keys(english)) {
        expect(placeholders(translated[key]), key).toEqual(
          placeholders(english[key])
        )
      }
    }
  )

  it.each([
    ['en-US', en, '1 transfer •', '2 transfers •', '1000000 transfers •'],
    [
      'es-ES',
      es,
      '1 transferencia •',
      '2 transferencias •',
      '1000000 de transferencias •',
    ],
    ['fr-FR', fr, '1 transfert •', '2 transferts •', '1000000 de transferts •'],
    [
      'it-IT',
      it_,
      '1 trasferimento •',
      '2 trasferimenti •',
      '1000000 di trasferimenti •',
    ],
  ])(
    '%s says one, several and a million transfers correctly',
    async (lng, bundle, one, several, million) => {
      const instance = i18next.createInstance()
      await instance.init({
        lng,
        fallbackLng: false,
        ns: ['organization'],
        defaultNS: 'organization',
        resources: { [lng]: { organization: bundle } },
        interpolation: { escapeValue: false },
      })
      const translate = instance.t as unknown as (
        key: string,
        options: object
      ) => string

      expect(
        translate('investorSearch.summary', { count: 1, page: 1, pages: 1 })
      ).toContain(one)
      expect(
        translate('investorSearch.summary', { count: 2, page: 1, pages: 2 })
      ).toContain(several)
      expect(
        translate('investorSearch.summary', {
          count: 1000000,
          page: 1,
          pages: 2,
        })
      ).toContain(million)
    }
  )
})
