"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Heart, ImageIcon, Search, Shirt, Sparkles } from "lucide-react";
import { capsuleImagesAction, createCapsuleAction, wishlistRecommendationAction } from "@/app/(app)/shopping/actions";
import type { CapsuleGapView, CapsuleView, ShoppingView } from "@/lib/db/shopping-view";
import { CAPSULE_SEASONS, CAPSULE_SIZES, type CapsuleSeason, type CapsuleSize } from "@/lib/shopping/capsule-wardrobe";
import type { Slot } from "@/lib/outfits/slots";
import { COLORS } from "@/lib/wardrobe/vocabulary";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { cn } from "@/lib/utils";
import { prefillPieceFinder } from "./piece-finder";

const GROUPS: { label: string; slots: Slot[] }[] = [
  { label: "Oberteile", slots: ["top"] },
  { label: "Pullover & Strick", slots: ["mid_layer"] },
  { label: "Hosen", slots: ["bottom"] },
  { label: "Jacken & Mäntel", slots: ["outerwear"] },
  { label: "Schuhe", slots: ["shoes"] },
  { label: "Anzüge", slots: ["one_piece"] },
  { label: "Accessoires", slots: ["accessory", "belt", "bag", "other"] },
];
const PRIORITY = { 1: "Zuerst", 2: "Sinnvoll", 3: "Kann warten" } as Record<number, string>;
const num = (n: number) => `${n.toLocaleString("de-DE")}${n >= 9999 ? "+" : ""}`;
const gapTitle = (g: CapsuleGapView) => (g.color && !g.label.toLowerCase().includes(g.color.toLowerCase()) ? `${g.label} in ${g.color}` : g.label);

function Swatch({ hex, size = "md" }: { hex: string | null; size?: "sm" | "md" }) {
  return <span aria-hidden className={cn("inline-block shrink-0 rounded-full border border-black/10", size === "md" ? "h-5 w-5" : "h-3 w-3")} style={{ background: hex ?? "transparent" }} />;
}

/** Beispielbild eines fehlenden Teils (KI) bzw. Platzhalter mit Farbe; während der Erzeugung ein ruhiger Ladezustand. */
function GapImage({ g, loading, size }: { g: CapsuleGapView; loading: boolean; size: "tile" | "row" }) {
  const box = size === "tile" ? "aspect-[3/4] w-full" : "h-16 w-12 shrink-0";
  if (g.imageUrl) {
    return (
      <div className={cn("relative overflow-hidden rounded-sm border border-dashed border-line-strong bg-white", box)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={g.imageUrl} alt={`Beispielbild: ${gapTitle(g)}`} loading="lazy" className="h-full w-full object-contain p-1.5" />
        {size === "tile" && <span className="absolute bottom-1.5 left-1.5 rounded-sm bg-ink/75 px-1.5 py-0.5 text-[10px] tracking-wide text-on-ink">Beispiel (KI)</span>}
      </div>
    );
  }
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 rounded-sm border border-dashed border-line-strong bg-canvas px-2 text-center", box, loading && "animate-pulse")}>
      <Swatch hex={g.color ? (COLORS[g.color] ?? null) : null} size={size === "tile" ? "md" : "sm"} />
      {size === "tile" && <span className="text-[11px] uppercase tracking-wider text-muted">{loading ? "Bild entsteht" : "Fehlt"}</span>}
    </div>
  );
}

