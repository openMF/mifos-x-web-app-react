/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { CaretRightIcon, TreeStructureIcon } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { CodeBlock, type CustomRendererProps } from 'streamdown'

type StructuredValue =
  | string
  | number
  | boolean
  | null
  | StructuredValue[]
  | {
      [field: string]: StructuredValue
    }

function fieldLabel(field: string) {
  const label = field
    .replace(/^(first|middle|last)name$/, '$1 name')
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/[_-]/g, ' ')
  return label.charAt(0).toUpperCase() + label.slice(1)
}

function RecordFields({ value }: { value: StructuredValue }) {
  const { t } = useTranslation('copilot')
  if (value === null) return <span className="text-muted-foreground">—</span>
  if (typeof value !== 'object') return <>{String(value)}</>

  const list = Array.isArray(value)
  const entries = Object.entries(value)
  if (!entries.length) {
    return <span className="text-muted-foreground">{t('record.empty')}</span>
  }

  return (
    <dl className="m-0 divide-y divide-border">
      {entries.map(([field, item]) => {
        const label = list ? Number(field) + 1 : fieldLabel(field)
        const nested = item !== null && typeof item === 'object'
        return (
          <div
            key={field}
            className={
              nested
                ? 'px-3 py-2'
                : 'grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2 px-3 py-2 [overflow-wrap:anywhere]'
            }
          >
            {nested ? (
              <>
                <dt className="sr-only">{label}</dt>
                <dd>
                  <details className="group/field">
                    <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-sm font-medium text-foreground [&::-webkit-details-marker]:hidden">
                      <CaretRightIcon
                        weight="bold"
                        aria-hidden="true"
                        className="size-3.5 shrink-0 group-open/field:rotate-90"
                      />
                      <span className="[overflow-wrap:anywhere]">{label}</span>
                      <span className="ms-auto shrink-0 text-xs text-muted-foreground">
                        {Object.keys(item).length}
                      </span>
                    </summary>
                    <div className="mt-2 rounded-md border bg-background">
                      <RecordFields value={item} />
                    </div>
                  </details>
                </dd>
              </>
            ) : (
              <>
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="whitespace-pre-wrap font-medium">
                  <RecordFields value={item} />
                </dd>
              </>
            )}
          </div>
        )
      })}
    </dl>
  )
}

/** Render complete JSON fences as fields while keeping malformed code readable. */
export function RecordDetails({
  code,
  isIncomplete,
  language,
}: CustomRendererProps) {
  const { t } = useTranslation('copilot')
  if (isIncomplete) {
    return (
      <p className="text-sm text-muted-foreground">{t('record.loading')}</p>
    )
  }

  let value: StructuredValue
  try {
    value = JSON.parse(code)
    // Scan the original tokens. JSON.parse has already rounded unsafe integers,
    // and numeric text inside a JSON string is safe as-is.
    const tokens = code.matchAll(
      /"(?:[^"\\]|\\[\s\S])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g
    )
    for (const [token] of tokens) {
      if (token.startsWith('"')) continue
      const number = Number(token)
      if (
        !Number.isFinite(number) ||
        (Number.isInteger(number) && !Number.isSafeInteger(number))
      ) {
        return <CodeBlock code={code} language={language} />
      }
    }
  } catch {
    return <CodeBlock code={code} language={language} />
  }
  return (
    <div className="overflow-hidden rounded-xl border bg-card text-xs text-card-foreground">
      <div className="flex items-center gap-2 border-b bg-muted/60 px-3 py-2 font-semibold">
        <span className="grid size-7 shrink-0 place-items-center rounded-md bg-sky-100 text-sky-900 dark:bg-sky-400/15 dark:text-sky-200">
          <TreeStructureIcon
            weight="duotone"
            aria-hidden="true"
            className="size-4"
          />
        </span>
        {t('record.title')}
      </div>
      {value !== null && typeof value === 'object' ? (
        <RecordFields value={value} />
      ) : (
        <div className="px-3 py-2 whitespace-pre-wrap [overflow-wrap:anywhere]">
          <RecordFields value={value} />
        </div>
      )}
    </div>
  )
}
