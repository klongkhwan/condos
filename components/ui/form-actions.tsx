"use client"

import { Button } from "@/components/ui/button"

import { Loader2 } from "lucide-react"

/**
 * แถบปุ่ม ยกเลิก/บันทึก ท้ายฟอร์มใน Modal
 * แทนบล็อกปุ่มที่เคยคัดลอกซ้ำในทุกหน้า (financials / tenants / rent)
 */
export function FormActions({
  onCancel,
  onSubmit,
  isSubmitting = false,
  disabled = false,
  submitLabel = "บันทึก",
  loadingLabel = "กำลังบันทึก...",
  cancelLabel = "ยกเลิก",
}: {
  onCancel: () => void
  /** ระบุเมื่อปุ่มบันทึกไม่ได้อยู่ใน <form> (type="button") */
  onSubmit?: () => void
  isSubmitting?: boolean
  disabled?: boolean
  submitLabel?: string
  loadingLabel?: string
  cancelLabel?: string
}) {
  return (
    <div className="flex flex-wrap justify-end gap-3 pt-4">
      <Button variant="outline"
        type="button"
        onClick={onCancel}
        disabled={isSubmitting} aria-busy={isSubmitting}
      >
        {cancelLabel}
      </Button>
      <Button variant="default"
        type={onSubmit ? "button" : "submit"}
        onClick={onSubmit}
        disabled={isSubmitting || disabled}
        aria-busy={isSubmitting}
        className="flex items-center"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            {loadingLabel}
          </>
        ) : (
          submitLabel
        )}
      </Button>
    </div>
  )
}
