"use client"

import { AlertCircle, CheckCircle2, Info, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import type { MouseEvent } from "react"
import { cn } from "@/lib/utils"

type NotificationType = "success" | "error" | "info"

interface NotificationProps {
  message: string
  type: NotificationType
  onClose: () => void
  duration?: number
}

const config: Record<NotificationType, { icon: typeof CheckCircle2; accent: string; tint: string }> = {
  success: { icon: CheckCircle2, accent: "text-success", tint: "bg-success-muted" },
  error: { icon: AlertCircle, accent: "text-destructive", tint: "bg-destructive-muted" },
  info: { icon: Info, accent: "text-info", tint: "bg-info-muted" },
}

export function Notification({ message, type, onClose, duration }: NotificationProps) {
  const [isVisible, setIsVisible] = useState(false)
  const [isRemoving, setIsRemoving] = useState(false)
  const [host, setHost] = useState<HTMLElement | null>(null)
  const [isPaused, setIsPaused] = useState(false)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const lifetime = duration ?? (type === "error" ? 0 : 5000)
  const remaining = useRef(lifetime)
  const hovered = useRef(false)

  useEffect(() => {
    // Keep feedback inside an open dialog so its focus trap and aria-hidden
    // handling do not make the message or dismiss button inaccessible.
    const updateHost = () => {
      const hosts = document.querySelectorAll<HTMLElement>("[data-notification-host]")
      setHost(hosts[hosts.length - 1] ?? document.body)
    }
    updateHost()
    const observer = new MutationObserver(updateHost)
    observer.observe(document.body, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    remaining.current = lifetime
    setIsVisible(true)
    setIsRemoving(false)
  }, [message, type, lifetime])

  useEffect(() => {
    if (lifetime <= 0 || isPaused || isRemoving) return
    const started = Date.now()
    const timer = setTimeout(() => setIsRemoving(true), remaining.current)
    return () => {
      clearTimeout(timer)
      remaining.current = Math.max(0, remaining.current - (Date.now() - started))
    }
  }, [message, type, lifetime, isPaused, isRemoving])

  useEffect(() => {
    if (!isRemoving) return
    const timer = setTimeout(() => closeRef.current(), 300)
    return () => clearTimeout(timer)
  }, [isRemoving])

  const handleClose = (event?: MouseEvent<HTMLButtonElement>) => {
    // Keep keyboard focus in the dialog when its notification is removed.
    event?.currentTarget.closest("[role='dialog']")?.querySelector<HTMLButtonElement>("[data-modal-close]")?.focus()
    setIsRemoving(true)
  }

  if (!host) return null

  const { icon: Icon, accent, tint } = config[type] ?? config.info

  return createPortal(
    <div
      role={type === "error" ? "alert" : "status"}
      aria-live={type === "error" ? "assertive" : "polite"}
      aria-atomic="true"
      onMouseEnter={() => { hovered.current = true; setIsPaused(true) }}
      onMouseLeave={event => { hovered.current = false; setIsPaused(event.currentTarget.contains(document.activeElement)) }}
      onFocus={() => setIsPaused(true)}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setIsPaused(hovered.current) }}
      className={cn(
        "z-notification flex max-h-[calc(100dvh-2rem)] items-start gap-3 overflow-y-auto rounded-xl border border-border bg-popover px-4 py-3 shadow-overlay transition-all duration-panel ease-out motion-reduce:transform-none motion-reduce:transition-none",
        host === document.body ? "fixed inset-x-3 bottom-[calc(1rem+env(safe-area-inset-bottom))] sm:left-auto sm:right-5 sm:w-[min(28rem,calc(100%-2.5rem))]" : "relative max-h-[min(16rem,35dvh)] w-full",
        isRemoving || !isVisible ? "translate-y-3 scale-95 opacity-0" : "translate-y-0 scale-100 opacity-100",
      )}
    >
      <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full", tint, accent)}>
        <Icon aria-hidden="true" className="h-4 w-4" />
      </span>

      <span className="min-w-0 flex-1 whitespace-pre-line pr-1 text-sm leading-relaxed text-foreground [overflow-wrap:anywhere]">{message}</span>

      <button
        type="button"
        onClick={handleClose}
        aria-label="ปิดการแจ้งเตือน"
        disabled={isRemoving}
        className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>,
    host,
  )
}
