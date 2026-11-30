import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { OutfitEditor } from "@/components/outfits/outfit-editor";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { getCollections, getOutfitDetail, getPickerItems, toEditorItem } from "@/lib/db/outfits";

export const metadata: Metadata = { title: "Outfit bearbeiten" };

export default async function EditOutfitPage({ params }: PageProps<"/outfits/[id]/edit">) {
  await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [outfit, items, collections] = await Promise.all([getOutfitDetail(id), getPickerItems(), getCollections()]);
  if (!outfit) notFound();
  return (
    <>
      <Link href={`/outfits/${id}`} className="mb-6 inline-flex items-center gap-2 text-sm text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={1.5} />
        Zurück zum Outfit
      </Link>
      <PageHeader eyebrow="Outfits" title="Outfit bearbeiten" />
      <OutfitEditor
        items={items.map(toEditorItem)}
        collections={collections}
        initial={{
          id,
          name: outfit.name,
          items: outfit.items.map((i) => ({ itemId: i.itemId, slot: i.slot })),
          occasions: outfit.occasions,
          seasons: outfit.seasons,
          styles: outfit.styles,
          formality: outfit.formality,
          notes: outfit.notes,
          collectionIds: outfit.collectionIds,
        }}
      />
    </>
  );
}
