/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDate } from '@/lib/date-utils'
import { composeMobileNumber } from '@/lib/country-calling-codes'
import type {
  ClientAddressInput,
  ClientFamilyMemberInput,
  ClientFormState,
  ExtendedClientTemplate,
} from '@/pages/clients/types'
import {
  LEGAL_FORM_ENTITY,
  codeValueName,
  describeAddress,
} from './client-form'

interface ClientPreviewStepProps {
  form: ClientFormState
  familyMembers: ClientFamilyMemberInput[]
  /** Undefined when addresses are turned off */
  addresses?: ClientAddressInput[]
  template: ExtendedClientTemplate
}

const Section = ({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) => (
  <section className="flex flex-col gap-3">
    <h3 className="text-base font-semibold text-[#2081C3]">{title}</h3>
    {children}
  </section>
)

/** Label and value rows; a row with no value is left out */
const Details = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-sm">
    {rows
      .filter(
        ([, value]) => value !== undefined && value !== '' && value !== null
      )
      .map(([label, value]) => (
        <div key={label} className="flex gap-2">
          <dt className="w-1/2 text-muted-foreground">{label}</dt>
          <dd className="w-1/2 font-medium break-words">{value}</dd>
        </div>
      ))}
  </dl>
)

/** What will be created, to check before submitting */
const ClientPreviewStep = ({
  form,
  familyMembers,
  addresses,
  template,
}: ClientPreviewStepProps) => {
  const { t } = useTranslation('clients')
  const { t: tc } = useTranslation('common')
  const isEntity = form.legalFormId === LEGAL_FORM_ENTITY
  const entity = form.clientNonPersonDetails ?? {}
  const yesNo = (value?: boolean) =>
    value ? tc('actions.yes') : tc('actions.no')
  const date = (value?: string) => (value ? formatDate(value) : undefined)

  const office = Array.from(template.officeOptions ?? []).find(
    o => o.id === form.officeId
  )?.name
  const staff = Array.from(template.staffOptions ?? []).find(
    s => s.id === form.staffId
  )?.displayName
  const savingsProduct = template.savingProductOptions?.find(
    p => p.id === form.savingsProductId
  )?.name
  // As it will be stored: the dialing code joined to the number
  const mobile = composeMobileNumber(form.mobileNoCountryCode, form.mobileNo)

  const general: [string, ReactNode][] = [
    [t('form.labelOffice'), office],
    [
      t('form.labelLegalForm'),
      isEntity ? t('form.legalFormEntity') : t('form.legalFormPerson'),
    ],
    [t('form.labelExternalId'), form.externalId],
    ...(isEntity
      ? ([
          [t('form.labelEntityName'), form.fullname],
          [t('form.labelIncorporationDate'), date(form.dateOfBirth)],
          [
            t('form.labelConstitution'),
            codeValueName(
              template.clientNonPersonConstitutionOptions,
              entity.constitutionId
            ),
          ],
          [
            t('form.labelMainBusinessLine'),
            codeValueName(
              template.clientNonPersonMainBusinessLineOptions,
              entity.mainBusinessLineId
            ),
          ],
          [
            t('form.labelIncorporationValidityTillDate'),
            date(entity.incorpValidityTillDate),
          ],
          [t('form.labelIncorporationNumber'), entity.incorpNumber],
          [t('form.labelRemarks'), entity.remarks],
        ] as [string, ReactNode][])
      : ([
          [t('form.labelFirstName'), form.firstname],
          [t('form.labelMiddleName'), form.middlename],
          [t('form.labelLastName'), form.lastname],
          [t('form.labelDateOfBirth'), date(form.dateOfBirth)],
          [
            t('form.labelGender'),
            codeValueName(template.genderOptions, form.genderId),
          ],
          [t('form.labelIsStaff'), yesNo(form.isStaff)],
        ] as [string, ReactNode][])),
    [t('form.labelStaff'), staff],
    [t('form.labelMobileNo'), mobile],
    [t('form.labelEmailAddress'), form.emailAddress],
    [
      t('form.labelClientType'),
      codeValueName(template.clientTypeOptions, form.clientTypeId),
    ],
    [
      t('form.labelClientClassification'),
      codeValueName(
        template.clientClassificationOptions,
        form.clientClassificationId
      ),
    ],
    [t('form.labelSubmittedOn'), date(form.submittedOnDate)],
    [t('form.labelActive'), yesNo(form.active)],
    [t('form.labelActivationDate'), date(form.activationDate)],
    [t('form.labelOpenSavingsAccount'), yesNo(form.addSavings)],
    [t('form.labelSavingsProduct'), form.addSavings ? savingsProduct : ''],
  ]

  const options = template.familyMemberOptions
  const addressTemplate = template.address?.[0]

  return (
    <div className="flex flex-col gap-8">
      <Section title={t('form.stepGeneral')}>
        <Details rows={general} />
      </Section>

      <Section title={t('familyMembers.heading')}>
        {familyMembers.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t('form.noFamilyMembers')}
          </p>
        ) : (
          familyMembers.map((member, index) => (
            <div key={index} className="rounded-md border p-4">
              <Details
                rows={[
                  [t('form.labelFirstName'), member.firstName],
                  [t('form.labelMiddleName'), member.middleName],
                  [t('form.labelLastName'), member.lastName],
                  [
                    t('familyMembers.columnRelationship'),
                    codeValueName(
                      options?.relationshipIdOptions,
                      member.relationshipId
                    ),
                  ],
                  [
                    t('familyMembers.columnGender'),
                    codeValueName(options?.genderIdOptions, member.genderId),
                  ],
                  [
                    t('form.labelProfession'),
                    codeValueName(
                      options?.professionIdOptions,
                      member.professionId
                    ),
                  ],
                  [
                    t('form.labelMaritalStatus'),
                    codeValueName(
                      options?.maritalStatusIdOptions,
                      member.maritalStatusId
                    ),
                  ],
                  [t('form.labelQualification'), member.qualification],
                  [t('form.labelDateOfBirth'), date(member.dateOfBirth)],
                  [t('form.labelAge'), member.age],
                  [
                    t('familyMembers.columnIsDependent'),
                    yesNo(member.isDependent),
                  ],
                ]}
              />
            </div>
          ))
        )}
      </Section>

      {addresses && (
        <Section title={t('view.tabs.address')}>
          {addresses.map((address, index) => {
            const { type, text } = describeAddress(address, addressTemplate)
            return (
              <div key={index} className="rounded-md border p-4 text-sm">
                <p className="font-medium">
                  {type}
                  {' · '}
                  {address.isActive
                    ? t('form.labelAddressActive')
                    : t('form.labelAddressInactive')}
                </p>
                <p className="text-muted-foreground">{text}</p>
              </div>
            )
          })}
        </Section>
      )}
    </div>
  )
}

export default ClientPreviewStep
