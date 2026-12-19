/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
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
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { TabMessage } from '@/pages/loans/loans-view/loan-view-components'
import { formatAmount } from '@/pages/loans/loans-view/loan-view-shared'

import { formatMoney, useSavingsView } from '../savings-view-shared'
import { savingsDashboardMetrics } from './savings-dashboard-metrics'

import {
  faArrowDown,
  faArrowUp,
  faChartBar,
  faChartLine,
  faChartPie,
  faCircleNotch,
  faWallet,
  type IconDefinition,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

type Translate = TFunction<'savings'>

/** Theme colours, so the cards and charts agree and dark mode works */
const trendChartConfig = (t: Translate) =>
  ({
    balance: { label: t('dashboard.balance'), color: 'var(--chart-3)' },
  }) satisfies ChartConfig

const splitChartConfig = (t: Translate) =>
  ({
    deposits: { label: t('dashboard.totalDeposits'), color: 'var(--chart-2)' },
    withdrawals: {
      label: t('dashboard.totalWithdrawals'),
      color: 'var(--destructive)',
    },
    interest: { label: t('dashboard.interestEarned'), color: 'var(--chart-1)' },
  }) satisfies ChartConfig

const MetricCard = ({
  label,
  value,
  icon,
}: {
  label: string
  value: string
  icon: IconDefinition
}) => (
  <Card className="gap-2 py-4 shadow-none">
    <CardContent className="space-y-2 px-4">
      <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
        <span>{label}</span>
        <FontAwesomeIcon icon={icon} />
      </div>
      <p className="text-xl font-semibold tabular-nums">{value}</p>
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
 * Savings account > Dashboard tab: the account's balances and totals, its
 * balance over time and how its money came in and went out, as in the
 * Angular web app.
 */
const SavingsDashboardTab = () => {
  const { t } = useTranslation('savings')
  const { account, loadFailed } = useSavingsView()
  const [trendChart, setTrendChart] = useState<'line' | 'bar'>('line')
  const [splitChart, setSplitChart] = useState<'doughnut' | 'pie'>('doughnut')

  if (!account)
    return loadFailed ? null : <TabMessage>{t('view.loading')}</TabMessage>

  const m = savingsDashboardMetrics(account)
  const money = (value: number) => formatMoney(value, account.currency)
  const trendConfig = trendChartConfig(t)
  const splitConfig = splitChartConfig(t)

  const splitData = [
    { key: 'deposits', amount: m.totalDeposits },
    { key: 'withdrawals', amount: m.totalWithdrawals },
    { key: 'interest', amount: m.interestEarned },
  ] as const
  // an empty share would still take a gap in the ring, so it is left out
  const ringData = splitData.filter(d => d.amount > 0)
  const isDoughnut = splitChart === 'doughnut'

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-lg bg-[#0e77b7] p-5 text-white">
        <div>
          <div className="text-xl font-semibold tracking-wide">
            {account.accountNo}
          </div>
          <div className="text-sm opacity-80">{account.savingsProductName}</div>
        </div>
        <div className="text-right">
          <div className="text-sm opacity-80">
            {t('dashboard.currentBalance')}
          </div>
          <div className="text-2xl font-semibold tabular-nums">
            {money(m.currentBalance)}
          </div>
          {m.interestRate > 0 && (
            <div className="text-sm opacity-80">
              {t('dashboard.interestRate', {
                rate: formatAmount(m.interestRate),
              })}
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label={t('dashboard.availableBalance')}
          value={money(m.availableBalance)}
          icon={faWallet}
        />
        <MetricCard
          label={t('dashboard.totalDeposits')}
          value={money(m.totalDeposits)}
          icon={faArrowDown}
        />
        <MetricCard
          label={t('dashboard.totalWithdrawals')}
          value={money(m.totalWithdrawals)}
          icon={faArrowUp}
        />
        <MetricCard
          label={t('dashboard.interestEarned')}
          value={money(m.interestEarned)}
          icon={faChartLine}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="gap-2 shadow-none">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-base">
              {t('dashboard.balanceTrend')}
            </CardTitle>
            <ChartTypeToggle
              value={trendChart}
              onChange={setTrendChart}
              options={[
                {
                  value: 'line',
                  label: t('dashboard.lineChart'),
                  icon: <FontAwesomeIcon icon={faChartLine} />,
                },
                {
                  value: 'bar',
                  label: t('dashboard.barChart'),
                  icon: <FontAwesomeIcon icon={faChartBar} />,
                },
              ]}
            />
          </CardHeader>
          <CardContent>
            {m.balanceTrend.length === 0 ? (
              <TabMessage>{t('dashboard.noTransactions')}</TabMessage>
            ) : (
              <ChartContainer
                config={trendConfig}
                className="aspect-auto h-[300px] w-full"
              >
                {trendChart === 'bar' ? (
                  <BarChart data={m.balanceTrend} margin={{ top: 8 }}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      minTickGap={8}
                    />
                    <YAxis tickLine={false} axisLine={false} width={64} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Bar
                      dataKey="balance"
                      fill="var(--color-balance)"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                ) : (
                  <AreaChart data={m.balanceTrend} margin={{ top: 8 }}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      minTickGap={8}
                    />
                    <YAxis tickLine={false} axisLine={false} width={64} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Area
                      dataKey="balance"
                      type="monotone"
                      stroke="var(--color-balance)"
                      fill="var(--color-balance)"
                      fillOpacity={0.15}
                      strokeWidth={2.5}
                      dot={m.balanceTrend.length <= 20}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                )}
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        <Card className="gap-2 shadow-none">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-base">
              {t('dashboard.transactionSplit')}
            </CardTitle>
            <ChartTypeToggle
              value={splitChart}
              onChange={setSplitChart}
              options={[
                {
                  value: 'doughnut',
                  label: t('dashboard.ringChart'),
                  icon: <FontAwesomeIcon icon={faCircleNotch} />,
                },
                {
                  value: 'pie',
                  label: t('dashboard.pieChart'),
                  icon: <FontAwesomeIcon icon={faChartPie} />,
                },
              ]}
            />
          </CardHeader>
          <CardContent>
            {ringData.length === 0 ? (
              <TabMessage>{t('dashboard.noSplit')}</TabMessage>
            ) : (
              <>
                <ChartContainer
                  config={splitConfig}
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
                                {
                                  splitConfig[
                                    item.payload
                                      ?.key as keyof typeof splitConfig
                                  ]?.label
                                }
                              </span>
                              <span className="font-mono tabular-nums">
                                {money(Number(item.payload?.amount ?? 0))}
                              </span>
                            </span>
                          )}
                        />
                      }
                    />
                    <Pie
                      data={ringData}
                      dataKey="amount"
                      nameKey="key"
                      innerRadius={isDoughnut ? '66%' : 0}
                      outerRadius="85%"
                      paddingAngle={isDoughnut && ringData.length > 1 ? 2 : 0}
                      cornerRadius={isDoughnut && ringData.length > 1 ? 6 : 0}
                      strokeWidth={0}
                      isAnimationActive={false}
                    >
                      {ringData.map(d => (
                        <Cell key={d.key} fill={`var(--color-${d.key})`} />
                      ))}
                      {isDoughnut && (
                        <Label
                          content={({ viewBox }) => {
                            if (!viewBox || !('cx' in viewBox)) return null
                            const { cx, cy } = viewBox
                            return (
                              <text x={cx} y={cy} textAnchor="middle">
                                <tspan
                                  x={cx}
                                  dy="-0.1em"
                                  className="fill-foreground text-xl font-semibold"
                                >
                                  {money(m.currentBalance)}
                                </tspan>
                                <tspan
                                  x={cx}
                                  dy="1.6em"
                                  className="fill-muted-foreground text-xs font-bold"
                                >
                                  {t('dashboard.netBalance').toUpperCase()}
                                </tspan>
                              </text>
                            )
                          }}
                        />
                      )}
                    </Pie>
                  </PieChart>
                </ChartContainer>
                {/* legend with each amount, as in the Angular web app */}
                <ul className="mt-2 flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm font-medium text-muted-foreground">
                  {splitData.map(d => (
                    <li key={d.key} className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: splitConfig[d.key].color }}
                      />
                      {splitConfig[d.key].label}: {money(d.amount)}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default SavingsDashboardTab
