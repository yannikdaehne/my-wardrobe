# Einrichtung und Veröffentlichung

Diese Anleitung führt Schritt für Schritt von null bis zur installierten App auf dem iPhone.
Geschätzter Zeitaufwand: 30–45 Minuten.

## 1. Benötigte Accounts

| Dienst | Zweck | Kosten |
|---|---|---|
| [Supabase](https://supabase.com) | Datenbank, Anmeldung, Bildspeicher | Free-Plan genügt zum Start (500 MB DB, 1 GB Speicher). **Hinweis:** Free-Projekte pausieren nach 7 Tagen ohne Nutzung (Daten bleiben erhalten, Reaktivierung im Dashboard). Pro-Plan (25 USD/Monat) bietet tägliche Backups und kein Pausieren. |
| [Anthropic Console](https://console.anthropic.com) | Claude API (KI-Funktionen, ab Phase 2/3) | Nutzungsbasiert, Guthaben vorab aufladen. In der App gilt zusätzlich das eigene Kostenlimit (Standard 10 USD/Monat). |
| [Vercel](https://vercel.com) | Hosting der Website/PWA | Hobby-Plan kostenlos (private, nicht-kommerzielle Nutzung) |
| [GitHub](https://github.com) | Quellcode, automatische Deployments | Kostenlos (privates Repository) |

Für Wetterdaten (Phase 5) wird Open-Meteo genutzt – kostenlos, ohne Account.

## 2. Lokale Voraussetzungen
- Node.js ≥ 20.9 (installiert: `/usr/local/bin/node`). Prüfen: `node -v`
- Im Projektordner einmalig: `npm install`

## 3. Supabase einrichten

### 3.1 Projekt anlegen
1. Auf supabase.com anmelden → **New project**.
2. Name `my-wardrobe`, sicheres Datenbank-Passwort (im Passwort-Manager speichern), Region **Central EU (Frankfurt)**.
3. Warten, bis das Projekt bereit ist.

### 3.2 Schlüssel kopieren
**Project Settings → API Keys** (bzw. *Data API*):
- *Project URL* → `NEXT_PUBLIC_SUPABASE_URL`
- *Publishable key* (`sb_publishable_…`) → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- *Secret key* (`sb_secret_…`, ggf. „Create new secret key“) → `SUPABASE_SECRET_KEY` – **geheim halten!**

### 3.3 Datenbank-Schema anwenden
Variante A – per Kommandozeile (empfohlen, reproduzierbar):
```bash
npx supabase login
```
```bash
npx supabase link --project-ref <projekt-ref>
```
```bash
npm run db:push
```
(`<projekt-ref>` ist der Teil vor `.supabase.co` in der Project URL. Beim Link wird das DB-Passwort abgefragt.)

Danach Typen generieren: `npm run db:types`.

Variante B – im Browser: **SQL Editor** → Inhalt von
`supabase/migrations/20261128000001_initial_schema.sql` einfügen → *Run*, danach ebenso
`20261128000002_seed_system_categories.sql`.

### 3.4 Authentifizierung konfigurieren
**Authentication → URL Configuration**
- *Site URL*: zunächst `http://localhost:3000`, nach dem Deployment die Vercel-Adresse.
- *Redirect URLs*: `http://localhost:3000/**` und `https://<dein-projekt>.vercel.app/**`

**Authentication → Email Templates** – damit Bestätigungslinks auch geräteübergreifend funktionieren
(z. B. Registrierung am Laptop, E-Mail auf dem iPhone geöffnet), die Links umstellen:
- *Confirm signup*: Link-Ziel ersetzen durch
  `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
- *Reset password*: Link-Ziel ersetzen durch
  `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`

**Authentication → Providers → Email**: „Confirm email“ aktiviert lassen. Optional: Mindestpasswortlänge 10.

Hinweis: Der integrierte E-Mail-Versand von Supabase ist stark begrenzt (wenige Mails pro Stunde). Für den
persönlichen Gebrauch reicht das; bei Bedarf später eigenen SMTP-Dienst eintragen.

## 4. Claude API einrichten (für Phase 2/3)
1. console.anthropic.com → **Billing**: Guthaben aufladen; unter *Limits* ein monatliches Ausgabenlimit setzen
   (zusätzliche Absicherung zum In-App-Limit).
2. **API Keys → Create Key** (Name `my-wardrobe`) → Wert als `ANTHROPIC_API_KEY` speichern.

## 4a. Google Gemini einrichten (optional: Outfit am KI-Model)
Claude kann keine Bilder erzeugen. Für „Am Model anzeigen“ in der Outfit-Detailansicht wird Google Gemini genutzt.
1. https://aistudio.google.com → mit Google-Konto anmelden → **Get API key** → **Create API key**.
2. **Billing aktivieren** (Google Cloud Billing mit dem Projekt des Schlüssels verknüpfen) – für Bildausgabe gibt es
   **kein Freikontingent**. Kosten: ca. 0,034 USD pro Bild (Modell `gemini-nano-banana-2.1`, 1K).
3. In `.env.local` bzw. Vercel eintragen: `GEMINI_API_KEY=…` (optional `AI_MODEL_IMAGE=…`).
4. Dev-Server neu starten. Kosten zählen zum KI-Kostenlimit der App und werden in `ai_usage` (provider `google`) protokolliert.

## 4b. Wetter (Open-Meteo)
Kein Konto und kein Schlüssel nötig. Open-Meteo ist für **nicht-kommerzielle** Nutzung kostenlos; bei einer
kommerziellen Veröffentlichung ist ein kostenpflichtiger API-Tarif nötig (dann Basis-URL/Schlüssel in
`src/lib/weather/open-meteo.ts` anpassen). Übertragen werden nur der Suchbegriff bzw. auf ~1 km gerundete Koordinaten.

## 4b2. Impressum und Datenschutz
In Vercel (und lokal in `.env.local`) `LEGAL_NAME`, `LEGAL_STREET`, `LEGAL_CITY`, `LEGAL_EMAIL` und empfohlen
`LEGAL_PHONE` setzen – sie erscheinen öffentlich auf `/impressum` und `/datenschutz`. Kommt ein neuer Dienst oder
Datenfluss hinzu, `src/app/(legal)/datenschutz/page.tsx` ergänzen.

## 4c. Produktkatalog aus Händler-Feeds (optional)
Voraussetzung: Anmeldung als Publisher bei einem Affiliate-Netzwerk (z. B. Awin) und Freischaltung durch die Händler –
das macht der Betreiber selbst. Danach:
1. Migration `20261202000008_product_catalog.sql` anwenden (`npm run db:push`, nur nach Freigabe).
2. Je Händler einen Feed-Link erzeugen (Awin: Toolbox → Create-a-Feed → Format CSV, Kompression gzip, alle Spalten).
3. In Vercel `CATALOG_FEEDS` setzen, z. B. `[{"id":"awin:11590","merchant":"Breuninger","url":"https://productdata.awin.com/…"}]`.
   Die Links enthalten den Feed-Schlüssel – **geheim**, nur als Umgebungsvariable.
4. Ersten Import anstoßen: `curl -H "Authorization: Bearer $CRON_SECRET" https://<app>/api/cron/catalog` (optional
   `?feed=awin:11590`). Danach läuft er täglich um 04:00 UTC (`vercel.json`).
Ohne `CATALOG_FEEDS` macht der Job nichts; die Suche nutzt dann wie bisher nur die Websuche.

## 5. Schlüssel sicher hinterlegen
- Lokal: `cp .env.example .env.local` und Werte eintragen. `.env.local` ist in `.gitignore` und wird nie hochgeladen.
- Vercel: **Project → Settings → Environment Variables** (siehe Schritt 7).
- Nur `NEXT_PUBLIC_*`-Werte gelangen in den Browser. `SUPABASE_SECRET_KEY` und `ANTHROPIC_API_KEY` niemals mit
  `NEXT_PUBLIC_` versehen, nie in Chats/Screenshots teilen. Bei Verdacht auf Offenlegung sofort neu erzeugen.

## 6. Lokal starten
```bash
npm run dev
```
Im Browser <http://localhost:3000> öffnen → registrieren → Bestätigungs-E-Mail öffnen → anmelden.

Vor Änderungen am Code: `npm run check` (TypeScript, Lint, Tests, Build).

## 7. Auf Vercel veröffentlichen
1. **Code zu GitHub** (privates Repository): Ersten Commit anlegen, auf github.com → *New repository* →
   Name `my-wardrobe`, **Private**, ohne README/.gitignore → *Create*. Dann im Projektordner:
   ```bash
   git remote add origin https://github.com/<dein-name>/my-wardrobe.git
   ```
   ```bash
   git push -u origin main
   ```
   Beim ersten Push fragt Git nach der Anmeldung (Browser-Fenster von GitHub oder Token).
2. **vercel.com** → mit GitHub anmelden → **Add New → Project** → `my-wardrobe` → *Import*. Framework „Next.js“ wird
   erkannt; Build-Befehl und Ordner nicht ändern.
3. Vor dem ersten Deploy unter **Environment Variables** eintragen (Werte aus deiner `.env.local`; Vercel speichert sie
   verschlüsselt):

   | Variable | Pflicht | Hinweis |
   |---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | ja | |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | ja | |
   | `SUPABASE_SECRET_KEY` | ja | geheim |
   | `ANTHROPIC_API_KEY` | für KI | geheim |
   | `GEMINI_API_KEY` | für KI-Bilder | geheim |
   | `CRON_SECRET` | für Aufräum-Job | **neu erzeugen** (`openssl rand -hex 24`), nicht den lokalen Wert nehmen |
   | `NEXT_PUBLIC_SITE_URL` | ja | erst nach dem ersten Deploy bekannt → dann `https://<projekt>.vercel.app` eintragen und *Redeploy* |

4. **Deploy** klicken (Dauer ca. 2–3 Minuten). Node.js-Version: Standard (24.x) belassen.
5. **Supabase** → *Authentication → URL Configuration*: *Site URL* auf `https://<projekt>.vercel.app`, unter
   *Redirect URLs* `https://<projekt>.vercel.app/**` ergänzen (localhost-Einträge für die Entwicklung behalten).
6. `NEXT_PUBLIC_SITE_URL` in Vercel setzen (siehe Tabelle) → *Deployments* → *Redeploy*.
7. **Prüfen:** Anmelden, ein Teil öffnen (Bilder laden?), Übersicht (Wetter, Outfit des Tages). Unter
   *Vercel → Settings → Cron Jobs* erscheint „/api/cron/cleanup“ (täglich 03:30 UTC).
8. **Lesezeichen neu anlegen:** Das Lesezeichen „In My Wardrobe übernehmen“ ist an die Adresse gebunden – auf der
   Vercel-Adresse unter *Kleidungsstück hinzufügen → Lesezeichen einrichten* neu in die Favoritenleiste ziehen.

**Region:** `vercel.json` legt die Server-Funktionen auf `dub1` (Dublin) – direkt neben der Supabase-Datenbank
(`eu-west-1`, Irland). Ohne diese Angabe laufen sie in den USA (`iad1`), und jede Datenbankabfrage geht über den
Atlantik (ca. 80–100 ms je Abfrage, spürbar langsame Seiten). Liegt die Datenbank woanders, Region anpassen.

Hinweise: Der Vercel-Gratistarif (Hobby) ist nur für **nicht-kommerzielle** Nutzung gedacht; Cron-Jobs laufen dort
höchstens einmal täglich (passt). Lange KI-Aktionen (Outfit zusammenstellen ca. 60–90 s, Model-Bild ca. 30 s,
„Bilder vereinheitlichen“ ca. 1 Minute je 3 Teile) laufen als Server Actions; der App-Bereich setzt dafür
`maxDuration = 300` (`src/app/(app)/layout.tsx`) – das Maximum im Hobby-Tarif mit **Fluid Compute** (in Vercel unter
*Settings → Functions* aktiviert lassen, Standard bei neuen Projekten).
**Umgebungsvariablen schnell übernehmen:** `.env.vercel` (lokal, nicht eingecheckt) enthält alle Werte für Produktion
inkl. neu erzeugtem `CRON_SECRET`; in Vercel unter *Environment Variables* den Inhalt einfügen („Paste .env“). Für eine kommerzielle Nutzung
wären Vercel Pro, ein bezahlter Open-Meteo-Tarif und eine rechtliche Prüfung nötig (siehe Geschäftsmodell-Notizen).

## 8. Auf dem Laptop aufrufen
`https://<dein-projekt>.vercel.app` im Browser öffnen und anmelden. Optional in Chrome/Edge über das
Installieren-Symbol in der Adressleiste als App installieren.

## 9. Auf dem iPhone installieren
1. Die Vercel-Adresse in **Safari** öffnen und anmelden.
2. Teilen-Symbol → **Zum Home-Bildschirm** → *Hinzufügen*.
3. Die App startet danach im Vollbild mit eigenem Icon, ohne Browserleiste.
Hinweis: iOS hält die Anmeldung der installierten App getrennt von Safari – nach der Installation einmal in der
App selbst anmelden.

## 10. Spätere Änderungen veröffentlichen
Jeder `git push` auf `main` löst automatisch ein neues Deployment aus. Datenbankänderungen vorher mit
`npm run db:push` anwenden. Die PWA aktualisiert sich beim nächsten Öffnen (ggf. App einmal schließen und neu öffnen).

## 11. Daten sichern
- **Export in der App:** Einstellungen → *Alle Daten exportieren* (JSON inkl. 24 h gültiger Bild-Links). Empfohlen: monatlich.
- **Datenbank-Dump** (vollständig, wiederherstellbar):
  ```bash
  npx supabase db dump --linked --data-only -f backups/data-$(date +%F).sql
  ```
  ```bash
  npx supabase db dump --linked -f backups/schema-$(date +%F).sql
  ```
  Den Ordner `backups/` nicht in Git aufnehmen, sondern verschlüsselt (z. B. iCloud Drive/Time Machine) sichern.
- **Bilder:** über die Links im JSON-Export oder im Supabase-Dashboard (Storage → `wardrobe`) herunterladen.
- **Supabase Pro** bietet zusätzlich automatische tägliche Backups (kostenpflichtig, nur nach Zustimmung).
- **Wiederherstellen:** neues Projekt → Migrationen anwenden (`db:push`) → Daten-Dump im SQL Editor bzw. mit
  `psql` einspielen → Bilder in den Bucket hochladen.
