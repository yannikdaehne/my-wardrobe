import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { isSameOrigin } from "@/lib/security/same-origin";
import { safeFetch, SafeFetchError } from "@/lib/security/safe-fetch";
import { createClient } from "@/lib/supabase/server";
import { importProductPage } from "@/lib/wardrobe/import-page";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Produktlink importieren: Seite abrufen → strukturierte Daten → Bilder → KI-Ergänzung. */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });

  const body = z.object({ url: z.string().trim().min(8).max(2048), purpose: z.enum(["wardrobe", "shopping"]).default("wardrobe") }).safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Bitte einen gültigen Produktlink angeben." }, { status: 400 });

  let page;
  try {
    page = await safeFetch(body.data.url, {
      accept: "text/html,application/xhtml+xml",
      allowedContentTypes: ["text/html", "application/xhtml+xml"],
      maxBytes: 4_000_000,
    });
  } catch (err) {
    if (err instanceof SafeFetchError) {
      const fallback =
        err.code === "blocked_by_site" || err.code === "timeout" || err.code === "network" || err.code === "bad_status"
          ? " Mit dem Lesezeichen „In My Wardrobe übernehmen“ oder einem Screenshot klappt es trotzdem."
          : "";
      return NextResponse.json({ error: err.message + fallback, code: err.code, suggestScreenshot: Boolean(fallback), suggestBookmarklet: Boolean(fallback) }, { status: 422 });
    }
    console.error("[import/url]", err);
    return NextResponse.json({ error: "Die Seite konnte nicht abgerufen werden.", suggestScreenshot: true, suggestBookmarklet: true }, { status: 502 });
  }

  const supabase = await createClient();
  const outcome = await importProductPage(supabase, user.id, page.body.toString("utf8"), page.url, "import/url", [], {
    // Kaufberatung: kein Produktfoto erzeugen (das passiert erst beim Übernehmen in den Kleiderschrank)
    productPhoto: body.data.purpose !== "shopping",
  });
  if (!outcome.ok) {
    const body = outcome.body.code === "no_product_data" ? { ...outcome.body, suggestBookmarklet: true } : outcome.body;
    return NextResponse.json(body, { status: outcome.status });
  }
  return NextResponse.json(outcome.result);
}
