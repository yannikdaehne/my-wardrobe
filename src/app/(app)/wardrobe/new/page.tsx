import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AddItems } from "@/components/wardrobe/add-items";
import { PageHeader } from "@/components/ui/page-header";
import { isAiConfigured } from "@/lib/ai/client";
import { requireUser } from "@/lib/auth";
import { getCategoryTree } from "@/lib/db/categories";
import { getFacets, getTags } from "@/lib/db/wardrobe";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t.nav.addItem };

export default async function NewItemPage() {
  await requireUser();
  const [categories, facets, tags] = await Promise.all([getCategoryTree(), getFacets(), getTags()]);
  return (
    <>
      <Link href="/wardrobe" className="mb-6 inline-flex items-center gap-2 text-sm text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={1.5} />
        Kleiderschrank
      </Link>
      <PageHeader
        eyebrow="Kleiderschrank"
        title={t.nav.addItem}
        description="Füge einen Link ein oder fotografiere dein Teil. Die Angaben werden automatisch vorbereitet – vor dem Speichern prüfst und ergänzt du sie."
      />
      <AddItems
        categories={categories}
        aiAvailable={isAiConfigured()}
        suggestions={{
          brands: facets.brands?.map((f) => f.value),
          materials: facets.materials?.map((f) => f.value),
          occasions: facets.occasions?.map((f) => f.value),
          sizes: facets.sizes?.map((f) => f.value),
          tags: tags.map((x) => x.name),
        }}
      />
    </>
  );
}
