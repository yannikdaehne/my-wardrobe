# Roadmap & Entwicklungsstand

Stand: 2026-11-28 · Aktuelle Phase: **3 umgesetzt** (KI-Aufrufe ohne API-Schlüssel ungetestet) · Phase 1+2 Ende-zu-Ende mit echtem Supabase getestet (ohne Claude-API-Schlüssel)

## Phase 1 – Technische Grundlage ✅

| Bereich | Stand | Prüfung |
|---|---|---|
| Projektstruktur (Next.js 16.4, TS, Tailwind 4) | ✅ | `npm run check` grün |
| Datenbankschema (29 Tabellen inkl. aller geforderten Entitäten), RLS, Trigger, Storage-Bucket, Systemkategorien | ✅ | `npm run db:verify` (21 Prüfungen) in PGlite |
| Supabase-Anbindung (Server/Browser/Admin), Proxy mit Session-Refresh | ✅ | Umleitung & 401 im Browser geprüft; Session gegen echtes Supabase **ausstehend** |
| Registrierung, Anmeldung, Abmeldung, Passwort vergessen/neu, E-Mail-Bestätigung | ✅ | Validierung im Browser geprüft; Ende-zu-Ende **ausstehend** (benötigt Supabase-Projekt) |
| Designsystem (Tokens, Light/Dark/System, Typografie, Basiskomponenten) | ✅ | Visuell geprüft (Auth-Seiten, Desktop + Mobil, Hell + Dunkel) |
| Desktop-Navigation (12 Bereiche), mobile Tab-Leiste (5), „Mehr“-Menü, Safe Areas | ✅ | Build ok; Darstellung mit angemeldetem Nutzer **ausstehend** |
| PWA: Manifest, Icons, Apple-Touch-Icon, Service Worker, Offline-Seite | ✅ | Auslieferung geprüft; Installation auf iPhone **ausstehend** (benötigt Deployment) |
| Dashboard-Grundstruktur mit echten Abfragen und leeren Zuständen | ✅ | Typ-/Build-geprüft; mit Daten **ausstehend** |
| Einstellungen: Profilname, Designmodus, KI-Kostenlimit, Datenexport, Account-Löschung | ✅ | **ausstehend** (benötigt Supabase) |
| KI-Grundgerüst: Modellwahl je Aufgabe, Preistabelle, Kostenlimit-Prüfung | ✅ | Unit-Tests |
| Platzhalter für spätere Bereiche – eindeutig als „noch nicht verfügbar“ markiert | ✅ | – |
| Dokumentation | ✅ | – |

## Ende-zu-Ende-Test Phase 1+2 (2026-11-28, echtes Supabase-Projekt, lokaler Dev-Server, separates Testkonto)
**Geprüft und funktionsfähig:** Anmeldung (inkl. falsches Passwort, Weiterleitung `?next=`), Abmelden, Zugriffsschutz
(Umleitung, Export ohne Sitzung → 401) · Dashboard mit Daten · Produktlink-Import (bergzeit.de: Name, Marke, Artikelnummer,
Preis, Bilder → privater Storage) · Foto-Upload (Varianten + Metadaten) · manuelle Erfassung inkl. Pflichtfeldprüfung ·
Duplikatwarnung (Link, Marke/Modell, Name, Bildähnlichkeit) · Verwerfen räumt Zwischenbilder auf · Suche (Wort, Teilwort,
Farbe, Marke) · Filter (Farbe, Marke, Status, Favorit, Preis, Saison, Temperatur) · Detailansicht · Favorit · Statuswechsel
mit Verlauf · Duplizieren inkl. Bilder · Bearbeiten · Archivieren · Löschen inkl. Storage-Bereinigung · Mehrfachauswahl und
Stapelbearbeitung (Jahreszeiten, Tags) · Kategorien anlegen/löschen · Einstellungen (Name, Kostenlimit, Dunkelmodus) ·
JSON-Export · Mobilansicht · RLS gegen die echte Datenbank (anon ohne Zugriff, fremde Daten/Storage unsichtbar,
`ai_usage` nicht beschreibbar).
**Gefundene und behobene Fehler:** siehe CHANGELOG 0.2.1 (u. a. fehlende Tabellenrechte – ohne den Fix war die App mit
einem neuen Supabase-Projekt nicht nutzbar).
**Nicht geprüft:** alle KI-Funktionen (kein `ANTHROPIC_API_KEY` gesetzt), Registrierung mit E-Mail-Versand und
Passwort-Reset (würde echte E-Mails senden), Hintergrundentfernung (lädt ~40 MB Modell), Kamera, PWA-Installation auf dem
iPhone (benötigt Deployment).

