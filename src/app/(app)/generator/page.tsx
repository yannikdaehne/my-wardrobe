import type { Metadata } from "next";
import { Generator } from "@/components/outfits/generator";
import { PageHeader } from "@/components/ui/page-header";
import { isAiConfigured, isImageAiConfigured } from "@/lib/ai/client";
import { modelForFeature } from "@/lib/ai/models";
import { estimateImageCostUsd } from "@/lib/ai/pricing";
import { requireUser } from "@/lib/auth";
import { getPickerItems, toEditorItem } from "@/lib/db/outfits";

export const metadata: Metadata = { title: "Outfit-Generator" };

export default async function GeneratorPage({ searchParams }: PageProps<"/generator">) {
  await requireUser();
  const sp = await searchParams;
  const items = await getPickerItems();
  // „Outfit mit diesem Teil generieren“ aus der Detailansicht eines Teils
  const fixed = typeof sp.item === "string" ? [sp.item] : [];
  return (
    <>
      <PageHeader
        eyebrow="Outfits"
        title="Outfit-Generator"
        description="Vollständige Outfits ausschließlich aus deinem Kleiderschrank – passend zu Anlass, Wetter und Stil."
      />
      <Generator items={items.filter((i) => i.status !== "archived").map(toEditorItem)} aiAvailable={isAiConfigured()}
        initialFixed={fixed}
        imageAiAvailable={isImageAiConfigured()}
        imageCostUsd={estimateImageCostUsd(modelForFeature("outfit_visualization"))}
      />
    </>
  );
}
