import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { OutfitEditor } from "@/components/outfits/outfit-editor";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { getCollections, getPickerItems, toEditorItem } from "@/lib/db/outfits";

export const metadata: Metadata = { title: "Neues Outfit" };

export default async function NewOutfitPage({ searchParams }: PageProps<"/outfits/new">) {
  await requireUser();
  const sp = await searchParams;
  const [items, collections] = await Promise.all([getPickerItems(), getCollections()]);
  // Optional mit einem Teil starten (z. B. „Outfit mit diesem Teil“ in der Detailansicht)
  const startId = typeof sp.item === "string" ? sp.item : null;
  const start = startId ? items.find((i) => i.id === startId) : undefined;
  return (
    <>
      <Link href="/outfits" className="mb-6 inline-flex items-center gap-2 text-sm text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={1.5} />
        Meine Outfits
      </Link>
      <PageHeader eyebrow="Outfits" title="Neues Outfit" description="Stelle ein Outfit aus deinem Kleiderschrank zusammen." />
      <OutfitEditor
        items={items.map(toEditorItem)}
        collections={collections}
        initial={{
          name: "",
          items: start ? [{ itemId: start.id, slot: start.slot }] : [],
          occasions: [],
          seasons: [],
          styles: [],
          formality: null,
          notes: null,
          collectionIds: [],
        }}
      />
    </>
  );
}
