/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { cn } from '@/lib/utils'

/**
 * A ring that empties as a confirmation's time runs out: amber, then red in
 * the last minute. Decoration only; the time left is also written out.
 */
export function CountdownRing({
  fraction,
  urgent,
  size = 36,
}: {
  /** Share of the time still left, from 1 down to 0. */
  fraction: number
  urgent: boolean
  size?: number
}) {
  const stroke = 2.5
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const left = Math.min(1, Math.max(0, fraction))

  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      // Starts at twelve o'clock and runs clockwise.
      className="absolute inset-0 -rotate-90"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        strokeWidth={stroke}
        className="stroke-amber-500/20 dark:stroke-amber-400/20"
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - left)}
        data-urgent={urgent || undefined}
        className={cn(
          'transition-[stroke-dashoffset,stroke] duration-1000 ease-linear motion-reduce:transition-none',
          urgent ? 'stroke-red-500' : 'stroke-amber-500 dark:stroke-amber-400'
        )}
      />
    </svg>
  )
}