## Nächste Schritte
1. **Nutzer:** `ANTHROPIC_API_KEY` in `.env.local` eintragen (docs/DEPLOYMENT.md, Abschnitt 4), damit KI-Analyse,
   KI-Suche und der Outfit-Generator getestet werden können.
2. Optional: Vercel-Deployment und PWA-Installation auf dem iPhone testen (Kamera-Upload real prüfen).

## Phase 2 – Digitaler Kleiderschrank ✅ (umgesetzt, E2E ausstehend)

| Bereich | Stand | Prüfung |
|---|---|---|
| Kleiderschrank-Übersicht: Produktkarten, 2–5 Spalten, Nachladen (48 je Seite), Favorit und Statusmenü je Karte | ✅ | Typ/Build; mit Daten **ausstehend** |
| Suche (Volltext deutsch + Teilwort), 18 kombinierbare Filter, 9 Sortierungen, Zustand in der URL | ✅ | Unit-Tests (Filter → Abfrage) |
| KI-Suche in natürlicher Sprache → validierte Filter (nur vorhandene Werte) | ✅ | **ausstehend** (benötigt API-Schlüssel) |
| Detailansicht inkl. Outfits mit diesem Teil, Cost per Wear, Statusverlauf, KI-Vermutungen | ✅ | **ausstehend** |
| Bearbeiten, Duplizieren (inkl. Bilder/Tags), Archivieren, Löschen, Stapelbearbeitung | ✅ | **ausstehend** |
| Kategorienverwaltung (eigene Haupt-/Unterkategorien) | ✅ | **ausstehend** |
| Bild-Upload (mehrere), Kamera, Drag & Drop, Komprimierung im Browser | ✅ | Darstellung geprüft; Upload **ausstehend** |
| Serverseitige Bildverarbeitung (Typprüfung, EXIF/GPS entfernen, 3 Varianten, dHash) | ✅ | Unit-Tests mit sharp |
| Produktlink-Import: SSRF-Schutz, JSON-LD/Open Graph/Microdata, Bilddownload | ✅ | Unit-Tests + Live-Test mit echter Shopseite (bergzeit.de) |
| Lesezeichen „In My Wardrobe übernehmen“ für blockierende Shops | ✅ | Unit-Tests; Auslesen auf h&m.com + Import in der App geprüft; Öffnen des Tabs per echtem Klick **vom Nutzer zu prüfen** |
| KI-Analyse (Bild/Produktdaten) mit Konfidenz je Feld, Cache, Kostenlimit, Ratenlimit, Protokoll | ✅ | Umwandlung unit-getestet; API-Aufruf **ausstehend** |
| Duplikaterkennung (Link, Marke/Modell, Name-Trigramm, Farbe, Bildähnlichkeit) | ✅ | SQL in PGlite + Unit-Tests |
| Hintergrundentfernung im Browser (Original bleibt) | ✅ | Build ok; Ausführung **ausstehend** |
| Mehrfachimport mit Fortschritt, „Alle speichern“ | ✅ | **ausstehend** |

## Phase 3 – KI & Outfits ✅ (umgesetzt, KI-Aufrufe ungetestet)

| Bereich | Stand | Prüfung |
|---|---|---|
| Meine Outfits: Liste, Sammlungen (anlegen/umbenennen/löschen), Favoriten, Bewertung, Duplizieren, Löschen | ✅ | Browser, echtes Supabase |
| Manueller Editor: Antippen oder Drag & Drop, Live-Collage, Slot je Teil, Vollständigkeitsprüfung | ✅ | Browser (Desktop) |
| Detailansicht mit Collage, „Getragen“ inkl. Wäsche (Trigger), Feedback | ✅ | Browser, echtes Supabase |
| Outfit-Generator: Kriterien, Vorfilter, Kurz-ID-Katalog, Validierung, Teile fixieren/tauschen, Speichern, Feedback | ✅ | Unit-Tests; KI-Aufruf **ausstehend** (kein API-Schlüssel) |
| KI-Stylist: Streaming, Verlauf, Bilder, Produktlinks, Tools, Outfit-Karten mit Speichern | ✅ | Unit-Tests (Tools, Validierung); Oberfläche geprüft; KI-Aufruf **ausstehend** |
| Stilprofil inkl. Maße/Größen, gelernte Präferenzen (korrigieren, pausieren, löschen), Lernen aus Feedback | ✅ | Speichern im Browser geprüft; Lernen **ausstehend** (API-Schlüssel) |
| Zentraler Claude-Client: `beginAiCall`, Protokoll, Prompts versioniert | ✅ | Typ-/Build-geprüft |
| Outfit am KI-Model (Google Gemini, ca. 0,034 USD/Bild) | ✅ | Unit-Tests; live im Browser geprüft (Bild 896×1200, Kosten protokolliert) |

