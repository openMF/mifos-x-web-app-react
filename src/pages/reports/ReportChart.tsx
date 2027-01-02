/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useTranslation } from 'react-i18next'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart'
import type { ChartPoint } from './run-report'

/** One bar per point. The results table below it holds the exact values. */
const ReportChart = ({
  name,
  valueLabel,
  points,
}: {
  name: string
  valueLabel: string
  points: ChartPoint[]
}) => {
  const { t, i18n } = useTranslation('reports')
  const number = new Intl.NumberFormat(i18n.language)

  if (points.length === 0)
    return <p className="text-sm text-muted-foreground">{t('noChart')}</p>

  return (
    <div role="img" aria-label={t('chart', { name })}>
      <ChartContainer
        config={{ value: { label: valueLabel, color: '#3674b0' } }}
        className="h-[280px] w-full"
      >
        <BarChart data={points} margin={{ top: 8 }}>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tickMargin={12}
          />
          <YAxis
            width={80}
            tickLine={false}
            axisLine={false}
            tickFormatter={value => number.format(Number(value))}
          />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Bar
            dataKey="value"
            fill="var(--color-value)"
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
            isAnimationActive={false}
          />
        </BarChart>
      </ChartContainer>
    </div>
  )
}

export default ReportChart
