/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'
import type { FormState } from '../config/formState'
import { initialStateFor, type TemplateProfile } from '../config/profiles'
import { SEMI_MONTHLY_FREQUENCY_TYPE } from '../config/semiMonthly'
import { TEMPLATE_STEPS } from '../config/steps'
import { visibleFields } from '../wizard/selectors'
// What the Angular wizard's own visibleFields shows on each field step, per
// template, on its default form and on a semi-monthly one
import angularFieldSets from './fixtures/visible-fields.json'

const fieldSets = (profile: TemplateProfile, form: FormState) =>
  Object.fromEntries(
    TEMPLATE_STEPS.filter(step => step.kind === 'fields').map(step => [
      step.id,
      visibleFields(step, form, profile).map(field => field.key),
    ])
  )

describe('the fields each template shows', () => {
  it.each(['personal', 'twoWheeler'] as const)(
    'are the Angular %s template’s, in its order',
    profile => {
      const form = initialStateFor(profile)

      expect({
        default: fieldSets(profile, form),
        semiMonthly: fieldSets(profile, {
          ...form,
          repaymentFrequencyType: SEMI_MONTHLY_FREQUENCY_TYPE,
        }),
      }).toEqual(angularFieldSets[profile])
    }
  )
})

describe('TEMPLATE_STEPS', () => {
  it('gives every select its options, either listed or from the template', () => {
    const selects = TEMPLATE_STEPS.flatMap(step => step.fields).filter(
      field => field.type === 'select'
    )

    expect(
      selects.filter(
        field => !field.optionsFrom && !(field.options && field.options.length)
      )
    ).toEqual([])
  })

  it('uses unique step ids', () => {
    const ids = TEMPLATE_STEPS.map(step => step.id)

    expect(new Set(ids).size).toBe(ids.length)
  })
})
