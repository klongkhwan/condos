"use client"

import { Button } from "@/components/ui/button"

import { useState } from "react"
import { AlertCircle, Loader2 } from "lucide-react"

export function QueryError({ onRetry }: { onRetry: () => unknown | Promise<unknown> }) {
  const [retrying, setRetrying] = useState(false)
  const retry = async () => {
    if (retrying) return
    setRetrying(true)
    try { await onRetry() } catch { /* Keep the error visible if retry fails. */ }
    finally { setRetrying(false) }
  }
  return (
    <div role="alert" className="rounded-xl border border-destructive/40 bg-card p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <AlertCircle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
        <div className="space-y-2">
          <h2 className="font-semibold text-foreground">โหลดข้อมูลไม่สำเร็จ</h2>
          <p className="text-sm text-muted-foreground">ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง</p>
          <Button variant="default" type="button" onClick={() => void retry()} disabled={retrying} className="flex items-center gap-2">
            {retrying && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />}
            {retrying ? "กำลังโหลด..." : "ลองอีกครั้ง"}
          </Button>
        </div>
      </div>
    </div>
  )
}
