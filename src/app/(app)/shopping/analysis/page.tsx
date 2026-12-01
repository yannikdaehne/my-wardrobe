import type { Metadata } from "next";
import { WardrobeAnalysis } from "@/components/shopping/wardrobe-analysis";
import { ToolPage } from "@/components/shopping/tool-page";
import { requireUser } from "@/lib/auth";
import { getWardrobeAnalysis } from "@/lib/db/shopping";

export const metadata: Metadata = { title: "Schrank-Check" };

export default async function AnalysisPage() {
  await requireUser();
  const analysis = await getWardrobeAnalysis();
  return (
    <ToolPage title="Schrank-Check" description="Wie viele Outfits dein Schrank ergibt, welche Bereiche fehlen und wo sich Teile doppeln – ohne KI, kostenlos.">
      <div className="rounded-(--radius-card) border border-line bg-surface p-5 md:p-6">
        <WardrobeAnalysis view={analysis} />
      </div>
    </ToolPage>
  );
}
