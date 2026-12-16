/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronRight, Search } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import {
  buildOfficeTree,
  collectOfficeIds,
  type OfficeNode,
  type OfficeWithParent,
} from '@/lib/office-tree'

interface OfficeTreePickerProps {
  offices: OfficeWithParent[]
  selected: number[]
  onChange: (selected: number[]) => void
  loading?: boolean
  /** The offices could not be loaded */
  loadFailed?: boolean
  onRetry?: () => void
  error?: string
}

const flattenTree = (nodes: OfficeNode[]): OfficeNode[] =>
  nodes.flatMap(node => [node, ...flattenTree(node.children)])

const officeMatches = (node: OfficeNode, query: string) =>
  !query ||
  (node.name ?? '').toLowerCase().includes(query) ||
  (node.externalId ?? '').toLowerCase().includes(query)

/** Offices that match the search, and the offices above them */
const findVisibleIds = (tree: OfficeNode[], query: string) => {
  const visible = new Set<number>()
  const visit = (node: OfficeNode): boolean => {
    const childVisible = node.children.map(visit).some(Boolean)
    const show = childVisible || officeMatches(node, query)
    if (show) visible.add(node.id)
    return show
  }
  tree.forEach(visit)
  return visible
}

/**
 * Picks offices from the office hierarchy. Selecting an office also selects
 * the offices below it; a parent shows a partly checked box when only some
 * of them are selected.
 */
