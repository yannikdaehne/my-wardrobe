import Link from "next/link";
import { Shirt } from "lucide-react";
import type { ItemCard as ItemCardData } from "@/lib/db/types";
import { itemStatusLabels } from "@/lib/db/types";
import { cn } from "@/lib/utils";

/** Visuelle Produktkarte – große Bildfläche, zurückhaltende Typografie. */
export function ItemCard({ item, meta, className }: { item: ItemCardData; meta?: string; className?: string }) {
  return (
    <Link href={`/wardrobe/${item.id}`} className={cn("group block", className)}>
      <div className="relative aspect-[4/5] overflow-hidden rounded-(--radius-card) border border-line bg-photo">
        {item.imageUrl ? (
          // Signierte, kurzlebige URLs: bewusst ohne next/image-Optimierung (würde Cache-Keys pro Signatur erzeugen)
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.imageUrl}
            alt={item.name}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-contain p-2 transition-transform duration-700 ease-(--ease-quiet) group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Shirt aria-hidden className="h-8 w-8 text-line-strong" strokeWidth={1} />
          </div>
        )}
        {item.status !== "available" && (
          <span className="absolute top-2 left-2 rounded-full bg-surface/90 px-2 py-0.5 text-[10px] tracking-wide text-ink-soft backdrop-blur">
            {itemStatusLabels[item.status]}
          </span>
        )}
      </div>
      <div className="mt-3 space-y-0.5">
        {item.brand && <p className="eyebrow">{item.brand}</p>}
        <p className="line-clamp-2 text-[14px] leading-snug text-ink" title={item.name}>{item.name}</p>
        {meta && <p className="text-xs text-muted">{meta}</p>}
      </div>
    </Link>
  );
}
