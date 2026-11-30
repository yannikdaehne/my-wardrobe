# Architektur

## Überblick

```
 Browser (Desktop)          iPhone (PWA, Standalone)
        │                            │
        └──────────── HTTPS ─────────┘
                      │
              Next.js 16 auf Vercel
   ┌──────────────────┼─────────────────────────────┐
   │ src/proxy.ts     │ Session-Refresh, Umleitung   │
   │ Server Components│ Lesen (RLS mit Nutzer-JWT)   │
   │ Server Actions   │ Schreiben, validiert mit Zod │
   │ Route Handlers   │ Export, Account, KI-Streams  │
   │ src/lib/ai       │ Claude-Anbindung (serverseitig)
   └────────┬─────────┴───────────────┬──────────────┘
            │                         │
     Supabase (EU-Region)       Anthropic Claude API
     PostgreSQL + RLS           (nur serverseitig)
     Auth · Storage (privat)
```

Eine gemeinsame Codebasis liefert beide Oberflächen: Ab `lg` (≥1024 px) seitliche Navigation, darunter mobile
Tab-Leiste, Kopfzeile mit Safe-Area-Abständen und Touch-optimierten Zielen. Beide nutzen dieselbe Datenbank;
Änderungen sind auf allen Geräten sofort sichtbar, da jede Seite beim Aufruf frisch vom Server gerendert wird
(Live-Push via Supabase Realtime ist optional für spätere Phasen vorgesehen).

## Ordnerstruktur

```
src/
  app/
    (auth)/            Anmeldung, Registrierung, Passwort vergessen + Server Actions
    (app)/             Geschützter Bereich (Layout prüft Anmeldung) – alle Hauptbereiche
    auth/              E-Mail-Bestätigung, PKCE-Callback, Passwort setzen, Fehlerseite
    api/               Route Handler (export, account, später KI-Streams/Import)
    setup/ offline/    Einrichtungshinweis, Offline-Fallback
    manifest.ts        Web App Manifest
  components/
    ui/                Basiskomponenten (Button, Input, Card, Badge, EmptyState, PageHeader)
    layout/            AppShell, Sidebar, BottomNav, MobileHeader, ComingSoon
    wardrobe/ outfits/ dashboard/ settings/ auth/ pwa/
  lib/
    supabase/          Clients: server (RLS), client (Browser), admin (Secret Key), proxy
    db/                Datenzugriff/Abfragen je Bereich, Bild-Signierung, Typen
    domain/            Reine Geschäftslogik ohne I/O (Cost per Wear, Formatierung) – unit-getestet
    ai/                Modellwahl, Preise/Kostenschätzung, Kostenlimit (ab Phase 3: Prompts, Tools, Validierung)
    security/          Same-Origin-Prüfung (ab Phase 2: SSRF-sicherer Fetcher, Rate Limiting)
    i18n/              Wörterbücher (de) – erweiterbar
    navigation.ts      Navigationsstruktur + aktuelle Entwicklungsphase
    env.ts / env.server.ts  Validierte Umgebungsvariablen (öffentlich / geheim)
  proxy.ts             Next.js-Proxy (früher „Middleware“)
supabase/migrations/   Versionierte SQL-Migrationen
scripts/               Icon-Generator, Migrationsprüfung (PGlite)
public/                sw.js (Service Worker), Icons
```

### Schichtentrennung
- **UI** (`app/`, `components/`): Darstellung; keine direkten SQL-/KI-Details.
- **Geschäftslogik** (`lib/domain/`): reine Funktionen, testbar ohne Datenbank.
- **Datenzugriff** (`lib/db/`): Supabase-Abfragen, Bild-URLs; läuft mit Nutzerrechten (RLS).
- **KI** (`lib/ai/`): Anbieter-Abstraktion, Prompts, Schemas, Validierung, Kostenprotokoll.

## Technische Entscheidungen