const OfficeTreePicker = ({
  offices,
  selected,
  onChange,
  loading = false,
  loadFailed = false,
  onRetry,
  error,
}: OfficeTreePickerProps) => {
  const { t } = useTranslation('organization')
  const baseId = useId()
  const labelId = `${baseId}-label`
  const noteId = `${baseId}-note`
  const selectedId = `${baseId}-selected`
  const errorId = `${baseId}-error`

  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set())

  const tree = useMemo(() => buildOfficeTree(offices), [offices])
  const allNodes = useMemo(() => flattenTree(tree), [tree])
  const subtreeIds = useMemo(
    () => new Map(allNodes.map(node => [node.id, collectOfficeIds(node)])),
    [allNodes]
  )
  const selectedSet = useMemo(() => new Set(selected), [selected])

  const normalizedQuery = query.trim().toLowerCase()
  const visibleIds = useMemo(
    () => findVisibleIds(tree, normalizedQuery),
    [tree, normalizedQuery]
  )
  // Select All and Clear act on the offices the search matches
  const targetIds = allNodes
    .filter(node => officeMatches(node, normalizedQuery))
    .map(node => node.id)
  const parentIds = allNodes
    .filter(node => node.children.length > 0)
    .map(node => node.id)
  const selectedNodes = allNodes.filter(node => selectedSet.has(node.id))

  // keep the order of the tree, so the selection reads the same every time
  const commit = (next: Set<number>) =>
    onChange(allNodes.map(node => node.id).filter(id => next.has(id)))

  const checkState = (node: OfficeNode): boolean | 'indeterminate' => {
    const ids = subtreeIds.get(node.id) ?? [node.id]
    const count = ids.filter(id => selectedSet.has(id)).length
    if (count === 0) return false
    return count === ids.length ? true : 'indeterminate'
  }

  const toggleOffice = (node: OfficeNode) => {
    const ids = subtreeIds.get(node.id) ?? [node.id]
    const next = new Set(selectedSet)
    if (checkState(node) === true) ids.forEach(id => next.delete(id))
    else ids.forEach(id => next.add(id))
    commit(next)
  }

  const selectAll = () => commit(new Set([...selectedSet, ...targetIds]))
  const clear = () => {
    const next = new Set(selectedSet)
    targetIds.forEach(id => next.delete(id))
    commit(next)
  }

  const handleSearch = (value: string) => {
    setQuery(value)
    const nextQuery = value.trim().toLowerCase()
    if (!nextQuery) return
    // open the branches that hold a match
    const visible = findVisibleIds(tree, nextQuery)
    setCollapsed(
      prev =>
        new Set(
          [...prev].filter(
            id =>
              !allNodes
                .find(node => node.id === id)
                ?.children.some(child => visible.has(child.id))
          )
        )
    )
  }

  const toggleBranch = (id: number) =>
    setCollapsed(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const renderNode = (node: OfficeNode) => {
    const children = node.children.filter(child => visibleIds.has(child.id))
    const hasChildren = children.length > 0
    const isOpen = hasChildren && !collapsed.has(node.id)
    const state = checkState(node)
    const checkboxId = `${baseId}-office-${node.id}`
    return (
      <li key={node.id}>
        <div
          className={cn(
            'flex items-center gap-2 rounded-md py-1.5 pr-2 transition-colors',
            state === true
              ? 'bg-blue-50 dark:bg-blue-950/40'
              : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
          )}
        >
          {hasChildren ? (
            <button
              type="button"
              aria-label={t(
                isOpen ? 'offices.collapseOffice' : 'offices.expandOffice',
                { name: node.name }
              )}
              aria-expanded={isOpen}
              className="shrink-0 rounded p-1 text-zinc-500 hover:bg-zinc-200 dark:text-zinc-400 dark:hover:bg-zinc-700"
              onClick={() => toggleBranch(node.id)}
            >
              {isOpen ? (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          ) : (
            <span className="inline-block w-6 shrink-0" aria-hidden="true" />
          )}
          <Checkbox
            id={checkboxId}
            checked={state}
            onCheckedChange={() => toggleOffice(node)}
          />
          <label
            htmlFor={checkboxId}
            className="flex min-w-0 flex-1 cursor-pointer select-none flex-wrap items-center gap-x-2 gap-y-1"
          >
            <span className="font-medium text-zinc-800 dark:text-zinc-100">
              {node.name || t('offices.unnamedOffice')}
            </span>
            {node.externalId && (
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                {node.externalId}
              </span>
            )}
            {!node.parentId && (
              <span className="rounded bg-[#1074b9]/10 px-1.5 py-0.5 text-xs font-medium text-[#1074b9] dark:bg-sky-400/15 dark:text-sky-300">
                {t('officePicker.headOffice')}
              </span>
            )}
            {node.children.length > 0 && (
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                {t('officePicker.subOffices', { count: node.children.length })}
              </span>
            )}
          </label>
        </div>
        {isOpen && (
          <ul className="ml-3 border-l border-zinc-200 pl-3 dark:border-zinc-700">
            {children.map(renderNode)}
          </ul>
        )}
      </li>
    )
  }

  const visibleRoots = tree.filter(node => visibleIds.has(node.id))

  let body
  if (loading) {
    body = (
      <p className="px-2 py-3 text-sm text-zinc-500">
        {t('officePicker.loading')}
      </p>
    )
  } else if (loadFailed) {
    body = (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-2 px-2 py-3"
      >
        <p className="text-sm text-destructive">
          {t('officePicker.loadFailed')}
        </p>
        {onRetry && (
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            {t('officePicker.retry')}
          </Button>
        )}
      </div>
    )
  } else if (allNodes.length === 0) {
    body = (
      <p className="px-2 py-3 text-sm text-zinc-500">
        {t('offices.messages.noOffices')}
      </p>
    )
  } else if (visibleRoots.length === 0) {
    body = (
      <p className="px-2 py-3 text-sm text-zinc-500">
        {t('officePicker.noMatches', { query: query.trim() })}
      </p>
    )
  } else {
    body = <ul>{visibleRoots.map(renderNode)}</ul>
  }

  return (
    <div
      role="group"
      aria-labelledby={labelId}
      className="space-y-2"
      aria-describedby={error ? `${noteId} ${errorId}` : noteId}
      aria-invalid={error ? true : undefined}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span id={labelId} className="text-sm font-medium leading-none">
          {t('officePicker.title')}*
        </span>
        <span
          className="text-sm text-zinc-500 dark:text-zinc-400"
          aria-live="polite"
        >
          {t('officePicker.selectedCount', {
            selected: selectedNodes.length,
            total: allNodes.length,
          })}
        </span>
      </div>
      <p id={noteId} className="text-sm text-zinc-500 dark:text-zinc-400">
        {t('officePicker.cascadeNote')}
      </p>

      <div
        className={cn(
          'rounded-md border border-zinc-200 dark:border-zinc-700',
          error && 'border-destructive dark:border-destructive'
        )}
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 p-3 dark:border-zinc-700">
          <div className="relative min-w-[12rem] flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={query}
              onChange={e => handleSearch(e.target.value)}
              // Enter would otherwise submit the surrounding form
              onKeyDown={e => {
                if (e.key === 'Enter') e.preventDefault()
              }}
              placeholder={t('officePicker.searchPlaceholder')}
              aria-label={t('officePicker.searchLabel')}
              className="pl-8"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={selectAll}
            disabled={targetIds.every(id => selectedSet.has(id))}
          >
            {t('officePicker.selectAll')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={clear}
            disabled={!targetIds.some(id => selectedSet.has(id))}
          >
            {t('officePicker.clear')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setCollapsed(new Set())}
            disabled={parentIds.length === 0}
          >
            {t('offices.expandAll')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setCollapsed(new Set(parentIds))}
            disabled={parentIds.length === 0}
          >
            {t('offices.collapseAll')}
          </Button>
        </div>
        <div className="max-h-80 overflow-y-auto p-2">{body}</div>
        {/* a partly checked parent doesn't say if it is selected itself */}
        {selectedNodes.length > 0 && (
          <div className="space-y-2 border-t border-zinc-200 p-3 dark:border-zinc-700">
            <p
              id={selectedId}
              className="text-sm font-medium text-zinc-800 dark:text-zinc-100"
            >
              {t('officePicker.selectedOffices')}
            </p>
            <ul
              aria-labelledby={selectedId}
              className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto"
            >
              {selectedNodes.map(node => (
                <li
                  key={node.id}
                  className="rounded bg-zinc-100 px-2 py-0.5 text-sm text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100"
                >
                  {node.name || t('offices.unnamedOffice')}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {error && (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

export default OfficeTreePicker
