/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useState, type Dispatch } from 'react'

import type { GetLoanProductsTemplateResponse } from '@/fineract-api'
import type { FormKey, FormState } from '../config/formState'
import type { TemplateProfile } from '../config/profiles'
import type { TemplateStep } from '../config/steps'
import { fieldError, fieldOptions, isLocked, visibleFields } from './selectors'
import TemplateField from './TemplateField'
import { useWizardText } from './useWizardText'
import type { WizardAction } from './wizardReducer'

interface FieldsStepProps {
  profile: TemplateProfile
  step: TemplateStep
  form: FormState
  dispatch: Dispatch<WizardAction>
  template: GetLoanProductsTemplateResponse
  /** Every error shows, touched or not: the step was left or Create tried. */
  showErrors: boolean
}

/**
 * A step made of template fields. A field shows its error once it loses
 * focus, or as soon as the whole step shows its errors.
 */
const FieldsStep = ({
  profile,
  step,
  form,
  dispatch,
  template,
  showErrors,
}: FieldsStepProps) => {
  const text = useWizardText(template)
  // Which fields lost focus; only decides when an error shows
  const [touched, setTouched] = useState<ReadonlySet<FormKey>>(new Set())

  return (
    <div className="grid grid-cols-1 gap-x-6 gap-y-5 md:grid-cols-2">
      {visibleFields(step, form, profile).map(field => {
        const error = fieldError(field, form)
        const shown = error && (showErrors || touched.has(field.key))
        return (
          <TemplateField
            key={field.key}
            field={field}
            value={form[field.key]}
            onChange={value =>
              dispatch({ type: 'setField', key: field.key, value })
            }
            label={text.label(field)}
            options={fieldOptions(field, form, template)}
            optionLabel={value => text.optionLabel(field, value)}
            hint={text.hint(field, form)}
            error={shown ? text.errorText(field, error, form) : null}
            locked={isLocked(field, form)}
            onBlur={() => setTouched(prev => new Set(prev).add(field.key))}
          />
        )
      })}
    </div>
  )
}

export default FieldsStep