**Nächster Test (sobald `ANTHROPIC_API_KEY` gesetzt ist):** Generator mit 3 Vorschlägen, „Teil tauschen“, Stylist-Gespräch
mit Outfit-Vorschlag, Foto und Produktlink, „Aus Feedback lernen“; Kosten im Einstellungsbereich prüfen.

## Phase 4 – Shopping ✅

| Bereich | Stand | Prüfung |
|---|---|---|
| Kompatibilitätsbewertung 0–100, rein rechnerisch (`src/lib/shopping/compatibility.ts`): passende Teile, gezählte Outfits, Dopplungen | ✅ | Unit-Tests |
| Kaufberatung per Link (Shopping-Assistent): Import ohne Produktfoto-Kosten, Angaben korrigierbar, Bewertung live | ✅ | live (bergzeit.de, Testkonto) |
| Wunschliste: Priorität, Zielpreis, Preis mit Stand, Status-Tabs, Sortierung, Bewertung aktualisieren, Löschen | ✅ | live (Testkonto) |
| Gekauft → in den Kleiderschrank (Bild, Angaben, Kaufdatum heute; Eintrag wird verknüpft) | ✅ | live (Testkonto) |
| Monatsbudget mit Ausgaben laut Kaufdatum/-preis und Summe der Wunschliste | ✅ | live (Testkonto) |
| Kleiderschrank-Analyse: Outfits gesamt/je Jahreszeit, Bereiche mit Richtwerten, Farb- und Formalitätsverteilung, Lücken, Überschneidungen (`src/lib/shopping/analysis.ts`) | ✅ | Unit-Tests; live (Testkonto) |
| Kaufempfehlungen: gedachte Teile (Bereich × Farbe × Formalität), gezählte neue Outfits, Dopplungen abgewertet, je Bereich erst ein Vorschlag; Wunschliste/Ausblenden | ✅ | Unit-Tests; live (Testkonto) |
| Produktsuche per Claude-Websuche (Haiku 5.5, bis 4 Suchen, strikt gemeldete Treffer, nur belegte Links) bei Empfehlungen und allgemeinen Wünschen; „Prüfen“ → Kaufberatung | ✅ | Unit-Tests; live (2 Suchen: 0,023 / 0,037 USD; Dr.-Martens-Treffer geprüft) |
| Kaufberatung über das Lesezeichen (blockierende Shops) | ⏳ | bisher nur Import in den Kleiderschrank |

## Phase 5 – Erweiterte Funktionen ✅ (ohne optionale Preisbeobachtung)

| Bereich | Stand | Prüfung |
|---|---|---|
| Wetter (Open-Meteo, kostenlos): Heimatort per Ortssuche oder Gerätestandort (gerundet), Wetter an/aus; Migration 0006 | ✅ | Unit-Tests; live (Hamburg, Testkonto) |
| Outfit des Tages auf der Übersicht: Vorschläge aus gespeicherten Outfits (Verfügbarkeit, Temperatur, Jahreszeit, Tragehistorie), „Heute getragen“, Wetterkarte mit Vorschau | ✅ | Unit-Tests; live |
| Kalender: Monat/Woche, Tag planen/ändern/löschen, „Getragen“ (nur ab heute rückwärts, legt Trage-Verlauf an), „Ausgelassen“, Wetter je Tag (16 Tage), „Nächste 7 Tage planen“ | ✅ | Unit-Tests; live (7 Tage geplant, Getragen bestätigt) |
| Reisen & Packlisten: Reise anlegen (Ort mit Koordinaten), Wetter am Ziel (ab 16 Tage vorher), Packliste aus dem Schrank (Mengen nach Dauer/Wäsche/Handgepäck/Wetter/Anlässen, kombinationsstarke Auswahl, Fehlendes ehrlich), abhaken, ergänzen, Outfit-Zählung (`src/lib/planning/packing.ts`) | ✅ | Unit-Tests; live (Lissabon, Testkonto) |
| Statistiken: Schrankwert, Ø Kosten pro Tragen, Nutzung 90 Tage, Outfits/Ausgaben je Monat (Diagramme mit Tabellenansicht), Kosten pro Tragen (beste/teuerste), Kategorien, meistgetragen, Lieblings-Outfits, nie/lange nicht getragen (`src/lib/stats/stats.ts`) | ✅ | Unit-Tests; live (Testkonto) |
| Wäsche-Übersicht `/laundry` (Wäsche/Reinigung, einzeln/ausgewählt/alle wieder verfügbar), Hinweis auf der Übersicht, Link im Kleiderschrank | ✅ | live (Testkonto) |
| Preisbeobachtung (optional) | ⏳ | offen – bräuchte regelmäßige Abrufe (Cron) und ggf. Produktsuche-Kosten; Entscheidung des Nutzers |

