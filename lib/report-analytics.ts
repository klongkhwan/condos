import type { Condo, ExpenseRecord, IncomeRecord, RentPayment, Tenant } from "@/lib/supabase"

const MS_PER_DAY = 24 * 60 * 60 * 1000

export interface RoomPerformance {
  condoId: string
  condoName: string
  roomNumber: string
  tenantName?: string
  income: number
  expense: number
  net: number
  purchasePrice: number
  monthlyRent: number
  /** ค่าเช่าปัจจุบัน × 12 ÷ ราคาซื้อ (%) — undefined เมื่อไม่มีราคาซื้อ */
  grossYield?: number
  /** กำไรสุทธิในช่วงที่เลือก ÷ ราคาซื้อ (%) */
  netReturn?: number
}

/** สรุปรายรับ รายจ่าย กำไร และผลตอบแทนของแต่ละห้อง จากรายการที่กรองช่วงเวลามาแล้ว */
export function buildRoomPerformance(
  condos: Condo[],
  tenants: Tenant[],
  income: IncomeRecord[],
  expense: ExpenseRecord[],
): RoomPerformance[] {
  const sumBy = (rows: { condo_id: string; amount: number }[]) => {
    const map = new Map<string, number>()
    for (const r of rows) map.set(r.condo_id, (map.get(r.condo_id) ?? 0) + (Number(r.amount) || 0))
    return map
  }
  const incomeMap = sumBy(income)
  const expenseMap = sumBy(expense)

  return condos.map((condo) => {
    const tenant = tenants.find((t) => t.condo_id === condo.id && t.is_active)
    const inc = incomeMap.get(condo.id) ?? 0
    const exp = expenseMap.get(condo.id) ?? 0
    const purchasePrice = Number(condo.purchase_price) || 0
    const monthlyRent = Number(tenant?.monthly_rent) || 0
    return {
      condoId: condo.id,
      condoName: condo.name,
      roomNumber: condo.room_number ?? "",
      tenantName: tenant?.full_name,
      income: inc,
      expense: exp,
      net: inc - exp,
      purchasePrice,
      monthlyRent,
      grossYield: purchasePrice > 0 ? ((monthlyRent * 12) / purchasePrice) * 100 : undefined,
      netReturn: purchasePrice > 0 ? ((inc - exp) / purchasePrice) * 100 : undefined,
    }
  })
}

export interface TenantPaymentBehavior {
  tenantId: string
  tenantName: string
  roomLabel: string
  isActive: boolean
  total: number
  paid: number
  onTime: number
  /** % ของบิลที่จ่ายแล้วซึ่งจ่ายภายในวันครบกำหนด */
  onTimeRate?: number
  /** จำนวนวันที่จ่ายช้าเฉลี่ย นับเฉพาะบิลที่จ่ายช้า */
  avgLateDays?: number
  maxLateDays: number
  outstanding: number
  outstandingCount: number
}

/** วันระหว่างวันครบกำหนดกับวันจ่ายจริง (บวก = ช้า) โดยเทียบเฉพาะส่วนวันที่ */
export function lateDays(dueDate: string, paidDate: string): number {
  const due = Date.parse(dueDate.slice(0, 10))
  const paid = Date.parse(paidDate.slice(0, 10))
  return Math.round((paid - due) / MS_PER_DAY)
}

/** สรุปพฤติกรรมการจ่ายค่าเช่าของผู้เช่าแต่ละคน */
export function buildTenantPaymentBehavior(payments: RentPayment[]): TenantPaymentBehavior[] {
  const map = new Map<string, TenantPaymentBehavior & { lateSum: number; lateCount: number }>()

  for (const p of payments) {
    const tenant = p.tenant
    let row = map.get(p.tenant_id)
    if (!row) {
      row = {
        tenantId: p.tenant_id,
        tenantName: tenant?.full_name ?? "ไม่ทราบ",
        roomLabel: tenant?.condo ? `${tenant.condo.name} · ${tenant.condo.room_number ?? "—"}` : "—",
        isActive: tenant?.is_active ?? false,
        total: 0,
        paid: 0,
        onTime: 0,
        maxLateDays: 0,
        outstanding: 0,
        outstandingCount: 0,
        lateSum: 0,
        lateCount: 0,
      }
      map.set(p.tenant_id, row)
    }

    row.total++
    if (p.status === "paid") {
      row.paid++
      const late = p.paid_date ? lateDays(p.due_date, p.paid_date) : 0
      if (late <= 0) row.onTime++
      else {
        row.lateSum += late
        row.lateCount++
        row.maxLateDays = Math.max(row.maxLateDays, late)
      }
    } else {
      row.outstanding += Number(p.amount) || 0
      row.outstandingCount++
    }
  }

  return Array.from(map.values()).map(({ lateSum, lateCount, ...row }) => ({
    ...row,
    onTimeRate: row.paid > 0 ? (row.onTime / row.paid) * 100 : undefined,
    avgLateDays: lateCount > 0 ? lateSum / lateCount : undefined,
  }))
}

type CsvCell = string | number | null | undefined

/** แปลงตารางเป็น CSV (escape เครื่องหมายคำพูด จุลภาค และขึ้นบรรทัดใหม่) */
export function toCsv(headers: string[], rows: CsvCell[][]): string {
  const cell = (v: CsvCell) => {
    if (v === null || v === undefined) return ""
    const s = typeof v === "number" ? (Number.isFinite(v) ? String(Math.round(v * 100) / 100) : "") : v
    // ป้องกัน formula injection เมื่อเปิดใน Excel
    const safe = /^[=+\-@\t\r]/.test(s) && typeof v !== "number" ? `'${s}` : s
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
  }
  return [headers, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")
}

/** ดาวน์โหลด CSV พร้อม BOM ให้ Excel อ่านภาษาไทยถูก */
export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
