"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Heart, MoreHorizontal, Search, Shirt, Sparkles } from "lucide-react";
import { capsuleImagesAction, createCapsuleAction, wishlistRecommendationAction } from "@/app/(app)/shopping/actions";
import type { CapsuleGapView, CapsuleView, ShoppingView } from "@/lib/db/shopping-view";
import { CAPSULE_SEASONS, CAPSULE_SIZES, type CapsuleSeason, type CapsuleSize } from "@/lib/shopping/capsule-wardrobe";
import type { Slot } from "@/lib/outfits/slots";
import { COLORS } from "@/lib/wardrobe/vocabulary";
import { Button, buttonClasses } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Dialog } from "@/components/ui/dialog";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { cn } from "@/lib/utils";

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
/** „Finden“: öffnet „Passendes Teil finden“ mit Art und Bezeichnung vorbelegt. */
const findHref = (g: CapsuleGapView) => `/shopping/piece?${new URLSearchParams({ type: g.type, wish: gapTitle(g) })}`;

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

type Filter = "missing" | "have" | "all";

function PieceTile({ p }: { p: CapsuleView["pieces"][number] }) {
  return (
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
  );
}

function GapTile({ g, loading, wishlisted, onOpen }: { g: CapsuleGapView; loading: boolean; wishlisted: boolean; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="group block w-full text-left" aria-label={`${gapTitle(g)} – Details`}>
      <div className="relative">
        <GapImage g={g} loading={loading} size="tile" />
        {wishlisted && <Heart aria-label="Gemerkt" className="absolute top-1.5 right-1.5 h-3.5 w-3.5 fill-current text-ink" />}
      </div>
      <p className="mt-1.5 line-clamp-2 text-xs text-ink-soft group-hover:text-ink">{gapTitle(g)}</p>
    </button>
  );
}

const GRID = "grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6";