## Phase 6 – Optimierung & Veröffentlichung 🟡

| Bereich | Stand | Prüfung |
|---|---|---|
| Content-Security-Policy mit Nonces | ✅ | Unit-Tests; Nonce auf allen Skripten, keine Verletzungen auf 15 Seiten (Entwicklung und Produktionsbuild) |
| Aufräum-Job für Zwischenbilder (Vercel Cron, `CRON_SECRET`) | ✅ | Unit-Tests; lokal 401 ohne/mit falschem Schlüssel, Probelauf 21 Dateien |
| iPhone-Ansicht der Seiten (375 px) | ✅ | 17 Seiten ohne seitlichen Überlauf |
| Sicherheits-Durchsicht (Server-Aktionen, Admin-Client, Abhängigkeiten) | ✅ | siehe SECURITY.md |
| E2E-Tests (Playwright) | ⏳ | braucht Installation von Playwright + Browser (~150 MB) |
| Veröffentlichung auf Vercel | ✅ | live seit 2026-12-01: https://my-wardrobe-hazel.vercel.app; öffentlich geprüft (Login, Weiterleitung, Sicherheits-Header, Cron 401). Angemeldete Funktionen prüft der Nutzer selbst |

## Erweiterung – Persönliches Stilprofil ✅

| Bereich | Stand | Prüfung |
|---|---|---|
| Fragenkatalog `/welcome` (8 Fragen, überspringbar, einmalig; erneut über das Stilprofil) | ✅ | live (Testkonto): Durchklicken, Validierung Geburtsjahr, Speichern, keine Umleitung danach; iPhone-Breite ohne Überlauf |
| Stilprofil „Über dich“ + „KI-Model“ | ✅ | live: Anzeige der Antworten, Ändern der Kleiderordnung gespeichert |
| Kaufideen: Arbeitsalltag-Lücken, Formalitätsniveau, Lieblings-/unbeliebte Farben | ✅ | Unit-Tests; live (Lücke „Arbeitsalltag (Business)“ und passende Empfehlung) |
| Produktsuche mit Profil (`product-search@3`) | ✅ | Unit-Tests; live: „Hose Navy, formell“ → 4 Treffer, 3 Suchen, 0,037 USD; Begründungen nennen Preisniveau, Langlebigkeit und Schnitt für athletischen Körperbau |
| Generator/Stylist mit Profilzeilen | ✅ | Unit-Tests; KI-Aufruf mit Profil **ausstehend** |
| Model-Bild nach Profil, Mann/Frau voreingestellt | ✅ | Unit-Tests; live: Model mit Dreitagebart, ca. Mitte 30, kurze braune Haare (vorher glatt rasiert), Kleidung unverändert getreu; 0,034 USD |

## Erweiterung – Shopping-Assistent neu ✅

