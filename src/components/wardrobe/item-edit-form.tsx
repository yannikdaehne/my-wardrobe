"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { updateItem } from "@/app/(app)/wardrobe/actions";
import type { CategoryNode } from "@/lib/db/categories";
import { buttonClasses } from "@/components/ui/button";
import { ItemForm, type ItemFormSuggestions, toFormValues, toItemInput } from "./item-form";

export function ItemEditForm({
  id,
  item,
  categories,
  suggestions,
}: {
  id: string;
  item: Record<string, unknown> & { tags: string[] };
  categories: CategoryNode[];
  suggestions: ItemFormSuggestions;
}) {
  const router = useRouter();
  return (
    <ItemForm
      initial={toFormValues(item)}
      categories={categories}
      suggestions={suggestions}
      submitLabel="Änderungen speichern"
      secondaryAction={<Link href={`/wardrobe/${id}`} className={buttonClasses("ghost", "lg")}>Abbrechen</Link>}
      onSubmit={async (values) => {
        const res = await updateItem(id, toItemInput(values));
        if (res.ok) {
          router.push(`/wardrobe/${id}`);
          router.refresh();
        }
        return res;
      }}
    />
  );
}
