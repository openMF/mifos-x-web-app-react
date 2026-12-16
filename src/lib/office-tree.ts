/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { GetOfficesResponse } from '@/fineract-api'

/** Fineract sends the parent office; the generated type leaves it out (ISSUES.md) */
export type OfficeWithParent = GetOfficesResponse & {
  parentId?: number | null
  parentName?: string | null
}

export interface OfficeNode extends OfficeWithParent {
  id: number
  children: OfficeNode[]
}

/**
 * Nests the flat office list by parentId, children sorted by name, as the
 * Angular web app's tree view does. Offices whose parent is not in the list
 * are roots, so a user who only sees a branch still gets a tree.
 */
export const buildOfficeTree = (offices: OfficeWithParent[]): OfficeNode[] => {
  const nodes = new Map<number, OfficeNode>()
  offices.forEach(office => {
    if (office.id !== undefined)
      nodes.set(office.id, { ...office, id: office.id, children: [] })
  })
  const roots: OfficeNode[] = []
  nodes.forEach(node => {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined
    if (parent) {
      parent.children.push(node)
    } else {
      roots.push(node)
    }
  })
  const byName = (a: OfficeNode, b: OfficeNode) =>
    (a.name ?? '').localeCompare(b.name ?? '')
  nodes.forEach(node => node.children.sort(byName))
  return roots.sort(byName)
}

/** The ids of an office and every office below it */
export const collectOfficeIds = (node: OfficeNode): number[] => [
  node.id,
  ...node.children.flatMap(collectOfficeIds),
]
