"use client";

import { Button } from "@/components/ui/button"

import { useState } from "react";
import {
  Bell,
  AlertTriangle,
  Calendar,
  Clock,
  CheckCircle,
  CreditCard,
  Mail,
  MailOpen,
  ChevronRight,
  Sparkles,
  Loader2,
} from "lucide-react";
import { MainLayout } from "@/components/layout/main-layout";
import { QueryError } from "@/components/ui/query-error"
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { FilterBar, FilterSelect } from "@/components/ui/filter-bar";
import { useAuth } from "@/lib/auth-context";
import { useNotifications } from "@/lib/hooks/use-queries";
import { useNotification } from "@/lib/hooks/use-notification";
import type { NotificationSummary, NotificationItem } from "@/lib/supabase";
import { formatBaht } from "@/lib/utils"

// Static data hoisted outside component to prevent recreation on every render
// See: Vercel Best Practices - rendering-hoist-jsx
const MONTH_OPTIONS_SHORT = [
  { value: "1", label: "ม.ค." },
  { value: "2", label: "ก.พ." },
  { value: "3", label: "มี.ค." },
  { value: "4", label: "เม.ย." },
  { value: "5", label: "พ.ค." },
  { value: "6", label: "มิ.ย." },
  { value: "7", label: "ก.ค." },
  { value: "8", label: "ส.ค." },
  { value: "9", label: "ก.ย." },
  { value: "10", label: "ต.ค." },
  { value: "11", label: "พ.ย." },
  { value: "12", label: "ธ.ค." },
];

