/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/** What the Bulk Loan Reassignment form holds when it is submitted */
export type ReassignmentForm = {
  fromLoanOfficerId: string
  toLoanOfficerId: string
  assignmentDate: string
  selectedLoans: number[]
}

/**
 * The body of POST /loans/loanreassignment. Fineract reads `loans` as a
 * JSON array of loan ids, the same as the Angular web app sends.
 */
export const buildReassignmentPayload = (form: ReassignmentForm) =>
  JSON.stringify({
    fromLoanOfficerId: Number(form.fromLoanOfficerId),
    toLoanOfficerId: Number(form.toLoanOfficerId),
    assignmentDate: form.assignmentDate,
    locale: 'en',
    dateFormat: 'yyyy-MM-dd',
    loans: form.selectedLoans,
  })

/**
 * The form after one field changes. A new office or source officer loads a
 * different loan list, so loans picked from the old list are dropped.
 */
export const applyFieldChange = <
  T extends {
    selectedLoans: number[]
    fromLoanOfficerId?: string
    toLoanOfficerId?: string
  },
>(
  form: T,
  field: string,
  value: string
): T => ({
  ...form,
  [field]: value,
  ...(field === 'officeId'
    ? { fromLoanOfficerId: '', toLoanOfficerId: '', selectedLoans: [] }
    : {}),
  ...(field === 'fromLoanOfficerId'
    ? {
        selectedLoans: [],
        ...(value && form.toLoanOfficerId === value
          ? { toLoanOfficerId: '' }
          : {}),
      }
    : {}),
})
