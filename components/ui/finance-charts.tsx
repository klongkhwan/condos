"use client"

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts"
import { ChartGradient, ChartTooltip, axisProps, formatCompactBaht, gridProps, tooltipProps, useChartTheme, formatBaht } from "@/lib/chart-theme"

/** ความทึบของชิ้นโดนัทที่ไม่ได้ชี้อยู่ ให้ชิ้นที่ชี้เด่นขึ้นมา */
const DIMMED_OPACITY = 0.3

export function MonthlyIncomeChart({ data, animate }: { data: { name: string; income: number; expense: number }[]; animate: boolean }) {
  const chart = useChartTheme()
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={data}
        margin={{ top: 12, right: 4, left: -8, bottom: 0 }}
        barGap={4}
        barCategoryGap="22%"
      >
        <defs>
          {/* แท่งเข้มที่ยอดแล้วจางลงหาฐาน ให้ดูมีน้ำหนักโดยไม่ทึบตัน */}
          <ChartGradient id="incomeFill" color={chart["chart-2"]} from={1} to={0.55} />
          <ChartGradient id="expenseFill" color={chart["chart-3"]} from={0.9} to={0.45} />
        </defs>
        <CartesianGrid {...gridProps(chart)} />
        <XAxis dataKey="name" {...axisProps(chart)} dy={8} />
        <YAxis
          {...axisProps(chart)}
          tickFormatter={(v: number) => formatCompactBaht(v)}
          width={56}
        />
        <RechartsTooltip
          {...tooltipProps}
          cursor={{ fill: chart["chart-grid"], opacity: 0.35, radius: 8 }}
          content={<ChartTooltip formatter={(value) => formatBaht(value)} />}
        />
        <Bar isAnimationActive={animate}
          dataKey="income"
          name="รายรับ"
          fill="url(#incomeFill)"
          radius={[6, 6, 0, 0]}
          maxBarSize={38}
        />
        <Bar isAnimationActive={animate}
          dataKey="expense"
          name="รายจ่าย"
          fill="url(#expenseFill)"
          radius={[6, 6, 0, 0]}
          maxBarSize={38}
        />
      </BarChart>
    </ResponsiveContainer>
  )
}

/**
 * โดนัทไม่ใช้ tooltip ลอย เพราะกล่องจะทับวงและป้ายกลางวง
 * ส่งชิ้นที่ชี้อยู่กลับไปให้ผู้เรียกแสดงรายละเอียดกลางวงแทน
 */
export function PaymentStatusChart({
  rows,
  animate,
  activeKey,
  onActiveChange,
}: {
  rows: { key: string; label: string; count: number; color: string }[]
  animate: boolean
  activeKey?: string | null
  onActiveChange?: (key: string | null) => void
}) {
  const visible = rows.filter((row) => row.count > 0)
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie isAnimationActive={animate}
          data={visible}
          dataKey="count"
          nameKey="label"
          cx="50%"
          cy="50%"
          innerRadius="66%"
          outerRadius="94%"
          paddingAngle={visible.length > 1 ? 3 : 0}
          stroke="none"
          onMouseEnter={(_, index) => onActiveChange?.(visible[index]?.key ?? null)}
          onMouseLeave={() => onActiveChange?.(null)}
        >
          {visible.map((row) => (
            <Cell
              key={row.key}
              fill={row.color}
              fillOpacity={activeKey && activeKey !== row.key ? DIMMED_OPACITY : 1}
              style={{ transition: "fill-opacity 150ms", cursor: "pointer", outline: "none" }}
            />
          ))}
        </Pie>
      </PieChart>
    </ResponsiveContainer>
  )
}

export function MonthlyFinancialChart({ data, animate }: { data: { name: string; income: number; expense: number }[]; animate: boolean }) {
  const chart = useChartTheme()
  return (
    <ResponsiveContainer width="100%" height="100%">
      {/*
        12 เดือนใช้เส้นแทนแท่ง — แท่งคู่ 24 แท่งจะบางจนอ่านไม่ออก
        ระยะห่างระหว่างสองเส้นคือกำไรสุทธิ พื้นที่ใต้เส้นรายรับช่วยให้แยกชั้นได้
      */}
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <defs>
          <ChartGradient id="reportIncome" color={chart["chart-1"]} from={0.22} to={0} />
        </defs>
        <CartesianGrid {...gridProps(chart)} />
        <XAxis
          dataKey="name"
          {...axisProps(chart)}
          dy={6}
          interval={0}
          tick={{ fill: chart["muted-foreground"], fontSize: 11 }}
        />
        <YAxis {...axisProps(chart)} tickFormatter={(v: number) => formatCompactBaht(v)} width={56} />
        <RechartsTooltip
          {...tooltipProps}
          cursor={{ stroke: chart["muted-foreground"], strokeWidth: 1, strokeDasharray: "3 3" }}
          content={<ChartTooltip />}
        />
        <Area isAnimationActive={animate}
          type="monotone"
          dataKey="income"
          name="รายรับ"
          stroke={chart["chart-1"]}
          strokeWidth={2}
          fill="url(#reportIncome)"
          dot={false}
          activeDot={{ r: 4, strokeWidth: 2, stroke: chart["chart-1"] }}
        />
        <Area isAnimationActive={animate}
          type="monotone"
          dataKey="expense"
          name="รายจ่าย"
          stroke={chart["chart-3"]}
          strokeWidth={2}
          strokeDasharray="5 4"
          fill="none"
          dot={false}
          activeDot={{ r: 4, strokeWidth: 2, stroke: chart["chart-3"] }}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function CategoryDonutChart({
  data,
  animate,
  activeKey,
  onActiveChange,
}: {
  data: { name: string; value: number; color: string }[]
  animate: boolean
  activeKey?: string | null
  onActiveChange?: (key: string | null) => void
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie isAnimationActive={animate}
          data={data}
          dataKey="value"
          nameKey="name"
          cx="50%"
          cy="50%"
          innerRadius="62%"
          outerRadius="92%"
          paddingAngle={2}
          stroke="none"
          onMouseEnter={(_, index) => onActiveChange?.(data[index]?.name ?? null)}
          onMouseLeave={() => onActiveChange?.(null)}
        >
          {data.map((slice) => (
            <Cell
              key={slice.name}
              fill={slice.color}
              fillOpacity={activeKey && activeKey !== slice.name ? DIMMED_OPACITY : 1}
              style={{ transition: "fill-opacity 150ms", cursor: "pointer", outline: "none" }}
            />
          ))}
        </Pie>
      </PieChart>
    </ResponsiveContainer>
  )
}
