import type { Metadata } from "next";
import Link from "next/link";
import { FolderTree, Plus, Shirt, WashingMachine } from "lucide-react";
import { WardrobeGrid } from "@/components/wardrobe/wardrobe-grid";
import { FilterPanel, WardrobeToolbar } from "@/components/wardrobe/wardrobe-filters";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { isAiConfigured, isImageAiConfigured } from "@/lib/ai/client";
import { modelForFeature } from "@/lib/ai/models";
import { estimateImageCostUsd } from "@/lib/ai/pricing";
import { UnifyPhotosButton } from "@/components/wardrobe/unify-photos-button";
import { requireUser } from "@/lib/auth";
import { getCategoryTree } from "@/lib/db/categories";
import { getFacets, getTags, listItems } from "@/lib/db/wardrobe";
import { activeFilterCount, parseFilters, serializeFilters } from "@/lib/wardrobe/filters";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t.nav.wardrobe };

export default async function WardrobePage({ searchParams }: PageProps<"/wardrobe">) {
  await requireUser();
  const filters = parseFilters(await searchParams);
  const [{ items, total }, facets, categories, tags] = await Promise.all([listItems(filters), getFacets(), getCategoryTree(), getTags()]);
  const hasFilters = activeFilterCount(filters) > 0 || Boolean(filters.q);
  const query = serializeFilters(filters).toString();

  return (
    <>
      <PageHeader
        eyebrow="Kleiderschrank"
        title="Deine Garderobe"
        actions={
          <>
            {total > 0 && isAiConfigured() && (
              <UnifyPhotosButton costPerImage={estimateImageCostUsd(modelForFeature("product_photo"))} imageAiAvailable={isImageAiConfigured()} />
            )}
            <Link href="/laundry" className={buttonClasses("ghost", "md")}>
              <WashingMachine aria-hidden className="h-4 w-4" strokeWidth={1.5} />
              <span className="hidden sm:inline">Wäsche</span>
            </Link>
            <Link href="/wardrobe/categories" className={buttonClasses("ghost", "md")}>
              <FolderTree aria-hidden className="h-4 w-4" strokeWidth={1.5} />
              <span className="hidden sm:inline">Kategorien</span>
            </Link>
            <Link href="/wardrobe/new" className={buttonClasses("primary", "md")}>
              <Plus aria-hidden className="h-4 w-4" strokeWidth={1.5} />
              Hinzufügen
            </Link>
          </>
        }
      />

      {total === 0 && !hasFilters ? (
        <EmptyState
          icon={Shirt}
          title="Dein Kleiderschrank ist noch leer"
          description="Füge Teile per Produktlink, Foto oder Screenshot hinzu. Die KI schlägt Kategorie, Farbe und Material vor – du bestätigst nur noch."
          action={
            <Link href="/wardrobe/new" className={buttonClasses("primary", "md")}>
              <Plus aria-hidden className="h-4 w-4" strokeWidth={1.5} />
              Erstes Teil hinzufügen
            </Link>
          }
        />
      ) : (
        <div className="xl:grid xl:grid-cols-[15rem_1fr] xl:gap-10">
          <aside aria-label="Filter" className="hidden xl:block">
            <div className="sticky top-8 max-h-[calc(100dvh-4rem)] overflow-y-auto pr-2 scrollbar-none">
              <FilterPanel filters={filters} facets={facets} categories={categories} tags={tags} />
            </div>
          </aside>
          <div className="min-w-0">
            <WardrobeToolbar filters={filters} facets={facets} categories={categories} tags={tags} aiAvailable={isAiConfigured()} />
            {items.length ? (
              <WardrobeGrid key={query} initialItems={items} total={total} query={query} categories={categories} tagSuggestions={tags.map((x) => x.name)} groupByCategory={filters.sort === "category"} />
            ) : (
              <EmptyState title="Keine passenden Teile" description="Kein Kleidungsstück entspricht den gewählten Filtern. Entferne einzelne Filter oder ändere die Suche." />
            )}
          </div>
        </div>
      )}
    </>
  );
}
