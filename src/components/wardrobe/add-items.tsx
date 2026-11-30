"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Bookmark, Camera, CheckCircle2, ImagePlus, Link2, Loader2, PenLine, Sparkles, Star, X } from "lucide-react";
import { markWishlistPurchasedAction, prepareWishlistPurchaseAction } from "@/app/(app)/shopping/actions";
import { createItem } from "@/app/(app)/wardrobe/actions";
import type { CategoryNode } from "@/lib/db/categories";
import { extractUrls } from "@/lib/import/url";
import { displayHost } from "@/lib/import/bookmarklet";
import { type ApiError, discardStaging, importImage, importPage, importUrl } from "@/lib/wardrobe/client-api";
import type { ImportResult, StagedPreview } from "@/lib/wardrobe/import-service";
import { Button, buttonClasses } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { type ReceivedPage, usePageReceiver } from "./page-receiver";
import { ItemForm, type ItemFormSuggestions, type ItemFormValues, toFormValues, toItemInput } from "./item-form";

type JobStatus = "queued" | "processing" | "ready" | "error" | "saving" | "saved";

type Job = {
  id: string;
  kind: "url" | "page" | "image" | "camera" | "manual";
  label: string;
  status: JobStatus;
  url?: string;
  files?: File[];
  /** Vom Lesezeichen übergebene Seite (wird nach der Verarbeitung verworfen) */
  page?: { url: string; html: string; images: string[] };
  error?: string;
  suggestScreenshot?: boolean;
  suggestBookmarklet?: boolean;
  result?: ImportResult;
  staged: StagedPreview[];
  primary?: string;
  values?: ItemFormValues;
  duplicateConfirmed: boolean;
  /** Aus der Wunschliste übernommen: nach dem Speichern als gekauft markieren */
  wishlistId?: string;
  savedId?: string;
  saveError?: string;
};

const MAX_PARALLEL = 2;
let counter = 0;
const newId = () => `job-${Date.now()}-${counter++}`;

