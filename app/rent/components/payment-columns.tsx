"use client"

import { Button } from "@/components/ui/button"

import { PaymentStatusBadge } from "@/components/ui/status-badge"
import { Edit, X } from "lucide-react"
import type { RentPayment } from "@/lib/supabase"
import { daysUntil, formatShortDateTH } from "@/lib/date-utils"
import { NEAR_DUE_DAYS } from "../constants"
import { formatBaht } from "@/lib/utils"

/** สีของวันครบกำหนด — แดงเมื่อเลยกำหนด เหลืองเมื่อใกล้ครบ (เฉพาะรายการที่ยังไม่ชำระ) */
function dueDateClass(payment: RentPayment) {
  if (payment.status === "paid") return ""
  if (new Date(payment.due_date) < new Date()) return "text-destructive"

  const daysRemaining = daysUntil(payment.due_date)
  if (daysRemaining <= NEAR_DUE_DAYS && daysRemaining > 0) return "text-warning"
  return ""
}

export function buildPaymentColumns({
  onEdit,
  onDelete,
}: {
  onEdit: (payment: RentPayment) => void
  onDelete: (payment: RentPayment) => void
}) {
  return [
    {
      key: "tenant_id",
      header: "ผู้เช่า",
      render: (payment: RentPayment) => {
        const condo = payment.tenant?.condo
        return (
          <div>
            <div className="font-medium">{payment.tenant?.full_name || "ไม่ทราบ"}</div>
            <div className="text-sm text-muted-foreground">
              {condo ? `${condo.name} (${condo.room_number})` : "ไม่ทราบคอนโด"}
            </div>
          </div>
        )
      },
    },
    {
      key: "amount",
      header: "จำนวนเงิน",
      render: (payment: RentPayment) => `${formatBaht(payment.amount)}`,
    },
    {
      key: "due_date",
      header: "วันครบกำหนด",
      render: (payment: RentPayment) => (
        <div className={dueDateClass(payment)}>{formatShortDateTH(payment.due_date)}</div>
      ),
    },
    {
      key: "paid_date",
      header: "วันที่ชำระ",
      render: (payment: RentPayment) => (payment.paid_date ? formatShortDateTH(payment.paid_date) : "-"),
    },
    {
      key: "notes",
      header: "หมายเหตุ",
      render: (payment: RentPayment) => payment.notes || "-",
    },
    {
      key: "status",
      header: "สถานะ",
      render: (payment: RentPayment) => <PaymentStatusBadge status={payment.status} />,
    },
    {
      key: "actions",
      header: "การดำเนินการ",
      render: (payment: RentPayment) => (
        <div className="flex space-x-2">
          <Button variant="ghost" size="icon-sm" aria-label="แก้ไข" type="button" onClick={() => onEdit(payment)} className="text-info hover:text-info" title="แก้ไข">
            <Edit className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="ลบ"
            type="button" onClick={() => onDelete(payment)}
            className="text-destructive hover:text-destructive"
            title="ลบ"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ]
}
