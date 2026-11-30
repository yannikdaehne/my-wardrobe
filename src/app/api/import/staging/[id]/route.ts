import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isSameOrigin } from "@/lib/security/same-origin";
import { createClient } from "@/lib/supabase/server";
import { discardStaged, isStagingId } from "@/lib/wardrobe/staging";

/** Verwirft zwischengespeicherte Bilder eines abgebrochenen Imports. */
export async function DELETE(request: NextRequest, { params }: RouteContext<"/api/import/staging/[id]">) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
  const { id } = await params;
  if (!isStagingId(id)) return NextResponse.json({ error: "Ungültige ID." }, { status: 400 });
  await discardStaged(await createClient(), user.id, id);
  return NextResponse.json({ ok: true });
}
