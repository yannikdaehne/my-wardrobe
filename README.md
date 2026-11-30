# My Wardrobe

Digitaler Kleiderschrank mit persönlichem KI-Stylisten – als Desktop-Website und als installierbare iPhone-App (PWA).

Kleidung einmal per Foto, Bild oder Produktlink erfassen; danach hilft die App beim Kombinieren, Planen und gezielten
Ergänzen – ausschließlich auf Basis der tatsächlich vorhandenen Kleidung.

## Status

| Phase | Inhalt | Stand |
|---|---|---|
| 1 | Technische Grundlage: Datenbank, Auth, Designsystem, Navigation, PWA, Dashboard | ✅ abgeschlossen |
| 2 | Digitaler Kleiderschrank: Erfassung (Link/Bild/Kamera), KI-Analyse, Duplikate, Suche, Filter | ✅ umgesetzt (E2E-Test ausstehend) |
| 3 | KI & Outfits: Outfit-Generator, Editor, Stylist, Stilprofil, Feedback | ⏳ als Nächstes |
| 4 | Shopping: Analyse, Empfehlungen, Kaufberatung, Wunschliste, Budget | geplant |
| 5 | Wetter, Kalender, Reisen, Wäsche, Statistiken | geplant |
| 6 | Optimierung, Tests, Deployment | geplant |

Details: [docs/ROADMAP.md](docs/ROADMAP.md)

## Technik

Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Supabase (PostgreSQL, Auth, Storage) · Anthropic Claude API ·
Vercel · PWA (Manifest + Service Worker)

## Schnellstart

```bash
npm install
cp .env.example .env.local   # Werte eintragen, siehe docs/DEPLOYMENT.md
npm run dev
```

Dann <http://localhost:3000> öffnen. Ohne Supabase-Zugangsdaten zeigt die App eine Einrichtungsseite.

Die vollständige Schritt-für-Schritt-Anleitung (Accounts, Supabase, Claude API, Vercel, iPhone-Installation, Backups)
steht in **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.

## Wichtige Befehle

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklungsserver |
| `npm run check` | TypeScript, Lint, Unit-Tests und Produktions-Build |
| `npm run db:verify` | Migrationen und Sicherheitsregeln in einer lokalen Postgres-Instanz (PGlite) testen |
| `npm run db:push` | Migrationen auf Supabase anwenden |

## Dokumentation

[Architektur](docs/ARCHITECTURE.md) · [Datenbank](docs/DATABASE.md) · [Designsystem](docs/DESIGN_SYSTEM.md) ·
[KI-System](docs/AI_SYSTEM.md) · [Sicherheit](docs/SECURITY.md) · [Deployment](docs/DEPLOYMENT.md) ·
[Roadmap](docs/ROADMAP.md) · [Changelog](CHANGELOG.md)
