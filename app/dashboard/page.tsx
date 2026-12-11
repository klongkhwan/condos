"use client"

import { Button } from "@/components/ui/button"

import { useMemo, useState } from "react"
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Building2,
  CalendarClock,
  Clock,
  DoorOpen,
  FileClock,
  LayoutDashboard,
  Percent,
  PiggyBank,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from "lucide-react"
import Link from "next/link"
import { addDays, format } from "date-fns"
import { th } from "date-fns/locale"
import { useQueryClient } from "@tanstack/react-query"

import { MainLayout } from "@/components/layout/main-layout"
import { QueryError } from "@/components/ui/query-error"
import { PageHeader } from "@/components/ui/page-header"
import { Panel, PanelHeader } from "@/components/ui/panel"
import { MetricCard } from "@/components/ui/metric-card"
import { DataTable } from "@/components/ui/data-table"
import { PaymentStatusBadge } from "@/components/ui/status-badge"
import { useAuth } from "@/lib/auth-context"
import { useChartModule } from "@/lib/hooks/use-chart-module"
import { useCondos, useFinancialRecords, useRentPayments, useTenants } from "@/lib/hooks/use-queries"
import {
  ChartEmpty,
  ChartLegend,
  ChartSkeleton,
  formatBaht,
  useChartAnimation,
  useChartTheme,
} from "@/lib/chart-theme"
import { cn } from "@/lib/utils"
import { daysUntil } from "@/lib/date-utils"
import { bangkokToday } from "@/lib/payment-validation"
import { EXPIRY_WARNING_DAYS } from "@/app/tenants/constants"

/** ข้อความและสีของจำนวนวันคงเหลือของสัญญา ใช้เกณฑ์เดียวกับหน้าผู้เช่า */
function contractBadge(daysLeft: number) {
  if (daysLeft < 0) return { text: `หมดแล้ว ${Math.abs(daysLeft)} วัน`, className: "bg-destructive-muted text-destructive" }
  if (daysLeft === 0) return { text: "หมดวันนี้", className: "bg-destructive-muted text-destructive" }
  if (daysLeft <= EXPIRY_WARNING_DAYS.danger) return { text: `อีก ${daysLeft} วัน`, className: "bg-destructive-muted/60 text-destructive" }
  if (daysLeft <= EXPIRY_WARNING_DAYS.warning) return { text: `อีก ${daysLeft} วัน`, className: "bg-warning-muted text-warning" }
  return { text: `อีก ${daysLeft} วัน`, className: "bg-muted text-muted-foreground" }
}

const loadCharts = () => import("@/components/ui/finance-charts")

type PaymentTab = "outstanding" | "paid" | "rooms"

/** จำนวนรายการสูงสุดในแผงรายการแบบย่อ ให้แผงในแถวเดียวกันสูงใกล้เคียงกัน */
const LIST_LIMIT = 4

