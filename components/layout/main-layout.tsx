"use client"

import { Button } from "@/components/ui/button"

import type React from "react"
import { Sidebar, MobileHeader } from "./sidebar"
import { useState, useEffect } from "react"
import { ProfileSettingsModal } from "@/components/ui/profile-settings-modal"
import { useAuth } from "@/lib/auth-context"
import { AuthInitializer } from "@/components/AuthInitializer"
import { useRouter } from "next/navigation"


interface MainLayoutProps {
  children: React.ReactNode
}

export function MainLayout({ children }: MainLayoutProps) {
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false)
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const { user, isLoading, authError, refetchUser, logout } = useAuth()
  const router = useRouter()

  // ตรวจสอบการล็อกอินเมื่อ user หรือ isLoading เปลี่ยนแปลง
  useEffect(() => {
    if (!isLoading && !user && !authError) {
      router.push(`/login?redirect=${encodeURIComponent(window.location.pathname)}`)
    }
  }, [user, isLoading, authError, router])

  // Close mobile sidebar on window resize (when switching to desktop)
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setIsMobileSidebarOpen(false)
      }
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  if (authError && !isLoading && !user) {
    return (
      <main className="flex min-h-dvh items-center justify-center p-4">
        <div className="max-w-md space-y-4 rounded-xl border border-border bg-card p-6">
          <p role="alert">{authError}</p>
          <Button variant="default" type="button" onClick={() => void refetchUser()}>ลองอีกครั้ง</Button>
          <Button variant="outline" type="button" onClick={() => void logout().catch(() => void refetchUser())} className="ml-3">ออกจากระบบ</Button>
        </div>
      </main>
    )
  }

  // โครงหน้าจางๆ ระหว่างตรวจสอบสถานะการล็อกอิน แทนจอว่างเปล่าแบบเดิม
  if (isLoading || !user) {
    return (
      <div className="flex h-screen bg-background">
        <div className="hidden w-64 shrink-0 border-r border-border bg-card md:block">
          <div className="h-16 border-b border-border" />
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-9 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        </div>
        <div className="flex-1 space-y-4 p-4 md:p-8">
          <div className="h-8 w-48 animate-pulse rounded-lg bg-muted" />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-28 animate-pulse rounded-xl bg-muted" />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-xl bg-muted" />
        </div>
      </div>
    )
  }

  return (
    <>
      <AuthInitializer />
      <div className="flex h-dvh flex-col bg-background">
        <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:z-[100] focus:rounded focus:bg-primary focus:p-3 focus:text-primary-foreground">ข้ามไปเนื้อหาหลัก</a>
        {/* Mobile Header */}
        <MobileHeader onMenuClick={() => setIsMobileSidebarOpen(true)} />
        
        <div className="flex flex-1 overflow-hidden">
          {/* Sidebar */}
          <Sidebar 
            onOpenProfileModal={() => setIsProfileModalOpen(true)}
            isMobileOpen={isMobileSidebarOpen}
            onMobileClose={() => setIsMobileSidebarOpen(false)}
          />
          
          {/* Main Content */}
          <main id="main-content" tabIndex={-1} className="scrollbar-slim min-w-0 flex-1 overflow-auto">
            <div className="mx-auto max-w-[1600px] p-4 sm:p-5 md:px-8 md:py-7 lg:px-10 lg:py-8">
              {authError && (
                <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4">
                  <p>{authError}</p>
                  <Button variant="outline" type="button" onClick={() => void refetchUser()}>ลองอีกครั้ง</Button>
                </div>
              )}
              {children}
            </div>
          </main>
        </div>
        
        <ProfileSettingsModal
          isOpen={isProfileModalOpen}
          onClose={() => setIsProfileModalOpen(false)}
          currentUser={user}
          onUpdateSuccess={refetchUser}
        />
      </div>
    </>
  )
}
