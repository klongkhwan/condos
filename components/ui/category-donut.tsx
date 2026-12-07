"use client"

import { useMemo, useState } from "react"
import { useChartModule } from "@/lib/hooks/use-chart-module"
import { ChartEmpty, formatBaht, useChartAnimation, useChartTheme } from "@/lib/chart-theme"
import { cn } from "@/lib/utils"

const loadChart = () => import("./finance-charts")

interface DonutDatum {
  name: string
  value: number
  color?: string
}

interface CategoryDonutProps {
  data: DonutDatum[]
  /** ข้อความกลางวง เช่น "รวม" */
  centerLabel?: string
  formatValue?: (value: number) => string
  emptyMessage?: string
  height?: number
  /** จำนวนหมวดสูงสุดก่อนยุบส่วนที่เหลือเป็น "อื่น ๆ" */
  maxSlices?: number
  className?: string
}

/**
 * โดนัทพร้อมคำอธิบายด้านข้าง ใช้แทน PieChart + label รอบวงแบบเดิม
 * ที่ชนกันเมื่อมีหมวดหมู่เยอะ
 */
export function CategoryDonut({
  data,
  centerLabel = "รวม",
  formatValue = formatBaht,
  emptyMessage = "ไม่มีข้อมูล",
  height = 240,
  maxSlices = 6,
  className,
}: CategoryDonutProps) {
  const theme = useChartTheme()
  const animateChart = useChartAnimation()
  const [activeKey, setActiveKey] = useState<string | null>(null)

  const palette = useMemo(
    () => [theme["chart-1"], theme["chart-2"], theme["chart-4"], theme["chart-3"], theme["chart-5"]],
    [theme],
  )

  const slices = useMemo(() => {
    const sorted = [...data].filter((d) => d.value > 0).sort((a, b) => b.value - a.value)
    if (sorted.length <= maxSlices) return sorted

    const head = sorted.slice(0, maxSlices - 1)
    const rest = sorted.slice(maxSlices - 1).reduce((sum, d) => sum + d.value, 0)
    return [...head, { name: "อื่น ๆ", value: rest }]
  }, [data, maxSlices])

  const total = slices.reduce((sum, d) => sum + d.value, 0)
  const chart = useChartModule(loadChart, slices.length > 0 && total > 0)

  if (slices.length === 0 || total === 0) {
    return <ChartEmpty height={height} message={emptyMessage} />
  }

  const colored = slices.map((slice, index) => ({
    ...slice,
    color: slice.color ?? (slice.name === "อื่น ๆ" ? theme["muted-foreground"] : palette[index % palette.length]),
  }))

  const active = activeKey ? colored.find((slice) => slice.name === activeKey) : undefined

  return (
    <div className={cn("flex flex-col items-center gap-4 sm:flex-row sm:items-start", className)}>
      <div className="relative shrink-0" style={{ width: height, height }}>
        {chart ? (
          <chart.CategoryDonutChart data={colored} animate={animateChart} activeKey={activeKey} onActiveChange={setActiveKey} />
        ) : (
          <div role="status" aria-label="กำลังโหลดกราฟ" className="h-full w-full animate-pulse rounded-full bg-muted" />
        )}

        {/* กลางวงแสดงยอดรวม หรือรายละเอียดชิ้นที่ชี้/แตะอยู่ แทน tooltip ลอยที่ทับกราฟ */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-[22%] text-center" aria-live="polite">
          {active ? (
            <>
              <span className="flex max-w-full items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="h-2 w-2 shrink-0 rounded-sm" style={{ backgroundColor: active.color }} />
                <span className="truncate">{active.name}</span>
              </span>
              <span className="tabular text-base font-semibold text-foreground">{formatValue(active.value)}</span>
              <span className="tabular text-[11px] text-muted-foreground">{Math.round((active.value / total) * 100)}%</span>
            </>
          ) : (
            <>
              <span className="text-[11px] text-muted-foreground">{centerLabel}</span>
              <span className="tabular text-base font-semibold text-foreground">{formatValue(total)}</span>
            </>
          )}
        </div>
      </div>

      <ul className="w-full min-w-0 flex-1 space-y-1.5">
        {colored.map((slice) => {
          const percent = Math.round((slice.value / total) * 100)
          return (
            <li
              key={slice.name}
              onMouseEnter={() => setActiveKey(slice.name)}
              onMouseLeave={() => setActiveKey(null)}
              className={cn(
                "-mx-1.5 flex items-center justify-between gap-3 rounded-md px-1.5 py-0.5 text-sm transition-colors",
                activeKey === slice.name && "bg-muted",
                activeKey && activeKey !== slice.name && "opacity-50",
              )}
            >
              <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: slice.color }} />
                <span className="truncate">{slice.name}</span>
              </span>
              <span className="tabular shrink-0 text-right">
                <span className="font-medium text-foreground">{formatValue(slice.value)}</span>
                <span className="ml-2 text-xs text-muted-foreground">{percent}%</span>
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
