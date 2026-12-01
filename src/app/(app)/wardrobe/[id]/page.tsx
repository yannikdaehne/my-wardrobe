import { buttonClasses } from "@/components/ui/button";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Layers } from "lucide-react";
import { ItemActions } from "@/components/wardrobe/item-actions";
import { ItemGallery } from "@/components/wardrobe/item-gallery";
import { OutfitTile } from "@/components/outfits/outfit-tile";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { requireUser } from "@/lib/auth";
import { categoryLabel, getCategoryTree } from "@/lib/db/categories";
import { getItemDetail } from "@/lib/db/wardrobe";
import { costPerWear } from "@/lib/domain/cost-per-wear";
import { formatCurrency, formatDate } from "@/lib/domain/format";
import { hostLabel } from "@/lib/import/url";
import { CONDITIONS, COLORS, FORMALITY, SEASONS, STATUSES, STYLES, labelFor } from "@/lib/wardrobe/vocabulary";

export async function generateMetadata({ params }: PageProps<"/wardrobe/[id]">): Promise<Metadata> {
  const { id } = await params;
  const item = /^[0-9a-f-]{36}$/i.test(id) ? await getItemDetail(id) : null;
  return { title: item?.name ?? "Kleidungsstück" };
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  if (children == null || children === "" || (Array.isArray(children) && !children.length)) return null;
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-4 border-b border-line py-3 text-[14px] last:border-0">
      <dt className="text-muted">{label}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  );
}

