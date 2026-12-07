"use client"

import type React from "react"
import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react"
import type { User } from "./supabase"
import { supabase } from "./supabase/client"
import { userService } from "./database"
import { ensureUserProfile } from "@/app/actions/user-actions"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"

interface AuthContextType {
  user: User | null
  login: (email: string, password: string) => Promise<{ success: boolean; message?: string }>
  signup: (email: string, password: string, fullName: string) => Promise<{ success: boolean; message?: string }>
  logout: () => Promise<void>
  isLoading: boolean
  authError: string | null
  refetchUser: () => Promise<void>
  setUser: React.Dispatch<React.SetStateAction<User | null>>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [authError, setAuthError] = useState<string | null>(null)
  const requestVersion = useRef(0)
  const accountId = useRef<string | null>(null)
  const loadedAccountId = useRef<string | null>(null)
  const queryClient = useQueryClient()
  const router = useRouter()

  const loadProfile = useCallback(async (authUserId: string | null) => {
    const version = ++requestVersion.current
    setIsLoading(!authUserId || loadedAccountId.current !== authUserId)
    setAuthError(null)
    if (accountId.current !== authUserId) {
      queryClient.clear()
      setUser(null)
      loadedAccountId.current = null
      accountId.current = authUserId
    }
    try {
      let profile = authUserId ? await userService.getById(authUserId) : null
      if (authUserId && !profile) profile = await ensureUserProfile()
      if (authUserId && !profile) throw new Error("Profile missing")
      if (version === requestVersion.current) {
        loadedAccountId.current = profile ? authUserId : null
        setUser(profile)
      }
    } catch {
      if (version === requestVersion.current) setAuthError("โหลดข้อมูลบัญชีไม่สำเร็จ กรุณาลองอีกครั้ง")
    } finally {
      if (version === requestVersion.current) setIsLoading(false)
    }
  }, [queryClient])

  const refetchUser = useCallback(async () => {
    const version = ++requestVersion.current
    setIsLoading(loadedAccountId.current === null)
    setAuthError(null)
    try {
      const { data: { user: authUser }, error } = await supabase.auth.getUser()
      if (version !== requestVersion.current) return
      if (error) throw error
      await loadProfile(authUser?.id ?? null)
    } catch {
      if (version === requestVersion.current) {
        setAuthError("ตรวจสอบบัญชีไม่สำเร็จ กรุณาลองอีกครั้ง")
        setIsLoading(false)
      }
    }
  }, [loadProfile])

  useEffect(() => {
    let mounted = true

    let timer: ReturnType<typeof setTimeout> | undefined
    // INITIAL_SESSION covers startup. Defer queries until this synchronous
    // callback returns and Supabase releases its auth lock.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "TOKEN_REFRESHED") return
      const nextAccountId = session?.user.id ?? null
      // Supabase emits SIGNED_IN again on tab focus. Preserve the current
      // screen and any unsaved forms when this account is already loaded.
      if (event === "SIGNED_IN" && nextAccountId && loadedAccountId.current === nextAccountId) return
      ++requestVersion.current
      if (accountId.current !== nextAccountId) {
        queryClient.clear()
        setUser(null)
        loadedAccountId.current = null
        accountId.current = nextAccountId
      }
      setIsLoading(!nextAccountId || loadedAccountId.current !== nextAccountId)
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (mounted) void loadProfile(nextAccountId)
      }, 0)
    })

    return () => {
      mounted = false
      ++requestVersion.current
      clearTimeout(timer)
      subscription.unsubscribe()
    }
  }, [loadProfile, queryClient])

  const login = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) {
      return { success: false, message: error.message }
    }
    return { success: true }
  }

  const signup = async (email: string, password: string, fullName: string) => {
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: fullName.trim() }, emailRedirectTo: `${window.location.origin}/auth/callback` },
    })
    if (error) {
      return { success: false, message: error.message }
    }
    return { success: true }
  }

  const logout = async () => {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
    ++requestVersion.current
    queryClient.clear()
    accountId.current = null
    loadedAccountId.current = null
    setUser(null)
    setIsLoading(false)
    setAuthError(null)
    router.replace("/login")
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        signup,
        logout,
        isLoading,
        authError,
        refetchUser,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider")
  }
  return context
}
