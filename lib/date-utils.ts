/**
 * ยูทิลวันที่ที่เคยถูกเขียนซ้ำ inline ในทุกฟอร์ม (financials / tenants / rent / condos)
 */

/** แปลง Date เป็น "YYYY-MM-DD" ตาม timezone ท้องถิ่น (ไม่ใช้ toISOString เพราะจะเลื่อนวัน) */
export function toISODateString(date?: Date | null): string {
  if (!date) return ""
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/

/** "YYYY-MM-DD" เป็นเที่ยงคืนตามเวลาท้องถิ่น (new Date("YYYY-MM-DD") ให้เที่ยงคืน UTC) */
function parseLocalDate(value: string | Date): Date {
  if (value instanceof Date) return value
  const m = DATE_ONLY.exec(value.slice(0, 10))
  return m && value.length <= 10 ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value)
}

/** แปลงค่าจากฟอร์ม (string) กลับเป็น Date สำหรับ <DatePicker value> */
export function toDateValue(value?: string | null): Date | undefined {
  return value ? parseLocalDate(value) : undefined
}

/** วันที่วันนี้ในรูปแบบ "YYYY-MM-DD" */
export function todayISO(): string {
  return toISODateString(new Date())
}

/**
 * แสดงวันที่แบบไทยย่อ เช่น 25/7/2569
 * (คนละตัวกับ formatThaiDate ใน components/ui/date-picker ที่ให้ "25 กรกฎาคม 2569")
 */
export function formatShortDateTH(value?: string | Date | null): string {
  if (!value) return "-"
  const date = value instanceof Date ? value : new Date(value)
  return date.toLocaleDateString("th-TH")
}

/**
 * จำนวนวันตามปฏิทินจากวันนี้ถึง date ค่าติดลบ = เลยกำหนดแล้ว, 0 = วันนี้
 * นับเป็นวันเต็ม ไม่ขึ้นกับเวลาปัจจุบัน (เดิมช่วง 00:00–07:00 น. นับวันครบกำหนดเป็น "อีก 1 วัน")
 */
export function daysUntil(value: string | Date, now: Date = new Date()): number {
  const target = parseLocalDate(value)
  const MS_PER_DAY = 24 * 60 * 60 * 1000
  const targetDay = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate())
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((targetDay - today) / MS_PER_DAY)
}
