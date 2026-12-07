"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { DayPicker } from "react-day-picker"
import { th } from "date-fns/locale"
import { addYears, format, setMonth, setYear, startOfMonth, subYears } from "date-fns"

import { cn } from "@/lib/utils"
import { Button, buttonVariants } from "@/components/ui/button"

export type CalendarProps = React.ComponentProps<typeof DayPicker>

// Thai month names
const THAI_MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน",
  "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม",
  "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
]

function toBuddhistYear(year: number) {
  return year + 543
}

type CalendarView = "days" | "months" | "years"

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  ...props
}: CalendarProps) {
  const [view, setView] = React.useState<CalendarView>("days")
  // Internal date state to track navigation even if no date is selected
  const [navDate, setNavDate] = React.useState<Date>(
    props.defaultMonth || (props.selected as Date) || new Date()
  )

  // Sync navDate with month prop if provided
  React.useEffect(() => {
    if (props.month) {
      setNavDate(props.month)
    }
  }, [props.month])

  const handlePrevious = () => {
    if (view === "days") {
      const newDate = startOfMonth(new Date(navDate.getFullYear(), navDate.getMonth() - 1))
      setNavDate(newDate)
      props.onMonthChange?.(newDate)
    } else if (view === "months") {
      const newDate = subYears(navDate, 1)
      setNavDate(newDate)
    } else if (view === "years") {
      const newDate = subYears(navDate, 12)
      setNavDate(newDate)
    }
  }

  const handleNext = () => {
    if (view === "days") {
      const newDate = startOfMonth(new Date(navDate.getFullYear(), navDate.getMonth() + 1))
      setNavDate(newDate)
      props.onMonthChange?.(newDate)
    } else if (view === "months") {
      const newDate = addYears(navDate, 1)
      setNavDate(newDate)
    } else if (view === "years") {
      const newDate = addYears(navDate, 12)
      setNavDate(newDate)
    }
  }

  const handleMonthSelect = (monthIndex: number) => {
    const newDate = setMonth(navDate, monthIndex)
    setNavDate(newDate)
    props.onMonthChange?.(newDate)
    setView("days")
  }

  const handleYearSelect = (year: number) => {
    const newDate = setYear(navDate, year)
    setNavDate(newDate)
    props.onMonthChange?.(newDate)
    setView("months")
  }

  const handleToday = () => {
    const today = new Date()
    setNavDate(today)
    props.onMonthChange?.(today)
    const onSelect = (props as any).onSelect
    if (onSelect) {
        onSelect(today, today)
    }
    setView("days")
  }

  return (
    <div className={cn("w-[calc(7*var(--control-compact))] md:w-[calc(7*var(--control-compact)_+_1.5rem)] md:p-3", className)}>
      {/* Custom Header */}
      <div className="flex items-center justify-between mb-4 px-1">
        <Button type="button" variant="ghost" size="icon-sm" aria-label="ช่วงก่อนหน้า"
          onClick={handlePrevious}
          className="bg-transparent border-none"
        >
          <ChevronLeft className="h-4 w-4 text-primary" />
        </Button>

        <div className="flex min-w-0 gap-1">
          <Button type="button" variant="ghost" size="sm" className="px-1 font-semibold" onClick={() => setView("months")} aria-label="เลือกเดือน">
            {THAI_MONTHS[navDate.getMonth()]}
          </Button>
          <Button type="button" variant="ghost" size="sm" className="px-1 font-semibold" onClick={() => setView("years")} aria-label="เลือกปี">
            {toBuddhistYear(navDate.getFullYear())}
          </Button>
        </div>

        <Button type="button" variant="ghost" size="icon-sm" aria-label="ช่วงถัดไป"
          onClick={handleNext}
          className="bg-transparent border-none"
        >
          <ChevronRight className="h-4 w-4 text-primary" />
        </Button>
      </div>

      {/* Views */}
      <div className="min-h-[300px]">
        {view === "days" && (
          <DayPicker
            showOutsideDays={showOutsideDays}
            className="p-0"
            month={navDate}
            onMonthChange={setNavDate} // Keep internal DayPicker state synced
            locale={th}
            // Hide default navigation since we implemented custom one
            classNames={{
              months: "flex flex-col sm:flex-row space-y-4 sm:space-x-4 sm:space-y-0",
              month: "space-y-4",
              caption: "hidden", // Hide original caption
              table: "w-full border-collapse space-y-1",
              head_row: "flex",
              head_cell: "text-muted-foreground rounded-md w-[var(--control-compact)] font-normal text-xs",
              row: "flex w-full mt-2",
              cell: "min-h-compact w-[var(--control-compact)] text-center text-sm p-0 relative [&:has([aria-selected].day-range-end)]:rounded-r-md [&:has([aria-selected].day-outside)]:bg-accent/50 [&:has([aria-selected])]:bg-accent first:[&:has([aria-selected])]:rounded-l-md last:[&:has([aria-selected])]:rounded-r-md focus-within:relative focus-within:z-navigation",
              day: cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "w-[var(--control-compact)] p-0 font-normal aria-selected:opacity-100"
              ),
              day_selected:
                "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground",
              day_today: "bg-accent/30 text-accent-foreground",
              day_outside:
                "day-outside text-muted-foreground opacity-50 aria-selected:bg-accent/50 aria-selected:text-muted-foreground",
              day_disabled: "text-muted-foreground opacity-50",
              day_range_middle:
                "aria-selected:bg-accent aria-selected:text-accent-foreground",
              day_hidden: "invisible",
              ...classNames,
            }}
            {...props}
          />
        )}

        {view === "months" && (
            <div className="grid grid-cols-3 gap-2">
            {THAI_MONTHS.map((month, index) => {
                const isSelected = index === navDate.getMonth()
                const isCurrent = new Date().getMonth() === index && new Date().getFullYear() === navDate.getFullYear()
                
                return (
                <Button type="button" variant={isSelected ? "default" : "ghost"}
                    key={month}
                    onClick={() => handleMonthSelect(index)}
                    className={cn(
                    "p-2 rounded-md text-sm transition-colors",
                    isSelected ? "bg-primary text-primary-foreground" : "hover:bg-accent hover:text-accent-foreground",
                    isCurrent && !isSelected && "border border-primary text-primary" // Highlight current month
                    )}
                >
                    {month}
                </Button>
                )
            })}
            </div>
        )}

        {view === "years" && (
            <div className="grid grid-cols-3 gap-2">
            {Array.from({ length: 15 }, (_, i) => {
                const year = navDate.getFullYear() - 7 + i // Show range around current year
                const isSelected = year === navDate.getFullYear()
                const isCurrent = year === new Date().getFullYear()

                return (
                <Button type="button" variant={isSelected ? "default" : "ghost"}
                    key={year}
                    onClick={() => handleYearSelect(year)}
                    className={cn(
                    "p-2 rounded-md text-sm transition-colors w-full",
                    isSelected ? "bg-primary text-primary-foreground" : "hover:bg-accent hover:text-accent-foreground",
                    isCurrent && !isSelected && "border border-primary text-primary"
                    )}
                >
                    {toBuddhistYear(year)}
                </Button>
                )
            })}
            </div>
        )}
      </div>

      {/* Today Button Footer */}
      <div className="mt-4 pt-2 border-t flex justify-center">
        <Button type="button" variant="link"
            onClick={handleToday}
            className="text-primary text-sm font-medium hover:underline pb-1"
        >
            วันนี้
        </Button>
      </div>
    </div>
  )
}
Calendar.displayName = "Calendar"

export { Calendar }
