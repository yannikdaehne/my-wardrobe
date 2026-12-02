import type { ShopProduct } from "@/lib/shopping/outfit-shop";

/** Partnerlinks (Händler-Katalog) als Werbung kennzeichnen: rel="sponsored" und sichtbarer Hinweis. */
export function linkRel(p: Pick<ShopProduct, "source">): string {
  return p.source === "catalog" ? "noopener noreferrer nofollow sponsored" : "noopener noreferrer nofollow";
}

export function PartnerNote({ product }: { product: Pick<ShopProduct, "source"> }) {
  if (product.source !== "catalog") return null;
  return (
    <span title="Partnerlink: Kaufst du über diesen Link, erhält My Wardrobe ggf. eine Provision vom Shop. Der Preis ändert sich für dich nicht.">
      {" · "}Partnerlink
    </span>
  );
}
