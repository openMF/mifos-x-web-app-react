/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'

import enCommon from '@/locales/en-US/common.json'
import esCommon from '@/locales/es-ES/common.json'
import frCommon from '@/locales/fr-FR/common.json'
import itCommon from '@/locales/it-IT/common.json'
import enOrg from '@/locales/en-US/organization.json'
import esOrg from '@/locales/es-ES/organization.json'
import frOrg from '@/locales/fr-FR/organization.json'
import itOrg from '@/locales/it-IT/organization.json'

function collectKeys(value: unknown, prefix = ''): string[] {
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, child]) =>
      collectKeys(child, prefix ? `${prefix}.${key}` : key)
    )
  }
  return [prefix]
}

function getPlaceholders(value: unknown, path: string): string[] {
  const text = path
    .split('.')
    .reduce<unknown>(
      (node, key) => (node as Record<string, unknown>)?.[key],
      value
    )
  return (
    String(text)
      .match(/{{\w+}}/g)
      ?.sort() ?? []
  )
}

describe('Configuration Wizard translations', () => {
  const wizardOrgKeys = collectKeys(enOrg.configurationWizard).sort()

  it.each([
    ['es-ES', esOrg, esCommon],
    ['fr-FR', frOrg, frCommon],
    ['it-IT', itOrg, itCommon],
  ])(
    '%s defines nav.configurationWizard and matching organization.configurationWizard keys and placeholders',
    (_locale, orgCatalogue, commonCatalogue) => {
      expect(typeof enCommon.nav.configurationWizard).toBe('string')
      expect(enCommon.nav.configurationWizard.trim()).not.toBe('')
      expect(typeof commonCatalogue.nav.configurationWizard).toBe('string')
      expect(commonCatalogue.nav.configurationWizard.trim()).not.toBe('')

      expect(
        collectKeys((orgCatalogue as typeof enOrg).configurationWizard).sort()
      ).toEqual(wizardOrgKeys)

      for (const path of wizardOrgKeys) {
        expect(
          getPlaceholders(
            (orgCatalogue as typeof enOrg).configurationWizard,
            path
          ),
          path
        ).toEqual(getPlaceholders(enOrg.configurationWizard, path))
      }
    }
  )
})
