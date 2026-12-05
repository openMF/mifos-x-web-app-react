/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useState, type ReactNode } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Label,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from 'recharts'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { TabMessage } from '@/pages/loans/loans-view/loan-view-components'
import {
  formatAmount,
  useLoanView,
} from '@/pages/loans/loans-view/loan-view-shared'
import { cn } from '@/lib/utils'

import { loanDashboardMetrics, type DashboardLoan } from './dashboard-metrics'

import {
  faChartBar,
  faChartLine,
  faCheckCircle,
  faClock,
  faExclamationTriangle,
  faMoneyBillWave,
  faPercent,
  type IconDefinition,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

/**
 * Theme colours, so the cards and charts agree and dark mode works. Only
 * repaid and overdue carry meaning; outstanding stays neutral.
 */
const statusConfig = {
  repaid: { label: 'Total Repaid', color: 'var(--chart-2)' },
  overdue: { label: 'Over Due', color: 'var(--destructive)' },
  outstanding: { label: 'Not Yet Due', color: 'var(--muted-foreground)' },
} satisfies ChartConfig

const paymentsConfig = {
  principal: { label: 'Principal', color: 'var(--chart-3)' },
  interest: { label: 'Interest', color: 'var(--chart-1)' },
} satisfies ChartConfig

const MetricCard = ({
  label,
  value,
  icon,
  tone,
  children,
}: {
  label: string
  value: string
  icon: IconDefinition
  tone?: 'success' | 'danger'
  children?: ReactNode
}) => (
  <Card
    className={cn(
      'gap-2 py-4 shadow-none',
      tone === 'danger' && 'border-destructive/40'
    )}
  >
    <CardContent className="space-y-2 px-4">
      <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
        <span>{label}</span>
        <FontAwesomeIcon
          icon={icon}
          className={cn(
            tone === 'success' && 'text-chart-2',
            tone === 'danger' && 'text-destructive'
          )}
        />
      </div>
      <p
        className={cn(
          'text-xl font-semibold tabular-nums',
          tone === 'success' && 'text-chart-2',
          tone === 'danger' && 'text-destructive'
        )}
      >
        {value}
      </p>
      {children}
    </CardContent>
  </Card>
)

/** Two buttons that switch a chart between two views */
const ChartTypeToggle = <T extends string>({
  value,
  onChange,
  options,
}: {
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string; icon: ReactNode }[]
}) => (
  <ToggleGroup
    type="single"
    value={value}
    onValueChange={v => v && onChange(v as T)}
    className="w-fit rounded-lg border bg-muted/40 p-1"
  >
    {options.map(option => (
      <ToggleGroupItem
        key={option.value}
        value={option.value}
        aria-label={option.label}
        title={option.label}
        className="h-7 rounded-md px-3 data-[state=on]:bg-background data-[state=on]:shadow-sm"
      >
        {option.icon}
      </ToggleGroupItem>
    ))}
  </ToggleGroup>
)

/**
 * Loan account > Dashboard tab: the loan's main figures, its repayment
 * progress and its payment schedule as charts, as in the Angular web app.
 */
