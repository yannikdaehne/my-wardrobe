import type { Metadata } from "next";
import { CategoryManager } from "@/components/wardrobe/category-manager";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { getCategoryTree } from "@/lib/db/categories";

export const metadata: Metadata = { title: "Kategorien" };

export default async function CategoriesPage() {
  await requireUser();
  const tree = await getCategoryTree();
  return (
    <>
      <PageHeader
        eyebrow="Kleiderschrank"
        title="Kategorien"
        description="Die vordefinierten Kategorien stehen allen zur Verfügung. Eigene Haupt- und Unterkategorien kannst du jederzeit ergänzen, umbenennen und löschen."
      />
      <CategoryManager tree={tree} />
    </>
  );
}
