"use client"

import { Button } from "@/components/ui/button"

import type React from "react"
import { useId } from "react"
import { Search, SlidersHorizontal, X } from "lucide-react"
import { cn } from "@/lib/utils"

/** แถบตัวกรองมาตรฐาน ใช้แทนกล่องกรองที่เขียนซ้ำในหน้า tenants / rent / financials / notifications */
export function FilterBar({
  children,
  onReset,
  className,
}: {
  children: React.ReactNode
  onReset?: () => void
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card surface-padding shadow-card sm:gap-3",
        className,
      )}
    >
      <SlidersHorizontal className="hidden h-4 w-4 shrink-0 text-muted-foreground sm:block" />
      {children}
      {onReset && (
        <Button variant="ghost"
          type="button"
          onClick={onReset}
          className="ml-auto inline-flex items-center gap-1 text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
          ล้างตัวกรอง
        </Button>
      )}
    </div>
  )
}

export function FilterSelect({
  label,
  value,
  onChange,
  children,
  className,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  children: React.ReactNode
  className?: string
}) {
  const id = useId()

  return (
    <div className={cn("flex min-w-0 flex-1 basis-[calc(50%-0.25rem)] flex-col gap-1 sm:flex-none sm:basis-auto sm:flex-row sm:items-center sm:gap-2", className)}>
      <label htmlFor={id} className="whitespace-nowrap text-xs font-medium text-muted-foreground sm:text-sm">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="control min-w-0 hover:border-border-strong sm:px-3"
      >
        {children}
      </select>
    </div>
  )
}

export function FilterSearch({
  value,
  onChange,
  placeholder = "ค้นหา",
  className,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
}) {
  const id = useId()

  return (
    <div className={cn("relative min-w-0 flex-1 basis-full sm:min-w-40 sm:basis-auto", className)}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="control w-full pl-8 pr-3 hover:border-border-strong"
      />
    </div>
  )
}
