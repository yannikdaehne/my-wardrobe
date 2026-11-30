import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type CategoryRow = {
  id: string;
  user_id: string | null;
  parent_id: string | null;
  slug: string;
  name: string;
  default_slot: string | null;
  sort_order: number;
};

export type CategoryNode = CategoryRow & { children: CategoryRow[]; isCustom: boolean };

/** System- und eigene Kategorien als Baum (pro Anfrage gecacht). */
export const getCategoryTree = cache(async (): Promise<CategoryNode[]> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("categories")
    .select("id, user_id, parent_id, slug, name, default_slot, sort_order")
    .order("sort_order")
    .order("name");
  const rows = (data ?? []) as CategoryRow[];
  const parents = rows.filter((r) => !r.parent_id);
  return parents.map((p) => ({
    ...p,
    isCustom: p.user_id !== null,
    children: rows.filter((r) => r.parent_id === p.id),
  }));
});

export function categoryLabel(tree: CategoryNode[], id: string | null | undefined): string | null {
  if (!id) return null;
  for (const p of tree) {
    if (p.id === id) return p.name;
    const c = p.children.find((x) => x.id === id);
    if (c) return c.name;
  }
  return null;
}
