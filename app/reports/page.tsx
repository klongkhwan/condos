"use client"

import { useState, useMemo } from "react"
import { MainLayout } from "@/components/layout/main-layout"
import { QueryError } from "@/components/ui/query-error"
import { useAuth } from "@/lib/auth-context"
import { useChartModule } from "@/lib/hooks/use-chart-module"
import { useCondos, useRentPayments, useFinancialRecords, useTenants } from "@/lib/hooks/use-queries"
import { format } from "date-fns"
import { th } from "date-fns/locale"
import { Filter, DollarSign, TrendingUp, TrendingDown, Wallet, BarChart3, FileText, PieChart as PieChartIcon, Building2, Users, Download, Landmark, Percent, Clock, AlertTriangle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DataTable } from "@/components/ui/data-table"
import { buildRoomPerformance, buildTenantPaymentBehavior, downloadCsv, toCsv, type RoomPerformance, type TenantPaymentBehavior } from "@/lib/report-analytics"
import { cn } from "@/lib/utils"
import { MetricCard } from "@/components/ui/metric-card"
import { PageHeader } from "@/components/ui/page-header"
import { Panel, PanelHeader } from "@/components/ui/panel"
import { CategoryDonut } from "@/components/ui/category-donut"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  ChartEmpty,
  ChartLegend,
  ChartSkeleton,
  formatBaht,
  useChartAnimation,
  useChartTheme,
} from "@/lib/chart-theme"

const loadCharts = () => import("@/components/ui/finance-charts")

// Static data hoisted outside component to prevent recreation on every render
// See: Vercel Best Practices - rendering-hoist-jsx
const MONTH_OPTIONS_REPORT = [
  { value: "01", label: "มกราคม" },
  { value: "02", label: "กุมภาพันธ์" },
  { value: "03", label: "มีนาคม" },
  { value: "04", label: "เมษายน" },
  { value: "05", label: "พฤษภาคม" },
  { value: "06", label: "มิถุนายน" },
  { value: "07", label: "กรกฎาคม" },
  { value: "08", label: "สิงหาคม" },
  { value: "09", label: "กันยายน" },
  { value: "10", label: "ตุลาคม" },
  { value: "11", label: "พฤศจิกายน" },
  { value: "12", label: "ธันวาคม" },
];

type ReportTab = "overview" | "rooms" | "tenants" | "analysis"
type RoomSort = "net" | "grossYield" | "income"

const formatPercent = (value?: number, digits = 1) =>
  value === undefined || !Number.isFinite(value) ? "—" : `${value.toFixed(digits)}%`

