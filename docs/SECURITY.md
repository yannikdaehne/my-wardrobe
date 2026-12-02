# Sicherheit und Datenschutz

Status-Legende: ✅ umgesetzt & geprüft · 🟡 umgesetzt, Prüfung gegen echtes Supabase ausstehend · ⏳ geplant (Phase)

## Authentifizierung & Sitzungen
- ✅ Supabase Auth (E-Mail + Passwort, mind. 10 Zeichen, E-Mail-Bestätigung) – Formularvalidierung im Browser getestet
- 🟡 Sitzung in HttpOnly-Cookies (`@supabase/ssr`), Erneuerung im Proxy, `Cache-Control: private, no-store` bei Cookie-Updates
- 🟡 JWT-Verifikation über `getClaims()` (Proxy + `requireUser()`), nicht über ungeprüfte Cookies
- ✅ Geschützte Bereiche: Proxy leitet ohne Anmeldung um (geprüft), Layout prüft zusätzlich serverseitig, API antwortet 401 (geprüft)
- ✅ Open-Redirect-Schutz für `next`-Parameter (nur relative Pfade)
- ✅ Passwort-Reset verrät nicht, ob ein Konto existiert
- ✅ Fehlermeldungen ohne interne Details

## Datenzugriff
- ✅ Row Level Security auf allen Tabellen; getestet mit zwei Nutzern (`npm run db:verify`)
- ✅ Zusammengesetzte Fremdschlüssel verhindern Verknüpfungen über Nutzergrenzen hinweg (getestet)
- ✅ `ai_usage` nur serverseitig beschreibbar; Statusverlauf nur per Trigger (getestet)
- ✅ Admin-Client (Secret Key) nur in `api/account` und zum Protokollieren der KI-Nutzung; Nutzer-ID ausschließlich aus dem verifizierten JWT
- ✅ `security definer`-Funktionen mit `search_path = ''`
- ✅ Rolle `anon` ohne Tabellenrechte

## Bilder & Uploads
- ✅ Privater Bucket, Zugriff nur auf eigenen Ordner (getestet), MIME-Whitelist, Größenlimit 15 MB
- ✅ Auslieferung nur über kurzlebige signierte URLs (1 h; Export 24 h)
- ✅ Serverseitige Prüfung des tatsächlichen Bildformats (sharp), Pixel- und Größenlimit, Neukodierung entfernt EXIF/GPS (unit-getestet)
- ✅ Uploads nur über eigene API-Routen mit Same-Origin-Prüfung; Speicherpfade werden serverseitig aus der verifizierten Nutzer-ID gebildet

## Geheimnisse
- ✅ Schlüssel nur in Umgebungsvariablen; `server-only`-Module verhindern Import in Client-Code
- ✅ `.env*` in `.gitignore` (außer `.env.example`)

## HTTP-Härtung
- ✅ `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` (Kamera/Standort nur eigene Origin), HSTS, kein `X-Powered-By`
- ✅ Same-Origin-Prüfung für zustandsändernde API-Routen (`DELETE /api/account`); Server Actions haben eingebauten Origin-Schutz
- ✅ `robots: noindex`
- ✅ **Content-Security-Policy mit Nonce je Anfrage** (`src/lib/security/csp.ts`, gesetzt im Proxy): Skripte nur mit Nonce
  + `'strict-dynamic'`, keine fremden Skriptquellen, `object-src 'none'`, `base-uri`/`form-action 'self'`,
  `frame-ancestors 'none'`, in Produktion `upgrade-insecure-requests`. Ausnahmen begründet: Bilder/Verbindungen zum
  eigenen Supabase-Projekt, `staticimgly.com` + `'wasm-unsafe-eval'` + Worker `blob:` für die Hintergrundentfernung im
  Browser, `style-src 'unsafe-inline'` für Style-Attribute. Geprüft: 26/26 Skripte der Anmeldeseite mit Nonce, keine
  Verletzungen auf 15 Seiten (Entwicklungsmodus).
- ✅ **Aufräum-Job** `/api/cron/cleanup` (täglich, Vercel Cron): löscht nur Import-Zwischenbilder und vorläufige
  Model-Bilder älter als 24 h (Pfadmuster streng geprüft); nur mit `CRON_SECRET` (zeitkonstanter Vergleich),
  Probelauf mit `?dry=1`.
- ✅ **Katalog-Import** `/api/cron/catalog` (täglich): nur mit `CRON_SECRET`; lädt ausschließlich die Feed-Links aus
  der Server-Variable `CATALOG_FEEDS` (nur https, auch nach Weiterleitung; Links enthalten Netzwerk-Schlüssel → geheim).
  Feed-Inhalte sind Daten: Felder werden geprüft, gekürzt, HTML entfernt, Links nur https ohne Zugangsdaten. Schreibt
  mit dem Admin-Client nur in `catalog_feeds`/`catalog_products` (keine Nutzerdaten); Nutzer dürfen den Katalog nur lesen.
  Suchanfragen enthalten nur bereinigte Einzelwörter (keine tsquery-Operatoren).