export default function NotificationsPage() {
  const { user } = useAuth();
  const { summaries, loading, error, markAsRead, markAllAsRead, refetch, unreadCount } =
    useNotifications(user?.id);
  const [selectedYear, setSelectedYear] = useState("");
  const [selectedMonth, setSelectedMonth] = useState("");
  const [isRead, setIsRead] = useState("");
  const [selectedSummary, setSelectedSummary] = useState<NotificationSummary | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [readingId, setReadingId] = useState<string | null>(null);
  const [markAllPending, setMarkAllPending] = useState(false);
  const { setNotification, notificationElement } = useNotification();

  // Generate year options
  const currentYear = new Date().getFullYear();
  const yearOptions = [...new Set([currentYear, currentYear - 1, currentYear - 2, ...summaries.map(s => new Date(s.date).getFullYear())])].sort((a, b) => b - a);



  // Filter summaries
  const filteredSummaries = summaries?.filter((summary) => {
    const summaryDate = new Date(summary.date);
    const summaryYear = summaryDate.getFullYear().toString();
    const summaryMonth = (summaryDate.getMonth() + 1).toString();

    const yearMatch = !selectedYear || summaryYear === selectedYear;
    const monthMatch = !selectedMonth || summaryMonth === selectedMonth;
    const readMatch =
      !isRead ||
      (isRead === "read" ? summary.is_read : !summary.is_read);

    return yearMatch && monthMatch && readMatch;
  });

  const handleViewDetails = async (summary: NotificationSummary) => {
    setSelectedSummary(summary);
    setIsModalOpen(true);
    if (!summary.is_read) {
      setReadingId(summary.id);
      try {
        await markAsRead(summary.id);
        setSelectedSummary(current => current?.id === summary.id ? { ...current, is_read: true } : current);
      } catch {
        setNotification({ message: "เปิดดูได้ แต่บันทึกสถานะอ่านไม่สำเร็จ กรุณาลองเปิดรายการนี้อีกครั้ง", type: "error" });
      } finally {
        setReadingId(null);
      }
    }
  };

  const handleMarkAllAsRead = async () => {
    if (markAllPending) return;
    setMarkAllPending(true);
    try {
      await markAllAsRead();
      setNotification({ message: "ทำเครื่องหมายการแจ้งเตือนทั้งหมดว่าอ่านแล้ว", type: "success" });
    } catch {
      setNotification({ message: "บันทึกสถานะอ่านไม่สำเร็จ กรุณาลองอีกครั้ง", type: "error" });
    } finally {
      setMarkAllPending(false);
    }
  };

  const resetFilters = () => { setSelectedYear(""); setSelectedMonth(""); setIsRead(""); };

  const getTypeIcon = (type: string) => {
    const iconClass = "h-4 w-4";
    switch (type) {
      case "rent_overdue":
        return <AlertTriangle className={`${iconClass} text-destructive`} />;
      case "rent_due":
        return <Calendar className={`${iconClass} text-warning`} />;
      case "contract_expiring":
        return <Clock className={`${iconClass} text-warning`} />;
      case "payment_received":
        return <CheckCircle className={`${iconClass} text-success`} />;
      case "condo_payment_due":
        return <CreditCard className={`${iconClass} text-info`} />;
      default:
        return <Bell className={`${iconClass} text-muted-foreground`} />;
    }
  };

  const getPriorityStyles = (priority: string) => {
    switch (priority) {
      case "high":
        return "border-l-destructive bg-destructive-muted/50";
      case "medium":
        return "border-l-warning bg-warning-muted/50";
      case "low":
        return "border-l-success bg-success-muted/50";
      default:
        return "border-l-border-strong bg-muted/50";
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) {
      return "วันนี้";
    } else if (date.toDateString() === yesterday.toDateString()) {
      return "เมื่อวาน";
    }
    return date.toLocaleDateString("th-TH", {
      day: "numeric",
      month: "short",
      ...(date.getFullYear() !== today.getFullYear() ? { year: "numeric" as const } : {}),
    });
  };

  const formatFullDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("th-TH", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  // Group items by priority
  const groupItemsByPriority = (items: NotificationItem[]) => {
    const high = items.filter((i) => i.priority === "high");
    const medium = items.filter((i) => i.priority === "medium");
    const low = items.filter((i) => i.priority === "low");
    return { high, medium, low };
  };

  if (error) return <MainLayout><QueryError onRetry={refetch} /></MainLayout>

  return (
    <MainLayout>
      <div className="space-y-4 sm:space-y-6">
        {notificationElement}
        <PageHeader
          title="การแจ้งเตือน"
          description="ตรวจค่าเช่าและสัญญาที่ต้องดูแล เลือกวันที่เพื่ออ่านรายละเอียด"
          icon={Bell}
          actions={
            unreadCount > 0 ? (
              <Button variant="default"
                type="button"
                onClick={handleMarkAllAsRead}
                disabled={loading || markAllPending || readingId !== null}
                aria-busy={markAllPending}
                className="flex items-center gap-2"
              >
                {markAllPending ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <MailOpen aria-hidden="true" className="h-4 w-4" />}
                {markAllPending ? "กำลังบันทึก..." : `ทำเครื่องหมายว่าอ่านแล้ว (${unreadCount})`}
              </Button>
            ) : undefined
          }
        />

        <FilterBar onReset={selectedYear || selectedMonth || isRead ? resetFilters : undefined}>
          <FilterSelect label="ปี" value={selectedYear} onChange={setSelectedYear}>
            <option value="">ทุกปี</option>
            {yearOptions.map((year) => (
              <option key={year} value={year}>
                {year + 543}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label="เดือน" value={selectedMonth} onChange={setSelectedMonth}>
            <option value="">ทุกเดือน</option>
            {MONTH_OPTIONS_SHORT.map((month) => (
              <option key={month.value} value={month.value}>
                {month.label}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label="สถานะ" value={isRead} onChange={setIsRead}>
            <option value="">ทั้งหมด</option>
            <option value="unread">ยังไม่อ่าน</option>
            <option value="read">อ่านแล้ว</option>
          </FilterSelect>
        </FilterBar>

        {/* Inbox List */}
        <div className="bg-card rounded-xl border border-border shadow-card overflow-hidden">
          {loading ? (
            <div role="status" aria-label="กำลังโหลดการแจ้งเตือน" className="flex items-center justify-center py-16">
              <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary border-t-transparent" />
            </div>
          ) : filteredSummaries?.length === 0 ? (
            <div role="status" className="flex flex-col items-center justify-center px-4 py-12 text-center text-muted-foreground">
              <div className="p-4 bg-muted rounded-full mb-4">
                <Sparkles className="h-8 w-8" />
              </div>
              <p className="text-lg font-medium text-foreground mb-1">{summaries.length ? "ไม่พบรายการตามตัวกรอง" : "ยังไม่มีการแจ้งเตือน"}</p>
              <p className="text-sm">{summaries.length ? "ลองเลือกเดือนหรือสถานะอื่น หรือแสดงรายการทั้งหมด" : "เมื่อมีค่าเช่าหรือสัญญาที่ต้องดูแล รายการจะปรากฏที่นี่"}</p>
              {summaries.length > 0 && <Button variant="outline" type="button" onClick={resetFilters} className="mt-4">แสดงรายการทั้งหมด</Button>}
            </div>
          ) : (
            <div className="divide-y divide-border">
              {filteredSummaries?.map((summary, idx) => (
                <button
                  key={summary.id}
                  type="button"
                  onClick={() => handleViewDetails(summary)}
                  disabled={readingId !== null || markAllPending}
                  className={`group relative flex w-full items-center gap-3 sm:gap-4 p-3 sm:p-4 text-left transition-colors hover:bg-surface-raised disabled:opacity-60 ${
                    !summary.is_read ? "bg-primary/5" : ""
                  }`}
                  style={{ animationDelay: `${idx * 50}ms` }}
                >
                  {/* Unread indicator */}
                  {!summary.is_read && (
                    <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-primary rounded-r-full" />
                  )}

                  {/* Icon */}
                  <div
                    className={`flex-shrink-0 p-2 sm:p-3 rounded-lg sm:rounded-xl transition-all ${
                      !summary.is_read
                        ? "bg-primary/20 text-primary"
                        : "bg-muted text-muted-foreground group-hover:bg-accent"
                    }`}
                  >
                    {!summary.is_read ? (
                      <Mail className="h-4 w-4 sm:h-5 sm:w-5" />
                    ) : (
                      <MailOpen className="h-4 w-4 sm:h-5 sm:w-5" />
                    )}
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5 sm:mb-1">
                      <span className={`font-semibold text-sm sm:text-base ${!summary.is_read ? "text-foreground" : "text-foreground"}`}>
                        {formatDate(summary.date)}
                      </span>
                      {!summary.is_read && (
                        <span className="px-1.5 py-0.5 sm:px-2 bg-primary/20 text-foreground text-xs font-medium rounded-full">
                          ใหม่
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs sm:text-sm text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Bell className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                        {summary.total_count} รายการ
                      </span>
                      {summary.high_count > 0 && (
                        <span className="flex items-center gap-1 text-foreground">
                          <AlertTriangle className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-destructive" />
                          {summary.high_count} สำคัญ
                        </span>
                      )}
                      {summary.email_sent && (
                        <span className="hidden sm:flex items-center gap-1 text-foreground">
                          <CheckCircle className="h-3.5 w-3.5 text-success" />
                          ส่งเมลแล้ว
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Arrow */}
                  {readingId === summary.id ? <Loader2 aria-hidden="true" className="h-5 w-5 shrink-0 animate-spin" /> : <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground group-hover:text-foreground transition-colors" />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Detail Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="รายละเอียดการแจ้งเตือน"
        description={selectedSummary ? formatFullDate(selectedSummary.date) : undefined}
        size="lg"
      >
        {selectedSummary && (
          <div className="space-y-6">
            {/* Modal Header */}

            {/* Summary Stats */}
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-muted rounded-xl p-3 text-center border border-border">
                <div className="text-xl font-bold text-foreground">
                  {selectedSummary.total_count}
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">ทั้งหมด</div>
              </div>
              <div className="bg-destructive-muted rounded-xl p-3 text-center border border-destructive/25">
                <div className="text-xl font-bold text-destructive">
                  {selectedSummary.high_count}
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">สำคัญ</div>
              </div>
              <div className="bg-warning-muted rounded-xl p-3 text-center border border-warning/25">
                <div className="text-xl font-bold text-warning">
                  {selectedSummary.medium_count}
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">ปานกลาง</div>
              </div>
            </div>

            {/* Grouped Items */}
            <div className="space-y-4 [overflow-wrap:anywhere]">
              {(() => {
                const grouped = groupItemsByPriority(selectedSummary.items || []);
                return (
                  <>
                    {/* High Priority */}
                    {grouped.high.length > 0 && (
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <div className="p-1 bg-destructive-muted rounded">
                            <AlertTriangle className="h-3.5 w-3.5 text-destructive" />
                          </div>
                          <span className="text-sm font-medium text-foreground">
                            สำคัญสูง ({grouped.high.length})
                          </span>
                        </div>
                        <div className="space-y-2">
                          {grouped.high.map((item, idx) => (
                            <div
                              key={idx}
                              className={`border-l-4 p-3 rounded-lg ${getPriorityStyles(item.priority)}`}
                            >
                              <div className="flex items-center gap-2 mb-1">
                                {getTypeIcon(item.type)}
                                <span className="font-medium text-foreground text-sm">{item.title}</span>
                              </div>
                              <p className="text-xs text-muted-foreground leading-relaxed">{item.message}</p>
                              {item.amount != null && (
                                <div className="mt-2 inline-flex items-center px-2 py-1 bg-muted rounded text-xs font-medium text-foreground">
                                  {formatBaht(item.amount)}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Medium Priority */}
                    {grouped.medium.length > 0 && (
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <div className="p-1 bg-warning-muted rounded">
                            <Calendar className="h-3.5 w-3.5 text-warning" />
                          </div>
                          <span className="text-sm font-medium text-foreground">
                            ปานกลาง ({grouped.medium.length})
                          </span>
                        </div>
                        <div className="space-y-2">
                          {grouped.medium.map((item, idx) => (
                            <div
                              key={idx}
                              className={`border-l-4 p-3 rounded-lg ${getPriorityStyles(item.priority)}`}
                            >
                              <div className="flex items-center gap-2 mb-1">
                                {getTypeIcon(item.type)}
                                <span className="font-medium text-foreground text-sm">{item.title}</span>
                              </div>
                              <p className="text-xs text-muted-foreground leading-relaxed">{item.message}</p>
                              {item.amount != null && (
                                <div className="mt-2 inline-flex items-center px-2 py-1 bg-muted rounded text-xs font-medium text-foreground">
                                  {formatBaht(item.amount)}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Low Priority */}
                    {grouped.low.length > 0 && (
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <div className="p-1 bg-success-muted rounded">
                            <Bell className="h-3.5 w-3.5 text-success" />
                          </div>
                          <span className="text-sm font-medium text-foreground">
                            ทั่วไป ({grouped.low.length})
                          </span>
                        </div>
                        <div className="space-y-2">
                          {grouped.low.map((item, idx) => (
                            <div
                              key={idx}
                              className={`border-l-4 p-3 rounded-lg ${getPriorityStyles(item.priority)}`}
                            >
                              <div className="flex items-center gap-2 mb-1">
                                {getTypeIcon(item.type)}
                                <span className="font-medium text-foreground text-sm">{item.title}</span>
                              </div>
                              <p className="text-xs text-muted-foreground leading-relaxed">{item.message}</p>
                              {item.amount != null && (
                                <div className="mt-2 inline-flex items-center px-2 py-1 bg-muted rounded text-xs font-medium text-foreground">
                                  {formatBaht(item.amount)}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        )}
      </Modal>
    </MainLayout>
  );
}
