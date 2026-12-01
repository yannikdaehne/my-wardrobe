import type { Slot } from "@/lib/outfits/slots";

/**
 * Arten von Kleidung (Unterkategorien des Systems aus der Seed-Migration) mit Bereich und Hauptkategorie.
 * Grundlage für „Passendes Teil finden“, den Outfit-Assistenten und die Capsule Wardrobe.
 */

/** Unterkategorien des Systems → Bereich und Hauptkategorie (aus der Seed-Migration). */
export const TYPE_INFO: Record<string, { slot: Slot; category: string; label: string }> = {
  t_shirts: { slot: "top", category: "tops", label: "T-Shirts" },
  polos: { slot: "top", category: "tops", label: "Poloshirts" },
  shirts: { slot: "top", category: "tops", label: "Hemden/Blusen" },
  sweaters: { slot: "mid_layer", category: "tops", label: "Pullover" },
  knitwear: { slot: "mid_layer", category: "tops", label: "Strickpullover" },
  cardigans: { slot: "mid_layer", category: "tops", label: "Cardigans" },
  sweatshirts: { slot: "mid_layer", category: "tops", label: "Sweatshirts" },
  hoodies: { slot: "mid_layer", category: "tops", label: "Hoodies" },
  turtlenecks: { slot: "mid_layer", category: "tops", label: "Rollkragenpullover" },
  vests: { slot: "mid_layer", category: "tops", label: "Westen" },
  jeans: { slot: "bottom", category: "bottoms", label: "Jeans" },
  chinos: { slot: "bottom", category: "bottoms", label: "Chinos" },
  trousers: { slot: "bottom", category: "bottoms", label: "Stoffhosen" },
  suit_trousers: { slot: "bottom", category: "bottoms", label: "Anzughosen" },
  shorts: { slot: "bottom", category: "bottoms", label: "Shorts" },
  casual_pants: { slot: "bottom", category: "bottoms", label: "Freizeithosen" },
  sport_pants: { slot: "bottom", category: "bottoms", label: "Sporthosen" },
  leather_jackets: { slot: "outerwear", category: "outerwear", label: "Lederjacken" },
  bomber_jackets: { slot: "outerwear", category: "outerwear", label: "Bomberjacken" },
  transition_jackets: { slot: "outerwear", category: "outerwear", label: "Übergangsjacken" },
  winter_jackets: { slot: "outerwear", category: "outerwear", label: "Winterjacken" },
  wool_coats: { slot: "outerwear", category: "outerwear", label: "Wollmäntel" },
  trench_coats: { slot: "outerwear", category: "outerwear", label: "Trenchcoats" },
  sport_coats: { slot: "outerwear", category: "outerwear", label: "Sakkos" },
  blazers: { slot: "outerwear", category: "outerwear", label: "Blazer" },
  sneakers: { slot: "shoes", category: "shoes", label: "Sneaker" },
  chelsea_boots: { slot: "shoes", category: "shoes", label: "Chelsea Boots" },
  boots: { slot: "shoes", category: "shoes", label: "Stiefel" },
  loafers: { slot: "shoes", category: "shoes", label: "Loafer" },
  derbies: { slot: "shoes", category: "shoes", label: "Derby-Schuhe" },
  oxfords: { slot: "shoes", category: "shoes", label: "Oxford-Schuhe" },
  sport_shoes: { slot: "shoes", category: "shoes", label: "Sportschuhe" },
  sandals: { slot: "shoes", category: "shoes", label: "Sandalen" },
  belts: { slot: "belt", category: "accessories", label: "Gürtel" },
  scarves: { slot: "accessory", category: "accessories", label: "Schals" },
  beanies: { slot: "accessory", category: "accessories", label: "Mützen" },
  ties: { slot: "accessory", category: "accessories", label: "Krawatten" },
  bags: { slot: "bag", category: "accessories", label: "Taschen" },
  suits: { slot: "one_piece", category: "suits", label: "Anzüge" },
};
