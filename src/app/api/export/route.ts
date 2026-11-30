import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { WARDROBE_BUCKET } from "@/lib/db/images";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Alle nutzerbezogenen Tabellen. RLS stellt sicher, dass nur eigene Zeilen gelesen werden.
const TABLES = [
  "user_profiles", "user_settings", "style_preferences", "learned_preferences", "categories",
  "clothing_items", "clothing_images", "tags", "clothing_tags", "clothing_status_history",
  "outfits", "outfit_items", "outfit_collections", "outfit_collection_items", "outfit_feedback",
  "outfit_wear_history", "wear_history_items", "wishlist_items", "shopping_recommendations",
  "product_price_history", "calendar_entries", "trips", "packing_lists", "packing_list_items",
  "budgets", "chat_sessions", "chat_messages", "ai_usage",
] as const;

const PAGE = 1000;

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });

  const supabase = await createClient();
  const data: Record<string, unknown[]> = {};

  for (const table of TABLES) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += PAGE) {
      let query = supabase.from(table).select("*").range(from, from + PAGE - 1);
      // Systemkategorien nicht mit exportieren – nur eigene
      if (table === "categories") query = query.not("user_id", "is", null);
      const { data: page, error } = await query;
      if (error) return NextResponse.json({ error: `Export von ${table} fehlgeschlagen.` }, { status: 500 });
      rows.push(...(page ?? []));
      if (!page || page.length < PAGE) break;
    }
    data[table] = rows;
  }

  // Zeitlich begrenzte Download-Links zu allen eigenen Bildern
  const paths = [
    ...(data.clothing_images as { storage_path: string }[]).map((i) => i.storage_path),
    ...(data.wishlist_items as { image_path: string | null }[]).map((w) => w.image_path).filter((p): p is string => Boolean(p)),
  ];
  const images: { path: string; url: string | null }[] = [];
  for (let i = 0; i < paths.length; i += 100) {
    const { data: signed } = await supabase.storage.from(WARDROBE_BUCKET).createSignedUrls(paths.slice(i, i + 100), 60 * 60 * 24);
    images.push(...(signed ?? []).map((s) => ({ path: s.path ?? "", url: s.signedUrl ?? null })));
  }

  const body = JSON.stringify(
    { format: "my-wardrobe-export", version: 1, exported_at: new Date().toISOString(), user: { id: user.id, email: user.email }, data, images },
    null,
    2,
  );
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(body, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="my-wardrobe-export-${date}.json"`,
      "cache-control": "no-store",
    },
  });
}
