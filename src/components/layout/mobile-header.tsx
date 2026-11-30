import Link from "next/link";
import { Plus, UserRound } from "lucide-react";
import { t } from "@/lib/i18n";
import { Wordmark } from "./wordmark";

export function MobileHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-canvas/90 backdrop-blur-xl pt-safe lg:hidden">
      <div className="flex h-14 items-center justify-between px-page">
        <Wordmark />
        <div className="-mr-2 flex items-center gap-1">
          <Link
            href="/wardrobe/new"
            aria-label={t.nav.addItem}
            className="flex h-10 w-10 items-center justify-center rounded-full text-ink active:bg-sunken"
          >
            <Plus aria-hidden className="h-[22px] w-[22px]" strokeWidth={1.5} />
          </Link>
          <Link
            href="/more"
            aria-label="Profil und weitere Bereiche"
            className="flex h-10 w-10 items-center justify-center rounded-full text-ink active:bg-sunken"
          >
            <UserRound aria-hidden className="h-[22px] w-[22px]" strokeWidth={1.35} />
          </Link>
        </div>
      </div>
    </header>
  );
}
