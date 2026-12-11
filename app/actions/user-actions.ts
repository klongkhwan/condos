"use server"

import { supabaseAdmin } from "@/lib/supabase"
import { userService } from "@/lib/database"
import { v4 as uuidv4 } from "uuid"
import type { User } from "@/lib/supabase"
import { createSupabaseServerClient } from "@/lib/supabase/server"

interface UpdateProfileResult {
  success: boolean
  message: string
  user?: User | null
}

export async function updateUserProfile(formData: FormData): Promise<UpdateProfileResult> {
  const requestedUserId = formData.get("userId")
  const fullName = String(formData.get("full_name") || "").trim()
  const profilePictureFile = formData.get("profile_picture") as File | null

  try {
    const client = await createSupabaseServerClient()
    const { data: { user }, error } = await client.auth.getUser()
    if (error || !user) return { success: false, message: "กรุณาเข้าสู่ระบบอีกครั้ง" }
    if (requestedUserId && requestedUserId !== user.id) {
      return { success: false, message: "ไม่สามารถแก้ไขโปรไฟล์ของบัญชีอื่นได้" }
    }
    const userId = user.id
    if (!fullName || fullName.length > 200) {
      return { success: false, message: "กรุณากรอกชื่อ-นามสกุลไม่เกิน 200 ตัวอักษร" }
    }
    if (!supabaseAdmin) return { success: false, message: "ระบบบันทึกโปรไฟล์ยังไม่พร้อมใช้งาน" }
    if (profilePictureFile && profilePictureFile.size > 0 &&
      (!['image/jpeg', 'image/png', 'image/webp'].includes(profilePictureFile.type) || profilePictureFile.size > 5 * 1024 * 1024)) {
      return { success: false, message: "กรุณาใช้รูป JPEG, PNG หรือ WebP ขนาดไม่เกิน 5 MB" }
    }
    const updates: Partial<User> = { full_name: fullName }

    // Handle profile picture upload
    if (profilePictureFile && profilePictureFile.size > 0) {
      // Name the file after its checked type, not the user's file name ("x.html").
      const fileExtension = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as Record<string, string>)[profilePictureFile.type]
      const uniqueFileName = `${userId}-${uuidv4()}.${fileExtension}`
      const filePath = `profile-pictures/${uniqueFileName}` // Store in a 'profile-pictures' folder

      const { data: uploadData, error: uploadError } = await supabaseAdmin.storage
        .from("documents") // Using the existing 'documents' bucket, but in a specific folder
        .upload(filePath, profilePictureFile, {
          cacheControl: "3600",
          contentType: profilePictureFile.type,
          upsert: true, // Allow overwriting if file name is the same (though UUID makes it unique)
        })

      if (uploadError) {
        console.error("Supabase Storage Upload Error:", uploadError)
        return { success: false, message: `Failed to upload profile picture: ${uploadError.message}` }
      }

      const { data: publicUrlData } = supabaseAdmin.storage.from("documents").getPublicUrl(uploadData.path)
      if (!publicUrlData || !publicUrlData.publicUrl) {
        return { success: false, message: "Failed to get public URL for profile picture." }
      }
      updates.profile_picture_url = publicUrlData.publicUrl
    }

    // Update user in database (password changes go through
    // supabase.auth.updateUser on the client — Supabase Auth owns credentials now)
    const updatedUser = await userService.update(userId, updates)

    if (!updatedUser) {
      return { success: false, message: "Failed to update user profile in database." }
    }

    return { success: true, message: "บันทึกสำเร็จ", user: updatedUser }
  } catch (error: any) {
    console.error("Error updating user profile:", error)
    return { success: false, message: `An unexpected error occurred: ${error.message}` }
  }
}

// Creates the public.users profile for the signed-in account when it is missing
// (e.g. accounts created before the on_auth_user_created trigger existed).
// Mirrors public.handle_new_user() in scripts/03-migrate-to-supabase-auth.sql.
export async function ensureUserProfile(): Promise<User | null> {
  const client = await createSupabaseServerClient()
  const { data: { user }, error } = await client.auth.getUser()
  if (error || !user || !supabaseAdmin) return null

  const fullName = (user.user_metadata?.full_name as string | undefined)?.trim()
  const email = user.email ?? ""
  const { error: insertError } = await supabaseAdmin
    .from("users")
    .upsert(
      [{
        id: user.id,
        email,
        full_name: fullName || email,
        username: fullName || email.split("@")[0],
      }],
      { onConflict: "id", ignoreDuplicates: true },
    )
  if (insertError) {
    console.error("ensureUserProfile failed:", insertError.message)
    return null
  }

  const { data } = await supabaseAdmin.from("users").select("*").eq("id", user.id).maybeSingle()
  return data
}
