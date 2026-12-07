"use server";

import { createAuthenticatedSupabaseClient as createSupabaseServerClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { paymentSchema } from "@/lib/payment-validation";

export type ActionResult = {
  success: boolean;
  message: string;
  data?: any;
};

export async function createPaymentAction(paymentData: any): Promise<ActionResult> {
  try {
    const parsed = paymentSchema.safeParse(paymentData);
    if (!parsed.success) return { success: false, message: parsed.error.issues[0].message };
    const supabaseServer = await createSupabaseServerClient();

    const { data, error } = await supabaseServer
      .from("rent_payments")
      .insert([parsed.data])
      .select()
      .single();

    if (error) {
      console.error("[Server Action] Error creating payment:", error);
      return { success: false, message: error.message };
    }

    revalidatePath("/rent");
    return { success: true, message: "สร้างรายการชำระเงินสำเร็จ", data };
  } catch (error: any) {
    console.error("[Server Action] Unexpected error:", error);
    return { success: false, message: error.message || "เกิดข้อผิดพลาดที่ไม่คาดคิด" };
  }
}

export async function updatePaymentAction(id: string, updates: any): Promise<ActionResult> {
  try {
    const parsed = paymentSchema.safeParse(updates);
    if (!parsed.success) return { success: false, message: parsed.error.issues[0].message };
    const supabaseServer = await createSupabaseServerClient();

    const { data, error } = await supabaseServer
      .from("rent_payments")
      .update({ ...parsed.data, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single();

    if (error) {
      console.error("[Server Action] Error updating payment:", error);
      return { success: false, message: error.message };
    }

    revalidatePath("/rent");
    return { success: true, message: "อัปเดตรายการชำระเงินสำเร็จ", data };
  } catch (error: any) {
    console.error("[Server Action] Unexpected error:", error);
    return { success: false, message: error.message || "เกิดข้อผิดพลาดที่ไม่คาดคิด" };
  }
}

export async function deletePaymentAction(id: string): Promise<ActionResult> {
  try {
    console.log("[Server Action] Deleting payment:", id);
    const supabaseServer = await createSupabaseServerClient();

    const { data, error } = await supabaseServer
      .from("rent_payments")
      .delete()
      .eq("id", id).select("id").single();

    if (error) {
      console.error("[Server Action] Error deleting payment:", error);
      return { success: false, message: error.message };
    }

    revalidatePath("/rent");
    return { success: true, message: "ลบรายการชำระเงินสำเร็จ" };
  } catch (error: any) {
    console.error("[Server Action] Unexpected error:", error);
    return { success: false, message: error.message || "เกิดข้อผิดพลาดที่ไม่คาดคิด" };
  }
}
