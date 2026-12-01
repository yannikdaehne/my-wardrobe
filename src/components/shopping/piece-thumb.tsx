import Link from "next/link";
import { Shirt } from "lucide-react";
import { cn } from "@/lib/utils";

type Piece = { id: string; name: string; brand?: string | null; imageUrl: string | null };

/** Kleines Vorschaubild eines eigenen Teils (verlinkt auf die Detailansicht). */
export function PieceThumb({ piece, size = "md", link = true }: { piece?: Piece; size?: "sm" | "md"; link?: boolean }) {
  const box = cn("block shrink-0 overflow-hidden rounded-sm border border-line bg-photo", size === "md" ? "h-14 w-11" : "h-10 w-8");
  const inner = piece?.imageUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={piece.imageUrl} alt={piece.name} className="h-full w-full object-contain p-0.5" />
  ) : (
    <span className="flex h-full items-center justify-center">
      <Shirt aria-hidden className="h-4 w-4 text-line-strong" strokeWidth={1} />
    </span>
  );
  const title = piece ? `${piece.brand ? `${piece.brand} · ` : ""}${piece.name}` : "Nicht mehr vorhanden";
  return link && piece ? (
    <Link href={`/wardrobe/${piece.id}`} title={title} className={box}>{inner}</Link>
  ) : (
    <span title={title} className={box}>{inner}</span>
  );
}
