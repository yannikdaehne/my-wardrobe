import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, LogOut } from "lucide-react";
import { signOut } from "@/app/(auth)/actions";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { isAvailable, mobileMoreNav } from "@/lib/navigation";

export const metadata: Metadata = { title: "Mehr" };

/** Mobiles Profil-Menü mit allen Bereichen außerhalb der Tab-Leiste. */
export default async function MorePage() {
  const user = await requireUser();
  return (
    <>
      <PageHeader eyebrow="Profil" title="Mehr" description={user.email ?? undefined} />
      <nav aria-label="Weitere Bereiche">
        <ul className="divide-y divide-line overflow-hidden rounded-(--radius-card) border border-line bg-surface">
          {mobileMoreNav.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className="flex items-center gap-4 px-5 py-4 active:bg-sunken">
                <item.icon aria-hidden className="h-5 w-5 text-muted" strokeWidth={1.35} />
                <span className="flex-1 text-[15px] text-ink">{item.label}</span>
                {!isAvailable(item) && <span className="text-[11px] text-muted">bald</span>}
                <ChevronRight aria-hidden className="h-4 w-4 text-muted" strokeWidth={1.25} />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <form action={signOut} className="mt-8">
        <button type="submit" className="flex w-full items-center justify-center gap-2 rounded-(--radius-card) border border-line bg-surface px-5 py-4 text-[15px] text-ink active:bg-sunken">
          <LogOut aria-hidden className="h-4 w-4" strokeWidth={1.35} />
          Abmelden
        </button>
      </form>
      <nav aria-label="Rechtliches" className="mt-6 flex justify-center gap-5 text-xs text-muted">
        <Link href="/impressum">Impressum</Link>
        <Link href="/datenschutz">Datenschutz</Link>
      </nav>
    </>
  );
}