export default async function ItemDetailPage({ params }: PageProps<"/wardrobe/[id]">) {
  await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [item, tree] = await Promise.all([getItemDetail(id), getCategoryTree()]);
  if (!item) notFound();

  const i = item as typeof item & Record<string, string | number | string[] | null>;
  const cpw = costPerWear(item.purchase_price == null ? null : Number(item.purchase_price), item.wear_count);
  const list = (v: unknown) => (Array.isArray(v) && v.length ? (v as string[]).join(", ") : null);
  const aiConf = ((i.ai_metadata as unknown as { confidence?: Record<string, string> } | null)?.confidence ?? {}) as Record<string, string>;
  const guesses = Object.entries(aiConf).filter(([, v]) => v === "guess").map(([k]) => k);

  return (
    <article>
      <Link href="/wardrobe" className="mb-6 inline-flex items-center gap-2 text-sm text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={1.5} />
        Kleiderschrank
      </Link>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-16">
        <ItemGallery itemId={item.id} name={item.name} images={item.images} />

        <div>
          <header className="mb-8">
            {item.brand && <p className="eyebrow mb-2">{item.brand}</p>}
            <h1 className="font-display text-4xl leading-tight font-medium tracking-tight md:text-5xl">{item.name}</h1>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Badge>{STATUSES[item.status]}</Badge>
              {item.tags.map((t) => <Badge key={t.id}>#{t.name}</Badge>)}
            </div>
          </header>

          <ItemActions id={item.id} name={item.name} status={item.status} isFavorite={item.is_favorite} />

          <dl className="mt-8 grid grid-cols-3 gap-px overflow-hidden rounded-(--radius-card) border border-line bg-line">
            <div className="bg-surface p-4">
              <dt className="eyebrow">Getragen</dt>
              <dd className="mt-2 font-display text-3xl tabular-nums">{item.wear_count}×</dd>
            </div>
            <div className="bg-surface p-4">
              <dt className="eyebrow">Zuletzt</dt>
              <dd className="mt-2 text-[15px]">{i.last_worn_on ? formatDate(String(i.last_worn_on)) : "Noch nie"}</dd>
            </div>
            <div className="bg-surface p-4">
              <dt className="eyebrow">Cost per Wear</dt>
              <dd className="mt-2 text-[15px]" title={cpw == null ? "Erst berechenbar mit bekanntem Preis und mindestens einer Nutzung" : undefined}>
                {cpw == null ? "—" : formatCurrency(cpw, item.currency)}
              </dd>
            </div>
          </dl>

          <dl className="mt-8">
            <Row label="Kategorie">{[categoryLabel(tree, i.category_id as string), categoryLabel(tree, i.subcategory_id as string)].filter(Boolean).join(" › ") || null}</Row>
            <Row label="Modell">{i.model}</Row>
            <Row label="Farbe">
              {i.primary_color ? (
                <span className="inline-flex items-center gap-2">
                  <span aria-hidden className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ background: COLORS[String(i.primary_color)] ?? "transparent" }} />
                  {String(i.primary_color)}
                  {i.color_shade ? <span className="text-muted">· {String(i.color_shade)}</span> : null}
                </span>
              ) : null}
            </Row>
            <Row label="Weitere Farben">{list(i.secondary_colors)}</Row>
            <Row label="Muster">{i.pattern}</Row>
            <Row label="Material">{list(i.materials)}</Row>
            <Row label="Passform">{[i.fit, i.cut].filter(Boolean).join(" · ") || null}</Row>
            <Row label="Größe">{i.size}</Row>
            <Row label="Stil">{(i.styles as string[]).map((s) => labelFor(STYLES, s)).join(", ") || null}</Row>
            <Row label="Formalität">{i.formality ? `${i.formality} · ${FORMALITY[i.formality as 1 | 2 | 3 | 4 | 5]}` : null}</Row>
            <Row label="Anlässe">{list(i.occasions)}</Row>
            <Row label="Jahreszeiten">{(i.seasons as string[]).map((s) => labelFor(SEASONS, s)).join(", ") || null}</Row>
            <Row label="Temperatur">{i.temp_min_c != null || i.temp_max_c != null ? `${i.temp_min_c ?? "…"} bis ${i.temp_max_c ?? "…"} °C` : null}</Row>
            <Row label="Zustand">{i.condition ? labelFor(CONDITIONS, String(i.condition)) : null}</Row>
            <Row label="Kaufpreis">{item.purchase_price != null ? formatCurrency(Number(item.purchase_price), item.currency) : null}</Row>
            <Row label="Kaufdatum">{i.purchase_date ? formatDate(String(i.purchase_date)) : null}</Row>
            <Row label="Händler">{i.retailer}</Row>
            <Row label="Produktlink">
              {i.product_url ? (
                <a href={String(i.product_url)} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1.5 underline underline-offset-4">
                  {hostLabel(String(i.product_url))}
                  <ExternalLink aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} />
                </a>
              ) : null}
            </Row>
            <Row label="Pflege">{i.care_instructions}</Row>
          </dl>

          {i.description && (
            <section className="mt-8">
              <h2 className="eyebrow mb-2">Beschreibung</h2>
              <p className="text-[15px] leading-relaxed whitespace-pre-line text-ink-soft">{String(i.description)}</p>
            </section>
          )}
          {i.notes && (
            <section className="mt-6">
              <h2 className="eyebrow mb-2">Notizen</h2>
              <p className="text-[15px] leading-relaxed whitespace-pre-line text-ink-soft">{String(i.notes)}</p>
            </section>
          )}
          {guesses.length > 0 && (
            <p className="mt-6 text-xs leading-relaxed text-muted">
              Von der KI vermutet (nicht bestätigt): {guesses.join(", ")}. Bei Bedarf unter „Bearbeiten“ korrigieren.
            </p>
          )}
        </div>
      </div>

      <section className="mt-16">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-2xl font-medium">Outfits mit diesem Teil</h2>
          {item.status !== "archived" && (
            <div className="flex flex-wrap gap-2">
              <Link href={`/outfits/new?item=${item.id}`} className={buttonClasses("secondary", "sm")}>Outfit zusammenstellen</Link>
              <Link href={`/generator?item=${item.id}`} className={buttonClasses("secondary", "sm")}>Outfits generieren</Link>
              <Link href={`/shopping/outfit?anchor=${item.id}`} className={buttonClasses("ghost", "sm")}>Passendes dazu kaufen</Link>
            </div>
          )}
        </div>
        {item.outfits.length ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
            {item.outfits.map((o) => <OutfitTile key={o.id} outfit={o} />)}
          </div>
        ) : (
          <EmptyState icon={Layers} title="Noch in keinem Outfit" description="Stelle ein Outfit mit diesem Teil zusammen oder lass dir Kombinationen vorschlagen." />
        )}
      </section>

      {item.statusHistory.length > 1 && (
        <section className="mt-12">
          <h2 className="eyebrow mb-3">Verlauf der Verfügbarkeit</h2>
          <ol className="space-y-1 text-sm text-muted">
            {item.statusHistory.map((h) => (
              <li key={h.changed_at}>
                {formatDate(h.changed_at)}: {h.from_status ? `${labelFor(STATUSES, h.from_status)} → ` : ""}
                {labelFor(STATUSES, h.to_status)}
              </li>
            ))}
          </ol>
        </section>
      )}
    </article>
  );
}
