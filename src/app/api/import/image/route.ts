import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ImageProcessingError, MAX_UPLOAD_BYTES } from "@/lib/images/process";
import { isSameOrigin } from "@/lib/security/same-origin";
import { createClient } from "@/lib/supabase/server";
import { buildImportResult, previewFor } from "@/lib/wardrobe/import-service";
import { stageImage } from "@/lib/wardrobe/staging";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Bild/Foto/Screenshot hochladen → verarbeiten, zwischenspeichern, analysieren. */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Keine Bilddatei erhalten." }, { status: 400 });
  if (file.size > MAX_UPLOAD_BYTES) return NextResponse.json({ error: "Das Bild ist größer als 12 MB." }, { status: 413 });
  const analyze = form?.get("analyze") !== "0";

  const supabase = await createClient();
  const buffer = Buffer.from(await file.arrayBuffer());
  let staged;
  try {
    staged = await stageImage(supabase, user.id, buffer);
  } catch (err) {
    if (err instanceof ImageProcessingError) return NextResponse.json({ error: err.message }, { status: 400 });
    console.error("[import/image]", err);
    return NextResponse.json({ error: "Das Bild konnte nicht gespeichert werden." }, { status: 500 });
  }

  const preview = await previewFor(supabase, user.id, staged.stagingId, null, staged.perceptualHash);
  if (!analyze) {
    return NextResponse.json({ staged: [{ stagingId: preview.stagingId, displayUrl: preview.displayUrl, thumbnailUrl: preview.thumbnailUrl, sourceUrl: null }] });
  }
  const result = await buildImportResult(supabase, user.id, { staged: [{ ...preview, buffer: staged.processed.original.data }], analysisImage: buffer });
  return NextResponse.json(result);
}
