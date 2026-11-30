import "server-only";
import { z } from "zod";
import { getPickerItems } from "@/lib/db/outfits";
import { buildCatalog } from "@/lib/outfits/catalog";
import { LEARNED_KINDS, type LearnedKind } from "@/lib/style/schema";
import { createClient } from "@/lib/supabase/server";
import { generateStructured } from "./client";
import { FEEDBACK_LEARNING_SYSTEM } from "./prompts/feedback-learning";

const KIND_KEYS = Object.keys(LEARNED_KINDS) as [LearnedKind, ...LearnedKind[]];

export const learningSchema = z.object({
  preferences: z.array(
    z.object({
      kind: z.enum(KIND_KEYS),
      statement: z.string(),
      weight: z.number(),
      confidence: z.number(),
      updates_existing: z.string().nullable(),
    }),
  ),
});

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Number.isFinite(n) ? n : 0));

export type LearningResult = { processed: number; created: number; updated: number };

/**
 * Wertet unverarbeitetes Outfit-Feedback aus (günstiges Modell) und legt daraus
 * einsehbare, korrigierbare Präferenzen an. Vom Nutzer bearbeitete Präferenzen
 * werden nicht überschrieben.
 */
export async function learnFromFeedback(): Promise<LearningResult> {
  const supabase = await createClient();
  const [{ data: feedback }, { data: existing }] = await Promise.all([
    supabase.from("outfit_feedback").select("id, item_ids, reaction, rating, comment, created_at").is("processed_at", null).order("created_at").limit(30),
    supabase.from("learned_preferences").select("id, kind, statement, weight, confidence, evidence_count, user_edited").eq("is_active", true).limit(60),
  ]);
  const rows = feedback ?? [];
  if (!rows.length) return { processed: 0, created: 0, updated: 0 };

  const itemIds = [...new Set(rows.flatMap((r) => r.item_ids as string[]))];
  const items = await getPickerItems({ onlyIds: itemIds, withImages: false });
  const catalog = buildCatalog(items);
  const prefRefs = new Map((existing ?? []).map((p, i) => [`p${i + 1}`, p]));

  const feedbackText = rows
    .map((r, i) => {
      const refs = (r.item_ids as string[]).map((id) => catalog.toRef.get(id)).filter(Boolean).join(", ") || "Teile gelöscht";
      const reaction = r.reaction === "like" ? "gefällt" : r.reaction === "dislike" ? "gefällt nicht" : "ohne Reaktion";
      return `f${i + 1}: ${reaction}${r.rating ? `, ${r.rating}/5 Sterne` : ""} · Teile ${refs}${r.comment ? ` · Kommentar: ${String(r.comment).slice(0, 400).replace(/\s+/g, " ")}` : ""}`;
    })
    .join("\n");
  const existingText = [...prefRefs.entries()].map(([ref, p]) => `${ref}: [${p.kind}] ${p.statement} (Gewicht ${p.weight}, Sicherheit ${p.confidence})`).join("\n");

  const output = await generateStructured({
    feature: "feedback_analysis",
    system: FEEDBACK_LEARNING_SYSTEM,
    schema: learningSchema,
    maxTokens: 2000,
    effort: "low",
    content: [
      {
        type: "text",
        text: `<teile>\n${catalog.text || "–"}\n</teile>\n\n<feedback>\n${feedbackText}\n</feedback>\n\n<vorhandene_praeferenzen>\n${existingText || "keine"}\n</vorhandene_praeferenzen>`,
      },
    ],
  });

  const user = (await supabase.auth.getClaims()).data?.claims?.sub;
  let created = 0;
  let updated = 0;
  for (const p of output.preferences.slice(0, 6)) {
    const statement = p.statement.replace(/\s+/g, " ").trim().slice(0, 500);
    if (statement.length < 3) continue;
    const weight = Math.round(clamp(p.weight, -1, 1) * 100) / 100;
    const confidence = Math.round(clamp(p.confidence, 0, 1) * 100) / 100;
    const target = p.updates_existing ? prefRefs.get(p.updates_existing.trim()) : undefined;
    if (target) {
      if (target.user_edited) continue;
      const n = Number(target.evidence_count) || 1;
      await supabase
        .from("learned_preferences")
        .update({
          weight: Math.round(((Number(target.weight) * n + weight) / (n + 1)) * 100) / 100,
          confidence: Math.max(Number(target.confidence), confidence),
          evidence_count: n + 1,
        })
        .eq("id", target.id);
      updated++;
    } else {
      const { error } = await supabase
        .from("learned_preferences")
        .insert({ user_id: user, kind: p.kind, statement, weight, confidence, evidence_count: 1, source: "feedback" });
      if (!error) created++;
    }
  }
  await supabase.from("outfit_feedback").update({ processed_at: new Date().toISOString() }).in("id", rows.map((r) => r.id));
  return { processed: rows.length, created, updated };
}
