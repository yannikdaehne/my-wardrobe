"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUp, ImagePlus, MessageCircle, Plus, Square, Trash2, X } from "lucide-react";
import { saveOutfit } from "@/app/(app)/outfits/actions";
import { deleteChatSession } from "@/app/(app)/stylist/actions";
import { OutfitCollage } from "@/components/outfits/outfit-collage";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/input";
import { compressImage } from "@/lib/images/client-compress";
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BASE64, MAX_IMAGES_PER_MESSAGE, type StylistEvent, type StylistOutfit } from "@/lib/stylist/tools";
import { cn, randomId } from "@/lib/utils";

export type ChatEntry = {
  id: string;
  role: "user" | "assistant";
  text: string;
  note?: string | null;
  outfits: StylistOutfit[];
  status?: string | null;
  error?: string | null;
  pending?: boolean;
};

type Attachment = { id: string; mediaType: (typeof ALLOWED_IMAGE_TYPES)[number]; data: string; preview: string };

const SUGGESTIONS = [
  "Was ziehe ich morgen ins Büro an?",
  "Welche Schuhe passen zu meiner Chino?",
  "Stell mir ein Outfit für ein Abendessen im Restaurant zusammen.",
  "Welche Teile in meinem Schrank trage ich zu selten – und wie könnte ich sie kombinieren?",
];

async function toAttachment(file: File): Promise<Attachment> {
  const blob = await compressImage(file, 1600, 0.85);
  const type = (ALLOWED_IMAGE_TYPES as readonly string[]).includes(blob.type) ? (blob.type as Attachment["mediaType"]) : null;
  if (!type) throw new Error("Bitte ein JPEG-, PNG- oder WebP-Bild wählen.");
  const data = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(new Error("Bild konnte nicht gelesen werden."));
    r.readAsDataURL(blob);
  });
  if (data.length > MAX_IMAGE_BASE64) throw new Error("Das Bild ist zu groß.");
  return { id: randomId(), mediaType: type, data, preview: URL.createObjectURL(blob) };
}

