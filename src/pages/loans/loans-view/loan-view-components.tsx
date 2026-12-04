/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import type { ReactNode } from 'react'

import { AppBreadCrumbs } from '@/components/custom/breadcrumbs/AppBreadCrumbs'
import { useAccountBreadcrumbs } from '@/components/custom/breadcrumbs/accountBreadcrumbs'

/** The card the loan action pages sit in, with the breadcrumbs above it */
export const LoanActionLayout = ({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) => {
  const breadcrumbs = useAccountBreadcrumbs({ actionLabel: title })
  return (
    <div className="min-h-screen px-6 py-10 bg-gray-50 dark:bg-zinc-900">
      <AppBreadCrumbs items={breadcrumbs} />
      <div className="bg-white dark:bg-zinc-800 shadow-md rounded-lg p-8 max-w-3xl mx-auto">
        <h2 className="text-2xl font-semibold mb-6">{title}</h2>
        <div className="space-y-6">{children}</div>
      </div>
    </div>
  )
}

export const TabMessage = ({ children }: { children: ReactNode }) => (
  <p className="py-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
    {children}
  </p>
)

export const ErrorMessage = ({ children }: { children: ReactNode }) => (
  <div className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300">
    {children}
  </div>
)