/** Ein Raster: „Fehlt“ nach Priorität, sonst nach Bereich. */
function CapsuleGrid({ c, filter, loading, wished, onOpen }: { c: CapsuleView; filter: Filter; loading: boolean; wished: Set<string>; onOpen: (g: CapsuleGapView) => void }) {
  const gapTile = (g: CapsuleGapView) => (
    <li key={g.key}><GapTile g={g} loading={loading && !g.imageUrl} wishlisted={wished.has(gapTitle(g))} onOpen={() => onOpen(g)} /></li>
  );
  if (filter === "missing") {
    const groups = [1, 2, 3].map((p) => ({ p, gaps: c.gaps.filter((g) => (g.priority || 2) === p) })).filter((x) => x.gaps.length);
    return (
      <div className="space-y-6">
        {groups.map(({ p, gaps }) => (
          <div key={p}>
            <p className="eyebrow mb-2">{p === 1 ? "Zuerst kaufen" : PRIORITY[p]} · {gaps.length}</p>
            <ul className={GRID}>{gaps.map(gapTile)}</ul>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="space-y-6">
      {GROUPS.map((group) => {
        const have = c.pieces.filter((p) => group.slots.includes(p.slot));
        const gaps = filter === "all" ? c.gaps.filter((g) => group.slots.includes(g.slot)) : [];
        if (!have.length && !gaps.length) return null;
        return (
          <div key={group.label}>
            <p className="eyebrow mb-2">{group.label} · {have.length + gaps.length}</p>
            <ul className={GRID}>
              {have.map((p) => <li key={p.id}><PieceTile p={p} /></li>)}
              {gaps.map(gapTile)}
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
  const [wishing, start] = useTransition();
  const router = useRouter();
  const [imaging, setImaging] = useState<CapsuleSeason | null>(null);
  const [imageMsg, setImageMsg] = useState<string | null>(null);
  const [filterBySeason, setFilterBySeason] = useState<Partial<Record<CapsuleSeason, Filter>>>({});
  const [openGap, setOpenGap] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | "concept" | "recreate">(null);
  const c = bySeason[season];
  const withImages = view.capsule.imagesAvailable;
  const loadingImages = imaging === season;
  const withoutImage = c ? c.gaps.filter((g) => !g.imageUrl).length : 0;
  const filter: Filter = filterBySeason[season] ?? (c && c.gaps.length ? "missing" : "all");
  const gap = c?.gaps.find((g) => g.key === openGap) ?? null;

  /** Beispielbilder erzeugen – automatisch nach dem Erstellen, sonst über das Menü für fehlende Bilder. */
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

  const created = () => {
    setDialog(null);
    setFilterBySeason((f) => ({ ...f, [season]: undefined }));
    void makeImages(season);
  };

  const menuItems: MenuItem[] = c
    ? [
        { label: "Konzept und Palette", onSelect: () => setDialog("concept") },
        { label: "Neu erstellen …", onSelect: () => setDialog("recreate"), disabled: !view.aiAvailable },
        ...(withImages && withoutImage > 0 && !loadingImages
          ? [{ label: `${withoutImage === c.gaps.length ? "Beispielbilder" : `${withoutImage} fehlende Beispielbilder`} erzeugen (ca. ${(withoutImage * 0.034).toFixed(2).replace(".", ",")} USD)`, onSelect: () => void makeImages(season) }]
          : []),
        { label: "Stilprofil öffnen", onSelect: () => router.push("/style-profile") },
      ]
    : [];
  const share = c && c.pieces.length + c.gaps.length ? Math.round((c.pieces.length / (c.pieces.length + c.gaps.length)) * 100) : 0;
  const stale = c ? [c.removed > 0 ? `${c.removed} Teil${c.removed === 1 ? " ist" : "e sind"} nicht mehr im Schrank` : null, c.stale.wardrobe ? "dein Schrank hat sich geändert" : null, c.stale.profile ? "dein Stilprofil hat sich geändert" : null].filter(Boolean) : [];

  return (
    <div>
      {/* Saison und Menü */}
      <div className="flex items-center gap-2">
        {(["cold", "warm"] as const).map((s) => (
          <Chip key={s} selected={season === s} onClick={() => setSeason(s)} className="whitespace-nowrap">
            {CAPSULE_SEASONS[s].label}
            {s === current && <span className="hidden sm:inline"> · jetzt</span>}
          </Chip>
        ))}
        {c && (
          <Menu
            className="ml-auto"
            label="Weitere Aktionen"
            items={menuItems}
            trigger={<span className={buttonClasses("ghost", "icon")}><MoreHorizontal aria-hidden className="h-5 w-5" strokeWidth={1.5} /></span>}
          />
        )}
      </div>

      {!c ? (
        <div className="mt-5 rounded-sm bg-sunken/60 p-5">
          <p className="text-[15px] text-ink">Noch keine Capsule für {CAPSULE_SEASONS[season].label}.</p>
          <p className="mt-1 mb-4 text-sm leading-relaxed text-ink-soft">
            Die KI wählt aus deinem Schrank die Teile, die zu deinem Stilprofil passen und sich gut kombinieren lassen, legt eine
            Farbpalette fest und nennt die wenigen Teile, die noch fehlen.
          </p>
          <CreateControls key={season} season={season} initialSize="standard" hasCapsule={false} aiAvailable={view.aiAvailable} withImages={withImages} onCreated={created} />
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          {/* Kompakter Kopf: Palette + Konzept in einer Zeile, Fortschritt */}
          <div className="space-y-3">
            <button type="button" onClick={() => setDialog("concept")} className="flex w-full items-center gap-3 text-left" aria-label="Konzept und Palette ansehen">
              <span className="flex shrink-0 -space-x-1">
                {[...c.palette.base, ...c.palette.accents].map((p) => <Swatch key={p.name} hex={p.hex} size="sm" />)}
              </span>
              <span className="line-clamp-1 min-w-0 flex-1 text-sm text-ink-soft hover:text-ink">{c.concept}</span>
            </button>
            <div className="flex items-center gap-3">
              <div className="h-1 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Capsule vorhanden" aria-valuemin={0} aria-valuemax={c.pieces.length + c.gaps.length} aria-valuenow={c.pieces.length}>
                <div className="h-full rounded-full bg-ink" style={{ width: `${share}%` }} />
              </div>
              <span className="shrink-0 text-xs text-ink-soft tabular-nums">
                {c.pieces.length} von {c.pieces.length + c.gaps.length} · {num(c.outfitsNow)}{c.gaps.length > 0 ? ` → ${num(c.outfitsComplete)}` : ""} Outfits
              </span>
            </div>
            {stale.length > 0 && (
              <p className="text-xs text-muted">
                {stale.join(", ").replace(/^./, (x) => x.toUpperCase())}.{" "}
                {view.aiAvailable && <button type="button" onClick={() => setDialog("recreate")} className="underline underline-offset-4 hover:text-ink">Neu erstellen</button>}
              </p>
            )}
            {(loadingImages || imageMsg) && (
              <p role={imageMsg ? "alert" : "status"} className={cn("text-xs", imageMsg ? "text-danger" : "text-muted")}>
                {loadingImages ? "Beispielbilder entstehen – etwa eine halbe Minute …" : imageMsg}
              </p>
            )}
          </div>

          {/* Filter */}
          <div className="flex flex-wrap gap-2" role="group" aria-label="Anzeigen">
            {c.gaps.length > 0 && <Chip selected={filter === "missing"} onClick={() => setFilterBySeason((f) => ({ ...f, [season]: "missing" }))}>Fehlt {c.gaps.length}</Chip>}
            <Chip selected={filter === "have"} onClick={() => setFilterBySeason((f) => ({ ...f, [season]: "have" }))}>Vorhanden {c.pieces.length}</Chip>
            <Chip selected={filter === "all"} onClick={() => setFilterBySeason((f) => ({ ...f, [season]: "all" }))}>Alle {c.pieces.length + c.gaps.length}</Chip>
          </div>

          <CapsuleGrid c={c} filter={filter} loading={loadingImages} wished={wished} onOpen={(g) => { setMsg(null); setOpenGap(g.key); }} />
        </div>
      )}

      {/* Details eines fehlenden Teils */}
      <Dialog
        open={!!gap}
        onClose={() => setOpenGap(null)}
        title={gap ? gapTitle(gap) : ""}
        description={gap ? `${PRIORITY[gap.priority] ?? "Sinnvoll"}${gap.outfits > 0 ? ` · ${num(gap.outfits)} Outfit${gap.outfits === 1 ? "" : "s"} in der Capsule` : ""}` : undefined}
        footer={
          gap && (
            <div className="flex w-full gap-2">
              {wished.has(gapTitle(gap)) ? (
                <span className={cn(buttonClasses("ghost", "md"), "flex-1 text-muted")}><Heart aria-hidden className="h-4 w-4 fill-current" /> Gemerkt</span>
              ) : (
                <Button variant="secondary" className="flex-1" disabled={wishing} onClick={() => wish(gap)}><Heart aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Merken</Button>
              )}
              <Link href={findHref(gap)} className={cn(buttonClasses("primary", "md"), "flex-1")}><Search aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Passend finden</Link>
            </div>
          )
        }
      >
        {gap && (
          <div className="flex gap-4">
            <div className="w-32 shrink-0 sm:w-40"><GapImage g={gap} loading={loadingImages && !gap.imageUrl} size="tile" /></div>
            <div className="min-w-0">
              <p className="text-[15px] leading-relaxed text-ink-soft">{gap.why}</p>
              {gap.color && <p className="mt-3 flex items-center gap-2 text-xs text-muted"><Swatch hex={COLORS[gap.color] ?? null} size="sm" /> {gap.color}</p>}
              {msg && <p role="alert" className="mt-3 text-sm text-danger">{msg}</p>}
            </div>
          </div>
        )}
      </Dialog>

      {/* Konzept und Palette */}
      {c && (
        <Dialog open={dialog === "concept"} onClose={() => setDialog(null)} title={`Capsule ${c.seasonLabel}`} description={`Erstellt am ${new Date(c.createdAt).toLocaleDateString("de-DE")} · Größe ${c.sizeLabel}`}>
          <p className="text-[15px] leading-relaxed text-ink-soft">{c.concept}</p>
          <dl className="mt-5 space-y-2 text-sm">
            <div className="flex flex-wrap items-center gap-3"><dt className="w-24 text-muted">Grundfarben</dt><dd className="flex flex-wrap gap-3">{c.palette.base.map((p) => <span key={p.name} className="flex items-center gap-1.5"><Swatch hex={p.hex} size="sm" />{p.name}</span>)}</dd></div>
            {c.palette.accents.length > 0 && <div className="flex flex-wrap items-center gap-3"><dt className="w-24 text-muted">Akzente</dt><dd className="flex flex-wrap gap-3">{c.palette.accents.map((p) => <span key={p.name} className="flex items-center gap-1.5"><Swatch hex={p.hex} size="sm" />{p.name}</span>)}</dd></div>}
            <div className="flex flex-wrap items-center gap-3"><dt className="w-24 text-muted">Outfits</dt><dd>{num(c.outfitsNow)} heute{c.gaps.length > 0 ? `, ${num(c.outfitsComplete)} mit allen fehlenden Teilen` : ""}</dd></div>
          </dl>
        </Dialog>
      )}

      {/* Neu erstellen */}
      {c && (
        <Dialog open={dialog === "recreate"} onClose={() => setDialog(null)} title="Capsule neu erstellen" description={`${c.seasonLabel} – ersetzt die bisherige Auswahl samt Beispielbildern.`}>
          <CreateControls key={`${season}-${dialog}`} season={season} initialSize={c.size} hasCapsule aiAvailable={view.aiAvailable} withImages={withImages} onCreated={created} />
        </Dialog>
      )}
    </div>
  );
}
