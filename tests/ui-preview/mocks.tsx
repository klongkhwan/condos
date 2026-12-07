import React, { createContext, useContext, useState } from "react"
import { useTheme } from "next-themes"
import { mockCondos, mockTenants, mockRentPayments, mockIncomeRecords, mockExpenseRecords, mockTenantHistory } from "../../lib/mock-data"

const demoUser = { id: "demo-owner", full_name: "ผู้ใช้ตัวอย่าง", email: "demo@example.invalid" }
export const useAuth = () => ({ user: ["/login", "/register"].includes(location.pathname) || new URLSearchParams(location.search).has("signed-out") ? null : demoUser, isLoading: false, authError: null, refetchUser: async () => {}, logout: simulateAction, login: simulateAction, signup: simulateAction })
export const usePathname = () => location.pathname
const router = { push: (url: string) => location.assign(url), replace: (url: string) => location.replace(url), refresh() {} }
export const useRouter = () => router
export const useSearchParams = () => new URLSearchParams(location.search)
export default function Link({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) { return <a href={href} {...props}>{children}</a> }

const data = [
  { id: "demo-today", user_id: "demo-owner", date: new Date().toISOString().slice(0, 10), total_count: 3, high_count: 1, medium_count: 1, is_read: false, email_sent: false, items: [
    { priority: "high", type: "rent_overdue", title: "ค่าเช่าค้างชำระ — ห้องตัวอย่างสำหรับทดสอบข้อความยาว", message: "รายการนี้เป็นข้อมูลจำลอง กรุณาตรวจสอบวันที่และยอดชำระก่อนติดตามผู้เช่า " + "https://example.invalid/" + "long-reference-".repeat(12), amount: 9500 },
    { priority: "medium", type: "contract_expiring", title: "สัญญาใกล้ครบกำหนด", message: "เหลือเวลา 30 วัน นัดหมายผู้เช่าเพื่อยืนยันการต่อสัญญา" },
    { priority: "low", type: "payment_received", title: "รับค่าเช่าแล้ว", message: "ทดสอบการแสดงผลจำนวนเงินศูนย์", amount: 0 },
  ] },
  { id: "demo-old", user_id: "demo-owner", date: "2020-01-02", total_count: 1, high_count: 0, medium_count: 0, is_read: true, email_sent: true, items: [
    { priority: "low", type: "payment_received", title: "ข้อมูลย้อนหลัง", message: "ใช้ตรวจว่าตัวกรองไม่ซ่อนรายการเก่าโดยไม่ได้ตั้งใจ", amount: 5000 },
  ] },
]
const Context = createContext<any>(null)
export function ReviewDataProvider({ children }: { children: React.ReactNode }) {
  const [scenario, setScenario] = useState(new URLSearchParams(location.search).get("scenario") ?? "normal")
  const [summaries, setSummaries] = useState(data)
  return <Context.Provider value={{ scenario, setScenario, summaries, setSummaries }}>{children}</Context.Provider>
}
export function ScenarioControls({ routes }: { routes: string[] }) {
  const { scenario, setScenario, setSummaries } = useContext(Context)
  const { resolvedTheme, setTheme } = useTheme()
  return <aside className="flex shrink-0 flex-wrap items-center gap-2 border-b bg-card p-2 text-xs" data-preview-controls>
    <strong>UI preview · ข้อมูลจำลอง · ไม่มีการเชื่อมต่อ Supabase</strong>{" "}
    <label>หน้า <select className="rounded border bg-muted p-2" aria-label="Preview page" value={location.pathname} onChange={e => location.assign(e.target.value)}>{routes.map(route => <option key={route}>{route}</option>)}</select></label>
    <label>สถานการณ์ <select className="rounded border bg-muted p-2" aria-label="สถานการณ์ทดสอบ" value={scenario} onChange={e => { setScenario(e.target.value); setSummaries(data); const url = new URL(location.href); url.searchParams.set("scenario", e.target.value); history.replaceState(null, "", url) }}>
      <option value="normal">ปกติ</option><option value="write-error">บันทึกสถานะไม่สำเร็จ</option>
      <option value="empty">ไม่มีข้อมูล</option><option value="loading">กำลังโหลด</option><option value="load-error">โหลดไม่สำเร็จ</option><option value="pending">กำลังบันทึก</option>
    </select></label>
    <button type="button" className="rounded border p-2" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")} aria-label="Preview theme">{resolvedTheme ?? "theme"}</button>
  </aside>
}

const today = new Date().toISOString().slice(0, 10)
const condos = mockCondos.map((row, i) => ({ ...row, user_id: demoUser.id, name: i ? row.name : "คอนโดตัวอย่าง — ข้อความภาษาไทยสำหรับตรวจการตัดบรรทัด", address: "กรุงเทพมหานคร", created_at: today }))
const tenants = mockTenants.map((row, i) => ({ ...row, full_name: i ? row.full_name : "ผู้เช่าตัวอย่าง", rental_start: today.slice(0, 4) + "-01-01", rental_end: today.slice(0, 4) + "-12-31", condo: condos.find(c => c.id === row.condo_id) }))
const payments = Array.from({ length: 14 }, (_, i) => ({ ...mockRentPayments[i % mockRentPayments.length], id: `payment-${i}`, due_date: today, paid_date: i % 3 === 0 ? today : null, status: ["paid", "unpaid", "overdue"][i % 3], tenant: tenants[i % tenants.length], tenant_id: tenants[i % tenants.length].id }))
const financialRows = (rows: typeof mockIncomeRecords | typeof mockExpenseRecords) => rows.map(row => ({ ...row, date: today, condo: condos.find(c => c.id === row.condo_id) }))
function useRows<T>(rows: T[]) {
  const { scenario, setScenario } = useContext(Context)
  return { rows: scenario === "empty" || scenario === "loading" ? [] : rows, loading: scenario === "loading", error: scenario === "load-error" ? "offline" : null, refetch: async () => setScenario("normal"), refresh: async () => setScenario("normal") }
}
export function useCondos() { const { rows, ...state } = useRows(condos); return { condos: rows, ...state } }
export function useTenants() { const { rows, ...state } = useRows(tenants); return { tenants: rows, ...state } }
export function useRentPayments() { const { rows, ...state } = useRows(payments); return { payments: rows, ...state } }
export function useFinancialRecords() { const income = useRows(financialRows(mockIncomeRecords)), expense = useRows(financialRows(mockExpenseRecords)); return { incomeRecords: income.rows, expenseRecords: expense.rows, loading: income.loading, error: income.error, refetch: income.refetch } }
export function useTenantHistory() { const { rows, ...state } = useRows(mockTenantHistory.map(row => ({ ...row, condo: condos.find(c => c.id === row.condo_id) }))); return { tenantHistory: rows, ...state } }
export function useDocuments() { return { documents: [], loading: false, error: null, refetch: async () => {} } }
export function useArchivedTenant() { return { archivedTenant: tenants[0], loading: false } }
export function usePersonalFinancesByMonth() { const { rows, ...state } = useRows([{ id: "personal-1", user_id: demoUser.id, date: today, type: "income", category: "เงินเดือน", description: "รายการตัวอย่าง", amount: 10000 }]); return { records: rows, summary: { total_income: rows.length ? 10000 : 0, total_expense: 0 }, ...state } }
const invalidate = async () => {}
export const useDataInvalidation = () => ({ afterCondoChange: invalidate, afterTenantChange: invalidate, afterPaymentChange: invalidate, afterFinancialChange: invalidate, afterDocumentChange: invalidate })
export const personalFinanceKeys = { all: (id?: string) => ["personal-finances", id] }
export const queryKeys = { condos: () => ["condos"], tenants: () => ["tenants"], payments: () => ["payments"] }

// Fail closed: production services cannot escape the isolated fixture.
export const supabase = { from() { throw new Error("Unexpected network boundary in UI fixture") }, storage: { from: () => ({ upload: simulateAction, getPublicUrl: () => ({ data: { publicUrl: "/preview.svg" } }) }) } }
export const documentService = { getByCondoId: async () => [], getByTenantId: async () => [], getByPaymentId: async () => [] }
export const userService = { update: simulateAction }
export const tenantService = { getArchivedTenant: async () => tenants[0] }
async function simulateAction() {
  const scenario = new URLSearchParams(location.search).get("scenario")
  await new Promise(resolve => setTimeout(resolve, scenario === "pending" ? 2500 : 150))
  if (scenario === "write-error") return { success: false, message: "ทดสอบบันทึกไม่สำเร็จ" }
  return { success: true, message: "บันทึกข้อมูลจำลองสำเร็จ", data: { id: "demo-saved" } }
}
export const createCondoAction = simulateAction, updateCondoAction = simulateAction, deleteCondoAction = simulateAction
export const createTenantAction = simulateAction, updateTenantAction = simulateAction, endTenantContractAction = simulateAction
export const createPaymentAction = simulateAction, updatePaymentAction = simulateAction, deletePaymentAction = simulateAction
export const createIncomeAction = simulateAction, updateIncomeAction = simulateAction, deleteIncomeAction = simulateAction
export const createExpenseAction = simulateAction, updateExpenseAction = simulateAction, deleteExpenseAction = simulateAction
export const createPersonalFinanceAction = simulateAction, updatePersonalFinanceAction = simulateAction, deletePersonalFinanceAction = simulateAction, copyPersonalFinancesFromMonthAction = simulateAction
export const uploadDocument = simulateAction, deleteDocumentAction = simulateAction, updateUserProfile = simulateAction
export const getAvailablePersonalFinanceYearsAction = async () => ({ success: true, data: [new Date().getFullYear()] })
export const getYearlyPersonalFinanceSummaryAction = async () => ({ success: true, data: [] })
export function useNotifications() {
  const { scenario, summaries, setSummaries, setScenario } = useContext(Context)
  const rows = scenario === "empty" ? [] : summaries
  const write = async (id?: string) => {
    await new Promise(resolve => setTimeout(resolve, 500))
    if (scenario === "write-error") throw new Error("Simulated offline")
    setSummaries((previous: typeof data) => previous.map(s => !id || s.id === id ? { ...s, is_read: true } : s))
    return true
  }
  return { summaries: rows, loading: scenario === "loading", error: scenario === "load-error" ? "offline" : null,
    unreadCount: rows.filter((s: typeof data[number]) => !s.is_read).length,
    markAsRead: write, markAllAsRead: () => write(), refetch: async () => setScenario("normal") }
}
