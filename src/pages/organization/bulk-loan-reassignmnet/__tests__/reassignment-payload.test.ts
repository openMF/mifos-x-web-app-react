/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { describe, expect, it } from 'vitest'

import {
  applyFieldChange,
  buildReassignmentPayload,
} from '../reassignment-payload'

describe('buildReassignmentPayload', () => {
  const form = {
    fromLoanOfficerId: '3',
    toLoanOfficerId: '7',
    assignmentDate: '2026-11-30',
    selectedLoans: [12, 15],
  }

  it('sends the selected loans as an array of loan ids', () => {
    const body = JSON.parse(buildReassignmentPayload(form))

    expect(body.loans).toEqual([12, 15])
  })

  it('sends the officers as numbers with the date, locale and format', () => {
    expect(JSON.parse(buildReassignmentPayload(form))).toEqual({
      fromLoanOfficerId: 3,
      toLoanOfficerId: 7,
      assignmentDate: '2026-11-30',
      locale: 'en',
      dateFormat: 'yyyy-MM-dd',
      loans: [12, 15],
    })
  })
})

describe('applyFieldChange', () => {
  const form = {
    officeId: '1',
    fromLoanOfficerId: '3',
    toLoanOfficerId: '7',
    assignmentDate: '2026-11-30',
    selectedLoans: [12, 15],
  }

  it.each(['officeId', 'fromLoanOfficerId'])(
    'drops the picked loans when %s changes',
    field => {
      const next = applyFieldChange(form, field, '9')

      expect(next.selectedLoans).toEqual([])
      expect(next[field as keyof typeof next]).toBe('9')
    }
  )

  it.each(['toLoanOfficerId', 'assignmentDate'])(
    'keeps the picked loans when %s changes',
    field => {
      expect(applyFieldChange(form, field, '9').selectedLoans).toEqual([12, 15])
    }
  )

  it('clears toLoanOfficerId when fromLoanOfficerId is changed to the same officer', () => {
    const next = applyFieldChange(form, 'fromLoanOfficerId', '7')

    expect(next.fromLoanOfficerId).toBe('7')
    expect(next.toLoanOfficerId).toBe('')
    expect(next.selectedLoans).toEqual([])
  })

  it('keeps toLoanOfficerId when fromLoanOfficerId changes to a different officer', () => {
    const next = applyFieldChange(form, 'fromLoanOfficerId', '9')

    expect(next.fromLoanOfficerId).toBe('9')
    expect(next.toLoanOfficerId).toBe('7')
  })

  it('clears selected officers when officeId changes', () => {
    const next = applyFieldChange(form, 'officeId', '2')

    expect(next.officeId).toBe('2')
    expect(next.fromLoanOfficerId).toBe('')
    expect(next.toLoanOfficerId).toBe('')
    expect(next.selectedLoans).toEqual([])
  })
})
