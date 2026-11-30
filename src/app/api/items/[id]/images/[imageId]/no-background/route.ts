import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { WARDROBE_BUCKET } from "@/lib/db/images";
import { ImageProcessingError, processImage } from "@/lib/images/process";
import { isSameOrigin } from "@/lib/security/same-origin";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export const runtime = "nodejs";
export const maxDuration = 60;

type Ctx = RouteContext<"/api/items/[id]/images/[imageId]/no-background">;

async function guard(request: NextRequest, ctx: Ctx) {
  if (!isSameOrigin(request)) return { error: NextResponse.json({ error: "Ungültige Anfrage." }, { status: 403 }) };
  const user = await getCurrentUser();
  if (!user) return { error: NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 }) };
  const { id, imageId } = await ctx.params;
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(imageId).success) {
    return { error: NextResponse.json({ error: "Ungültige ID." }, { status: 400 }) };
  }
  const supabase = await createClient();
  const { data: root } = await supabase
    .from("clothing_images")
    .select("id, storage_path")
    .eq("id", imageId)
    .eq("item_id", id)
    .is("derived_from", null)
    .maybeSingle();
  if (!root) return { error: NextResponse.json({ error: "Bild nicht gefunden." }, { status: 404 }) };
  return { user, supabase, id, imageId, root };
}

/** Ersetzt Anzeige- und Vorschauvariante durch Versionen aus dem übergebenen Bild. Das Original bleibt erhalten. */
async function replaceVariants(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  itemId: string,
  imageId: string,
  source: Buffer,
  withNoBackground: boolean,
) {
  const processed = await processImage(source);
  const base = `${userId}/items/${itemId}/${imageId}`;
  const stamp = Date.now().toString(36);
  const uploads = [
    { kind: "display", path: `${base}-display-${stamp}.webp`, ...processed.display },
    { kind: "thumbnail", path: `${base}-thumbnail-${stamp}.webp`, ...processed.thumbnail },
    ...(withNoBackground ? [{ kind: "no_background", path: `${base}-nobg-${stamp}.png`, ...processed.original }] : []),
  ];
  for (const u of uploads) {
    const { error } = await supabase.storage.from(WARDROBE_BUCKET).upload(u.path, u.data, { contentType: u.mime, upsert: false });
    if (error) throw new Error(error.message);
  }
  const { data: old } = await supabase.from("clothing_images").select("id, storage_path").eq("derived_from", imageId);
  await supabase.from("clothing_images").delete().eq("derived_from", imageId);
  await supabase.from("clothing_images").insert(
    uploads.map((u) => ({
      user_id: userId,
      item_id: itemId,
      storage_path: u.path,
      kind: u.kind,
      derived_from: imageId,
      mime_type: u.mime,
      width: u.width,
      height: u.height,
    })),
  );
  if (old?.length) await supabase.storage.from(WARDROBE_BUCKET).remove(old.map((o) => o.storage_path as string));
}

/** Speichert die im Browser freigestellte Version (PNG mit Transparenz). */
export async function POST(request: NextRequest, ctx: Ctx) {
  const g = await guard(request, ctx);
  if ("error" in g) return g.error;
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size > 12 * 1024 * 1024) {
    return NextResponse.json({ error: "Kein gültiges Bild erhalten." }, { status: 400 });
  }
  try {
    await replaceVariants(g.supabase, g.user.id, g.id, g.imageId, Buffer.from(await file.arrayBuffer()), true);
  } catch (err) {
    if (err instanceof ImageProcessingError) return NextResponse.json({ error: err.message }, { status: 400 });
    console.error("[no-background]", err);
    return NextResponse.json({ error: "Die freigestellte Version konnte nicht gespeichert werden." }, { status: 500 });
  }
  revalidatePath(`/wardrobe/${g.id}`);
  revalidatePath("/wardrobe");
  return NextResponse.json({ ok: true });
}

/** Entfernt die Freistellung und erzeugt die Varianten wieder aus dem Original. */
export async function DELETE(request: NextRequest, ctx: Ctx) {
  const g = await guard(request, ctx);
  if ("error" in g) return g.error;
  const { data } = await g.supabase.storage.from(WARDROBE_BUCKET).download(g.root.storage_path as string);
  if (!data) return NextResponse.json({ error: "Originalbild nicht gefunden." }, { status: 404 });
  try {
    await replaceVariants(g.supabase, g.user.id, g.id, g.imageId, Buffer.from(await data.arrayBuffer()), false);
  } catch (err) {
    console.error("[no-background:delete]", err);
    return NextResponse.json({ error: "Die Freistellung konnte nicht entfernt werden." }, { status: 500 });
  }
  revalidatePath(`/wardrobe/${g.id}`);
  revalidatePath("/wardrobe");
  return NextResponse.json({ ok: true });
}
