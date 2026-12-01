import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { WARDROBE_BUCKET } from "@/lib/db/images";
import { getServerEnv } from "@/lib/env.server";
import { isExpiredTemp, isUserFolder } from "@/lib/maintenance/cleanup";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_USERS = 500;
const MAX_DELETE = 2000;

function authorized(request: NextRequest): boolean {
  const { CRON_SECRET } = getServerEnv();
  if (!CRON_SECRET) return false;
  const got = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${CRON_SECRET}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/**
 * Täglicher Aufräum-Job (Vercel Cron): löscht Import-Zwischenbilder und vorläufige Model-Bilder,
 * die älter als 24 Stunden sind (z. B. nach einem Browser-Absturz). Nur mit CRON_SECRET aufrufbar.
 * Nutzt den Admin-Client ausschließlich für diese Pfade (siehe isExpiredTemp).
 */
export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "Nicht berechtigt" }, { status: 401 });
  const admin = createAdminClient();
  const storage = admin.storage.from(WARDROBE_BUCKET);
  const now = new Date();
  const toDelete: string[] = [];

  const { data: users, error } = await storage.list("", { limit: MAX_USERS });
  if (error) return NextResponse.json({ error: "Speicher nicht lesbar" }, { status: 500 });

  for (const u of users ?? []) {
    if (!isUserFolder(u.name) || toDelete.length >= MAX_DELETE) continue;
    // Vorläufige Model-Bilder
    const { data: generated } = await storage.list(`${u.name}/generated`, { limit: 1000 });
    for (const f of generated ?? []) {
      const path = `${u.name}/generated/${f.name}`;
      if (isExpiredTemp(path, f.created_at, now)) toDelete.push(path);
    }
    // Model-Bilder von „Outfit zu einem Teil“
    const { data: shopping } = await storage.list(`${u.name}/shopping`, { limit: 1000 });
    for (const f of shopping ?? []) {
      const path = `${u.name}/shopping/${f.name}`;
      if (isExpiredTemp(path, f.created_at, now)) toDelete.push(path);
    }
    // Zwischenablage des Imports: je Ordner die Dateien prüfen
    const { data: staging } = await storage.list(`${u.name}/staging`, { limit: 1000 });
    for (const dir of staging ?? []) {
      const { data: files } = await storage.list(`${u.name}/staging/${dir.name}`, { limit: 10 });
      for (const f of files ?? []) {
        const path = `${u.name}/staging/${dir.name}/${f.name}`;
        if (isExpiredTemp(path, f.created_at, now)) toDelete.push(path);
      }
      if (toDelete.length >= MAX_DELETE) break;
    }
  }

  // Probelauf: nur zählen, nichts löschen
  if (request.nextUrl.searchParams.get("dry") === "1") {
    return NextResponse.json({ checkedUsers: users?.length ?? 0, wouldDelete: toDelete.length, dryRun: true });
  }
  let deleted = 0;
  for (let i = 0; i < toDelete.length; i += 100) {
    const batch = toDelete.slice(i, i + 100);
    const { error: e } = await storage.remove(batch);
    if (!e) deleted += batch.length;
  }
  return NextResponse.json({ checkedUsers: users?.length ?? 0, deleted });
}