- ✅ Durchsicht Phase 6: Alle Server-Aktionen verlangen eine Anmeldung (direkt oder über die aufgerufene Funktion);
  Admin-Client nur in Account-Löschung (Nutzer-ID aus JWT), KI-Protokoll und Aufräum-Job; schreibende API-Routen mit
  Same-Origin-Prüfung.
- ⚠️ `npm audit`: Zod 3.25 **innerhalb von @imgly/background-removal** (läuft nur im Browser und prüft dort die eigene
  Konfiguration) ist von GHSA-mrhx-c7xc-m3w5 betroffen; die App selbst nutzt das abgesicherte Zod 4.6.7. Behebung
  erst mit einem Update von @imgly (`npm audit fix --force` würde auf eine alte Version zurückstufen).

## Externe Produktlinks
- ✅ **SSRF-Schutz** (`src/lib/security/safe-fetch.ts`, 31 Tests): nur `http(s)`, Standard-Ports; DNS-Auflösung vor dem Abruf und Blockieren privater,
  Loopback-, Link-Local-, Multicast- und Metadaten-Adressen (IPv4/IPv6, inkl. IPv4-mapped); manuelle Redirects
  mit erneuter Prüfung je Sprung (max. 3); Timeout, Größenlimit (z. B. 3 MB), nur HTML/Bild-Content-Types.
  Die Adressprüfung erfolgt im DNS-Lookup des Verbindungsaufbaus (undici), dadurch auch gegen DNS-Rebinding geschützt.
- ✅ Keine Umgehung von Zugriffsbeschränkungen: ehrlicher User-Agent, Blockaden (401/403/429/503) werden respektiert – keine robots.txt-Auswertung, da es sich um einzelne, vom Nutzer ausgelöste Abrufe handelt; bei
  Bot-Schutz verständliche Meldung + Alternativen „Lesezeichen“ und „Screenshot importieren“.
- ✅ **Lesezeichen-Übergabe** (`src/lib/import/bookmarklet.ts`, `/api/import/page`): Der Browser des Nutzers reicht die Seite
  weiter, die er ohnehin geladen hat – der Server ruft den Shop nicht ab. Das Lesezeichen entfernt Skripte, Formularfelder und
  CSRF-/Token-Metadaten. Empfang nur per `postMessage` von fremder Herkunft, Zod-Prüfung (nur http(s)-Adressen, HTML ≤ 2 Mio.
  Zeichen, ≤ 6 Bildadressen), Bestätigung nur an den sendenden Tab. Ohne das persönliche Kennwort aus `localStorage` (im
  Lesezeichen enthalten) fragt die App nach, bevor sie importiert. Bilder weiterhin nur über den SSRF-geschützten Fetcher.
- ✅ **Prompt-Injection:** Seiteninhalte nur als abgegrenzte Daten an die KI; strukturierte Ausgabe mit Zod;
  Anweisungen aus Seiten werden ignoriert (umgesetzt; Verhalten des Modells noch nicht mit echtem API-Schlüssel geprüft).

## KI
- ✅ Kostenlimit pro Monat in der Datenbank (Prüffunktion `assertAiBudget()` vorhanden)
- ✅ Rate Limiting je Funktion (pro Minute/Tag), Zod-Validierung aller KI-Ausgaben, Kategorie-Kürzel statt IDs (erfundene werden verworfen)
- ✅ Ohne `SUPABASE_SECRET_KEY` keine KI-Aufrufe (Nutzung muss protokolliert werden können)
- ⏳ (Phase 3) Tools des Stylisten nur auf ausdrücklichen Wunsch, ID-Prüfung bei Outfits

## Datenschutz
- ✅ Datenexport (JSON) – `GET /api/export`
- 🟡 Account-Löschung inkl. aller Bilder – `DELETE /api/account` (Bestätigung „LÖSCHEN“)
- ✅ Persönliches Profil (Fragenkatalog) komplett freiwillig und im Stilprofil änderbar; an KI-Dienste geht nur die
  Altersgruppe (Jahrzehnt), nie das Geburtsjahr; Aussehen (Hautton, Haare, Bart) nur beim Erzeugen eines Model-Bilds an Google
- ✅ Standort nur nach ausdrücklicher Freigabe (`use_device_location`, Standard aus)
- ✅ Service Worker cacht keine API-/Auth-Antworten; privater Seiten-Cache wird beim Abmelden geleert
- Supabase-Projekt liegt in der EU: Region eu-west-1 (Irland) – so auch in der Datenschutzerklärung angegeben

## Offene Prüfungen
Die mit 🟡 markierten Punkte sind implementiert, konnten aber ohne verbundenes Supabase-Projekt noch nicht
Ende-zu-Ende getestet werden. Sie werden nach der Einrichtung geprüft (siehe ROADMAP → „Nächste Schritte“).
