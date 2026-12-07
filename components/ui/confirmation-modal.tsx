"use client"

import { Button } from "@/components/ui/button"
import type { ReactNode } from "react"
import { AlertTriangle, Loader2 } from "lucide-react"
import { Modal } from "./modal"

interface ConfirmationModalProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  message: string | ReactNode
  confirmText?: string
  cancelText?: string
  type?: "danger" | "warning" | "info"
  isLoading?: boolean
  loadingText?: string
}

const TYPE_STYLES = {
  danger: { icon: "text-destructive", variant: "destructive" },
  warning: { icon: "text-warning", variant: "warning" },
  info: { icon: "text-info", variant: "info" },
} as const

export function ConfirmationModal({
  isOpen, onClose, onConfirm, title, message,
  confirmText = "ยืนยัน", cancelText = "ยกเลิก", type = "danger",
  isLoading = false, loadingText = "กำลังดำเนินการ...",
}: ConfirmationModalProps) {
  const styles = TYPE_STYLES[type]
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} size="sm" dismissible={!isLoading}>
      <div className="flex items-start gap-3">
        <AlertTriangle aria-hidden="true" className={`mt-0.5 h-6 w-6 shrink-0 ${styles.icon}`} />
        <div className="min-w-0 text-sm text-foreground">{message}</div>
      </div>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button variant="outline" type="button" onClick={onClose} disabled={isLoading} aria-busy={isLoading}>
          {cancelText}
        </Button>
        <Button variant={styles.variant} type="button" onClick={onConfirm} disabled={isLoading} aria-busy={isLoading}>
          {isLoading && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />}
          {isLoading ? loadingText : confirmText}
        </Button>
      </div>
    </Modal>
  )
}
