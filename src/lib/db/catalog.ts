import "server-only";
import { catalogQuery, diversify, matchesWords } from "@/lib/catalog/query";
import type { ShopProduct } from "@/lib/shopping/outfit-shop";
import type { Gender } from "@/lib/shopping/product-page";
import { createClient } from "@/lib/supabase/server";

export type CatalogSearch = {
  typeKey: string | null;
  label?: string | null;
  color?: string | null;
  details?: string | null;
  wish?: string | null;
  hint?: string | null;
  department: "men" | "women" | "all";
  maxPrice: number | null;
  wantedSize: string | null;
  limit?: number;
};

/** Treffer; die ersten `matching` passen auch zur Beschreibung (Farbe, Material …). */
export type CatalogResult = { products: ShopProduct[]; matching: number };

type Row = {
  merchant: string;
  brand: string | null;
  name: string;
  url: string;
  product_url: string | null;
  image_url: string | null;
  price: number | string;
  currency: string;
  color: string | null;
  gender: Gender | null;
  size_match: boolean;
};

const hostOf = (u: string | null) => {
  try {
    return u ? new URL(u).hostname.replace(/^www\./, "") : null;
  } catch {
    return null;
  }
};

/**
 * Lieferbare Artikel aus dem Händler-Katalog (täglich aus den Feeds der Partner-Shops eingelesen).
 * Ohne Katalog (Tabelle fehlt, keine Feeds, Fehler) kommt eine leere Liste – die Websuche übernimmt dann.
 * Preise, Größen und Lieferbarkeit stammen aus dem Feed des Händlers, nicht von der KI.
 */
export async function searchCatalog(s: CatalogSearch): Promise<CatalogResult> {
  const none: CatalogResult = { products: [], matching: 0 };
  const q = catalogQuery(s.typeKey, s);
  if (!q) return none;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("search_catalog", {
      must_query: q.must,
      should_query: q.should ?? undefined,
      p_gender: s.department === "all" ? undefined : s.department,
      p_max_price: s.maxPrice ?? undefined,
      p_size: s.wantedSize?.trim() || undefined,
      p_limit: 40,
    });
    if (error) {
      // Fehlt die Migration noch (Produktivdatenbank), ist das kein Fehler der Suche
      if (!/search_catalog|does not exist|schema cache/i.test(error.message)) console.error("[catalog]", error.message);
      return none;
    }
    // Zur Beschreibung passende Artikel zuerst; die übrigen nur als Ergänzung
    const all = diversify((data ?? []) as Row[]);
    const fits = all.filter((r) => matchesWords(`${r.name} ${r.color ?? ""} ${r.brand ?? ""}`, q.shouldWords));
    const rest = all.filter((r) => !fits.includes(r));
    const rows = [...fits, ...rest].slice(0, s.limit ?? 5);
    const products = rows.map((r) => {
      const price = Number(r.price);
      const shop = hostOf(r.product_url) ?? r.merchant;
      return {
        name: r.name,
        brand: r.brand,
        url: r.url,
        productUrl: r.product_url,
        retailer: r.merchant,
        host: shop,
        price: Number.isFinite(price) ? price : null,
        currency: r.currency,
        reason: `Laut Händler-Feed von ${r.merchant} lieferbar${r.size_match && s.wantedSize ? ` in Größe ${s.wantedSize}` : ""}${r.color ? ` · Farbe ${r.color}` : ""}.`,
        stock: r.size_match ? "size_available" : "available",
        wantedSize: s.wantedSize,
        image: r.image_url,
        gender: r.gender,
        source: "catalog",
      } satisfies ShopProduct;
    });
    return { products, matching: Math.min(fits.length, products.length) };
  } catch (err) {
    console.error("[catalog]", (err as Error).message);
    return none;
  }
}
