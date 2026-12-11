"use server"

import { createAuthenticatedSupabaseClient as createSupabaseServerClient } from "@/lib/supabase/server"
import { v4 as uuidv4 } from "uuid"
import { documentStoragePath } from "@/lib/storage-paths"

interface UploadDocumentResult {
  success: boolean
  message: string
  documentId?: string
  fileUrl?: string
}

// The bucket is public, so the server decides what a file is served as:
// only document/image types the upload forms offer, never HTML/SVG/scripts.
const ALLOWED_EXTENSIONS: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain; charset=utf-8",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  heif: "image/heif",
}
const MAX_FILE_BYTES = 10 * 1024 * 1024
const DOCUMENT_TYPE_PATTERN = /^[A-Za-z0-9_-]{1,50}$/

const isUuid = (v: string | null) =>
  !!v && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v)

export async function uploadDocument(formData: FormData): Promise<UploadDocumentResult> {
  const supabaseServer = await createSupabaseServerClient()
  const file = formData.get("file") as File | null

  const paymentId = (formData.get("paymentId") as string | null) || null
  let   incomeId  = (formData.get("incomeId")  as string | null) || null
  let   expenseId = (formData.get("expenseId") as string | null) || null

  const condoId   = (formData.get("condoId")   as string | null) || null
  const tenantId  = (formData.get("tenantId")  as string | null) || null
  const recordId  = (formData.get("recordId")  as string | null) || null
  const documentType = (formData.get("documentType") as string | null) || null

  if (!file) return { success: false, message: "ไม่พบไฟล์" }
  if (!paymentId && !incomeId && !expenseId && !condoId && !tenantId && !recordId) {
    return { success: false, message: "ต้องระบุ Income ID, Expense ID, Payment ID, Condo ID หรือ Tenant ID อย่างน้อย 1 อย่าง" }
  }
  if (!documentType) return { success: false, message: "ต้องระบุประเภทเอกสาร (documentType)" }
  if (!DOCUMENT_TYPE_PATTERN.test(documentType)) return { success: false, message: "ประเภทเอกสารไม่ถูกต้อง" }

  const ext = file.name.includes(".") ? file.name.split(".").pop()!.toLowerCase() : ""
  const contentType = ALLOWED_EXTENSIONS[ext]
  if (!contentType) return { success: false, message: "รองรับเฉพาะไฟล์ PDF, Word, TXT และรูปภาพ (JPG, PNG, WebP, GIF, HEIC)" }
  if (file.size === 0 || file.size > MAX_FILE_BYTES) return { success: false, message: "ขนาดไฟล์ต้องไม่เกิน 10 MB" }
  // Folder names become storage paths: accept only real ids, never "../" or extra slashes.
  for (const id of [paymentId, condoId, tenantId, recordId]) {
    if (id && !isUuid(id)) return { success: false, message: "รหัสอ้างอิงเอกสารไม่ถูกต้อง" }
  }

  // 1) ทำความสะอาดค่าให้เป็น null ถ้าไม่ใช่ UUID
  if (!isUuid(incomeId))  incomeId  = null
  if (!isUuid(expenseId)) expenseId = null

  // An invalid income/expense id must not fall through to "records/null" and
  // leave a document row with no owner reference (invisible under RLS).
  if (!paymentId && !incomeId && !expenseId && !condoId && !tenantId && !recordId) {
    return { success: false, message: "รหัสอ้างอิงเอกสารไม่ถูกต้อง" }
  }

  // 2) ไม่ให้มีทั้ง incomeId และ expenseId พร้อมกัน (เลือกอันเดียว)
  if (incomeId && expenseId) {
    // ให้ income มาก่อน
    expenseId = null
  }

  // 3) Preflight ตรวจ FK: ถ้ามี incomeId/expenseId ให้เช็คว่ามีจริง
  if (incomeId) {
    const { data, error } = await supabaseServer
      .from("income_records")
      .select("id")
      .eq("id", incomeId)
      .single()
    if (error || !data) {
      return { success: false, message: "income_id ไม่ถูกต้องหรือไม่มีอยู่จริง" }
    }
  }
  if (expenseId) {
    const { data, error } = await supabaseServer
      .from("expense_records")
      .select("id")
      .eq("id", expenseId)
      .single()
    if (error || !data) {
      return { success: false, message: "expense_id ไม่ถูกต้องหรือไม่มีอยู่จริง" }
    }
  }

  const unique = `${uuidv4()}.${ext}`

  const scopeFolder =
    incomeId  ? `incomes/${incomeId}` :
    expenseId ? `expenses/${expenseId}` :
    paymentId ? `payments/${paymentId}` :
    condoId   ? `condos/${condoId}` :
    tenantId  ? `tenants/${tenantId}` :
                `records/${recordId}`

  const objectPath = `${scopeFolder}/${documentType}/${unique}`

  try {
    // Upload to Storage
    const { data: up, error: upErr } = await supabaseServer.storage
      .from("documents")
      .upload(objectPath, file, { cacheControl: "3600", upsert: false, contentType })
    if (upErr) return { success: false, message: `อัปโหลดไฟล์ล้มเหลว: ${upErr.message}` }

    const { data: pub } = supabaseServer.storage.from("documents").getPublicUrl(up.path)
    const fileUrl = pub?.publicUrl
    if (!fileUrl) {
      await supabaseServer.storage.from("documents").remove([up.path])
      return { success: false, message: "ไม่สามารถสร้างที่อยู่ไฟล์ได้" }
    }

    // Insert documents (ข้าม RLS ด้วย service role)
    const { data: inserted, error: insertErr } = await supabaseServer
      .from("documents")
      .insert([{
        name: file.name,
        file_url: fileUrl,
        file_type: contentType,
        document_type: documentType,
        income_id:  incomeId  || null,
        expense_id: expenseId || null,
        payment_id: paymentId || null,
        condo_id:   condoId   || null,
        tenant_id:  tenantId  || null,
      }])
      .select("*")
      .single()

    if (insertErr || !inserted) {
      await supabaseServer.storage.from("documents").remove([up.path])
      return { success: false, message: insertErr?.message || "เกิดข้อผิดพลาดในการบันทึกข้อมูลเอกสาร" }
    }

    return { success: true, message: "อัปโหลดสำเร็จ", documentId: inserted.id, fileUrl: inserted.file_url }
  } catch (e: any) {
    return { success: false, message: `เกิดข้อผิดพลาดที่ไม่คาดคิด: ${e.message}` }
  }
}

