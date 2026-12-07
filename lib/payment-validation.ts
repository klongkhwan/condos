import { z } from "zod"

/** Business dates are calendar dates in Thailand, including before 07:00. */
export function bangkokToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now)
}

export function paymentStatusOnDate(status: "paid" | "unpaid" | "overdue", dueDate: string, today = bangkokToday()) {
  return status === "paid" ? "paid" : dueDate < today ? "overdue" : "unpaid"
}

const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "วันที่ไม่ถูกต้อง").refine(value => {
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}, "วันที่ไม่ถูกต้อง")

export const paymentSchema = z.object({
  tenant_id: z.string().uuid("กรุณาเลือกผู้เช่า"),
  amount: z.number().finite().positive("จำนวนเงินต้องมากกว่า 0"),
  due_date: calendarDate,
  paid_date: z.union([calendarDate, z.literal(""), z.null()]).optional(),
  status: z.enum(["paid", "unpaid", "overdue"]),
  notes: z.string().trim().max(2000).optional(),
}).superRefine((value, ctx) => {
  if (value.status === "paid" && !value.paid_date) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["paid_date"], message: "กรุณาเลือกวันที่ชำระ" })
  }
}).transform(value => ({
  ...value,
  status: paymentStatusOnDate(value.status, value.due_date),
  // Explicit null clears the stored date when a payment is marked unpaid again.
  paid_date: value.status === "paid" ? value.paid_date : null,
}))
