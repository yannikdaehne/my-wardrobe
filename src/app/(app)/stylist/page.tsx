import type { Metadata } from "next";
import { StylistChat, type ChatEntry } from "@/components/stylist/stylist-chat";
import { isAiConfigured } from "@/lib/ai/client";
import { requireUser } from "@/lib/auth";
import { getPickerItems } from "@/lib/db/outfits";
import type { Slot } from "@/lib/outfits/slots";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "KI-Stylist" };

type StoredBlock = { type: string; text?: string; outfit?: { name: string; rationale: string; items: { itemId: string; slot: Slot }[] } };

export default async function StylistPage({ searchParams }: PageProps<"/stylist">) {
  await requireUser();
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: sessions } = await supabase
    .from("chat_sessions")
    .select("id, title, last_message_at, created_at")
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(50);
  const active = typeof sp.s === "string" && sessions?.some((s) => s.id === sp.s) ? sp.s : null;

  let entries: ChatEntry[] = [];
  if (active) {
    const [{ data: rows }, items] = await Promise.all([
      supabase.from("chat_messages").select("id, role, content, text_content, created_at").eq("session_id", active).order("created_at").limit(200),
      getPickerItems(),
    ]);
    const byId = new Map(items.map((i) => [i.id, i]));
    entries = (rows ?? []).map((m) => {
      const blocks = (Array.isArray(m.content) ? m.content : []) as StoredBlock[];
      const text = blocks.filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n").trim() || (m.role === "user" ? String(m.text_content ?? "") : "");
      return {
        id: m.id as string,
        role: m.role as "user" | "assistant",
        text,
        note: blocks.find((b) => b.type === "note")?.text ?? null,
        outfits: blocks
          .filter((b) => b.type === "outfit" && b.outfit)
          .map((b) => ({
            name: b.outfit!.name,
            rationale: b.outfit!.rationale,
            items: b.outfit!.items.map((i) => ({ ...i, name: byId.get(i.itemId)?.name ?? "Nicht mehr vorhanden", imageUrl: byId.get(i.itemId)?.imageUrl ?? null })),
          })),
      };
    });
  }

  return (
    <StylistChat
      key={active ?? "new"}
      sessions={(sessions ?? []).map((s) => ({ id: s.id as string, title: s.title as string }))}
      activeId={active}
      initialEntries={entries}
      aiAvailable={isAiConfigured()}
    />
  );
}
