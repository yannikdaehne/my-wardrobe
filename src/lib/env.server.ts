import "server-only";
import { z } from "zod";

/** Geheime, ausschließlich serverseitige Variablen. */
const serverSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().min(20).optional(),
  ANTHROPIC_API_KEY: z.string().min(20).optional(),
  // Google Gemini (nur für KI-Bilder: Outfit am Model). Optional.
  GEMINI_API_KEY: z.string().min(20).optional(),
  // Schützt den täglichen Aufräum-Job (/api/cron/cleanup). Vercel sendet ihn als Bearer-Token.
  CRON_SECRET: z.string().min(16).optional(),
  // Produktkatalog: Händler-Feeds als JSON-Liste [{"id":"awin:11590","merchant":"Breuninger","url":"https://…"}].
  // Enthält Zugangsschlüssel der Netzwerke in den Links – nur serverseitig. Optional.
  CATALOG_FEEDS: z.string().min(2).optional(),
});

export function getServerEnv() {
  return serverSchema.parse({
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY || undefined,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY || undefined,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY || undefined,
    CRON_SECRET: process.env.CRON_SECRET || undefined,
    CATALOG_FEEDS: process.env.CATALOG_FEEDS || undefined,
  });
}
