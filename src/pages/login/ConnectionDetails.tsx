/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { checkConnection, type ConnectionStatus } from '@/lib/fineract-version'

interface ConnectionDetailsProps {
  /** Full URL of the server the sign-in would go to. */
  server: string
  /** Tenant the sign-in would go to. */
  tenant: string
}

const DOT_COLOURS = {
  checking: 'bg-zinc-400',
  reachable: 'bg-green-600',
  unreachable: 'bg-red-600',
}

/** Shown instead of a value the page does not have. */
const orDash = (value: string) => value || '—'

/**
 * The server without its protocol, e.g. `sandbox.mifos.community`, as the
 * Angular web app shows it. The full URL stays available as the tooltip.
 */
const serverHost = (server: string) => server.replace(/^https?:\/\//, '')

const withHash = (version: string, hash: string) =>
  [version, hash].filter(Boolean).join(' - ')

/**
 * The server and tenant the sign-in would go to, the versions on both sides
 * and whether that server answers, as the Connection card of the Angular web
 * app shows them.
 */
const ConnectionDetails = ({ server, tenant }: ConnectionDetailsProps) => {
  const { t } = useTranslation('auth')
  // Kept with the server it describes, so choosing another server shows
  // "Checking connection" at once and never the previous server's answer.
  const [checked, setChecked] = useState<{
    server: string
    status: ConnectionStatus
  } | null>(null)

  useEffect(() => {
    let current = true
    // Forget the last answer, even for this same server: going back to a
    // server before another one answered must show a fresh check, not the
    // answer from before.
    setChecked(null)
    checkConnection(server).then(status => {
      if (current) setChecked({ server, status })
    })
    return () => {
      current = false
    }
  }, [server])

  const status = checked?.server === server ? checked.status : null
  const state = !status
    ? 'checking'
    : status.reachable
      ? 'reachable'
      : 'unreachable'

  const rows = [
    { label: t('login.server'), value: serverHost(server), title: server },
    { label: t('login.tenant'), value: tenant },
    {
      label: t('login.connection.webApp'),
      value: withHash(__APP_VERSION__, __APP_HASH__),
    },
    {
      label: t('login.connection.fineract'),
      value: status?.fineract
        ? withHash(status.fineract.version, status.fineract.hash)
        : '',
    },
  ]

  return (
    <section
      aria-label={t('login.connection.title')}
      className="w-full max-w-xs mx-auto mt-4 text-sm text-zinc-700 dark:text-zinc-300"
    >
      <p role="status" className="flex items-center gap-2 mb-2">
        <span
          aria-hidden="true"
          className={`h-2 w-2 rounded-full ${DOT_COLOURS[state]}`}
        />
        <span className="font-semibold">{t('login.connection.title')}</span>
        <span>{t(`login.connection.${state}`)}</span>
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        {rows.map(({ label, value, title }) => (
          <div key={label} className="contents">
            <dt className="font-semibold">{label}</dt>
            <dd className="break-all" title={title || undefined}>
              {orDash(value)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export default ConnectionDetails
