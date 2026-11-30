import type { Metadata } from "next";
import { WashingMachine } from "lucide-react";
import { LaundryList } from "@/components/wardrobe/laundry-list";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { getPickerItems } from "@/lib/db/outfits";

export const metadata: Metadata = { title: "Wäsche" };

export default async function LaundryPage() {
  await requireUser();
  const items = (await getPickerItems()).filter((i) => i.status === "laundry" || i.status === "dry_cleaning");
  return (
    <>
      <PageHeader
        eyebrow="Kleiderschrank"
        title="Wäsche"
        description="Teile in der Wäsche oder Reinigung sind für Outfit-Vorschläge gesperrt. Sobald sie wieder im Schrank sind, markierst du sie hier als verfügbar."
      />
      {items.length === 0 ? (
        <EmptyState icon={WashingMachine} title="Alles sauber" description="Gerade ist nichts in der Wäsche oder Reinigung. Beim Bestätigen von „Getragen“ kannst du Teile direkt in die Wäsche geben." />
      ) : (
        <LaundryList items={items.map((i) => ({ id: i.id, name: i.name, brand: i.brand, imageUrl: i.imageUrl, status: i.status as "laundry" | "dry_cleaning", lastWorn: i.last_worn_on }))} />
      )}
    </>
  );
}