export default function ReportsPage() {
  const { user } = useAuth()
  const chart = useChartTheme()
  const animateChart = useChartAnimation()
  const { incomeRecords, expenseRecords, loading: financialsLoading, error: financialsError, refetch: refetchFinancials } = useFinancialRecords(user?.id)
  const { payments, loading: paymentsLoading, error: paymentsError, refetch: refetchPayments } = useRentPayments(user?.id)
  const { condos, loading: condosLoading, error: condosError, refetch: refetchCondos } = useCondos(user?.id)
  const { tenants, loading: tenantsLoading, error: tenantsError, refetch: refetchTenants } = useTenants(user?.id)

  const [selectedYear, setSelectedYear] = useState<string>(new Date().getFullYear().toString())
  const [selectedMonth, setSelectedMonth] = useState<string>("all") // New state for month filter
  const [selectedCondoFilter, setSelectedCondoFilter] = useState<string>("all")
  const [activeTab, setActiveTab] = useState<ReportTab>("overview")
  const [roomSort, setRoomSort] = useState<RoomSort>("net")


  // Memoized filtered financial records based on year, month, and condo
  const filteredFinancialRecords = useMemo(() => {
    return {
      income: incomeRecords.filter((record) => {
        const recordDate = new Date(record.date)
        const recordYear = recordDate.getFullYear().toString()
        const recordMonth = (recordDate.getMonth() + 1).toString().padStart(2, "0") // Ensure 2 digits
        const yearMatch = selectedYear === "all" || recordYear === selectedYear
        const monthMatch = selectedMonth === "all" || recordMonth === selectedMonth
        const condoMatch = selectedCondoFilter === "all" || record.condo_id === selectedCondoFilter
        return yearMatch && monthMatch && condoMatch
      }),
      expense: expenseRecords.filter((record) => {
        const recordDate = new Date(record.date)
        const recordYear = recordDate.getFullYear().toString()
        const recordMonth = (recordDate.getMonth() + 1).toString().padStart(2, "0") // Ensure 2 digits
        const yearMatch = selectedYear === "all" || recordYear === selectedYear
        const monthMatch = selectedMonth === "all" || recordMonth === selectedMonth
        const condoMatch = selectedCondoFilter === "all" || record.condo_id === selectedCondoFilter
        return yearMatch && monthMatch && condoMatch
      }),
    }
  }, [incomeRecords, expenseRecords, selectedYear, selectedMonth, selectedCondoFilter])

  // Memoized filtered payments based on year, month, and condo
  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      const paymentDate = new Date(p.due_date)
      const paymentYear = paymentDate.getFullYear().toString()
      const paymentMonth = (paymentDate.getMonth() + 1).toString().padStart(2, "0") // Ensure 2 digits
      const yearMatch = selectedYear === "all" || paymentYear === selectedYear
      const monthMatch = selectedMonth === "all" || paymentMonth === selectedMonth
      const condoMatch = selectedCondoFilter === "all" || p.tenant?.condo_id === selectedCondoFilter
      return yearMatch && monthMatch && condoMatch
    })
  }, [payments, selectedYear, selectedMonth, selectedCondoFilter])

  // Monthly Financial Data for Bar Chart
  const monthlyFinancialData = useMemo(() => {
    const dataMap = new Map<string, { name: string; income: number; expense: number }>()

    // Use current year for month labels when "all" is selected
    const yearForLabels = selectedYear === "all" ? new Date().getFullYear() : Number.parseInt(selectedYear)

    // Initialize dataMap with all months for the selected year
    for (let i = 0; i < 12; i++) {
      const monthValue = (i + 1).toString().padStart(2, "0")
      const monthName = format(new Date(yearForLabels, i, 1), "MMM", { locale: th })
      dataMap.set(monthValue, { name: monthName, income: 0, expense: 0 })
    }

    // Populate data for income
    filteredFinancialRecords.income.forEach((record) => {
      const monthValue = (new Date(record.date).getMonth() + 1).toString().padStart(2, "0")
      const currentMonthData = dataMap.get(monthValue)
      if (currentMonthData) {
        currentMonthData.income += record.amount
      }
    })

    // Populate data for expenses
    filteredFinancialRecords.expense.forEach((record) => {
      const monthValue = (new Date(record.date).getMonth() + 1).toString().padStart(2, "0")
      const currentMonthData = dataMap.get(monthValue)
      if (currentMonthData) {
        currentMonthData.expense += record.amount
      }
    })

    // Convert map to array and sort by month number
    return Array.from(dataMap.entries())
      .sort(([monthA], [monthB]) => Number.parseInt(monthA) - Number.parseInt(monthB))
      .map(([, value]) => ({ ...value, net: value.income - value.expense }))
  }, [filteredFinancialRecords.income, filteredFinancialRecords.expense, selectedYear])

  // Payment Status Data for Pie Chart
  const paymentStatusData = useMemo(() => {
    const statusCounts = {
      paid: 0,
      unpaid: 0,
      overdue: 0,
    }

    filteredPayments.forEach((payment) => {
      statusCounts[payment.status]++
    })

    return [
      { name: "ชำระแล้ว", value: statusCounts.paid, color: chart["chart-2"] },
      { name: "ยังไม่ชำระ", value: statusCounts.unpaid, color: chart["chart-4"] },
      { name: "เกินกำหนด", value: statusCounts.overdue, color: chart["chart-3"] },
    ].filter((item) => item.value > 0) // กรองรายการที่มีค่า 0 ออก
  }, [filteredPayments, chart])

  // Income by Category Data for Pie Chart
  const incomeByCategoryData = useMemo(() => {
    const categoryMap = new Map<string, number>()
    filteredFinancialRecords.income.forEach((record) => {
      const category = record.category || "ไม่ระบุ"
      categoryMap.set(category, (categoryMap.get(category) || 0) + record.amount)
    })
    return Array.from(categoryMap.entries()).map(([name, value]) => ({ name, value }))
  }, [filteredFinancialRecords.income])

  // Expense by Category Data for Pie Chart
  const expenseByCategoryData = useMemo(() => {
    const categoryMap = new Map<string, number>()
    filteredFinancialRecords.expense.forEach((record) => {
      const category = record.category || "ไม่ระบุ"
      categoryMap.set(category, (categoryMap.get(category) || 0) + record.amount)
    })
    return Array.from(categoryMap.entries()).map(([name, value]) => ({ name, value }))
  }, [filteredFinancialRecords.expense])

  // Available Years for filter - always include current year, filter out invalid years (e.g., Buddhist Era stored incorrectly)
  const availableYears = useMemo(() => {
    const currentYear = new Date().getFullYear()
    const years = new Set<number>()
    // Always add current year so it's selectable even if no data exists
    years.add(currentYear)
    
    // Helper to add year only if valid (CE years between 2000 and currentYear + 1)
    const addIfValid = (year: number) => {
      if (year >= 2000 && year <= currentYear + 1) {
        years.add(year)
      }
    }
    
    incomeRecords.forEach((r) => addIfValid(new Date(r.date).getFullYear()))
    expenseRecords.forEach((r) => addIfValid(new Date(r.date).getFullYear()))
    payments.forEach((p) => addIfValid(new Date(p.due_date).getFullYear()))
    return Array.from(years).sort((a, b) => b - a)
  }, [incomeRecords, expenseRecords, payments])

  // Financial Summary
  const totalIncome = filteredFinancialRecords.income.reduce((sum, record) => sum + record.amount, 0)
  const totalExpenses = filteredFinancialRecords.expense.reduce((sum, record) => sum + record.amount, 0)
  const netIncome = totalIncome - totalExpenses

  // Installment vs Rent Analysis - เงินออกเพิ่มต่อเดือน
  // Only condos still in use pay an installment; deactivated ones are hidden elsewhere.
  const activeCondos = useMemo(() => condos.filter((c) => c.is_active), [condos])

  const installmentAnalysis = useMemo(() => {
    return activeCondos.map((condo) => {
      const activeTenant = tenants.find(
        (t) => t.condo_id === condo.id && t.is_active
      );
      const installment = condo.installment_amount || 0;
      const rent = activeTenant?.monthly_rent || 0;
      const difference = installment - rent;
      
      return {
        condoId: condo.id,
        condoName: condo.name,
        roomNumber: condo.room_number,
        installment,
        rent,
        difference,
        hasTenant: !!activeTenant,
        tenantName: activeTenant?.full_name || "-",
      };
    });
  }, [activeCondos, tenants]);

  // Summary totals
  const totalInstallment = installmentAnalysis.reduce((sum, item) => sum + item.installment, 0);
  const totalRent = installmentAnalysis.reduce((sum, item) => sum + item.rent, 0);
  const totalDifference = totalInstallment - totalRent;

  // ผลประกอบการรายห้องในช่วงที่เลือก
  const roomRows = useMemo(() => {
    // A deactivated condo stays in the table only while the period still has its records.
    const withRecords = new Set([...filteredFinancialRecords.income, ...filteredFinancialRecords.expense].map((r) => r.condo_id))
    const scoped = (selectedCondoFilter === "all" ? condos : condos.filter((c) => c.id === selectedCondoFilter))
      .filter((c) => c.is_active || withRecords.has(c.id))
    const rows = buildRoomPerformance(scoped, tenants, filteredFinancialRecords.income, filteredFinancialRecords.expense)
    return rows.sort((a, b) => (b[roomSort] ?? -Infinity) - (a[roomSort] ?? -Infinity))
  }, [condos, tenants, filteredFinancialRecords.income, filteredFinancialRecords.expense, selectedCondoFilter, roomSort])

  const roomSummary = useMemo(() => {
    const invested = roomRows.reduce((sum, r) => sum + r.purchasePrice, 0)
    const pricedRooms = roomRows.filter((r) => r.purchasePrice > 0)
    const pricedRent = pricedRooms.reduce((sum, r) => sum + r.monthlyRent, 0)
    const pricedInvested = pricedRooms.reduce((sum, r) => sum + r.purchasePrice, 0)
    const net = roomRows.reduce((sum, r) => sum + r.net, 0)
    return {
      invested,
      grossYield: pricedInvested > 0 ? ((pricedRent * 12) / pricedInvested) * 100 : undefined,
      net,
      missingPrice: roomRows.length - pricedRooms.length,
    }
  }, [roomRows])

  // พฤติกรรมการจ่ายค่าเช่า — คนที่มียอดค้างและจ่ายช้าขึ้นก่อน
  const tenantRows = useMemo(
    () =>
      buildTenantPaymentBehavior(filteredPayments).sort(
        (a, b) => b.outstanding - a.outstanding || (b.avgLateDays ?? 0) - (a.avgLateDays ?? 0),
      ),
    [filteredPayments],
  )

  const tenantSummary = useMemo(() => {
    const paid = tenantRows.reduce((sum, r) => sum + r.paid, 0)
    const onTime = tenantRows.reduce((sum, r) => sum + r.onTime, 0)
    const late = tenantRows.filter((r) => r.avgLateDays !== undefined)
    const lateBills = late.reduce((sum, r) => sum + (r.paid - r.onTime), 0)
    const lateDaysTotal = late.reduce((sum, r) => sum + (r.avgLateDays ?? 0) * (r.paid - r.onTime), 0)
    return {
      onTimeRate: paid > 0 ? (onTime / paid) * 100 : undefined,
      avgLateDays: lateBills > 0 ? lateDaysTotal / lateBills : undefined,
      outstanding: tenantRows.reduce((sum, r) => sum + r.outstanding, 0),
      outstandingCount: tenantRows.reduce((sum, r) => sum + r.outstandingCount, 0),
    }
  }, [tenantRows])

  const roomColumns = [
    {
      key: "condoName",
      header: "ห้อง",
      render: (r: RoomPerformance) => (
        <div className="min-w-0 max-w-[9rem] sm:max-w-[11rem] xl:max-w-[16rem]">
          <p className="truncate font-medium text-foreground">{r.condoName}</p>
          <p className="truncate text-xs text-muted-foreground">
            ห้อง {r.roomNumber || "—"} · {r.tenantName ?? <span className="text-warning">ว่าง</span>}
          </p>
        </div>
      ),
    },
    {
      key: "income",
      header: "รายรับ / รายจ่าย",
      align: "right" as const,
      hideOnMobile: true,
      render: (r: RoomPerformance) => (
        <div className="tabular leading-tight">
          <p className="text-foreground">{formatBaht(r.income)}</p>
          <p className="text-xs text-muted-foreground">− {formatBaht(r.expense)}</p>
        </div>
      ),
    },
    {
      key: "net",
      header: "กำไรสุทธิ",
      align: "right" as const,
      render: (r: RoomPerformance) => (
        <span className={cn("tabular font-medium", r.net > 0 ? "text-success" : r.net < 0 ? "text-destructive" : "text-muted-foreground")}>
          {formatBaht(r.net)}
        </span>
      ),
    },
    {
      key: "grossYield",
      header: "Yield",
      align: "right" as const,
      render: (r: RoomPerformance) => (
        <span
          className={cn(
            "tabular font-medium",
            r.grossYield === undefined ? "text-muted-foreground" : r.grossYield >= 6 ? "text-success" : r.grossYield >= 4 ? "text-warning" : "text-destructive",
          )}
        >
          {formatPercent(r.grossYield)}
          <span className="block whitespace-nowrap text-[11px] font-normal text-muted-foreground">
            {r.purchasePrice > 0 ? `ซื้อ ${formatBaht(r.purchasePrice)}` : "ไม่มีราคาซื้อ"}
          </span>
        </span>
      ),
    },
    { key: "netReturn", header: "ผลตอบแทน", align: "right" as const, hideOnMobile: true, render: (r: RoomPerformance) => <span className="tabular whitespace-nowrap text-muted-foreground">{formatPercent(r.netReturn, 2)}</span> },
  ]

  const tenantColumns = [
    {
      key: "tenantName",
      header: "ผู้เช่า",
      render: (r: TenantPaymentBehavior) => (
        <div className="min-w-0 max-w-[9rem] sm:max-w-[11rem] xl:max-w-[16rem]">
          <p className="truncate font-medium text-foreground">
            {r.tenantName}
            {!r.isActive && <span className="ml-1.5 rounded bg-muted px-1 text-[10px] font-normal text-muted-foreground">ย้ายออกแล้ว</span>}
          </p>
          <p className="truncate text-xs text-muted-foreground">{r.roomLabel}</p>
        </div>
      ),
    },
    { key: "total", header: "บิล", align: "right" as const, hideOnMobile: true, render: (r: TenantPaymentBehavior) => <span className="tabular text-muted-foreground">{r.paid}/{r.total}</span> },
    {
      key: "onTimeRate",
      header: "ตรงเวลา",
      align: "right" as const,
      render: (r: TenantPaymentBehavior) => (
        <span
          className={cn(
            "tabular font-medium",
            r.onTimeRate === undefined ? "text-muted-foreground" : r.onTimeRate >= 90 ? "text-success" : r.onTimeRate >= 60 ? "text-warning" : "text-destructive",
          )}
        >
          {formatPercent(r.onTimeRate, 0)}
        </span>
      ),
    },
    {
      key: "avgLateDays",
      header: "ช้าเฉลี่ย",
      align: "right" as const,
      hideOnMobile: true,
      render: (r: TenantPaymentBehavior) => (
        <span className="tabular text-muted-foreground">
          {r.avgLateDays === undefined ? "—" : `${r.avgLateDays.toFixed(1)} วัน`}
          {r.maxLateDays > 0 && <span className="ml-1 text-[11px]">(สูงสุด {r.maxLateDays})</span>}
        </span>
      ),
    },
    {
      key: "outstanding",
      header: "ค้างชำระ",
      align: "right" as const,
      render: (r: TenantPaymentBehavior) =>
        r.outstanding > 0 ? (
          <span className="tabular font-medium text-destructive">
            {formatBaht(r.outstanding)}
            <span className="ml-1 text-[11px] font-normal text-muted-foreground">{r.outstandingCount} บิล</span>
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
  ]

  const handleExport = () => {
    const slug = `${selectedYear === "all" ? "all" : Number.parseInt(selectedYear) + 543}${selectedMonth !== "all" ? `-${selectedMonth}` : ""}`
    const round = (n?: number) => (n === undefined ? "" : Math.round(n * 100) / 100)
    if (activeTab === "overview") {
      downloadCsv(
        `report-overview-${slug}.csv`,
        toCsv(["เดือน", "รายรับ", "รายจ่าย", "กำไรสุทธิ"], monthlyFinancialData.map((m) => [m.name, m.income, m.expense, m.net])),
      )
    } else if (activeTab === "rooms") {
      downloadCsv(
        `report-rooms-${slug}.csv`,
        toCsv(
          ["คอนโด", "ห้อง", "ผู้เช่า", "รายรับ", "รายจ่าย", "กำไรสุทธิ", "ราคาซื้อ", "ค่าเช่า/เดือน", "Yield ต่อปี (%)", "ผลตอบแทนช่วงนี้ (%)"],
          roomRows.map((r) => [r.condoName, r.roomNumber, r.tenantName ?? "ว่าง", r.income, r.expense, r.net, r.purchasePrice || "", r.monthlyRent, round(r.grossYield), round(r.netReturn)]),
        ),
      )
    } else if (activeTab === "tenants") {
      downloadCsv(
        `report-tenants-${slug}.csv`,
        toCsv(
          ["ผู้เช่า", "ห้อง", "สถานะ", "บิลทั้งหมด", "จ่ายแล้ว", "จ่ายตรงเวลา", "ตรงเวลา (%)", "ช้าเฉลี่ย (วัน)", "ช้าสูงสุด (วัน)", "ยอดค้าง"],
          tenantRows.map((r) => [r.tenantName, r.roomLabel, r.isActive ? "เช่าอยู่" : "ย้ายออกแล้ว", r.total, r.paid, r.onTime, round(r.onTimeRate), round(r.avgLateDays), r.maxLateDays, r.outstanding]),
        ),
      )
    } else {
      downloadCsv(
        `report-installment.csv`,
        toCsv(
          ["คอนโด", "ห้อง", "ผู้เช่า", "ยอดผ่อน/เดือน", "ค่าเช่า/เดือน", "เงินออกเพิ่ม/เดือน"],
          installmentAnalysis.map((i) => [i.condoName, i.roomNumber, i.hasTenant ? i.tenantName : "ว่าง", i.installment, i.rent, i.difference]),
        ),
      )
    }
  }

  const hasMonthlyData = monthlyFinancialData.some((m) => m.income > 0 || m.expense > 0)
  const charts = useChartModule(loadCharts, hasMonthlyData)
  const periodLabel = `${selectedYear === "all" ? "ทุกปี" : Number.parseInt(selectedYear) + 543}${
    selectedMonth !== "all" ? ` · ${MONTH_OPTIONS_REPORT.find((m) => m.value === selectedMonth)?.label}` : ""
  }`

  if (condosError || tenantsError || paymentsError || financialsError) return <MainLayout><QueryError onRetry={() => Promise.all([refetchCondos(), refetchTenants(), refetchPayments(), refetchFinancials()])} /></MainLayout>

  return (
    <MainLayout>
      <div className="space-y-5 sm:space-y-6">
        <PageHeader
          title="รายงานและสถิติ"
          description="ภาพรวมการเงินและสถานะการชำระค่าเช่า"
          icon={FileText}
          actions={
            <Button
              variant="outline"
              type="button"
              onClick={handleExport}
              disabled={financialsLoading || paymentsLoading || condosLoading || tenantsLoading}
              className="inline-flex items-center gap-2 text-muted-foreground shadow-card hover:bg-surface-raised hover:text-foreground"
            >
              <Download className="h-4 w-4" />
              ส่งออก CSV
            </Button>
          }
        />

        {/* ตัวกรอง — อยู่เหนือแท็บ ใช้ร่วมกับแท็บภาพรวม รายห้อง และผู้เช่า */}
        {activeTab !== "analysis" && (
        <div className="surface-card surface-padding flex flex-wrap items-center gap-2 sm:gap-4">
          <Filter className="h-4 w-4 sm:h-5 sm:w-5 text-muted-foreground hidden sm:block" />
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <label className="text-xs sm:text-sm font-medium text-foreground" htmlFor="reports-f1">ปี:</label>
            <select id="reports-f1"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="control sm:px-3"
            >
              <option value="all">ทุกปี</option>
              {availableYears.length > 0 ? (
                availableYears.map((year) => (
                  <option key={year} value={year.toString()}>
                    {year + 543}
                  </option>
                ))
              ) : (
                <option value={new Date().getFullYear().toString()}>{new Date().getFullYear() + 543}</option>
              )}
            </select>
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            <label className="text-xs sm:text-sm font-medium text-foreground" htmlFor="reports-f2">เดือน:</label>
            <select id="reports-f2"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="control sm:px-3"
            >
              <option value="all">ทั้งหมด</option>
              {MONTH_OPTIONS_REPORT.map((month) => (
                <option key={month.value} value={month.value}>
                  {month.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            <label className="text-xs sm:text-sm font-medium text-foreground" htmlFor="reports-f3">คอนโด:</label>
            <select id="reports-f3"
              value={selectedCondoFilter}
              onChange={(e) => setSelectedCondoFilter(e.target.value)}
              className="control sm:px-3 w-[100px] md:w-48"
            >
              <option value="all">ทั้งหมด</option>
              {condos.map((condo) => (
                <option key={condo.id} value={condo.id}>
                  {condo.name} ({condo.room_number})
                </option>
              ))}
            </select>
          </div>
        </div>
        )}

        {/* แท็บรายงาน — แยกมุมมองเพื่อไม่ให้หน้ายาวต่อกัน */}
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as ReportTab)} className="w-full">
          <TabsList className="grid w-full grid-cols-4 bg-card p-1 border border-input rounded-lg mb-4 sm:mb-6">
            <TabsTrigger
              value="overview"
              className="flex items-center gap-1.5 px-1 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground sm:gap-2 sm:text-sm"
            >
              <BarChart3 className="hidden h-4 w-4 sm:block" />
              ภาพรวม
            </TabsTrigger>
            <TabsTrigger
              value="rooms"
              className="flex items-center gap-1.5 px-1 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground sm:gap-2 sm:text-sm"
            >
              <Building2 className="hidden h-4 w-4 sm:block" />
              รายห้อง
            </TabsTrigger>
            <TabsTrigger
              value="tenants"
              className="flex items-center gap-1.5 px-1 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground sm:gap-2 sm:text-sm"
            >
              <Users className="hidden h-4 w-4 sm:block" />
              ผู้เช่า
            </TabsTrigger>
            <TabsTrigger
              value="analysis"
              className="flex items-center gap-1.5 px-1 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground sm:gap-2 sm:text-sm"
            >
              <Wallet className="hidden h-4 w-4 sm:block" />
              ค่าผ่อน
            </TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-4 sm:space-y-6">
            {/* Summary Statistics */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
              <MetricCard
                label="รายรับรวม"
                value={formatBaht(totalIncome)}
                caption={periodLabel}
                icon={TrendingUp}
                tone="info"
                loading={financialsLoading}
              />
              <MetricCard
                label="รายจ่ายรวม"
                value={formatBaht(totalExpenses)}
                caption={periodLabel}
                icon={TrendingDown}
                tone="warning"
                loading={financialsLoading}
              />
              <MetricCard
                label="กำไรสุทธิ"
                value={formatBaht(netIncome)}
                caption={totalIncome > 0 ? `อัตรากำไร ${Math.round((netIncome / totalIncome) * 100)}%` : periodLabel}
                icon={DollarSign}
                tone={netIncome >= 0 ? "success" : "danger"}
                spark={monthlyFinancialData.map((m) => m.net)}
                loading={financialsLoading}
              />
            </div>

            {/* Monthly Financial Chart */}
            <Panel>
              <PanelHeader
                title="รายรับและรายจ่ายรายเดือน"
                description={periodLabel}
                icon={BarChart3}
                actions={
                  <ChartLegend
                    items={[
                      { label: "รายรับ", color: chart["chart-1"], variant: "line" },
                      { label: "รายจ่าย", color: chart["chart-3"], variant: "dashed" },
                    ]}
                  />
                }
              />
              {financialsLoading ? (
                <ChartSkeleton height={280} />
              ) : !hasMonthlyData ? (
                <ChartEmpty height={280} message="ไม่พบข้อมูลสำหรับตัวกรองที่เลือก" />
              ) : (
                <div className="h-[280px] w-full">
                  {charts ? <charts.MonthlyFinancialChart data={monthlyFinancialData} animate={animateChart} /> : <ChartSkeleton height={280} />}
                </div>
              )}
            </Panel>

            {/* รายรับ/รายจ่ายตามหมวด และสถานะการชำระ — สามแผงในแถวเดียว */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              <Panel>
                <PanelHeader title="รายรับตามหมวดหมู่" description={periodLabel} icon={TrendingUp} />
                {financialsLoading ? (
                  <ChartSkeleton height={220} />
                ) : (
                  <CategoryDonut
                    data={incomeByCategoryData}
                    centerLabel="รายรับรวม"
                    emptyMessage="ไม่พบข้อมูลรายรับสำหรับตัวกรองที่เลือก"
                    height={200}
                  />
                )}
              </Panel>

              <Panel>
                <PanelHeader title="รายจ่ายตามหมวดหมู่" description={periodLabel} icon={TrendingDown} />
                {financialsLoading ? (
                  <ChartSkeleton height={220} />
                ) : (
                  <CategoryDonut
                    data={expenseByCategoryData}
                    centerLabel="รายจ่ายรวม"
                    emptyMessage="ไม่พบข้อมูลรายจ่ายสำหรับตัวกรองที่เลือก"
                    height={200}
                  />
                )}
              </Panel>

            {/* Payment Status */}
            <Panel className="md:col-span-2 xl:col-span-1">
              <PanelHeader title="สถานะการชำระค่าเช่า" description={periodLabel} icon={PieChartIcon} />
              {paymentsLoading ? (
                <ChartSkeleton height={220} />
              ) : (
                <CategoryDonut
                  data={paymentStatusData}
                  centerLabel="ทั้งหมด"
                  formatValue={(value) => `${Math.round(value).toLocaleString("th-TH")} รายการ`}
                  emptyMessage="ไม่พบข้อมูลการชำระค่าเช่าสำหรับตัวกรองที่เลือก"
                  height={200}
                />
              )}
            </Panel>
            </div>
          </TabsContent>

          {/* รายห้อง — กำไรขาดทุนและผลตอบแทนเทียบราคาซื้อ */}
          <TabsContent value="rooms" className="space-y-4 sm:space-y-6">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
              <MetricCard
                label="เงินลงทุนรวม"
                value={formatBaht(roomSummary.invested)}
                caption={roomSummary.missingPrice > 0 ? `${roomSummary.missingPrice} ห้องยังไม่ได้ระบุราคาซื้อ` : `${roomRows.length} ห้อง`}
                icon={Landmark}
                tone="neutral"
                loading={condosLoading}
              />
              <MetricCard
                label="Yield เฉลี่ยต่อปี"
                value={formatPercent(roomSummary.grossYield)}
                caption="ค่าเช่าปัจจุบัน × 12 ÷ ราคาซื้อ"
                icon={Percent}
                tone={roomSummary.grossYield === undefined ? "neutral" : roomSummary.grossYield >= 6 ? "success" : roomSummary.grossYield >= 4 ? "warning" : "danger"}
                hint="ผลตอบแทนจากค่าเช่าก่อนหักค่าใช้จ่าย คิดเฉพาะห้องที่ระบุราคาซื้อ"
                loading={condosLoading || tenantsLoading}
              />
              <MetricCard
                label="กำไรสุทธิทุกห้อง"
                value={formatBaht(roomSummary.net)}
                caption={periodLabel}
                icon={DollarSign}
                tone={roomSummary.net >= 0 ? "success" : "danger"}
                loading={financialsLoading}
              />
            </div>

            <Panel>
              <PanelHeader
                title="ผลประกอบการรายห้อง"
                description={periodLabel}
                icon={Building2}
                actions={
                  <select
                    aria-label="เรียงตาม"
                    value={roomSort}
                    onChange={(e) => setRoomSort(e.target.value as RoomSort)}
                    className="control text-xs sm:text-sm"
                  >
                    <option value="net">เรียงตามกำไรสุทธิ</option>
                    <option value="grossYield">เรียงตาม Yield</option>
                    <option value="income">เรียงตามรายรับ</option>
                  </select>
                }
              />
              <DataTable
                data={roomRows}
                columns={roomColumns}
                loading={condosLoading || financialsLoading}
                emptyMessage="ยังไม่มีห้องในระบบ"
                itemsPerPage={10}
                showPagination
              />
            </Panel>
          </TabsContent>

          {/* ผู้เช่า — พฤติกรรมการจ่ายค่าเช่า */}
          <TabsContent value="tenants" className="space-y-4 sm:space-y-6">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
              <MetricCard
                label="จ่ายตรงเวลา"
                value={formatPercent(tenantSummary.onTimeRate, 0)}
                caption="ของบิลที่จ่ายแล้ว"
                icon={Clock}
                tone={tenantSummary.onTimeRate === undefined ? "neutral" : tenantSummary.onTimeRate >= 90 ? "success" : tenantSummary.onTimeRate >= 60 ? "warning" : "danger"}
                loading={paymentsLoading}
              />
              <MetricCard
                label="จ่ายช้าเฉลี่ย"
                value={tenantSummary.avgLateDays === undefined ? "—" : `${tenantSummary.avgLateDays.toFixed(1)} วัน`}
                caption="นับเฉพาะบิลที่จ่ายหลังวันครบกำหนด"
                icon={Clock}
                tone="info"
                loading={paymentsLoading}
              />
              <MetricCard
                label="ยอดค้างชำระ"
                value={formatBaht(tenantSummary.outstanding)}
                caption={`${tenantSummary.outstandingCount} บิล · ${periodLabel}`}
                icon={AlertTriangle}
                tone={tenantSummary.outstanding > 0 ? "danger" : "success"}
                loading={paymentsLoading}
              />
            </div>

            <Panel>
              <PanelHeader title="พฤติกรรมการจ่ายค่าเช่า" description={`ตามวันครบกำหนด · ${periodLabel}`} icon={Users} />
              <DataTable
                data={tenantRows}
                columns={tenantColumns}
                loading={paymentsLoading}
                emptyMessage="ไม่พบรายการค่าเช่าสำหรับตัวกรองที่เลือก"
                itemsPerPage={10}
                showPagination
              />
            </Panel>
          </TabsContent>

          {/* Analysis Tab */}
          <TabsContent value="analysis" className="space-y-4 sm:space-y-6">
            {/* Installment vs Rent Analysis */}
            <div className="surface-card surface-padding">
              <h2 className="text-base sm:text-xl font-semibold text-foreground mb-3 sm:mb-4 flex items-center gap-2">
                <Wallet className="h-4 w-4 sm:h-5 sm:w-5 text-warning" />
                <span className="hidden sm:inline">วิเคราะห์เงินออกเพิ่มต่อเดือน (ยอดผ่อน - ค่าเช่า)</span>
                <span className="sm:hidden">เงินออกเพิ่ม/เดือน</span>
              </h2>
              
              {/* Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-4 sm:mb-6">
                <div className="bg-muted rounded-lg p-3 sm:p-4 border border-input">
                  <div className="text-xs sm:text-sm text-muted-foreground mb-1">ยอดผ่อนรวม/เดือน</div>
                  <div className="text-lg sm:text-xl font-bold text-foreground">{formatBaht(totalInstallment)}</div>
                </div>
                <div className="bg-muted rounded-lg p-3 sm:p-4 border border-input">
                  <div className="text-xs sm:text-sm text-muted-foreground mb-1">ค่าเช่ารวม/เดือน</div>
                  <div className="text-lg sm:text-xl font-bold text-success">{formatBaht(totalRent)}</div>
                </div>
                <div className={`rounded-lg p-3 sm:p-4 border ${totalDifference > 0 ? 'bg-destructive-muted border-destructive/40' : 'bg-success-muted border-primary/40'}`}>
                  <div className="text-xs sm:text-sm text-muted-foreground mb-1">เงินออกเพิ่มรวม/เดือน</div>
                  <div className={`text-lg sm:text-xl font-bold ${totalDifference > 0 ? 'text-destructive' : 'text-success'}`}>
                    {totalDifference > 0 ? '+' : ''}{formatBaht(totalDifference)}
                  </div>
                </div>
              </div>

              {/* Analysis Table */}
              {condosLoading || tenantsLoading ? (
                <div className="text-muted-foreground text-center py-10">กำลังโหลดข้อมูล...</div>
              ) : installmentAnalysis.length === 0 ? (
                <div className="text-muted-foreground text-center py-10">ไม่พบข้อมูลคอนโด</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted text-foreground">
                      <tr>
                        <th className="px-4 py-3 text-left">คอนโด</th>
                        <th className="px-4 py-3 text-left">ผู้เช่า</th>
                        <th className="px-4 py-3 text-right">ยอดผ่อน/เดือน</th>
                        <th className="px-4 py-3 text-right">ค่าเช่า/เดือน</th>
                        <th className="px-4 py-3 text-right">เงินออกเพิ่ม/เดือน</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {installmentAnalysis.map((item) => (
                        <tr key={item.condoId} className="hover:bg-accent/30 transition-colors">
                          <td className="px-4 py-3">
                            <div className="font-medium text-foreground">{item.condoName}</div>
                            <div className="text-xs text-muted-foreground">ห้อง {item.roomNumber}</div>
                          </td>
                          <td className="px-4 py-3">
                            {item.hasTenant ? (
                              <span className="text-success">{item.tenantName}</span>
                            ) : (
                              <span className="text-warning">ว่าง</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right text-foreground">
                            {formatBaht(item.installment)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {item.hasTenant ? (
                              <span className="text-success">{formatBaht(item.rent)}</span>
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span className={`font-medium ${item.difference > 0 ? 'text-destructive' : item.difference < 0 ? 'text-success' : 'text-muted-foreground'}`}>
                              {item.difference > 0 ? '+' : ''}{item.difference === 0 ? '-' : `${formatBaht(item.difference)}`}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Note */}
              <div className="mt-4 text-xs text-muted-foreground bg-muted/30 rounded-lg p-3">
                <strong>หมายเหตุ:</strong> แสดงเฉพาะผู้เช่าที่กำลังเช่าอยู่ (Active) • 
                <span className="text-destructive">สีแดง</span> = ต้องออกเงินเพิ่ม • 
                <span className="text-success">สีเขียว</span> = มีกำไร/เหลือเก็บ
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  )
}
