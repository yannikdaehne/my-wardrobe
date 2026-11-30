import { type NextRequest, NextResponse } from "next/server";
import { AiError } from "@/lib/ai/errors";
import { runStylistTurn } from "@/lib/ai/stylist";
import { getCurrentUser } from "@/lib/auth";
import { isSameOrigin } from "@/lib/security/same-origin";
import { type StylistEvent, stylistRequestSchema } from "@/lib/stylist/tools";

export const runtime = "nodejs";
export const maxDuration = 120;

/** KI-Stylist: streamt die Antwort zeilenweise als NDJSON (Text, Status, geprüfte Outfits). */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Ungültige Herkunft." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet." }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 400 });
  }
  const parsed = stylistRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Ungültige Anfrage." }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (e: StylistEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`));
      try {
        await runStylistTurn(parsed.data, emit);
        emit({ t: "done" });
      } catch (err) {
        if (!(err instanceof AiError)) console.error("[stylist]", err);
        emit({ t: "error", m: err instanceof AiError ? err.message : "Der Stylist ist gerade nicht erreichbar. Bitte versuche es erneut." });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