export function StylistChat({
  sessions, activeId, initialEntries, aiAvailable,
}: {
  sessions: { id: string; title: string }[];
  activeId: string | null;
  initialEntries: ChatEntry[];
  aiAvailable: boolean;
}) {
  const router = useRouter();
  const [entries, setEntries] = useState(initialEntries);
  const [sessionId, setSessionId] = useState(activeId);
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<{ id: string; title: string } | null>(null);
  const [pending, start] = useTransition();
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (entries.length) endRef.current?.scrollIntoView({ block: "end" });
  }, [entries]);

  const patchLast = (fn: (e: ChatEntry) => ChatEntry) =>
    setEntries((cur) => cur.map((e, i) => (i === cur.length - 1 ? fn(e) : e)));

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setError(null);
    setDraft("");
    const images = attachments;
    setAttachments([]);
    setEntries((cur) => [
      ...cur,
      { id: randomId(), role: "user", text: message, note: images.length ? `${images.length} Bild(er) angehängt` : null, outfits: [] },
      { id: randomId(), role: "assistant", text: "", outfits: [], pending: true, status: "Denkt nach …" },
    ]);
    setBusy(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await fetch("/api/stylist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, message, images: images.map(({ mediaType, data }) => ({ mediaType, data })) }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const j = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(j?.error ?? "Der Stylist ist gerade nicht erreichbar.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (!line) continue;
          const ev = JSON.parse(line) as StylistEvent;
          if (ev.t === "session") {
            setSessionId(ev.id);
            if (!sessionId) window.history.replaceState(null, "", `/stylist?s=${ev.id}`);
          } else if (ev.t === "text") patchLast((e) => ({ ...e, text: e.text + ev.d, status: null }));
          else if (ev.t === "status") patchLast((e) => ({ ...e, status: ev.d }));
          else if (ev.t === "outfit") patchLast((e) => ({ ...e, outfits: [...e.outfits, ev.outfit], status: null }));
          else if (ev.t === "error") patchLast((e) => ({ ...e, error: ev.m, status: null }));
        }
      }
    } catch (err) {
      const aborted = (err as Error).name === "AbortError";
      patchLast((e) => ({ ...e, error: aborted ? "Abgebrochen." : (err as Error).message, status: null }));
    } finally {
      patchLast((e) => ({ ...e, pending: false, status: null }));
      images.forEach((a) => URL.revokeObjectURL(a.preview));
      setBusy(false);
      abortRef.current = null;
      router.refresh();
    }
  }

  async function addFiles(files: FileList | null) {
    if (!files) return;
    setError(null);
    for (const f of [...files].slice(0, MAX_IMAGES_PER_MESSAGE - attachments.length)) {
      try {
        const a = await toAttachment(f);
        setAttachments((cur) => (cur.length < MAX_IMAGES_PER_MESSAGE ? [...cur, a] : cur));
      } catch (err) {
        setError((err as Error).message);
      }
    }
  }

  const empty = entries.length === 0;

  return (
    <div className="grid gap-8 lg:grid-cols-[15rem_minmax(0,1fr)]">
      {/* Unterhaltungen */}
      <aside aria-label="Unterhaltungen" className="lg:sticky lg:top-6 lg:self-start">
        <div className="mb-3 flex items-center justify-between">
          <p className="eyebrow">Unterhaltungen</p>
          <Link href="/stylist" className="flex h-8 w-8 items-center justify-center rounded-full text-ink-soft hover:bg-sunken hover:text-ink" aria-label="Neue Unterhaltung">
            <Plus aria-hidden className="h-4 w-4" strokeWidth={1.5} />
          </Link>
        </div>
        {sessions.length === 0 ? (
          <p className="text-sm text-muted">Noch keine Unterhaltungen.</p>
        ) : (
          <ul className="-mx-2 flex gap-1 overflow-x-auto pb-1 lg:max-h-[70vh] lg:flex-col lg:overflow-y-auto">
            {sessions.map((s) => (
              <li key={s.id} className="group flex shrink-0 items-center lg:shrink">
                <Link
                  href={`/stylist?s=${s.id}`}
                  aria-current={s.id === sessionId ? "page" : undefined}
                  className={cn(
                    "block max-w-56 truncate rounded-sm px-2 py-1.5 text-sm lg:max-w-none lg:flex-1",
                    s.id === sessionId ? "bg-sunken text-ink" : "text-ink-soft hover:bg-sunken/60 hover:text-ink",
                  )}
                >
                  {s.title}
                </Link>
                <button
                  type="button"
                  onClick={() => setToDelete(s)}
                  aria-label={`„${s.title}“ löschen`}
                  className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink group-hover:flex focus-visible:flex"
                >
                  <Trash2 aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      {/* Gespräch */}
      <section aria-label="Gespräch mit dem KI-Stylisten" className="flex min-h-[70vh] flex-col">
        <div className="flex-1 space-y-8 pb-6" aria-live="polite">
          {empty && (
            <div className="pt-6">
              <p className="eyebrow mb-2">KI-Stylist</p>
              <h1 className="font-display text-4xl leading-tight text-ink md:text-5xl">Frag deinen Modeberater</h1>
              <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-muted">
                Er kennt deinen Kleiderschrank und dein Stilprofil, empfiehlt nur Teile, die du besitzt, und zeigt Outfits als Collage – speichern
                kannst du sie mit einem Klick. Du kannst auch Fotos oder Produktlinks schicken.
              </p>
              {!aiAvailable && (
                <p className="mt-6 max-w-xl rounded-(--radius-card) border border-line bg-sunken p-4 text-sm text-ink-soft">
                  Der Stylist benötigt die Claude API. Trage dazu <code className="text-xs">ANTHROPIC_API_KEY</code> in die Umgebungsvariablen ein.
                </p>
              )}
              <ul className="mt-8 flex flex-wrap gap-2">
                {SUGGESTIONS.map((s) => (
                  <li key={s}>
                    <button
                      type="button"
                      disabled={!aiAvailable || busy}
                      onClick={() => send(s)}
                      className="rounded-full border border-line bg-surface px-3 py-1.5 text-left text-[13px] text-ink-soft hover:border-line-strong hover:text-ink disabled:opacity-50"
                    >
                      {s}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {entries.map((e) => (e.role === "user" ? <UserBubble key={e.id} entry={e} /> : <AssistantMessage key={e.id} entry={e} />))}
          <div ref={endRef} />
        </div>

        {/* Eingabe */}
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            send(draft);
          }}
          className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] rounded-(--radius-card) border border-line bg-surface p-2 shadow-[0_8px_24px_-16px_rgba(0,0,0,0.25)] md:bottom-4"
        >
          {attachments.length > 0 && (
            <ul className="mb-2 flex gap-2 px-1 pt-1">
              {attachments.map((a) => (
                <li key={a.id} className="relative h-16 w-16 overflow-hidden rounded-sm bg-sunken">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={a.preview} alt="Angehängtes Bild" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setAttachments((cur) => cur.filter((x) => x.id !== a.id))}
                    aria-label="Bild entfernen"
                    className="absolute top-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-surface/90 text-ink"
                  >
                    <X aria-hidden className="h-3 w-3" strokeWidth={2} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex items-end gap-1">
            <input ref={fileRef} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={!aiAvailable || busy || attachments.length >= MAX_IMAGES_PER_MESSAGE}
              aria-label="Bild anhängen"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-sunken hover:text-ink disabled:opacity-40"
            >
              <ImagePlus aria-hidden className="h-5 w-5" strokeWidth={1.5} />
            </button>
            <label htmlFor="stylist-input" className="sr-only">Nachricht an den Stylisten</label>
            <textarea
              id="stylist-input"
              rows={1}
              value={draft}
              maxLength={4000}
              disabled={!aiAvailable}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  send(draft);
                }
              }}
              placeholder={aiAvailable ? "Frag nach einem Outfit, schick ein Foto oder einen Produktlink …" : "Der Stylist ist noch nicht eingerichtet"}
              className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-[15px] text-ink placeholder:text-muted/70 focus:outline-none [field-sizing:content]"
            />
            {busy ? (
              <button type="button" onClick={() => abortRef.current?.abort()} aria-label="Antwort abbrechen" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-on-ink">
                <Square aria-hidden className="h-3.5 w-3.5 fill-current" strokeWidth={1.5} />
              </button>
            ) : (
              <button type="submit" disabled={!aiAvailable || !draft.trim()} aria-label="Senden" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-on-ink disabled:opacity-30">
                <ArrowUp aria-hidden className="h-4 w-4" strokeWidth={2} />
              </button>
            )}
          </div>
          <FieldError>{error}</FieldError>
        </form>
        <p className="mt-2 text-center text-[11px] text-muted">
          Bilder werden nur für die Antwort verwendet und nicht gespeichert. Eine Nachricht kostet ca. 0,02–0,06 USD (KI-Kostenlimit).
        </p>
      </section>

      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        pending={pending}
        title="Unterhaltung löschen?"
        description={`„${toDelete?.title}“ wird mit allen Nachrichten dauerhaft gelöscht.`}
        confirmLabel="Löschen"
        onConfirm={() =>
          start(async () => {
            if (!toDelete) return;
            const r = await deleteChatSession(toDelete.id);
            setToDelete(null);
            if (!r.ok) setError(r.error);
            else if (toDelete.id === sessionId) router.push("/stylist");
            router.refresh();
          })
        }
      />
    </div>
  );
}

function UserBubble({ entry }: { entry: ChatEntry }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] rounded-(--radius-card) bg-sunken px-4 py-2.5">
        <p className="text-[15px] leading-relaxed whitespace-pre-line text-ink">{entry.text}</p>
        {entry.note && <p className="mt-1 text-xs text-muted">{entry.note}</p>}
      </div>
    </div>
  );
}

function AssistantMessage({ entry }: { entry: ChatEntry }) {
  return (
    <div className="flex gap-3">
      <span aria-hidden className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line text-taupe">
        <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
      </span>
      <div className="min-w-0 flex-1 space-y-5">
        {entry.text && <p className="text-[15px] leading-relaxed whitespace-pre-line text-ink">{entry.text}</p>}
        {entry.status && <p className="animate-pulse text-sm text-muted">{entry.status}</p>}
        {entry.outfits.map((o, i) => (
          <OutfitCard key={`${o.name}-${i}`} outfit={o} />
        ))}
        {entry.error && <p role="alert" className="text-sm text-danger">{entry.error}</p>}
      </div>
    </div>
  );
}

function OutfitCard({ outfit }: { outfit: StylistOutfit }) {
  const [savedId, setSavedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const missing = outfit.items.some((i) => i.name === "Nicht mehr vorhanden");
  return (
    <div className="grid max-w-2xl gap-4 rounded-(--radius-card) border border-line bg-surface p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <OutfitCollage pieces={outfit.items} size="sm" className="border-0 p-0" />
      <div className="flex flex-col gap-3 p-1">
        <p className="font-display text-xl leading-tight text-ink">{outfit.name}</p>
        {outfit.rationale && <p className="text-sm leading-relaxed text-ink-soft">{outfit.rationale}</p>}
        <ul className="space-y-0.5 text-xs text-muted">
          {outfit.items.map((i) => (
            <li key={i.itemId}>
              <Link href={`/wardrobe/${i.itemId}`} className="hover:text-ink hover:underline">{i.name}</Link>
            </li>
          ))}
        </ul>
        <div className="mt-auto">
          {savedId ? (
            <Link href={`/outfits/${savedId}`} className="text-sm text-ink underline underline-offset-2">Gespeichert · Ansehen</Link>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              disabled={pending || missing}
              onClick={() =>
                start(async () => {
                  const r = await saveOutfit({ name: outfit.name, items: outfit.items.map(({ itemId, slot }) => ({ itemId, slot })), rationale: outfit.rationale, source: "stylist", aiMeta: {} });
                  if (r.ok) setSavedId(r.data.id);
                  else setError(r.error);
                })
              }
            >
              {pending ? "Wird gespeichert …" : "Outfit speichern"}
            </Button>
          )}
          <FieldError>{error}</FieldError>
        </div>
      </div>
    </div>
  );
}
