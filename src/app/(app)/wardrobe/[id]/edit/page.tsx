import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ItemEditForm } from "@/components/wardrobe/item-edit-form";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { getCategoryTree } from "@/lib/db/categories";
import { getFacets, getItemDetail, getTags } from "@/lib/db/wardrobe";

export const metadata: Metadata = { title: "Bearbeiten" };

export default async function EditItemPage({ params }: PageProps<"/wardrobe/[id]/edit">) {
  await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [item, categories, facets, tags] = await Promise.all([getItemDetail(id), getCategoryTree(), getFacets(), getTags()]);
  if (!item) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/wardrobe/${id}`} className="mb-6 inline-flex items-center gap-2 text-sm text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={1.5} />
        Zurück
      </Link>
      <PageHeader eyebrow={item.brand ?? "Bearbeiten"} title={item.name} />
      <ItemEditForm
        id={id}
        item={{ ...item, tags: item.tags.map((t) => t.name) }}
        categories={categories}
        suggestions={{
          brands: facets.brands?.map((f) => f.value),
          materials: facets.materials?.map((f) => f.value),
          occasions: facets.occasions?.map((f) => f.value),
          sizes: facets.sizes?.map((f) => f.value),
          tags: tags.map((t) => t.name),
        }}
      />
    </div>
  );
}
