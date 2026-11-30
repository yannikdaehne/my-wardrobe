import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

/** Wird angezeigt, solange die Supabase-Umgebungsvariablen fehlen. */
export default function SetupPage() {
  if (isSupabaseConfigured()) redirect("/");
  return (
    <div className="flex min-h-dvh items-center justify-center px-page py-16">
      <div className="max-w-lg">
        <p className="eyebrow mb-3">Einrichtung erforderlich</p>
        <h1 className="font-display text-4xl font-medium tracking-tight">My Wardrobe ist noch nicht verbunden</h1>
        <p className="mt-4 text-[15px] leading-relaxed text-muted">
          Es fehlen die Zugangsdaten zur Datenbank. Lege im Projektordner eine Datei <code>.env.local</code> an
          (Vorlage: <code>.env.example</code>) und trage die Werte deines Supabase-Projekts ein:
        </p>
        <pre className="mt-6 overflow-x-auto rounded-sm border border-line bg-surface p-4 text-xs leading-relaxed">
{`NEXT_PUBLIC_SUPABASE_URL=https://<projekt>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...`}
        </pre>
        <p className="mt-6 text-sm text-muted">
          Die vollständige Anleitung steht in <code>docs/DEPLOYMENT.md</code>. Danach den Entwicklungsserver neu starten.
        </p>
      </div>
    </div>
  );
}
