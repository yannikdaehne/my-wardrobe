import type { Metadata } from "next";
import { PurchaseAdvisor } from "@/components/shopping/purchase-advisor";
import { ToolPage, WishlistBadge } from "@/components/shopping/tool-page";
import { requireUser } from "@/lib/auth";
import { getCategoryTree } from "@/lib/db/categories";
import { getShoppingView } from "@/lib/db/shopping-view";

export const metadata: Metadata = { title: "Lohnt sich dieser Kauf?" };

export default async function CheckPage() {
  await requireUser();
  const [categories, view] = await Promise.all([getCategoryTree(), getShoppingView()]);
  return (
    <ToolPage
      title="Lohnt sich dieser Kauf?"
      description="Produktlink einfügen – die App sagt dir klar: Kaufen, Überlegen oder Eher nicht."
      actions={<WishlistBadge open={view.wishlistOpen} budgetLeft={view.budgetLeft} />}
    >
      <PurchaseAdvisor categories={categories} aiAvailable={view.aiAvailable} budgetLeft={view.budgetLeft} hideTitle />
    </ToolPage>
  );
}