| Bereich | Stand | Prüfung |
|---|---|---|
| Outfit zusammenstellen: 0–4 eigene Teile, freie Beschreibung, Budget → KI-Outfit aus neuen Teilen am Model, darunter Produktlinks; kompakte Seite | ✅ | Unit-Tests; live: „Weihnachtsfeier mit Kollegen …“ ohne eigene Teile → 5 Teile (Tweed-Sakko, Rollkragen, Flanellhose, Chelsea Boots, Einstecktuch), 5 Suchen, 9 belegte Links, Bild passend; ca. 0,19 USD. Erster Lauf scheiterte an zu strenger Prüfung der Meldung (behoben) |
| Capsule Wardrobe je Saison (KI-Auswahl aus dem Schrank, Palette, fehlende Teile; ersetzt die Grundgarderobe) | ✅ | Unit-Tests für Prüfung und Zählung; live 2026-12-01 (Testkonto, 5 Teile: 24 s, 0,06 USD, gültig im ersten Versuch) |
| Beispielbilder der fehlenden Capsule-Teile (Gemini, automatisch nach dem Erstellen) | ✅ | Unit-Tests für den Prompt; live 2026-12-01 (9 Bilder in 33 s, 0,30 USD, alle erfolgreich) |
| Strenge Produktprüfung: nur Produktseiten, keine nicht prüfbaren Shops, Herren/Damen-Abgleich, Dubletten | ✅ | Unit-Tests; gegen echte Shopseiten; live 2026-12-01 (Chinos bis 80 €: 5 geprüfte Herren-Chinos, Zalando mit bestätigter Größe) |
| Kauf-Urteil, Schrank-Check | ✅ | Unit-Tests; Schrank-Check live; Urteil im Browser **ausstehend** (braucht Produktlink) |
| Produktsuche „passend zu“ + gespeicherte Treffer | ✅ | Zwischenspeicher-Abfrage live (keine Kosten); Suche mit Teil **ausstehend** (ca. 0,03 USD) |

## Bekannte Einschränkungen / Fehler
- Für Damenmode fehlen Systemkategorien für Kleider, Röcke und Blusen; die Capsule kann sie als fehlende Teile deshalb nicht vorschlagen (nur vorhandene über ihre Kategorie)
  bzw. eigene Kategorien.
- Zwischengespeicherte Import-Bilder (`<user>/staging/…`) und vorläufige Model-Bilder (`<user>/generated/…`) werden beim
  Verwerfen bzw. Verlassen der Seite gelöscht; stürzt der Browser ab, bleiben sie liegen (noch keine automatische Bereinigung).
- Upload-Grenze auf Vercel: 4,5 MB pro Anfrage; Fotos werden vorher im Browser verkleinert.
- HEIC (iPhone-Fotos) wird im Browser in JPEG umgewandelt. Das klappt in Safari (Mac/iPhone); Chrome/Firefox auf dem Mac
  können HEIC nicht dekodieren – dort erscheint ein Hinweis, das Foto als JPEG zu exportieren.
- Hintergrundentfernung: @imgly/background-removal (AGPL-3.0) lädt beim ersten Einsatz das Modell (~40 MB) vom IMG.LY-CDN;
  das Bild selbst verlässt den Browser dabei nicht. Für private Nutzung unproblematisch; bei öffentlicher Bereitstellung
  gelten die AGPL-Pflichten.
- KI-Suche bildet „kombinierbar mit …“ nicht ab; dafür gibt es in der Detailansicht „Outfits generieren“ mit diesem Teil.
- Freies Positionieren in der Collage (Layout-Editor) ist nicht umgesetzt; die Collage ordnet Teile automatisch nach Bereich.
- Stylist-Bilder werden nicht gespeichert; im Verlauf erscheint nur der Hinweis „Bild angehängt“.
- Viele große Shops blockieren automatische Abrufe (403/Bot-Schutz); die App umgeht das bewusst nicht und bietet das
  Lesezeichen „In My Wardrobe übernehmen“ (Browser reicht die Seite weiter) sowie den Screenshot-Import an.
- Lesezeichen: Shops mit `Cross-Origin-Opener-Policy: same-origin` könnten die Übergabe an den neuen Tab verhindern (dann
  Hinweis auf Screenshot); auf dem iPhone ist die Einrichtung umständlich (Kurzbefehl fürs Teilen-Menü wäre eine Erweiterung).
- Vitest läuft mit einem Worker (parallele Worker blieben unter Node 26 auf dem Entwicklungsrechner hängen).
- Datenbanktypen sind vorläufig handgeschrieben (nur für Phase-1-Abfragen).
- Keine lokale Supabase-Instanz (Docker fehlt); Datenbanktests laufen in PGlite mit nachgebildeten `auth`/`storage`-Schemas.
- Synchronisierung erfolgt beim Seitenaufruf; Live-Aktualisierung offener Seiten (Realtime) ist noch nicht umgesetzt.
- Service Worker ist nur im Produktionsbuild aktiv.

## Offene Entscheidungen (Nutzer)
- Optional Supabase Pro für automatische Backups.
