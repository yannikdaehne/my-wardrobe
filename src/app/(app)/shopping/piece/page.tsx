import type { Metadata } from "next";
import { PieceFinder } from "@/components/shopping/piece-finder";
import { ToolPage, WishlistBadge } from "@/components/shopping/tool-page";
import { requireUser } from "@/lib/auth";
import { getShoppingView } from "@/lib/db/shopping-view";

export const metadata: Metadata = { title: "Passendes Teil finden" };

export default async function PiecePage({ searchParams }: PageProps<"/shopping/piece">) {
  await requireUser();
  const sp = await searchParams;
  const view = await getShoppingView();
  return (
    <ToolPage
      title="Passendes Teil finden"
      description="Ein bestimmtes Teil gesucht? Vorschläge nach Stilprofil, Anlass und Budget – nur geprüfte Produktseiten, lieferbar in deiner Größe."
      actions={<WishlistBadge open={view.wishlistOpen} budgetLeft={view.budgetLeft} />}
    >
      <PieceFinder view={view} initialType={typeof sp.type === "string" ? sp.type : null} initialWish={typeof sp.wish === "string" ? sp.wish : null} />
    </ToolPage>
  );
}