/** Größe und Erstellen bzw. Neu erstellen (kostenpflichtig). */
function CreateControls({ season, initialSize, hasCapsule, aiAvailable, withImages, onCreated }: { season: CapsuleSeason; initialSize: CapsuleSize; hasCapsule: boolean; aiAvailable: boolean; withImages: boolean; onCreated: () => void }) {
  const router = useRouter();
  const [size, setSize] = useState<CapsuleSize>(initialSize);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function create() {
    setError(null);
    start(async () => {
      const r = await createCapsuleAction({ season, size });
      if (!r.ok) return setError(r.error);
      router.refresh();
      onCreated();
    });
  }

  if (!aiAvailable) return <p className="text-sm text-muted">Die Capsule wird von der KI zusammengestellt – dafür muss die KI eingerichtet sein.</p>;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs text-muted">Größe</span>
        {(Object.keys(CAPSULE_SIZES) as CapsuleSize[]).map((s) => (
          <Chip key={s} selected={size === s} disabled={pending} onClick={() => setSize(s)}>
            {CAPSULE_SIZES[s].label} · ca. {CAPSULE_SIZES[s].target}
          </Chip>
        ))}
        <Button size="sm" variant={hasCapsule ? "secondary" : "primary"} className="ml-auto" disabled={pending} onClick={create}>
          <Sparkles aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} />
          {pending ? "Stellt zusammen …" : hasCapsule ? "Neu erstellen" : "Capsule erstellen"}
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted">
        {pending
          ? "Die KI sieht sich deinen Schrank an – das dauert etwa eine Minute."
          : withImages
            ? "KI-Auswahl aus deinem Schrank und Stilprofil, danach Beispielbilder der fehlenden Teile – zusammen ca. 0,35–0,45 USD. Danach gespeichert."
            : "KI-Auswahl aus deinem Schrank und Stilprofil, ca. 0,05–0,15 USD. Danach gespeichert."}
      </p>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}

function GapRow({ g, wishlisted, onWish, loading }: { g: CapsuleGapView; wishlisted: boolean; onWish: (g: CapsuleGapView) => void; loading: boolean }) {
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start">
      <div className="flex min-w-0 flex-1 gap-3">
        <GapImage g={g} loading={loading} size="row" />
        <div className="min-w-0">
          <p className="text-[15px] text-ink">{gapTitle(g)}</p>
          <p className="mt-0.5 text-sm text-ink-soft">{g.why}</p>
          <p className="mt-1 text-xs text-muted">
            {PRIORITY[g.priority] ?? "Sinnvoll"}
            {g.outfits > 0 && ` · ${num(g.outfits)} Outfit${g.outfits === 1 ? "" : "s"} in der Capsule`}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 gap-2 pl-15 sm:pl-0">
        {wishlisted ? (
          <span className="flex h-8 items-center gap-1.5 px-3 text-xs text-muted"><Heart aria-hidden className="h-3.5 w-3.5 fill-current" /> Gemerkt</span>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => onWish(g)}><Heart aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Merken</Button>
        )}
        <Button size="sm" variant="secondary" onClick={() => prefillPieceFinder({ typeKey: g.type, wish: gapTitle(g) })}>
          <Search aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Finden
        </Button>
      </div>
    </li>
  );
}

