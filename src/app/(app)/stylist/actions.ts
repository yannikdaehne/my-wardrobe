"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "../wardrobe/actions";

const uuid = z.uuid();

export async function deleteChatSession(id: string): Promise<ActionResult> {
  await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, error: "Ungültige ID." };
  const supabase = await createClient();
  const { error } = await supabase.from("chat_sessions").delete().eq("id", id);
  if (error) return { ok: false, error: "Konnte nicht gelöscht werden." };
  revalidatePath("/stylist");
  return { ok: true };
}
