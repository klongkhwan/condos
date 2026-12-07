import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * รูปแบบเงินบาทเดียวกันทั้งแอป: ฿1,250 · ฿1,250.50 · -฿500
 * แสดงทศนิยม 2 ตำแหน่งเฉพาะเมื่อมีเศษสตางค์ เพื่อไม่ให้ทุกหน้ามี .00 ต่อท้าย
 */
export function formatBaht(value: number | null | undefined) {
  const amount = Number(value) || 0
  const rounded = Math.round(amount * 100) / 100
  const fraction = Number.isInteger(rounded) ? 0 : 2
  const text = Math.abs(rounded).toLocaleString("th-TH", {
    minimumFractionDigits: fraction,
    maximumFractionDigits: fraction,
  })
  return `${rounded < 0 ? "-" : ""}฿${text}`
}