// fileUrl is kept for existing callers but ignored: the storage path comes from the
// document row the caller can read under RLS, so nobody can delete another owner's file.
export async function deleteDocumentAction(documentId: string, _fileUrl?: string): Promise<UploadDocumentResult> {
  if (!isUuid(documentId)) return { success: false, message: "รหัสเอกสารไม่ถูกต้อง" }
  const supabaseServer = await createSupabaseServerClient()
  try {
    const { data: doc, error: readErr } = await supabaseServer
      .from("documents")
      .select("id, file_url")
      .eq("id", documentId)
      .maybeSingle()
    if (readErr) return { success: false, message: `อ่านข้อมูลเอกสารล้มเหลว: ${readErr.message}` }
    if (!doc) return { success: false, message: "ไม่พบเอกสาร หรือคุณไม่มีสิทธิ์ลบเอกสารนี้" }

    // Remove the row first: a leftover file is harmless, a row pointing at nothing is not.
    const { data: deleted, error: dbErr } = await supabaseServer
      .from("documents")
      .delete()
      .eq("id", documentId)
      .select("id")
    if (dbErr) return { success: false, message: `ลบข้อมูลเอกสารในฐานข้อมูลล้มเหลว: ${dbErr.message}` }
    if (!deleted?.length) return { success: false, message: "ไม่พบเอกสาร หรือคุณไม่มีสิทธิ์ลบเอกสารนี้" }

    const storagePath = documentStoragePath(doc.file_url)
    if (storagePath) {
      const { error: delErr } = await supabaseServer.storage.from("documents").remove([storagePath])
      if (delErr) console.error("[deleteDocumentAction] file left in storage:", storagePath, delErr.message)
    }

    return { success: true, message: "ลบเอกสารสำเร็จ" }
  } catch (e: any) {
    return { success: false, message: `เกิดข้อผิดพลาดที่ไม่คาดคิด: ${e.message}` }
  }
}
