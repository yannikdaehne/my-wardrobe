import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { cleanImageHints, MAX_PAGE_HTML, pageImportRequestSchema } from "@/lib/import/bookmarklet";
import { isSameOrigin } from "@/lib/security/same-origin";
import { createClient } from "@/lib/supabase/server";
import { importProductPage } from "@/lib/wardrobe/import-page";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Vom Browser übergebene Produktseite importieren (Lesezeichen „In My Wardrobe übernehmen“).
 * Für Shops, die einen Abruf durch den Server blockieren. Der Inhalt ist fremde Daten.
 */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });

  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_PAGE_HTML * 4) return NextResponse.json({ error: "Die Seite ist zu groß für die Übernahme." }, { status: 413 });

  const body = pageImportRequestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Die übergebene Seite ist ungültig.", suggestScreenshot: true }, { status: 400 });

  const supabase = await createClient();
  const outcome = await importProductPage(supabase, user.id, body.data.html, body.data.url, "import/page", cleanImageHints(body.data.images), {
    productPhoto: body.data.purpose !== "shopping",
  });
  if (!outcome.ok) return NextResponse.json(outcome.body, { status: outcome.status });
  return NextResponse.json(outcome.result);
}
