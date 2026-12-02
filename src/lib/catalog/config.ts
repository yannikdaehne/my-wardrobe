import { z } from "zod";

/** Konfiguration eines Händler-Feeds (aus der Umgebungsvariable CATALOG_FEEDS). */
export const feedConfigSchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]{2,20}:[A-Za-z0-9_.-]{1,60}$/),
  merchant: z.string().trim().min(1).max(120),
  url: z.string().url().refine((u) => u.startsWith("https://"), "Nur https-Links"),
  format: z.enum(["csv", "jsonl"]).optional(),
  /** Höchstzahl Artikel aus diesem Feed (Speicher und Laufzeit begrenzen) */
  max: z.number().int().min(1).max(300_000).optional(),
});
export type FeedConfig = z.infer<typeof feedConfigSchema>;

/** Liest CATALOG_FEEDS; ungültige Einträge werden mit Grund gemeldet, nicht stillschweigend übergangen. */
export function parseFeedConfig(raw: string | undefined): { feeds: FeedConfig[]; errors: string[] } {
  if (!raw?.trim()) return { feeds: [], errors: [] };
  let list: unknown;
  try {
    list = JSON.parse(raw);
  } catch {
    return { feeds: [], errors: ["CATALOG_FEEDS ist kein gültiges JSON."] };
  }
  if (!Array.isArray(list)) return { feeds: [], errors: ["CATALOG_FEEDS muss eine Liste sein."] };
  const feeds: FeedConfig[] = [];
  const errors: string[] = [];
  list.forEach((item, i) => {
    const r = feedConfigSchema.safeParse(item);
    if (!r.success) errors.push(`Feed ${i + 1}: ${r.error.issues.map((x) => `${x.path.join(".")} ${x.message}`).join("; ")}`);
    else if (feeds.some((f) => f.id === r.data.id)) errors.push(`Feed ${i + 1}: doppelte id ${r.data.id}`);
    else feeds.push(r.data);
  });
  return { feeds, errors };
}
