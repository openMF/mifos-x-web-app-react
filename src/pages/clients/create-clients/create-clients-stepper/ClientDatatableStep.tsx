/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import DatatableFormField from '@/components/datatables/DatatableFormField'
import type { DatatableValues } from '@/lib/datatable-entry-values'
import { editableColumns } from '@/lib/datatables-api'
import type { ClientTemplateDatatable } from '@/pages/clients/types'

interface ClientDatatableStepProps {
  datatable: ClientTemplateDatatable
  values: DatatableValues
  onChange: (values: DatatableValues) => void
}

/**
 * One client data table's entry, saved with the client. A table with required
 * columns has to be filled in here: Fineract rejects a client without it.
 */
const ClientDatatableStep = ({
  datatable,
  values,
  onChange,
}: ClientDatatableStepProps) => (
  <div className="flex flex-wrap gap-6">
    {editableColumns(datatable.columnHeaderData ?? []).map(header => {
      const name = header.columnName as string
      return (
        <div key={name} className="w-full md:w-[48%]">
          <DatatableFormField
            header={header}
            value={values[name] ?? ''}
            onChange={value => onChange({ ...values, [name]: value })}
          />
        </div>
      )
    })}
  </div>
)

export default ClientDatatableStep