| Thema | Entscheidung | Begründung |
|---|---|---|
| Framework | Next.js 16.4, App Router, Turbopack | Vorgabe; aktuelle stabile Version |
| Rendering | `cacheComponents: false`, dynamisches Rendering | Fast alle Seiten sind nutzerbezogen; einfacher und robuster als Cache Components mit Suspense-Grenzen um jede Session-Abfrage |
| Auth-Prüfung | `getClaims()` im Proxy und in `requireUser()` | Verifiziert das JWT (nicht nur Cookie lesen); Proxy ist nur optimistisch, die verbindliche Absicherung ist RLS |
| UI-Komponenten | Eigene schlanke Komponenten auf Tailwind 4 statt kompletter shadcn-Installation | Eigenständige Designsprache, weniger Abhängigkeiten. Für komplexe, barrierefreie Primitive (Dialog, Menü, Combobox) werden ab Phase 2 gezielt Radix/shadcn-Bausteine ergänzt |
| Icons | lucide-react, Strichstärke 1,25–1,75 | Einheitlich, ruhig |
| Schriften | Cormorant Garamond (Display), Geist (Text) via `next/font` | Editorial-Anmutung + gute Lesbarkeit; selbst gehostet |
| Theme | next-themes, Klasse `.dark`, Standard „System“ | Light/Dark/Auto ohne Flackern |
| PWA | Eigenes `public/sw.js` statt Plugin | Volle Kontrolle; private Daten (API, Auth) werden nie gecacht |
| Bilder | Privater Bucket + signierte URLs (1 h), `<img>` statt `next/image` | Signierte URLs ändern sich; Optimierung erfolgt beim Upload (Komprimierung, Thumbnails ab Phase 2) |
| Validierung | Zod 4 (Formulare, Umgebungsvariablen, KI-Ausgaben) | Einheitlich server- und clientseitig |
| DB-Typen | Vorläufig handgeschrieben (`lib/db/types.ts`); generiert via `npm run db:types`, sobald ein Projekt verknüpft ist | Ohne verknüpfte DB keine Generierung möglich |
| Tests | Vitest (Logik), PGlite-Skript (Datenbank/RLS) | Läuft ohne Docker |
| Wetter (Phase 5) | Open-Meteo | Kostenlos, kein API-Schlüssel |
| Rate Limiting | DB-basiert über `ai_usage` | Kein zusätzlicher kostenpflichtiger Dienst (Redis) nötig |
| Externe Abrufe | undici-Agent mit geprüftem DNS-Lookup | SSRF-Schutz inkl. DNS-Rebinding |
| HTML-Parsing | node-html-parser | Klein, schnell, ohne Browser |
| Bildverarbeitung | sharp (Server), Canvas (Browser) | Metadaten entfernen, Varianten, dHash; Upload-Größe reduzieren |
| Hintergrundentfernung | @imgly/background-removal, im Browser, nur bei Bedarf geladen | Kostenlos, Bild verlässt das Gerät nicht (Lizenz AGPL-3.0, siehe ROADMAP) |
| UI-Primitive | natives `<dialog>`, eigenes Menü | Barrierefrei ohne zusätzliche Abhängigkeiten |

## Import-Ablauf (Phase 2)
```
Browser: Foto/Link ──► /api/import/image | /api/import/url
  url:  safeFetch(HTML) → parseProductHtml → safeFetch(Bilder)
  beide: processImage (sharp) → Zwischenablage <user>/staging/<id>
        → analyzeItem (Claude, Cache, Limits) → findDuplicates
  ◄── Entwurf + Konfidenz + Duplikate + Vorschau-URLs
Browser: Nutzer prüft/ergänzt ──► Server Action createItem
        → clothing_items + commitStaged (Bilder verschieben, clothing_images) + Tags
```
Verworfene Entwürfe löschen ihre Zwischenablage (`DELETE /api/import/staging/:id`).

## Synchronisierung & Offline
- Jede Navigation lädt aktuelle Daten vom Server → Gerätewechsel sind sofort konsistent.
- Service Worker: statische Assets cache-first; Seiten network-first mit Rückfall auf die zuletzt geladene Version
  bzw. `/offline`. API-, Auth- und Supabase-Anfragen werden nie gecacht. Beim Abmelden wird der Seiten-Cache geleert.
- Schreibvorgänge erfordern eine Verbindung (keine Offline-Warteschlange – vermeidet Konflikte).

## Erweiterbarkeit
- Neue Sprache: Wörterbuch in `src/lib/i18n/` ergänzen, `locales` erweitern, `user_settings.locale` nutzen.
- Neuer KI-Anbieter/-Modell: `src/lib/ai/models.ts` + `pricing.ts`; Aufrufe laufen über eine gemeinsame Schnittstelle (Phase 3).
- Externe Kalender: `calendar_entries.external_source/external_id` (eindeutiger Index) vorbereitet.
