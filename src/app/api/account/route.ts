import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { WARDROBE_BUCKET } from "@/lib/db/images";
import { isSameOrigin } from "@/lib/security/same-origin";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type AdminClient = ReturnType<typeof createAdminClient>;

/** Listet rekursiv alle Dateien unterhalb eines Ordners im Bucket. */
async function listAllFiles(admin: AdminClient, prefix: string, depth = 0): Promise<string[]> {
  if (depth > 5) return [];
  const files: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await admin.storage.from(WARDROBE_BUCKET).list(prefix, { limit: 1000, offset });
    if (error || !data) break;
    for (const entry of data) {
      const path = `${prefix}/${entry.name}`;
      // Ordner haben in Supabase Storage keine id
      if (entry.id === null) files.push(...(await listAllFiles(admin, path, depth + 1)));
      else files.push(path);
    }
    if (data.length < 1000) break;
  }
  return files;
}

/**
 * Löscht den Account samt aller Daten: zuerst die Bilder im Storage, danach den
 * Auth-Nutzer – alle Tabellen werden per ON DELETE CASCADE mitgelöscht.
 */
export async function DELETE(request: NextRequest) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 403 });

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });

  const body = z.object({ confirm: z.literal("LÖSCHEN") }).safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Bitte die Löschung mit „LÖSCHEN“ bestätigen." }, { status: 400 });

  let admin: AdminClient;
  try {
    admin = createAdminClient();
  } catch {
    return NextResponse.json(
      { error: "Account-Löschung ist nicht konfiguriert (SUPABASE_SECRET_KEY fehlt)." },
      { status: 503 },
    );
  }

  // user.id stammt aus dem verifizierten JWT – niemals aus der Anfrage
  const files = await listAllFiles(admin, user.id);
  for (let i = 0; i < files.length; i += 500) {
    const { error } = await admin.storage.from(WARDROBE_BUCKET).remove(files.slice(i, i + 500));
    if (error) return NextResponse.json({ error: "Bilder konnten nicht gelöscht werden. Bitte erneut versuchen." }, { status: 500 });
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return NextResponse.json({ error: "Der Account konnte nicht gelöscht werden." }, { status: 500 });

  const supabase = await createClient();
  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
