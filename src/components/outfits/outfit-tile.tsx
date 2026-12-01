import Link from "next/link";
import { Heart, Layers } from "lucide-react";
import type { OutfitCard } from "@/lib/db/types";
import { ZoomButton } from "@/components/ui/image-lightbox";

/**
 * Outfit-Kachel: zeigt das KI-Model-Bild, sofern eines zum aktuellen Outfit passt,
 * sonst eine Collage aus bis zu vier echten Produktbildern.
 */
export function OutfitTile({ outfit }: { outfit: OutfitCard }) {
  const imgs = outfit.imageUrls;
  return (
    <div className="relative">
      <Link href={`/outfits/${outfit.id}`} className="group block">
        <div className="relative aspect-[3/4] overflow-hidden rounded-(--radius-card) border border-line bg-sunken">
          {outfit.modelImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={outfit.modelImageUrl}
              alt={`KI-Model trägt „${outfit.name}“`}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-700 ease-(--ease-quiet) group-hover:scale-[1.02]"
            />
          ) : imgs.length === 0 ? (
            <div className="flex h-full items-center justify-center">
              <Layers aria-hidden className="h-7 w-7 text-line-strong" strokeWidth={1} />
            </div>
          ) : (
            <div className="grid h-full grid-cols-2 grid-rows-2 gap-px bg-line">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="bg-photo">
                  {imgs[i] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={imgs[i]} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain p-1" />
                  )}
                </div>
              ))}
            </div>
          )}
          {outfit.is_favorite && <Heart aria-label="Favorit" className="absolute top-2 right-2 h-4 w-4 fill-ink text-ink drop-shadow-sm" strokeWidth={1.5} />}
        </div>
        <p className="mt-3 line-clamp-1 text-[14px] text-ink">{outfit.name}</p>
      </Link>
      {/* Außerhalb des Links: vergrößert nur das Model-Bild, statt das Outfit zu öffnen */}
      {outfit.modelImageUrl && <ZoomButton src={outfit.modelImageUrl} alt={`KI-Model trägt „${outfit.name}“`} className="absolute bottom-10 left-2" />}
    </div>
  );
}
