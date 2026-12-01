import type { Metadata } from "next";
import { OutfitShop } from "@/components/shopping/outfit-shop";
import { ToolPage, WishlistBadge } from "@/components/shopping/tool-page";
import { requireUser } from "@/lib/auth";
import { getShoppingView } from "@/lib/db/shopping-view";
import { getDefaultModelType } from "@/lib/db/style";

export const metadata: Metadata = { title: "Outfit zusammenstellen" };

export default async function OutfitPage({ searchParams }: PageProps<"/shopping/outfit">) {
  await requireUser();
  const sp = await searchParams;
  const [view, defaultModel] = await Promise.all([getShoppingView(), getDefaultModelType()]);
  return (
    <ToolPage
      title="Outfit zusammenstellen"
      description="Zu eigenen Teilen oder ganz neu – nach deinem Stilprofil, am Model gezeigt, mit Links zum Kaufen."
      actions={<WishlistBadge open={view.wishlistOpen} budgetLeft={view.budgetLeft} />}
    >
      <OutfitShop view={view} initialAnchor={typeof sp.anchor === "string" ? sp.anchor : null} defaultModel={defaultModel} />
    </ToolPage>
  );
}
