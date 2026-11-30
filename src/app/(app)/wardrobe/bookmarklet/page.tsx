import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BookmarkletSetup } from "@/components/wardrobe/bookmarklet-setup";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Lesezeichen einrichten" };

export default async function BookmarkletPage() {
  await requireUser();
  return (
    <>
      <Link href="/wardrobe/new" className="mb-6 inline-flex items-center gap-2 text-sm text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={1.5} />
        Kleidungsstück hinzufügen
      </Link>
      <PageHeader
        eyebrow="Import"
        title="Lesezeichen „In My Wardrobe übernehmen“"
        description="Manche Shops lassen den Abruf per Link nicht zu. Mit diesem Lesezeichen reicht dein Browser die Produktseite, die du gerade ansiehst, direkt an My Wardrobe weiter."
      />
      <BookmarkletSetup />
    </>
  );
}