export default function DashboardPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const chart = useChartTheme()
  const animateChart = useChartAnimation()

  const [isRefreshing, setIsRefreshing] = useState(false)
  const [paymentTab, setPaymentTab] = useState<PaymentTab>("outstanding")
  const [activeStatus, setActiveStatus] = useState<string | null>(null)

  const { condos: allCondos, loading: condosLoading, error: condosError } = useCondos(user?.id)
  // Deactivated condos are hidden on the condos page; they must not count as rooms here either.
  const condos = useMemo(() => allCondos.filter((c) => c.is_active), [allCondos])
  const { tenants, loading: tenantsLoading, error: tenantsError } = useTenants(user?.id)
  const { payments, loading: paymentsLoading, error: paymentsError } = useRentPayments(user?.id)
  const { incomeRecords, expenseRecords, loading: financialsLoading, error: financialsError } = useFinancialRecords(user?.id)

  const isLoading = condosLoading || tenantsLoading || paymentsLoading || financialsLoading

  const handleRefresh = async () => {
    setIsRefreshing(true)
    try { await queryClient.invalidateQueries() }
    finally { setIsRefreshing(false) }
  }

  const totalCondos = condos.length
  const activeTenants = tenants.filter((t) => t.is_active).length
  const vacantRooms = Math.max(0, totalCondos - activeTenants)
  const occupancyRate = totalCondos > 0 ? Math.round((activeTenants / totalCondos) * 100) : 0

  const unpaidPayments = payments.filter((p) => p.status === "unpaid")
  const overduePayments = payments.filter((p) => p.status === "overdue")
  const paidPayments = payments.filter((p) => p.status === "paid")

  const totalUnpaidAmount = unpaidPayments.reduce((sum, p) => sum + p.amount, 0)
  const totalOverdueAmount = overduePayments.reduce((sum, p) => sum + p.amount, 0)

  // ข้อมูลรายเดือน 6 เดือนล่าสุด ใช้ทั้งกราฟ sparkline และการคำนวณอัตราเติบโต
  const monthlyData = useMemo(() => {
    const now = new Date()
    const buckets: { name: string; income: number; expense: number; net: number }[] = []

    for (let i = 5; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const year = date.getFullYear()
      const month = date.getMonth()

      const inMonth = (value: string) => {
        const d = new Date(value)
        return d.getFullYear() === year && d.getMonth() === month
      }

      const income = incomeRecords.filter((r) => inMonth(r.date)).reduce((sum, r) => sum + r.amount, 0)
      const expense = expenseRecords.filter((r) => inMonth(r.date)).reduce((sum, r) => sum + r.amount, 0)

      buckets.push({
        name: format(date, "MMM", { locale: th }),
        income,
        expense,
        net: income - expense,
      })
    }

    return buckets
  }, [incomeRecords, expenseRecords])

  const currentMonth = monthlyData[monthlyData.length - 1]
  const previousMonth = monthlyData[monthlyData.length - 2]

  const netDelta = useMemo(() => {
    if (!currentMonth || !previousMonth || previousMonth.net === 0) return undefined
    return ((currentMonth.net - previousMonth.net) / Math.abs(previousMonth.net)) * 100
  }, [currentMonth, previousMonth])

  const incomeDelta = useMemo(() => {
    if (!currentMonth || !previousMonth || previousMonth.income === 0) return undefined
    return ((currentMonth.income - previousMonth.income) / previousMonth.income) * 100
  }, [currentMonth, previousMonth])

  const hasChartData = monthlyData.some((m) => m.income > 0 || m.expense > 0)

  const statusBreakdown = useMemo(() => {
    const rows = [
      { key: "paid", label: "ชำระแล้ว", count: paidPayments.length, color: chart["chart-2"] },
      { key: "unpaid", label: "ยังไม่ชำระ", count: unpaidPayments.length, color: chart["chart-4"] },
      { key: "overdue", label: "เกินกำหนด", count: overduePayments.length, color: chart["chart-3"] },
    ]
    const total = rows.reduce((sum, r) => sum + r.count, 0)
    return { rows, total }
  }, [paidPayments.length, unpaidPayments.length, overduePayments.length, chart])

  const charts = useChartModule(loadCharts, hasChartData || statusBreakdown.total > 0)

  // ค่าเช่าที่ครบกำหนดในเดือนปัจจุบัน — ใช้คำนวณอัตราการเก็บเงินและสถานะรายห้อง
  const currentMonthPayments = useMemo(() => {
    const now = new Date()
    return payments.filter((p) => {
      const d = new Date(p.due_date)
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
    })
  }, [payments])

  const collection = useMemo(() => {
    const expected = currentMonthPayments.reduce((sum, p) => sum + p.amount, 0)
    const collected = currentMonthPayments.filter((p) => p.status === "paid").reduce((sum, p) => sum + p.amount, 0)
    const rate = expected > 0 ? Math.round((collected / expected) * 100) : 0
    return { expected, collected, rate }
  }, [currentMonthPayments])

  // กระแสเงินสดต่อเดือน: ค่าเช่าจากผู้เช่าปัจจุบัน หักค่าผ่อนของทุกห้อง
  const cashflow = useMemo(() => {
    const active = tenants.filter((t) => t.is_active)
    const rent = active.reduce((sum, t) => sum + (t.monthly_rent || 0), 0)
    const installment = condos.reduce((sum, c) => sum + (c.installment_amount || 0), 0)
    const deposits = active.reduce((sum, t) => sum + (t.deposit || 0), 0)
    return { rent, installment, net: rent - installment, deposits, depositCount: active.filter((t) => (t.deposit || 0) > 0).length }
  }, [tenants, condos])

  const expiringContracts = useMemo(
    () =>
      tenants
        .filter((t) => t.is_active && t.rental_end)
        .map((t) => ({ tenant: t, daysLeft: daysUntil(t.rental_end) }))
        .filter((row) => row.daysLeft <= EXPIRY_WARNING_DAYS.warning)
        .sort((a, b) => a.daysLeft - b.daysLeft),
    [tenants],
  )

  const roomStatus = useMemo(() => {
    const activeTenantByCondo = new Map<string, (typeof tenants)[number]>()
    for (const t of tenants) if (t.is_active && !activeTenantByCondo.has(t.condo_id)) activeTenantByCondo.set(t.condo_id, t)
    const paymentByTenant = new Map<string, (typeof currentMonthPayments)[number]>()
    for (const p of currentMonthPayments) if (!paymentByTenant.has(p.tenant_id)) paymentByTenant.set(p.tenant_id, p)
    return condos.map((condo) => {
        const tenant = activeTenantByCondo.get(condo.id)
        const payment = tenant ? paymentByTenant.get(tenant.id) : undefined
        return {
          condo,
          tenant,
          payment,
          daysLeft: tenant?.rental_end ? daysUntil(tenant.rental_end) : undefined,
        }
      })
  }, [condos, tenants, currentMonthPayments])

  const upcomingPayments = useMemo(() => {
    // Compare calendar dates: a payment due today stays listed all day, not only until 07:00.
    const today = bangkokToday()
    const horizon = bangkokToday(addDays(new Date(), 7))

    return payments
      .filter((p) => {
        if (p.status === "paid") return false
        const due = p.due_date.slice(0, 10)
        return due >= today && due <= horizon
      })
      .sort((a, b) => new Date(a.due_date).getTime() - new Date(b.due_date).getTime())
      .slice(0, 6)
  }, [payments])

  const outstandingRows = useMemo(
    () =>
      payments
        .filter((p) => p.status === "unpaid" || p.status === "overdue")
        .sort((a, b) => new Date(a.due_date).getTime() - new Date(b.due_date).getTime()),
    [payments],
  )

  const paidRows = useMemo(
    () =>
      payments
        .filter((p) => p.status === "paid")
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    [payments],
  )

  const paymentColumns = [
    {
      key: "tenant_id",
      header: "ผู้เช่า",
      render: (payment: any) => {
        const tenant = payment.tenant
        const condo = tenant?.condo
        return (
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">{tenant?.full_name || "ไม่ทราบ"}</p>
            <p className="truncate text-xs text-muted-foreground">
              {condo ? `${condo.name} · ${condo.room_number}` : "ไม่ทราบคอนโด"}
            </p>
          </div>
        )
      },
    },
    {
      key: "amount",
      header: "จำนวนเงิน",
      align: "right" as const,
      render: (payment: any) => <span className="font-medium">{formatBaht(payment.amount)}</span>,
    },
    {
      key: "due_date",
      header: "ครบกำหนด",
      render: (payment: any) => (
        <span className="text-muted-foreground">
          {format(new Date(payment.due_date), "d MMM yy", { locale: th })}
        </span>
      ),
    },
    {
      key: "paid_date",
      header: "วันที่ชำระ",
      hideOnMobile: true,
      render: (payment: any) => (
        <span className="text-muted-foreground">
          {payment.paid_date ? format(new Date(payment.paid_date), "d MMM yy", { locale: th }) : "—"}
        </span>
      ),
    },
    {
      key: "status",
      header: "สถานะ",
      render: (payment: any) => <PaymentStatusBadge status={payment.status} />,
    },
    {
      key: "notes",
      header: "หมายเหตุ",
      hideOnMobile: true,
      render: (payment: any) => (
        <span className="text-muted-foreground">{payment.notes || "—"}</span>
      ),
    },
  ]

  const activeRows = paymentTab === "paid" ? paidRows : outstandingRows

  if (condosError || tenantsError || paymentsError || financialsError) return <MainLayout><QueryError onRetry={handleRefresh} /></MainLayout>

  return (
    <MainLayout>
      <div className="space-y-5 sm:space-y-6">
        <PageHeader
          title="แดชบอร์ด"
          description={user?.full_name ? `ยินดีต้อนรับ, ${user.full_name}` : undefined}
          icon={LayoutDashboard}
          actions={
            <Button variant="outline"
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              aria-busy={isRefreshing}
              className="inline-flex items-center gap-2 text-muted-foreground shadow-card hover:bg-surface-raised hover:text-foreground"
            >
              <RefreshCw className={cn("h-4 w-4", isRefreshing && "animate-spin")} />
              รีเฟรช
            </Button>
          }
        />

        {/* ตัวชี้วัดหลัก — ยุบจาก 10 การ์ดเดิมเหลือ 4 ตัวที่ใช้ตัดสินใจได้จริง */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <MetricCard
            label="อัตราการเช่า"
            value={`${occupancyRate}%`}
            caption={`${activeTenants} จาก ${totalCondos} ห้อง`}
            icon={Percent}
            tone={occupancyRate >= 80 ? "success" : occupancyRate >= 50 ? "warning" : "danger"}
            hint="สัดส่วนห้องที่มีผู้เช่าอยู่ในปัจจุบัน"
            loading={isLoading}
          />
          <MetricCard
            label="กำไรสุทธิเดือนนี้"
            value={formatBaht(currentMonth?.net ?? 0)}
            icon={Wallet}
            tone={(currentMonth?.net ?? 0) >= 0 ? "success" : "danger"}
            delta={netDelta !== undefined ? { value: netDelta } : undefined}
            spark={monthlyData.map((m) => m.net)}
            hint="รายรับหักรายจ่ายของเดือนปัจจุบัน เทียบกับเดือนก่อนหน้า"
            loading={isLoading}
          />
          <MetricCard
            label="รายรับเดือนนี้"
            value={formatBaht(currentMonth?.income ?? 0)}
            caption={`รายจ่าย ${formatBaht(currentMonth?.expense ?? 0)}`}
            icon={TrendingUp}
            tone="info"
            delta={incomeDelta !== undefined ? { value: incomeDelta } : undefined}
            hint="รายรับรวมทุกแหล่งของเดือนปัจจุบัน"
            loading={isLoading}
          />
          <MetricCard
            label="ห้องว่าง"
            value={vacantRooms}
            caption={vacantRooms === 0 ? "เช่าเต็มทุกห้อง" : `จากทั้งหมด ${totalCondos} ห้อง`}
            icon={DoorOpen}
            tone={vacantRooms > 0 ? "warning" : "success"}
            hint="จำนวนห้องที่ยังไม่มีผู้เช่า"
            loading={isLoading}
          />
        </div>

        {/* แถบค้างชำระ — รวมการ์ด 2 ใบเดิมให้เหลือแถบเดียวที่พาไปหน้าจัดการค่าเช่าได้ */}
        {!isLoading && (unpaidPayments.length > 0 || overduePayments.length > 0) && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-warning/25 bg-warning-muted/60 px-4 py-3">
            <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
            {overduePayments.length > 0 && (
              <span className="text-sm text-destructive">
                เกินกำหนด <span className="tabular font-semibold">{formatBaht(totalOverdueAmount)}</span>
                <span className="text-muted-foreground"> · {overduePayments.length} รายการ</span>
              </span>
            )}
            {unpaidPayments.length > 0 && (
              <span className="text-sm text-warning">
                ยังไม่ชำระ <span className="tabular font-semibold">{formatBaht(totalUnpaidAmount)}</span>
                <span className="text-muted-foreground"> · {unpaidPayments.length} รายการ</span>
              </span>
            )}
            <Link
              href="/rent"
              className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-background/40"
            >
              จัดการค่าเช่า
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-3">
          {/*
            แท่งคู่ต่อเดือน: รายรับ (เขียว) คู่กับรายจ่าย (ส้ม) อ่านเทียบกันได้ตรง ๆ
            ไม่ซ้อนเส้นกำไรสุทธิทับ เพราะเดือนที่ขาดทุนจะดึงแกน Y ให้กางลงติดลบ
            จนครึ่งล่างว่างเปล่าและแท่งถูกบีบจนอ่านไม่ออก — net ดูจาก sparkline ในการ์ด KPI แทน
          */}
          <Panel className="lg:col-span-2">
            <PanelHeader
              title="รายรับ – รายจ่าย 6 เดือนล่าสุด"
              icon={TrendingUp}
              actions={
                <ChartLegend
                  items={[
                    { label: "รายรับ", color: chart["chart-2"] },
                    { label: "รายจ่าย", color: chart["chart-3"] },
                  ]}
                />
              }
            />
            {isLoading ? (
              <ChartSkeleton height={300} />
            ) : !hasChartData ? (
              <ChartEmpty height={300} message="ยังไม่มีข้อมูลรายรับรายจ่าย" />
            ) : (
              <div className="h-[300px] w-full">
                {charts ? <charts.MonthlyIncomeChart data={monthlyData} animate={animateChart} /> : <ChartSkeleton height={300} />}
              </div>
            )}
          </Panel>

          {/* สัดส่วนสถานะการชำระ — แทน pie chart เดิมด้วยแถบสัดส่วนที่อ่านง่ายกว่า */}
          <Panel>
            <PanelHeader title="สถานะการชำระค่าเช่า" icon={Clock} />
            {isLoading ? (
              <div className="space-y-4">
                <div className="mx-auto h-[172px] w-[172px] animate-pulse rounded-full bg-muted" />
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-6 w-full animate-pulse rounded-md bg-muted" />
                ))}
              </div>
            ) : statusBreakdown.total === 0 ? (
              <ChartEmpty height={180} message="ยังไม่มีรายการค่าเช่า" />
            ) : (
              <div className="space-y-4">
                {/* โดนัทพร้อมยอดรวมกลางวง เป็นจุดยึดสายตาของคอลัมน์นี้ */}
                <div className="relative mx-auto h-[172px] w-[172px]">
                  {charts ? (
                    <charts.PaymentStatusChart
                      rows={statusBreakdown.rows}
                      animate={animateChart}
                      activeKey={activeStatus}
                      onActiveChange={setActiveStatus}
                    />
                  ) : (
                    <div role="status" aria-label="กำลังโหลดกราฟ" className="h-full w-full animate-pulse rounded-full bg-muted" />
                  )}

                  {/* กลางวงแสดงยอดรวม หรือสถานะที่ชี้อยู่ แทน tooltip ลอยที่ทับวง */}
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center" aria-live="polite">
                    {(() => {
                      const active = statusBreakdown.rows.find((r) => r.key === activeStatus)
                      if (!active) {
                        return (
                          <>
                            <span className="tabular text-2xl font-semibold text-foreground">{statusBreakdown.total}</span>
                            <span className="text-[11px] text-muted-foreground">รายการทั้งหมด</span>
                          </>
                        )
                      }
                      return (
                        <>
                          <span className="tabular text-2xl font-semibold" style={{ color: active.color }}>{active.count}</span>
                          <span className="text-[11px] text-muted-foreground">
                            {active.label} · {Math.round((active.count / statusBreakdown.total) * 100)}%
                          </span>
                        </>
                      )
                    })()}
                  </div>
                </div>

                <div className="space-y-1">
                  {statusBreakdown.rows.map((row) => {
                    const percent = statusBreakdown.total > 0 ? Math.round((row.count / statusBreakdown.total) * 100) : 0
                    return (
                      <div
                        key={row.key}
                        onMouseEnter={() => row.count > 0 && setActiveStatus(row.key)}
                        onMouseLeave={() => setActiveStatus(null)}
                        className={cn(
                          "-mx-1.5 flex items-center justify-between gap-3 rounded-md px-1.5 py-1.5 transition-colors",
                          activeStatus === row.key && "bg-muted",
                          activeStatus && activeStatus !== row.key && "opacity-50",
                        )}
                      >
                        <span className="flex items-center gap-2 text-sm text-muted-foreground">
                          <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: row.color }} />
                          {row.label}
                        </span>
                        <span className="tabular text-sm">
                          <span className="font-medium text-foreground">{row.count}</span>
                          <span className="ml-1.5 text-xs text-muted-foreground">{percent}%</span>
                        </span>
                      </div>
                    )
                  })}
                </div>

                <div className="border-t border-border pt-3">
                  <div className="mb-1.5 flex items-center justify-between text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5" />
                      อัตราการเช่า
                    </span>
                    <span className="tabular font-medium text-foreground">{occupancyRate}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-500"
                      style={{ width: `${occupancyRate}%` }}
                    />
                  </div>
                </div>
              </div>
            )}
          </Panel>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {/* กระแสเงินสดเดือนนี้: อัตราเก็บเงิน + ส่วนต่างค่าเช่ากับค่าผ่อน + เงินประกันที่ต้องคืน */}
          <Panel>
            <PanelHeader title="กระแสเงินสดเดือนนี้" icon={PiggyBank} />
            {isLoading ? (
              <div className="space-y-3">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-12 w-full animate-pulse rounded-md bg-muted" />
                ))}
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <span className="text-sm text-muted-foreground">เก็บค่าเช่าแล้ว</span>
                    <span
                      className={cn(
                        "tabular text-lg font-semibold",
                        collection.expected === 0
                          ? "text-muted-foreground"
                          : collection.rate >= 100
                            ? "text-success"
                            : collection.rate >= 50
                              ? "text-warning"
                              : "text-destructive",
                      )}
                    >
                      {collection.expected > 0 ? `${collection.rate}%` : "—"}
                    </span>
                  </div>
                  <div
                    className="h-2 overflow-hidden rounded-full bg-muted"
                    role="progressbar"
                    aria-label="อัตราการเก็บค่าเช่าเดือนนี้"
                    aria-valuenow={collection.rate}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className="h-full rounded-full bg-success transition-all duration-500"
                      style={{ width: `${Math.min(100, collection.rate)}%` }}
                    />
                  </div>
                  <p className="tabular mt-1.5 text-xs text-muted-foreground">
                    {collection.expected > 0
                      ? `${formatBaht(collection.collected)} จาก ${formatBaht(collection.expected)}`
                      : "ยังไม่มีรายการค่าเช่าของเดือนนี้"}
                  </p>
                </div>

                <div className="space-y-1.5 border-t border-border pt-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">ค่าเช่ารวม / เดือน</span>
                    <span className="tabular text-foreground">{formatBaht(cashflow.rent)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">ค่าผ่อนรวม / เดือน</span>
                    <span className="tabular text-foreground">− {formatBaht(cashflow.installment)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-dashed border-border pt-1.5">
                    <span className="font-medium text-foreground">
                      {cashflow.net >= 0 ? "เหลือหลังหักค่าผ่อน" : "ต้องจ่ายเพิ่มเอง"}
                    </span>
                    <span className={cn("tabular font-semibold", cashflow.net >= 0 ? "text-success" : "text-destructive")}>
                      {formatBaht(Math.abs(cashflow.net))}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-border pt-3 text-sm">
                  <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate" title="เงินประกันที่ถืออยู่ (ต้องคืนผู้เช่าเมื่อสิ้นสุดสัญญา)">เงินประกัน</span>
                  </span>
                  <span className="tabular shrink-0 whitespace-nowrap text-foreground">
                    {formatBaht(cashflow.deposits)}
                    <span className="ml-1.5 text-xs text-muted-foreground">{cashflow.depositCount} ราย</span>
                  </span>
                </div>
              </div>
            )}
          </Panel>

          {/* สัญญาใกล้หมด ภายใน 90 วัน รวมที่หมดไปแล้วแต่ยังไม่ได้ปิดสัญญา */}
          <Panel>
            <PanelHeader
              title="สัญญาใกล้หมด"
              description={`ภายใน ${EXPIRY_WARNING_DAYS.warning} วัน`}
              icon={FileClock}
            />
            {isLoading ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-12 w-full animate-pulse rounded-md bg-muted" />
                ))}
              </div>
            ) : expiringContracts.length === 0 ? (
              <ChartEmpty height={140} message={`ไม่มีสัญญาที่จะหมดใน ${EXPIRY_WARNING_DAYS.warning} วัน`} />
            ) : (
              <ul className="divide-y divide-border">
                {expiringContracts.slice(0, LIST_LIMIT).map(({ tenant, daysLeft }) => {
                  const badge = contractBadge(daysLeft)
                  return (
                    <li key={tenant.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{tenant.full_name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {tenant.condo ? `${tenant.condo.name} · ${tenant.condo.room_number ?? "—"}` : "—"}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-0.5">
                        <span className={cn("rounded-md px-1.5 py-0.5 text-[11px] font-medium", badge.className)}>
                          {badge.text}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {format(new Date(tenant.rental_end), "d MMM yy", { locale: th })}
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
            {!isLoading && expiringContracts.length > 0 && (
              <Link
                href="/tenants"
                className="mt-2 inline-flex items-center gap-1 rounded-md py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {expiringContracts.length > LIST_LIMIT ? `ดูทั้งหมด ${expiringContracts.length} สัญญา` : "ไปหน้าผู้เช่า"}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </Panel>

          {/* ครบกำหนดใน 7 วัน — รูปแบบรายการเดียวกับสัญญาใกล้หมด ให้สามคอลัมน์สูงเท่ากัน */}
          <Panel>
            <PanelHeader
              title="ครบกำหนดใน 7 วัน"
              description={upcomingPayments.length > 0 ? `${upcomingPayments.length} รายการ` : undefined}
              icon={CalendarClock}
            />
            {isLoading ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-12 w-full animate-pulse rounded-md bg-muted" />
                ))}
              </div>
            ) : upcomingPayments.length === 0 ? (
              <ChartEmpty height={140} message="ไม่มีค่าเช่าครบกำหนดใน 7 วัน" />
            ) : (
              <ul className="divide-y divide-border">
                {upcomingPayments.slice(0, LIST_LIMIT).map((payment: any) => {
                  const tenant = payment.tenant
                  const daysLeft = daysUntil(payment.due_date)
                  return (
                    <li key={payment.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{tenant?.full_name || "ไม่ทราบ"}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {tenant?.condo ? `${tenant.condo.name} · ${tenant.condo.room_number ?? "—"}` : "—"}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-0.5">
                        <span className="tabular text-sm font-medium text-foreground">{formatBaht(payment.amount)}</span>
                        <span
                          className={cn(
                            "rounded-md px-1.5 py-0.5 text-[11px] font-medium",
                            daysLeft <= 1
                              ? "bg-destructive-muted text-destructive"
                              : daysLeft <= 3
                                ? "bg-warning-muted text-warning"
                                : "bg-info-muted text-info",
                          )}
                        >
                          {daysLeft === 0 ? "วันนี้" : daysLeft === 1 ? "พรุ่งนี้" : `อีก ${daysLeft} วัน`}
                        </span>
                      </div>
                    </li>
                  )
                })}
                {upcomingPayments.length > LIST_LIMIT && (
                  <li className="pt-2.5 text-xs text-muted-foreground">และอีก {upcomingPayments.length - LIST_LIMIT} รายการ</li>
                )}
              </ul>
            )}
          </Panel>
        </div>

        {/* ตารางเดียวพร้อมตัวสลับ แทนสองตารางเดิมที่ใช้คอลัมน์ชุดเดียวกัน */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-base font-semibold text-foreground sm:text-lg">
              <Bell className="h-4 w-4 text-muted-foreground" />
              รายการค่าเช่า
            </h2>
            <div className="inline-flex rounded-lg border border-border bg-card p-0.5">
              {(
                [
                  { id: "outstanding", label: "ค้างชำระ", count: outstandingRows.length },
                  { id: "paid", label: "ชำระแล้ว", count: paidRows.length },
                  { id: "rooms", label: "รายห้อง", count: roomStatus.length },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPaymentTab(tab.id)}
                  aria-pressed={paymentTab === tab.id}
                  className={cn(
                    "action action-compact px-3 py-1.5 text-xs sm:text-sm",
                    paymentTab === tab.id
                      ? "bg-surface-raised text-foreground shadow-card"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tab.label}
                  <span className="tabular ml-1.5 text-[11px] text-muted-foreground">{tab.count}</span>
                </button>
              ))}
            </div>
          </div>

          {paymentTab === "rooms" ? (
            isLoading ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-28 animate-pulse rounded-lg bg-muted" />
                ))}
              </div>
            ) : roomStatus.length === 0 ? (
              <ChartEmpty height={140} message="ยังไม่มีห้องในระบบ" />
            ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {roomStatus.map(({ condo, tenant, payment, daysLeft }) => {
            const badge = daysLeft !== undefined && daysLeft <= EXPIRY_WARNING_DAYS.warning ? contractBadge(daysLeft) : undefined
            return (
              <div
                key={condo.id}
                className={cn(
                  "rounded-lg border bg-surface-raised p-3.5 transition-colors hover:border-border-strong",
                  tenant ? "border-border" : "border-dashed border-warning/40",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{condo.name}</p>
                    <p className="truncate text-xs text-muted-foreground">ห้อง {condo.room_number || "—"}</p>
                  </div>
                  {tenant ? (
                    payment ? (
                      <PaymentStatusBadge status={payment.status} className="shrink-0 px-1.5 py-0.5 text-[11px]" />
                    ) : (
                      <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                        ไม่มีบิลเดือนนี้
                      </span>
                    )
                  ) : (
                    <span className="shrink-0 rounded-md bg-warning-muted px-1.5 py-0.5 text-[11px] font-medium text-warning">
                      ห้องว่าง
                    </span>
                  )}
                </div>
                <div className="mt-3 space-y-1 border-t border-border pt-2.5 text-xs">
                  {tenant ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-muted-foreground">{tenant.full_name}</span>
                        <span className="tabular shrink-0 font-medium text-foreground">{formatBaht(tenant.monthly_rent)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">
                          สิ้นสุด {tenant.rental_end ? format(new Date(tenant.rental_end), "d MMM yy", { locale: th }) : "—"}
                        </span>
                        {badge && (
                          <span className={cn("shrink-0 rounded px-1 text-[10px] font-medium", badge.className)}>{badge.text}</span>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">ค่าผ่อน / เดือน</span>
                      <span className="tabular text-foreground">
                        {condo.installment_amount ? formatBaht(condo.installment_amount) : "—"}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
            )
          ) : (
          <DataTable
            data={activeRows}
            columns={paymentColumns}
            loading={isLoading}
            emptyMessage={
              paymentTab === "outstanding" ? "ไม่มีรายการค้างชำระ" : "ยังไม่มีรายการที่ชำระแล้ว"
            }
            itemsPerPage={6}
            showPagination
          />
          )}
        </div>
      </div>
    </MainLayout>
  )
}