const LoansDashboardTab = () => {
  const { loan } = useLoanView()
  const [statusView, setStatusView] = useState<'percent' | 'amount'>('percent')
  const [paymentsChart, setPaymentsChart] = useState<'line' | 'bar'>('line')

  if (!loan) return <TabMessage>Loading...</TabMessage>

  const m = loanDashboardMetrics(loan as DashboardLoan)
  const symbol = loan.currency?.displaySymbol ?? ''
  const money = (value: number) => `${symbol}${formatAmount(value)}`

  const statusData = [
    {
      key: 'repaid',
      name: 'Total Repaid',
      percent: m.repaidPercent,
      amount: m.repaidShare,
    },
    {
      key: 'overdue',
      name: 'Over Due',
      percent: m.overduePercent,
      amount: m.overdueShare,
    },
    {
      key: 'outstanding',
      name: 'Not Yet Due',
      percent: m.outstandingPercent,
      amount: m.outstandingShare,
    },
  ] as const
  // the shares as the toggle shows them: a percentage or an amount
  const shareText = (d: (typeof statusData)[number]) =>
    statusView === 'percent' ? `${d.percent.toFixed(1)}%` : money(d.amount)
  // an empty share would still take a gap in the ring, so it is left out
  const ringData = statusData.filter(d => d.percent > 0)

  return (
    <div className="space-y-6">
      <h3 className="text-lg font-semibold">Loan Dashboard</h3>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          label="Principal Amount"
          value={money(m.principal)}
          icon={faMoneyBillWave}
        />
        <MetricCard
          label="Total Repaid"
          value={money(m.totalRepaid)}
          icon={faCheckCircle}
          tone="success"
        >
          <div
            className="h-1.5 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-label="Repaid"
            aria-valuenow={Math.round(m.repaidPercent)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-chart-2"
              style={{ width: `${m.repaidPercent}%` }}
            />
          </div>
        </MetricCard>
        <MetricCard
          label="Outstanding Balance"
          value={money(m.outstanding)}
          icon={faClock}
        />
        <MetricCard
          label="Interest Charged"
          value={money(m.interestCharged)}
          icon={faPercent}
        />
        <MetricCard
          label="Over Due"
          value={money(m.totalOverdue)}
          icon={faExclamationTriangle}
          tone={m.totalOverdue > 0 ? 'danger' : undefined}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="gap-2 shadow-none">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-base">Repayment Progress</CardTitle>
            <ChartTypeToggle
              value={statusView}
              onChange={setStatusView}
              options={[
                {
                  value: 'percent',
                  label: 'Show percentages',
                  icon: <FontAwesomeIcon icon={faPercent} />,
                },
                {
                  value: 'amount',
                  label: 'Show amounts',
                  icon: <FontAwesomeIcon icon={faMoneyBillWave} />,
                },
              ]}
            />
          </CardHeader>
          <CardContent>
            <ChartContainer
              config={statusConfig}
              className="mx-auto aspect-auto h-[300px] w-full"
            >
              <PieChart>
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      hideLabel
                      nameKey="key"
                      formatter={(_value, _name, item) => (
                        <span className="flex w-full justify-between gap-4">
                          <span className="text-muted-foreground">
                            {item.payload?.name}
                          </span>
                          <span className="font-mono tabular-nums">
                            {shareText(item.payload)}
                          </span>
                        </span>
                      )}
                    />
                  }
                />
                <Pie
                  data={ringData}
                  dataKey="percent"
                  nameKey="key"
                  innerRadius="66%"
                  outerRadius="85%"
                  paddingAngle={ringData.length > 1 ? 2 : 0}
                  cornerRadius={ringData.length > 1 ? 6 : 0}
                  strokeWidth={0}
                  isAnimationActive={false}
                >
                  {ringData.map(d => (
                    <Cell key={d.key} fill={`var(--color-${d.key})`} />
                  ))}
                  <Label
                    content={({ viewBox }) => {
                      if (!viewBox || !('cx' in viewBox)) return null
                      const { cx, cy } = viewBox
                      return (
                        <text x={cx} y={cy} textAnchor="middle">
                          <tspan
                            x={cx}
                            dy="-0.1em"
                            className="fill-foreground text-2xl font-semibold"
                          >
                            {statusView === 'percent'
                              ? `${m.repaidPercent.toFixed(1)}%`
                              : money(m.totalRepaid)}
                          </tspan>
                          <tspan
                            x={cx}
                            dy="1.6em"
                            className="fill-muted-foreground text-xs font-bold"
                          >
                            REPAID
                          </tspan>
                        </text>
                      )
                    }}
                  />
                </Pie>
              </PieChart>
            </ChartContainer>
            {/* legend with each share, as in the Angular web app */}
            <ul className="mt-2 flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm font-medium text-muted-foreground">
              {statusData.map(d => (
                <li key={d.key} className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: statusConfig[d.key].color }}
                  />
                  {d.name}: {shareText(d)}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card className="gap-2 shadow-none">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-base">Payment Schedule</CardTitle>
            <ChartTypeToggle
              value={paymentsChart}
              onChange={setPaymentsChart}
              options={[
                {
                  value: 'line',
                  label: 'Line Trend',
                  icon: <FontAwesomeIcon icon={faChartLine} />,
                },
                {
                  value: 'bar',
                  label: 'Bar Chart',
                  icon: <FontAwesomeIcon icon={faChartBar} />,
                },
              ]}
            />
          </CardHeader>
          <CardContent>
            {m.periods.length === 0 ? (
              <TabMessage>No repayment schedule available.</TabMessage>
            ) : (
              <ChartContainer
                config={paymentsConfig}
                className="aspect-auto h-[300px] w-full"
              >
                {paymentsChart === 'bar' ? (
                  <BarChart data={m.periods} margin={{ top: 8 }}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      minTickGap={8}
                    />
                    <YAxis tickLine={false} axisLine={false} width={56} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Bar
                      dataKey="principal"
                      stackId="due"
                      fill="var(--color-principal)"
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="interest"
                      stackId="due"
                      fill="var(--color-interest)"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                ) : (
                  <AreaChart data={m.periods} margin={{ top: 8 }}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      minTickGap={8}
                    />
                    <YAxis tickLine={false} axisLine={false} width={56} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Area
                      dataKey="principal"
                      stackId="due"
                      type="monotone"
                      stroke="var(--color-principal)"
                      fill="var(--color-principal)"
                      fillOpacity={0.15}
                      strokeWidth={2.5}
                      dot={m.periods.length <= 20}
                      isAnimationActive={false}
                    />
                    <Area
                      dataKey="interest"
                      stackId="due"
                      type="monotone"
                      stroke="var(--color-interest)"
                      fill="var(--color-interest)"
                      fillOpacity={0.12}
                      strokeWidth={2.5}
                      dot={m.periods.length <= 20}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                )}
              </ChartContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default LoansDashboardTab
