"use client"

import { Button } from "@/components/ui/button"

import type React from "react"
import { useState } from "react"
import Link from "next/link"
import { Building2, Eye, EyeOff } from "lucide-react"
import { useAuth } from "@/lib/auth-context"

export default function RegisterPage() {
  const [fullName, setFullName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [loading, setLoading] = useState(false)
  const { signup } = useAuth()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setMessage("")

    if (password !== confirmPassword) {
      setError("รหัสผ่านไม่ตรงกัน")
      return
    }
    if (password.length < 6) {
      setError("รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร")
      return
    }

    setLoading(true)
    try {
      const result = await signup(email, password, fullName)
      if (result.success) {
        setMessage("สมัครสมาชิกสำเร็จ กรุณาตรวจสอบอีเมลเพื่อยืนยันบัญชี แล้วเข้าสู่ระบบ")
      } else {
        setError(result.message || "ไม่สามารถสมัครสมาชิกได้")
      }
    } catch (err) {
      setError("ไม่สามารถสมัครสมาชิกได้")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="max-w-md w-full space-y-8">
        <div className="text-center">
          <div className="flex justify-center">
            <Building2 className="h-12 w-12 text-primary" />
          </div>
          <h2 className="mt-6 text-3xl font-bold text-foreground">สมัครสมาชิก</h2>
          <p className="mt-2 text-sm text-muted-foreground">สร้างบัญชีสำหรับระบบจัดการคอนโด</p>
        </div>

        <div className="surface-card surface-padding">
          <form className="space-y-6" onSubmit={handleSubmit}>
            {error && <div role="alert" className="bg-destructive-muted border border-destructive/40 text-foreground px-4 py-3 rounded">{error}</div>}
            {message && (
              <div role="status" className="bg-success-muted border border-primary/40 text-success px-4 py-3 rounded">{message}</div>
            )}

            <div>
              <label htmlFor="full_name" className="block text-sm font-medium text-foreground">
                ชื่อ-นามสกุล
              </label>
              <input
                id="full_name"
                name="full_name"
                autoComplete="name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="control mt-1 block w-full"
                placeholder="ชื่อ-นามสกุล"
              />
            </div>

            <div>
              <label htmlFor="email" className="block text-sm font-medium text-foreground">
                อีเมล
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="control mt-1 block w-full"
                placeholder="name@example.com"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-foreground">
                รหัสผ่าน
              </label>
              <div className="mt-1 relative">
                <input
                  id="password"
                  name="password"
                  autoComplete="new-password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="control block w-full pr-12"
                  placeholder="อย่างน้อย 6 ตัวอักษร"
                />
                <Button variant="ghost"
                  type="button"
                  aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex min-w-11 items-center justify-center"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <Eye className="h-4 w-4 text-muted-foreground" />
                  )}
                </Button>
              </div>
            </div>

            <div>
              <label htmlFor="confirm_password" className="block text-sm font-medium text-foreground">
                ยืนยันรหัสผ่าน
              </label>
              <input
                id="confirm_password"
                name="confirm_password"
                autoComplete="new-password"
                type={showPassword ? "text" : "password"}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="control mt-1 block w-full"
                placeholder="กรอกรหัสผ่านอีกครั้ง"
              />
            </div>

            <Button variant="default"
              type="submit"
              disabled={loading} aria-busy={loading}
              className="w-full flex items-center justify-center border border-transparent shadow-sm"
            >
              {loading ? "กำลังสมัครสมาชิก..." : "สมัครสมาชิก"}
            </Button>
          </form>

          <div className="mt-6 text-center">
            <p className="text-sm text-muted-foreground">
              มีบัญชีอยู่แล้ว?{" "}
              <Link href="/login" className="text-success hover:underline">
                เข้าสู่ระบบ
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
