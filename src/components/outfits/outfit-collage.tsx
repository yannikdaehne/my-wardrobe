import { Shirt } from "lucide-react";
import type { Slot } from "@/lib/outfits/slots";
import { sortBySlot } from "@/lib/outfits/slots";
import { SLOTS } from "@/lib/wardrobe/vocabulary";
import { cn } from "@/lib/utils";

export type CollagePiece = { itemId: string; slot: Slot; name: string; imageUrl: string | null; position?: number; unavailable?: boolean };

const MAJOR: Slot[] = ["outerwear", "one_piece", "mid_layer", "top", "bottom"];

/**
 * Collage im Stil eines „Flat Lay“ aus den echten Produktbildern: Hauptteile
 * groß links (von außen nach innen), Schuhe darunter, Accessoires rechts.
 * Teile ohne Bild erscheinen als beschriftete Platzhalter – es wird nichts erfunden.
 */
export function OutfitCollage({ pieces, className, size = "lg" }: { pieces: CollagePiece[]; className?: string; size?: "sm" | "lg" }) {
  const sorted = sortBySlot(pieces);
  const major = sorted.filter((p) => MAJOR.includes(p.slot));
  const shoes = sorted.filter((p) => p.slot === "shoes");
  const small = sorted.filter((p) => !MAJOR.includes(p.slot) && p.slot !== "shoes");

  if (!pieces.length) {
    return (
      <div className={cn("flex aspect-[3/2] items-center sm:aspect-square justify-center rounded-(--radius-card) border border-dashed border-line-strong bg-sunken", className)}>
        <p className="px-6 text-center text-sm text-muted">Noch keine Teile ausgewählt</p>
      </div>
    );
  }

  return (
    <div className={cn("grid gap-2 rounded-(--radius-card) border border-line bg-surface p-2", small.length ? "grid-cols-[3fr_1fr]" : "grid-cols-1", className)}>
      <div className="grid content-start gap-2">
        <div className={cn("grid gap-2", major.length > 1 ? "grid-cols-2" : "grid-cols-1")}>
          {major.map((p) => (
            <Tile key={p.itemId} piece={p} aspect="aspect-[4/5]" size={size} />
          ))}
        </div>
        {shoes.length > 0 && (
          <div className="grid grid-cols-2 gap-2">
            {shoes.map((p) => (
              <Tile key={p.itemId} piece={p} aspect="aspect-[4/3]" size={size} />
            ))}
          </div>
        )}
      </div>
      {small.length > 0 && (
        <div className="grid content-start gap-2">
          {small.map((p) => (
            <Tile key={p.itemId} piece={p} aspect="aspect-square" size={size} />
          ))}
        </div>
      )}
    </div>
  );
}

function Tile({ piece, aspect, size }: { piece: CollagePiece; aspect: string; size: "sm" | "lg" }) {
  return (
    <figure className={cn("relative overflow-hidden rounded-sm bg-photo", aspect)}>
      {piece.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={piece.imageUrl} alt={piece.name} loading="lazy" decoding="async" className="h-full w-full object-contain p-1" />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-2 text-center">
          <Shirt aria-hidden className="h-5 w-5 text-line-strong" strokeWidth={1.25} />
          {size === "lg" && <span className="line-clamp-2 text-[11px] text-muted">{piece.name}</span>}
        </div>
      )}
      {size === "lg" && (
        <figcaption className="sr-only">
          {SLOTS[piece.slot]}: {piece.name}
        </figcaption>
      )}
      {piece.unavailable && (
        <span className="absolute top-1.5 left-1.5 rounded-full bg-surface/90 px-2 py-0.5 text-[10px] text-ink-soft backdrop-blur">
          nicht verfügbar
        </span>
      )}
    </figure>
  );
}