function CapsuleGrid({ c, loading }: { c: CapsuleView; loading: boolean }) {
  return (
    <div className="space-y-6">
      {GROUPS.map((group) => {
        const have = c.pieces.filter((p) => group.slots.includes(p.slot));
        const gaps = c.gaps.filter((g) => group.slots.includes(g.slot));
        if (!have.length && !gaps.length) return null;
        return (
          <div key={group.label}>
            <p className="eyebrow mb-2">{group.label} · {have.length + gaps.length}</p>
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-6">
              {have.map((p) => (
                <li key={p.id}>
                  <Link href={`/wardrobe/${p.id}`} className="group block" title={p.role}>
                    <div className="aspect-[3/4] overflow-hidden rounded-sm border border-line bg-photo">
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.imageUrl} alt={p.name} loading="lazy" className="h-full w-full object-contain p-1.5 transition-transform duration-500 group-hover:scale-[1.03]" />
                      ) : (
                        <span className="flex h-full items-center justify-center"><Shirt aria-hidden className="h-6 w-6 text-line-strong" strokeWidth={1} /></span>
                      )}
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs text-ink-soft group-hover:text-ink">{p.name}</p>
                  </Link>
                </li>
              ))}
              {gaps.map((g) => (
                <li key={g.key}>
                  <button type="button" onClick={() => prefillPieceFinder({ typeKey: g.type, wish: gapTitle(g) })} className="group block w-full text-left" title={`${g.why} – passendes Teil finden`}>
                    <GapImage g={g} loading={loading} size="tile" />
                    <p className="mt-1.5 line-clamp-2 text-xs text-ink-soft group-hover:text-ink">{gapTitle(g)}</p>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/** Capsule Wardrobe je Saison: Auswahl aus dem Schrank + fehlende Teile, nach Stilprofil (KI-kuratiert). */
export function CapsuleWardrobe({ view }: { view: ShoppingView }) {
  const { current, bySeason } = view.capsule;
  const [season, setSeason] = useState<CapsuleSeason>(current);
  const [wished, setWished] = useState<Set<string>>(new Set(view.wishlisted));
  const [msg, setMsg] = useState<string | null>(null);
  const [, start] = useTransition();
  const router = useRouter();
  const [imaging, setImaging] = useState<CapsuleSeason | null>(null);
  const [imageMsg, setImageMsg] = useState<string | null>(null);
  const c = bySeason[season];
  const withImages = view.capsule.imagesAvailable;
  const loadingImages = imaging === season;
  const withoutImage = c ? c.gaps.filter((g) => !g.imageUrl).length : 0;

  /** Beispielbilder erzeugen – automatisch nach dem Erstellen, sonst per Knopf für fehlende Bilder. */
  async function makeImages(s: CapsuleSeason) {
    if (!withImages) return;
    setImaging(s);
    setImageMsg(null);
    const r = await capsuleImagesAction({ season: s });
    setImaging(null);
    if (!r.ok) setImageMsg(r.error);
    else if (r.data.failed > 0) setImageMsg(`${r.data.failed} Beispielbild${r.data.failed === 1 ? "" : "er"} konnte${r.data.failed === 1 ? "" : "n"} nicht erzeugt werden.`);
    router.refresh();
  }

  function wish(g: CapsuleGapView) {
    const title = gapTitle(g);
    setMsg(null);
    start(async () => {
      const r = await wishlistRecommendationAction({
        title, categoryId: g.categoryId, subcategoryId: g.subcategoryId, color: g.color ?? "", formality: g.formality,
        rationale: `Capsule ${CAPSULE_SEASONS[season].label}: ${g.why}`, additional: g.outfits, method: "", examples: [], priority: g.priority,
      });
      if (r.ok) setWished((w) => new Set(w).add(title));
      else setMsg(r.error);
    });
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {(["cold", "warm"] as const).map((s) => (
          <Chip key={s} selected={season === s} onClick={() => setSeason(s)}>
            {CAPSULE_SEASONS[s].label}{s === current ? " · jetzt" : ""}
          </Chip>
        ))}
        <Link href="/style-profile" className="ml-auto text-xs text-muted underline-offset-4 hover:text-ink hover:underline">Stilprofil</Link>
      </div>

      {!c ? (
        <div className="mt-5 rounded-sm bg-sunken/60 p-5">
          <p className="text-[15px] text-ink">Noch keine Capsule für {CAPSULE_SEASONS[season].label}.</p>
          <p className="mt-1 mb-4 text-sm leading-relaxed text-ink-soft">
            Die KI wählt aus deinem Schrank die Teile, die zu deinem Stilprofil passen und sich gut kombinieren lassen, legt eine
            Farbpalette fest und nennt die wenigen Teile, die noch fehlen.
          </p>
          <CreateControls key={season} season={season} initialSize="standard" hasCapsule={false} aiAvailable={view.aiAvailable} withImages={withImages} onCreated={() => makeImages(season)} />
        </div>
      ) : (
        <div className="mt-5 space-y-6">
          {/* Konzept, Palette, Zahlen */}
          <div className="grid gap-5 md:grid-cols-[1fr_auto]">
            <div>
              <p className="text-[15px] leading-relaxed text-ink-soft">{c.concept}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted">
                <span className="flex flex-wrap items-center gap-2">
                  Grundfarben
                  {c.palette.base.map((p) => <span key={p.name} className="flex items-center gap-1.5 text-ink-soft"><Swatch hex={p.hex} size="sm" />{p.name}</span>)}
                </span>
                {c.palette.accents.length > 0 && (
                  <span className="flex flex-wrap items-center gap-2">
                    Akzente
                    {c.palette.accents.map((p) => <span key={p.name} className="flex items-center gap-1.5 text-ink-soft"><Swatch hex={p.hex} size="sm" />{p.name}</span>)}
                  </span>
                )}
              </div>
            </div>
            <dl className="grid grid-cols-3 gap-4 text-center md:w-80">
              <div><dt className="text-xs text-muted">Vorhanden</dt><dd className="font-display text-2xl text-ink tabular-nums">{c.pieces.length}</dd></div>
              <div><dt className="text-xs text-muted">Fehlen</dt><dd className="font-display text-2xl text-ink tabular-nums">{c.gaps.length}</dd></div>
              <div>
                <dt className="text-xs text-muted">Outfits</dt>
                <dd className="font-display text-2xl text-ink tabular-nums">{num(c.outfitsNow)}</dd>
                {c.gaps.length > 0 && <dd className="text-[11px] text-muted">komplett {num(c.outfitsComplete)}</dd>}
              </div>
            </dl>
          </div>

          {(c.stale.profile || c.stale.wardrobe || c.removed > 0) && (
            <p className="rounded-sm border border-line bg-canvas px-4 py-3 text-sm text-ink-soft">
              {[
                c.removed > 0 ? `${c.removed} Teil${c.removed === 1 ? " ist" : "e sind"} nicht mehr im Schrank.` : null,
                c.stale.wardrobe ? "Dein Schrank hat sich seit der Erstellung geändert." : null,
                c.stale.profile ? "Dein Stilprofil hat sich geändert." : null,
              ].filter(Boolean).join(" ")}{" "}
              Unten kannst du die Capsule neu erstellen.
            </p>
          )}

          {c.gaps.length > 0 && (
            <div>
              <h3 className="font-display text-lg text-ink">Was noch fehlt</h3>
              <ul className="mt-1 divide-y divide-line border-t border-line">
                {c.gaps.map((g) => <GapRow key={g.key} g={g} wishlisted={wished.has(gapTitle(g))} onWish={wish} loading={loadingImages && !g.imageUrl} />)}
              </ul>
              {msg && <p role="alert" className="mt-2 text-sm text-danger">{msg}</p>}
              {withImages && (loadingImages || withoutImage > 0 || imageMsg) && (
                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted">
                  {loadingImages ? (
                    <span role="status">Beispielbilder entstehen – etwa eine halbe Minute …</span>
                  ) : (
                    <>
                      {imageMsg && <span role="alert" className="text-danger">{imageMsg}</span>}
                      {withoutImage > 0 && (
                        <Button size="sm" variant="ghost" onClick={() => makeImages(season)}>
                          <ImageIcon aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} />
                          {withoutImage === c.gaps.length ? "Beispielbilder erzeugen" : `${withoutImage} fehlende Beispielbilder erzeugen`} (ca. {(withoutImage * 0.034).toFixed(2).replace(".", ",")} USD)
                        </Button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          <div>
            <h3 className="mb-3 font-display text-lg text-ink">Deine Capsule</h3>
            <CapsuleGrid c={c} loading={loadingImages} />
          </div>

          <div className="border-t border-line pt-4">
            <p className="mb-3 text-xs text-muted">
              Erstellt am {new Date(c.createdAt).toLocaleDateString("de-DE")} · Größe {c.sizeLabel}
            </p>
            <CreateControls key={season} season={season} initialSize={c.size} hasCapsule aiAvailable={view.aiAvailable} withImages={withImages} onCreated={() => makeImages(season)} />
          </div>
        </div>
      )}
    </div>
  );
}
