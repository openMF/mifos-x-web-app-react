/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
export const ORGANIZATION_WIZARD_STEPS = [
  {
    id: 'offices',
    order: 1,
    routeSegment: 'offices',
    path: '/configuration-wizard/offices',
    requiresOffices: true,
    supportsCreateAnother: true,
    requiredPermissions: ['READ_OFFICE', 'CREATE_OFFICE'],
    titleKey: 'configurationWizard.steps.offices.title',
    formTitleKey: 'configurationWizard.steps.offices.formTitle',
    descriptionKey: 'configurationWizard.steps.offices.description',
  },
  {
    id: 'currencies',
    order: 2,
    routeSegment: 'currencies',
    path: '/configuration-wizard/currencies',
    requiresOffices: false,
    supportsCreateAnother: false,
    requiredPermissions: ['READ_CURRENCY', 'UPDATE_CURRENCY'],
    titleKey: 'configurationWizard.steps.currencies.title',
    formTitleKey: 'configurationWizard.steps.currencies.formTitle',
    descriptionKey: 'configurationWizard.steps.currencies.description',
  },
  {
    id: 'holidays',
    order: 3,
    routeSegment: 'holidays',
    path: '/configuration-wizard/holidays',
    requiresOffices: true,
    supportsCreateAnother: true,
    requiredPermissions: ['READ_OFFICE', 'CREATE_HOLIDAY'],
    titleKey: 'configurationWizard.steps.holidays.title',
    formTitleKey: 'configurationWizard.steps.holidays.formTitle',
    descriptionKey: 'configurationWizard.steps.holidays.description',
  },
  {
    id: 'employees',
    order: 4,
    routeSegment: 'employees',
    path: '/configuration-wizard/employees',
    requiresOffices: true,
    supportsCreateAnother: true,
    requiredPermissions: ['READ_OFFICE', 'CREATE_STAFF'],
    titleKey: 'configurationWizard.steps.employees.title',
    formTitleKey: 'configurationWizard.steps.employees.formTitle',
    descriptionKey: 'configurationWizard.steps.employees.description',
  },
  {
    id: 'working-days',
    order: 5,
    routeSegment: 'working-days',
    path: '/configuration-wizard/working-days',
    requiresOffices: false,
    supportsCreateAnother: false,
    requiredPermissions: ['READ_WORKINGDAYS', 'UPDATE_WORKINGDAYS'],
    titleKey: 'configurationWizard.steps.workingDays.title',
    formTitleKey: 'configurationWizard.steps.workingDays.formTitle',
    descriptionKey: 'configurationWizard.steps.workingDays.description',
  },
] as const

export type OrganizationWizardStep = (typeof ORGANIZATION_WIZARD_STEPS)[number]

export const findWizardStepBySegment = (
  segment?: string
): OrganizationWizardStep | undefined =>
  ORGANIZATION_WIZARD_STEPS.find(step => step.routeSegment === segment)
