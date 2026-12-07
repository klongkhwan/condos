"use client"

import type React from "react"
import { useRef } from "react"
import * as Dialog from "@radix-ui/react-dialog"
import { X } from "lucide-react"
import { cn } from "@/lib/utils"

interface ModalProps {
  isOpen: boolean
  onClose: () => void
  title: string
  description?: string
  children: React.ReactNode
  size?: "sm" | "md" | "lg" | "xl" | "full"
  showCloseButton?: boolean
  dismissible?: boolean
  footer?: React.ReactNode
}

const SIZE_CLASSES = {
  sm: "max-w-md", md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-4xl", full: "max-w-full",
}

export function Modal({
  isOpen, onClose, title, description, children, size = "md",
  showCloseButton = true, dismissible = true, footer,
}: ModalProps) {
  const returnFocus = useRef<HTMLElement | null>(null)
  const isFull = size === "full"
  return (
    <Dialog.Root open={isOpen} onOpenChange={open => { if (!open && dismissible) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-dialog bg-overlay/70 backdrop-blur-sm" />
        <Dialog.Content
          {...(!description ? { "aria-describedby": undefined } : {})}
          onOpenAutoFocus={() => { returnFocus.current = document.activeElement as HTMLElement | null }}
          onCloseAutoFocus={event => {
            event.preventDefault()
            if (returnFocus.current?.isConnected && !returnFocus.current.hasAttribute("disabled")) returnFocus.current.focus()
            else document.getElementById("main-content")?.focus()
          }}
          onEscapeKeyDown={event => { if (!dismissible) event.preventDefault() }}
          onInteractOutside={event => { if (!dismissible) event.preventDefault() }}
          className={cn(
            "fixed left-1/2 top-1/2 z-dialog flex -translate-x-1/2 -translate-y-1/2 flex-col bg-card shadow-overlay outline-none",
            isFull ? "h-dvh w-screen" : "max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] rounded-xl border border-border",
            SIZE_CLASSES[size],
          )}
        >
          <div className={cn(isFull ? "sr-only" : "flex shrink-0 items-start justify-between gap-4 border-b border-border px-5 py-4")}>
            <div className="min-w-0">
              <Dialog.Title className="text-base font-semibold text-foreground">{title}</Dialog.Title>
              {description && <Dialog.Description className="mt-0.5 text-xs text-muted-foreground">{description}</Dialog.Description>}
            </div>
            {showCloseButton && !isFull && (
              <Dialog.Close data-modal-close disabled={!dismissible} aria-label="ปิด" className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">
                <X className="h-[18px] w-[18px]" />
              </Dialog.Close>
            )}
          </div>
          <div data-notification-host className="shrink-0 px-5 pt-4 [&:empty]:hidden" />
          <div className={cn("min-h-0 flex-1", isFull ? "h-full w-full" : "scrollbar-slim overflow-y-auto px-5 py-4")}>
            {children}
          </div>
          {footer && !isFull && <div className="shrink-0 border-t border-border px-5 py-3">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
