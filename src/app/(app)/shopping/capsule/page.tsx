import type { Metadata } from "next";
import { CapsuleWardrobe } from "@/components/shopping/capsule-wardrobe";
import { ToolPage, WishlistBadge } from "@/components/shopping/tool-page";
import { requireUser } from "@/lib/auth";
import { getShoppingView } from "@/lib/db/shopping-view";

export const metadata: Metadata = { title: "Capsule Wardrobe" };

export default async function CapsulePage() {
  await requireUser();
  const view = await getShoppingView();
  return (
    <ToolPage
      title="Capsule Wardrobe"
      description="Eine kleine, stimmige Auswahl aus deinem Schrank je Saison – mit fester Farbpalette und den wenigen Teilen, die noch fehlen."
      actions={<WishlistBadge open={view.wishlistOpen} budgetLeft={view.budgetLeft} />}
    >
      <div className="rounded-(--radius-card) border border-line bg-surface p-5 md:p-6">
        <CapsuleWardrobe view={view} />
      </div>
    </ToolPage>
  );
}