export function AddItems({ categories, suggestions, aiAvailable }: { categories: CategoryNode[]; suggestions: ItemFormSuggestions; aiAvailable: boolean }) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [links, setLinks] = useState("");
  const [grouped, setGrouped] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const running = useRef(new Set<string>());

  const update = useCallback((id: string, patch: Partial<Job>) => setJobs((js) => js.map((j) => (j.id === id ? { ...j, ...patch } : j))), []);

  // Verarbeitungs-Warteschlange (max. 2 gleichzeitig – schont Ratenlimits)
  useEffect(() => {
    const free = MAX_PARALLEL - running.current.size;
    if (free <= 0) return;
    const next = jobs.filter((j) => j.status === "queued" && !running.current.has(j.id)).slice(0, free);
    for (const job of next) {
      running.current.add(job.id);
      update(job.id, { status: "processing" });
      void (async () => {
        try {
          let result: ImportResult;
          if (job.kind === "url") {
            result = await importUrl(job.url!);
          } else if (job.kind === "page") {
            result = await importPage(job.page!);
          } else {
            const files = job.files ?? [];
            const first = (await importImage(files[0], true)) as ImportResult;
            const extra: StagedPreview[] = [];
            for (const f of files.slice(1)) {
              const r = await importImage(f, false);
              extra.push(...r.staged);
            }
            result = { ...first, staged: [...first.staged, ...extra] };
          }
          update(job.id, {
            status: "ready",
            result,
            staged: result.staged,
            primary: result.staged[0]?.stagingId,
            label: result.draft.fields.name || job.label,
            page: undefined,
          });
        } catch (e) {
          const err = e as Error & ApiError;
          update(job.id, { status: "error", error: err.message, suggestScreenshot: err.suggestScreenshot, suggestBookmarklet: err.suggestBookmarklet, page: undefined });
        } finally {
          running.current.delete(job.id);
          setJobs((js) => [...js]); // nächste Aufgaben anstoßen
        }
      })();
    }
  }, [jobs, update]);

  // Nicht gespeicherte Zwischenablagen beim Verlassen verwerfen
  const jobsRef = useRef(jobs);
  useEffect(() => {
    jobsRef.current = jobs;
  }, [jobs]);
  useEffect(() => {
    const cleanup = () =>
      discardStaging(jobsRef.current.filter((j) => j.status !== "saved").flatMap((j) => j.staged.map((s) => s.stagingId)));
    window.addEventListener("pagehide", cleanup);
    return () => {
      window.removeEventListener("pagehide", cleanup);
      cleanup();
    };
  }, []);

  // Vom Lesezeichen übergebene Seiten: vom eigenen Lesezeichen direkt, sonst erst nach Bestätigung
  const [pendingPage, setPendingPage] = useState<ReceivedPage | null>(null);
  const addPage = useCallback((p: ReceivedPage) => {
    setJobs((js) => [
      ...js,
      { id: newId(), kind: "page", label: p.title || displayHost(p.url), url: p.url, page: { url: p.url, html: p.html, images: p.images }, status: "queued", staged: [], duplicateConfirmed: false },
    ]);
  }, []);
  const receiver = usePageReceiver(
    useCallback((p: ReceivedPage) => {
      if (p.trusted) addPage(p);
      else setPendingPage(p);
    }, [addPage]),
  );

  // Aus der Wunschliste: /wardrobe/new?wishlist=<id> bereitet das gekaufte Teil zum Prüfen vor
  const [wishlistError, setWishlistError] = useState<string | null>(null);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("wishlist");
    if (!id) return;
    window.history.replaceState(null, "", window.location.pathname);
    const jobId = newId();
    queueMicrotask(() =>
      setJobs((js) => [...js, { id: jobId, kind: "url", label: "Aus der Wunschliste …", status: "processing", staged: [], duplicateConfirmed: false, wishlistId: id }]),
    );
    void prepareWishlistPurchaseAction(id).then((r) => {
      if (!r.ok) {
        setJobs((js) => js.filter((j) => j.id !== jobId));
        setWishlistError(r.error);
        return;
      }
      setJobs((js) =>
        js.map((j) =>
          j.id === jobId
            ? { ...j, status: "ready", result: r.data.result, staged: r.data.result.staged, primary: r.data.result.staged[0]?.stagingId, label: r.data.name, url: r.data.result.draft.fields.product_url ?? undefined }
            : j,
        ),
      );
    });
  }, []);

  function addLinks() {
    const urls = extractUrls(links);
    if (!urls.length) return;
    setJobs((js) => [...js, ...urls.map((url) => ({ id: newId(), kind: "url" as const, label: url, url, status: "queued" as const, staged: [], duplicateConfirmed: false }))]);
    setLinks("");
  }

  function addFiles(list: FileList | File[] | null, kind: "image" | "camera") {
    const files = [...(list ?? [])].filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name)).slice(0, 30);
    if (!files.length) return;
    const groups = grouped || kind === "camera" ? [files.slice(0, 8)] : files.map((f) => [f]);
    setJobs((js) => [
      ...js,
      ...groups.map((g) => ({ id: newId(), kind, label: g.length > 1 ? `${g.length} Bilder` : g[0].name, files: g, status: "queued" as const, staged: [], duplicateConfirmed: false })),
    ]);
  }

  function addManual() {
    setJobs((js) => [
      ...js,
      {
        id: newId(),
        kind: "manual",
        label: "Manuelle Eingabe",
        status: "ready",
        staged: [],
        duplicateConfirmed: true,
        result: { staged: [], duplicates: [], aiNotice: null, warnings: [], productPhoto: null, photoNotice: null, draft: { fields: toFormValues({}) as never, confidence: {}, combinationTips: [], notes: null, isClothing: true, aiUsed: false, promptVersion: null } },
      },
    ]);
  }

  async function save(job: Job, values?: ItemFormValues) {
    const v = values ?? job.values;
    if (!v || !job.result) return { ok: false, error: "Keine Daten." };
    update(job.id, { status: "saving", saveError: undefined });
    const res = await createItem({
      fields: toItemInput(v),
      stagingIds: job.staged.map((s) => s.stagingId),
      primaryStagingId: job.primary ?? null,
      source: job.kind === "url" || job.kind === "page" ? "url" : job.kind === "camera" ? "camera" : job.kind === "manual" ? "manual" : "image",
      aiMetadata: {
        confidence: job.result.draft.confidence,
        promptVersion: job.result.draft.promptVersion,
        combinationTips: job.result.draft.combinationTips,
        aiUsed: job.result.draft.aiUsed,
        imageSources: Object.fromEntries(job.staged.map((s) => [s.stagingId, s.sourceUrl])),
      },
    });
    if (res.ok) {
      update(job.id, { status: "saved", savedId: res.data.id });
      if (job.wishlistId) {
        const marked = await markWishlistPurchasedAction(job.wishlistId, res.data.id);
        if (!marked.ok) update(job.id, { saveError: `Gespeichert, aber die Wunschliste wurde nicht aktualisiert: ${marked.error}` });
      }
    }
    else update(job.id, { status: "ready", saveError: res.error });
    return res;
  }

  function discard(job: Job) {
    discardStaging(job.staged.map((s) => s.stagingId));
    setJobs((js) => js.filter((j) => j.id !== job.id));
  }

  const done = jobs.filter((j) => ["ready", "error", "saved", "saving"].includes(j.status)).length;
  const processing = jobs.some((j) => j.status === "queued" || j.status === "processing");
  const saveable = jobs.filter((j) => j.status === "ready" && j.values?.name.trim() && (j.duplicateConfirmed || !j.result?.duplicates.length));

  return (
    <div className="space-y-10">
      {!aiAvailable && (
        <p className="rounded-sm border border-line bg-surface px-4 py-3 text-sm text-muted">
          Die KI ist noch nicht eingerichtet. Produktlinks und Bilder werden trotzdem übernommen; Angaben, die nicht auf der Produktseite
          stehen, ergänzt du selbst.
        </p>
      )}

      {wishlistError && (
        <p role="alert" className="rounded-sm border border-line bg-surface px-4 py-3 text-sm text-danger">{wishlistError}</p>
      )}
      {receiver === "waiting" && (
        <p role="status" className="flex items-center gap-3 rounded-sm border border-line bg-surface px-4 py-3 text-sm text-ink-soft">
          <Loader2 aria-hidden className="h-4 w-4 animate-spin text-muted" /> Seite wird vom Shop übernommen …
        </p>
      )}
      {receiver === "timeout" && (
        <p role="status" className="rounded-sm border border-line bg-surface px-4 py-3 text-sm text-ink-soft">
          Es ist keine Seite angekommen. Klicke auf der Produktseite im Shop noch einmal auf das Lesezeichen „In My Wardrobe übernehmen“ – oder lade einen Screenshot hoch.
        </p>
      )}
      {pendingPage && (
        <div role="alert" className="rounded-sm border border-taupe/50 bg-sand/15 px-4 py-4">
          <p className="text-sm text-ink">
            Seite von <strong className="font-medium">{displayHost(pendingPage.url)}</strong> übernehmen?
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Die Seite kam nicht von deinem eingerichteten Lesezeichen (z. B. weil es in einem anderen Browser angelegt wurde). Übernimm sie nur, wenn du selbst gerade auf das Lesezeichen geklickt hast.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => { addPage(pendingPage); setPendingPage(null); }}>Übernehmen</Button>
            <Button size="sm" variant="ghost" onClick={() => setPendingPage(null)}>Verwerfen</Button>
          </div>
        </div>
      )}

      <section aria-label="Quellen" className="grid gap-px overflow-hidden rounded-(--radius-card) border border-line bg-line lg:grid-cols-2">
        <div className="bg-surface p-6 md:p-8">
          <div className="mb-4 flex items-center gap-3">
            <Link2 aria-hidden className="h-5 w-5 text-taupe" strokeWidth={1.25} />
            <h2 className="font-display text-2xl">Per Produktlink</h2>
          </div>
          <Textarea
            aria-label="Produktlinks"
            value={links}
            onChange={(e) => setLinks(e.target.value)}
            placeholder={"https://shop.example/produkt …\nMehrere Links: je Zeile einer"}
            className="min-h-28 font-mono text-[13px]"
          />
          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="text-xs text-muted">{extractUrls(links).length ? `${extractUrls(links).length} Link(s) erkannt` : "Funktioniert mit den meisten Online-Shops."}</p>
            <Button onClick={addLinks} disabled={!extractUrls(links).length}>Importieren</Button>
          </div>
          <Link href="/wardrobe/bookmarklet" className="mt-4 inline-flex items-center gap-2 text-xs text-muted underline-offset-4 hover:text-ink hover:underline">
            <Bookmark aria-hidden className="h-3.5 w-3.5" strokeWidth={1.5} /> Shop blockiert den Link? Lesezeichen „In My Wardrobe übernehmen“ einrichten
          </Link>
        </div>

        <div
          className={cn("bg-surface p-6 transition-colors md:p-8", dragging && "bg-sunken")}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            addFiles(e.dataTransfer.files, "image");
          }}
        >
          <div className="mb-4 flex items-center gap-3">
            <ImagePlus aria-hidden className="h-5 w-5 text-taupe" strokeWidth={1.25} />
            <h2 className="font-display text-2xl">Per Foto oder Bild</h2>
          </div>
          <p className="mb-5 text-sm text-muted">Fotos, Produktbilder oder Screenshots – auf dem Desktop auch per Drag &amp; Drop.</p>
          <input ref={fileInput} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(e) => { addFiles(e.target.files, "image"); e.target.value = ""; }} />
          <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { addFiles(e.target.files, "camera"); e.target.value = ""; }} />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => cameraInput.current?.click()}>
              <Camera aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Foto aufnehmen
            </Button>
            <Button variant="secondary" onClick={() => fileInput.current?.click()}>
              <ImagePlus aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Bilder auswählen
            </Button>
          </div>
          <label className="mt-4 flex items-start gap-3 text-sm text-ink-soft">
            <input type="checkbox" checked={grouped} onChange={(e) => setGrouped(e.target.checked)} className="mt-0.5 h-4 w-4 accent-(--ink)" />
            Ausgewählte Bilder zeigen dasselbe Teil (sonst wird je Bild ein Teil angelegt)
          </label>
        </div>
      </section>

      <div className="flex items-center justify-between gap-4">
        <button type="button" onClick={addManual} className="inline-flex items-center gap-2 text-sm text-muted underline-offset-4 hover:text-ink hover:underline">
          <PenLine aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Ohne Bild manuell erfassen
        </button>
      </div>

      {jobs.length > 0 && (
        <section aria-label="Importierte Teile" className="space-y-6">
          <div className="sticky top-14 z-20 -mx-1 flex flex-wrap items-center justify-between gap-3 bg-canvas/95 px-1 py-3 backdrop-blur lg:top-0">
            <div className="min-w-48 flex-1">
              <p className="text-sm text-ink" aria-live="polite">
                {processing ? `Verarbeitung: ${done} von ${jobs.length}` : `${jobs.filter((j) => j.status === "saved").length} von ${jobs.length} gespeichert`}
              </p>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={jobs.length} aria-valuenow={done}>
                <div className="h-full bg-ink transition-[width] duration-500" style={{ width: `${(done / jobs.length) * 100}%` }} />
              </div>
            </div>
            {saveable.length > 1 && (
              <Button onClick={() => saveable.forEach((j) => void save(j))}>Alle {saveable.length} speichern</Button>
            )}
          </div>

          <ul className="space-y-6">
            {jobs.map((job) => (
              <li key={job.id}>
                <JobCard
                  job={job}
                  categories={categories}
                  suggestions={suggestions}
                  onChange={(patch) => update(job.id, patch)}
                  onSave={(v) => save(job, v)}
                  onDiscard={() => discard(job)}
                  onScreenshot={() => fileInput.current?.click()}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

const STATUS_TEXT: Record<JobStatus, string> = {
  queued: "In der Warteschlange",
  processing: "Wird analysiert …",
  ready: "Bitte prüfen",
  error: "Fehler",
  saving: "Wird gespeichert …",
  saved: "Gespeichert",
};

function JobCard({
  job,
  categories,
  suggestions,
  onChange,
  onSave,
  onDiscard,
  onScreenshot,
}: {
  job: Job;
  categories: CategoryNode[];
  suggestions: ItemFormSuggestions;
  onChange: (patch: Partial<Job>) => void;
  onSave: (v: ItemFormValues) => Promise<{ ok: boolean; error?: string; fieldErrors?: Record<string, string> }>;
  onDiscard: () => void;
  onScreenshot: () => void;
}) {
  const r = job.result;
  const busy = job.status === "queued" || job.status === "processing";

  return (
    <article className="overflow-hidden rounded-(--radius-card) border border-line bg-surface">
      <header className="flex items-center gap-3 border-b border-line px-5 py-3">
        {busy || job.status === "saving" ? (
          <Loader2 aria-hidden className="h-4 w-4 animate-spin text-muted" />
        ) : job.status === "saved" ? (
          <CheckCircle2 aria-hidden className="h-4 w-4 text-success" />
        ) : job.status === "error" ? (
          <AlertTriangle aria-hidden className="h-4 w-4 text-danger" />
        ) : (
          <Sparkles aria-hidden className="h-4 w-4 text-taupe" strokeWidth={1.5} />
        )}
        <p className="min-w-0 flex-1 truncate text-sm text-ink" title={job.label}>{job.label}</p>
        <span className="text-xs text-muted">{STATUS_TEXT[job.status]}</span>
        {job.status !== "saved" && job.status !== "saving" && (
          <button type="button" onClick={onDiscard} aria-label="Verwerfen" className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-sunken hover:text-ink">
            <X aria-hidden className="h-4 w-4" />
          </button>
        )}
      </header>

      {job.status === "error" && (
        <div className="space-y-3 px-5 py-5 text-sm">
          <p className="text-danger">{job.error}</p>
          {(job.suggestScreenshot || job.suggestBookmarklet) && (
            <div className="flex flex-wrap gap-2">
              {job.suggestBookmarklet && job.url && (
                <a href={job.url} target="_blank" rel="noopener noreferrer" className={buttonClasses("secondary", "sm")}>Produktseite öffnen</a>
              )}
              {job.suggestBookmarklet && (
                <Link href="/wardrobe/bookmarklet" className={buttonClasses("ghost", "sm")}>Lesezeichen einrichten</Link>
              )}
              {job.suggestScreenshot && (
                <Button variant="secondary" size="sm" onClick={onScreenshot}>Screenshot importieren</Button>
              )}
            </div>
          )}
          {job.suggestBookmarklet && (
            <p className="text-xs leading-relaxed text-muted">Öffne die Produktseite und klicke dort auf das Lesezeichen „In My Wardrobe übernehmen“ – dein Browser reicht die Seite dann direkt weiter.</p>
          )}
        </div>
      )}

      {job.status === "saved" && (
        <div className="flex items-center justify-between px-5 py-4 text-sm">
          <div>
            <p className="text-ink-soft">{job.values?.name} wurde deinem Kleiderschrank hinzugefügt{job.wishlistId ? " und auf der Wunschliste als gekauft markiert" : ""}.</p>
            {job.saveError && <p role="alert" className="mt-1 text-xs text-danger">{job.saveError}</p>}
          </div>
          <Link href={`/wardrobe/${job.savedId}`} className={buttonClasses("secondary", "sm")}>Ansehen</Link>
        </div>
      )}

      {r && (job.status === "ready" || job.status === "saving") && (
        <div className="grid gap-8 p-5 md:p-6 lg:grid-cols-[16rem_1fr]">
          <div className="space-y-4">
            {job.staged.length > 0 ? (
              <>
                <div className="aspect-[4/5] overflow-hidden rounded-sm bg-sunken">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={job.staged.find((s) => s.stagingId === job.primary)?.displayUrl ?? job.staged[0].displayUrl ?? ""} alt="" className="h-full w-full object-contain" />
                </div>
                {job.staged.length > 1 && (
                  <div className="flex flex-wrap gap-2">
                    {job.staged.map((s) => (
                      <div key={s.stagingId} className="relative">
                        <button type="button" onClick={() => onChange({ primary: s.stagingId })} aria-label="Als Hauptbild wählen" aria-pressed={job.primary === s.stagingId} className={cn("block h-16 w-12 overflow-hidden rounded-sm bg-sunken", job.primary === s.stagingId && "ring-2 ring-ink ring-offset-1")}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={s.thumbnailUrl ?? ""} alt="" className="h-full w-full object-cover" />
                        </button>
                        <button
                          type="button"
                          aria-label="Bild entfernen"
                          onClick={() => {
                            discardStaging([s.stagingId]);
                            const rest = job.staged.filter((x) => x.stagingId !== s.stagingId);
                            onChange({ staged: rest, primary: job.primary === s.stagingId ? rest[0]?.stagingId : job.primary });
                          }}
                          className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-line bg-surface text-muted hover:text-ink"
                        >
                          <X aria-hidden className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {job.staged.length > 1 && <p className="flex items-center gap-1.5 text-xs text-muted"><Star aria-hidden className="h-3 w-3" /> Bild antippen, um es als Hauptbild zu wählen</p>}
              </>
            ) : (
              <div className="flex aspect-[4/5] items-center justify-center rounded-sm border border-dashed border-line-strong text-center text-xs text-muted">Ohne Bild</div>
            )}
            {r.draft.combinationTips.length > 0 && (
              <div>
                <p className="eyebrow mb-2">Kombinationsideen</p>
                <ul className="space-y-1 text-xs leading-relaxed text-ink-soft">
                  {r.draft.combinationTips.map((tip) => <li key={tip}>– {tip}</li>)}
                </ul>
              </div>
            )}
          </div>

          <div className="space-y-5">
            {(r.productPhoto === "generated" || r.photoNotice) && (
              <p className="rounded-sm bg-sunken px-4 py-3 text-sm text-ink-soft">
                {r.productPhoto === "generated"
                  ? "Das erste Bild ist ein per KI erzeugtes Produktfoto auf weißem Hintergrund (Google Gemini, ca. 0,03 USD). Die Originalbilder bleiben zusätzlich erhalten."
                  : r.photoNotice}
              </p>
            )}
            {(r.aiNotice || r.warnings.length > 0 || r.draft.notes || !r.draft.isClothing) && (
              <div className="space-y-1.5 rounded-sm bg-sunken px-4 py-3 text-sm text-ink-soft">
                {!r.draft.isClothing && <p className="text-danger">Die KI hat auf dem Bild kein Kleidungsstück erkannt. Bitte prüfen.</p>}
                {r.aiNotice && <p>{r.aiNotice}</p>}
                {r.warnings.map((w) => <p key={w}>{w}</p>)}
                {r.draft.notes && <p>Hinweis der KI: {r.draft.notes}</p>}
              </div>
            )}

            {r.duplicates.length > 0 && (
              <div role="alert" className="rounded-sm border border-taupe/50 bg-sand/15 px-4 py-4">
                <p className="flex items-center gap-2 text-sm font-medium text-ink">
                  <AlertTriangle aria-hidden className="h-4 w-4 text-taupe" /> Möglicherweise schon vorhanden
                </p>
                <ul className="mt-3 space-y-2">
                  {r.duplicates.map((d) => (
                    <li key={d.id} className="flex items-center gap-3">
                      <div className="h-12 w-10 shrink-0 overflow-hidden rounded-sm bg-sunken">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {d.thumbnailUrl && <img src={d.thumbnailUrl} alt="" className="h-full w-full object-cover" />}
                      </div>
                      <div className="min-w-0 flex-1 text-sm">
                        <Link href={`/wardrobe/${d.id}`} target="_blank" className="text-ink underline underline-offset-4">{d.brand ? `${d.brand} · ` : ""}{d.name}</Link>
                        <p className="text-xs text-muted">{d.reasons.join(" · ")}</p>
                      </div>
                    </li>
                  ))}
                </ul>
                <label className="mt-3 flex items-center gap-2 text-sm text-ink">
                  <input type="checkbox" checked={job.duplicateConfirmed} onChange={(e) => onChange({ duplicateConfirmed: e.target.checked })} className="h-4 w-4 accent-(--ink)" />
                  Trotzdem als eigenes Teil hinzufügen
                </label>
              </div>
            )}

            {job.saveError && <p role="alert" className="text-sm text-danger">{job.saveError}</p>}

            <ItemForm
              idPrefix={job.id}
              initial={toFormValues({ ...r.draft.fields, status: "available" })}
              categories={categories}
              suggestions={suggestions}
              confidence={r.draft.confidence}
              compact
              onValuesChange={(values) => {
                if (values !== job.values) onChange({ values });
              }}
              submitLabel={r.duplicates.length && !job.duplicateConfirmed ? "Erst Duplikat bestätigen" : "Zum Kleiderschrank hinzufügen"}
              onSubmit={async (values) => {
                if (r.duplicates.length && !job.duplicateConfirmed) {
                  return { ok: false, error: "Bitte bestätige zuerst, dass es sich nicht um ein Duplikat handelt." };
                }
                return onSave(values);
              }}
            />
          </div>
        </div>
      )}
    </article>
  );
}
