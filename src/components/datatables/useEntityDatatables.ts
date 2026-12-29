/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'

import { fetchDatatablesFor, formatDatatableLabel } from '@/lib/datatables-api'

export interface EntityDatatable {
  /** The registered name, as it goes into the route. */
  name: string
  /** The name made readable, for a tab or heading. */
  label: string
  /** `Person` or `Entity` when a client table applies to one kind only. */
  entitySubType?: string
}

export interface EntityDatatablesState {
  datatables: EntityDatatable[]
  /**
   * The list for this application table has arrived (or failed). Until then
   * an empty list means "not known yet", not "none registered".
   */
  loaded: boolean
}

/**
 * The data tables registered against an application table, e.g. `m_client`,
 * and whether that list has loaded.
 *
 * A failure resolves to an empty list rather than propagating: these drive
 * extra tabs on an entity view, and losing them should not take the rest of
 * the tab bar down with them.
 */
export const useEntityDatatablesState = (
  apptable: string
): EntityDatatablesState => {
  // Kept with the application table it was loaded for, so another table's
  // list never counts as loaded for this one
  const [state, setState] = useState<{
    apptable?: string
    datatables: EntityDatatable[]
  }>({ datatables: [] })

  useEffect(() => {
    let active = true

    fetchDatatablesFor(apptable)
      .then(tables => {
        if (!active) return
        setState({
          apptable,
          datatables: tables.flatMap(
            ({ registeredTableName: name, entitySubType }) =>
              name
                ? [
                    {
                      name,
                      label: formatDatatableLabel(name),
                      entitySubType: entitySubType || undefined,
                    },
                  ]
                : []
          ),
        })
      })
      .catch(error => {
        console.error(`Failed to load data tables for ${apptable}`, error)
        if (active) setState({ apptable, datatables: [] })
      })

    return () => {
      active = false
    }
  }, [apptable])

  return state.apptable === apptable
    ? { datatables: state.datatables, loaded: true }
    : { datatables: [], loaded: false }
}

/** The data tables registered against an application table, e.g. `m_client`. */
export const useEntityDatatables = (apptable: string): EntityDatatable[] =>
  useEntityDatatablesState(apptable).datatables

export default useEntityDatatables
