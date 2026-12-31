/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, expect, it } from 'vitest'

import { buildOfficeTree, collectOfficeIds } from '../office-tree'

describe('buildOfficeTree', () => {
  it('nests offices under their parent, sorted by name', () => {
    const tree = buildOfficeTree([
      { id: 3, name: 'Zeta', parentId: 1 },
      { id: 1, name: 'Head Office' },
      { id: 2, name: 'Alpha', parentId: 1 },
    ])

    expect(tree.map(node => node.name)).toEqual(['Head Office'])
    expect(tree[0].children.map(node => node.name)).toEqual(['Alpha', 'Zeta'])
  })

  it('starts the tree at a branch when the head office is not in the list', () => {
    const tree = buildOfficeTree([
      { id: 2, name: 'Branch', parentId: 1 },
      { id: 4, name: 'Sub-branch', parentId: 2 },
    ])

    expect(tree.map(node => node.name)).toEqual(['Branch'])
    expect(tree[0].children.map(node => node.name)).toEqual(['Sub-branch'])
  })
})

describe('collectOfficeIds', () => {
  it('lists an office and every office below it', () => {
    const [root] = buildOfficeTree([
      { id: 1, name: 'Head Office' },
      { id: 2, name: 'Branch', parentId: 1 },
      { id: 3, name: 'Sub-branch', parentId: 2 },
    ])

    expect(collectOfficeIds(root)).toEqual([1, 2, 3])
  })
})
