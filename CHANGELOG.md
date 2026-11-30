# Changelog

Format angelehnt an [Keep a Changelog](https://keepachangelog.com/de/1.1.0/).

## [0.11.0] – 2026-11-30 – Phase 6, Teil 1: Sicherheit & Feinschliff
### Hinzugefügt
- **Content-Security-Policy** mit Nonce je Anfrage im Proxy; Theme-Skript erhält die Nonce. Alle Seiten werden dadurch
  dynamisch gerendert (nötig für Nonces). Zod läuft im Browser „jitless“ (keine `Function("")`-Probe, die die CSP
  meldet). Geprüft im Produktionsbuild: keine CSP-Verletzung auf 15 Seiten.
- **Täglicher Aufräum-Job** `/api/cron/cleanup` (`vercel.json`): entfernt liegengebliebene Import-Zwischenbilder und
  vorläufige Model-Bilder älter als 24 h; geschützt mit `CRON_SECRET`, Probelauf mit `?dry=1`. Neue optionale Variable
  `CRON_SECRET` (`.env.example`).
### Geprüft
- iPhone-Breite (375 px): 17 Seiten ohne seitlichen Überlauf; Sicherheits-Durchsicht der Server-Aktionen und des
  Admin-Clients; `npm audit` (siehe SECURITY.md).

## [0.10.0] – 2026-11-30 – Phase 5, Teil 3: Statistiken & Wäsche
### Hinzugefügt
- **Statistiken:** Wert des Schranks (Teile ohne Preis werden gezählt, nicht als 0 gewertet), Ø Kosten pro Tragen,
  Nutzungsquote der letzten 90 Tage, getragene Outfits und Ausgaben je Monat (Säulendiagramme mit Hover und
  Tabellenansicht), Kosten pro Tragen (am besten genutzt / teuerste), Anteil je Kategorie, meistgetragene Teile,
  Lieblings-Outfits, nie und seit 90 Tagen nicht getragene Teile.
- **Wäsche-Übersicht** (`/laundry`, Link im Kleiderschrank): Teile in Wäsche/Reinigung, einzeln, ausgewählt oder alle
  wieder verfügbar machen; Hinweis auf der Übersicht, solange etwas in der Wäsche ist.

## [0.9.0] – 2026-11-30 – Phase 5, Teil 2: Reisen & Packlisten
### Hinzugefügt
- **Reisen:** anlegen/bearbeiten/löschen mit Reiseziel (Ortssuche → Koordinaten), Zeitraum (bis 60 Tage),
  Aktivitäten, besonderen Anlässen, „Nur Handgepäck“, Waschmöglichkeit, Notizen; Liste bevorstehender/vergangener Reisen
  mit Packfortschritt.
- **Wetter am Reiseziel** (Open-Meteo, sobald der Reisebeginn höchstens 16 Tage entfernt ist; sonst ehrlicher Hinweis).
- **Packliste ohne KI:** Mengen je Bereich aus Dauer, Wäsche, Handgepäck, Temperaturen und Anlässen; Auswahl verfügbarer,
  wettergerechter Teile, die sich möglichst oft kombinieren lassen (Kapsel); fehlende Teile werden genannt statt
  erfunden; Hinweise für Aktivitäten (Badehose, Wanderschuhe, Regenschirm). Abhaken mit Fortschritt, Teile aus dem
  Schrank oder eigene Einträge ergänzen, Vergleich mit empfohlenen Mengen, Zahl der Outfits aus der eingepackten Kleidung.

## [0.8.0] – 2026-11-28 – Phase 5, Teil 1: Wetter, Outfit des Tages, Kalender
### Hinzugefügt
- **Wetter** über Open-Meteo (kostenlos, ohne Konto): Heimatort in den Einstellungen per Ortssuche oder Gerätestandort
  (auf ~1 km gerundet), Wetter abschaltbar. Neue Migration `20261128000006_home_location.sql` (Ort in `user_settings`).
- **Übersicht:** Wetterkarte (aktuell, Tageswerte, Regen, 5-Tage-Vorschau, Kleidungshinweis) und **Outfit des Tages** –
  berechnet aus gespeicherten Outfits (alle Teile verfügbar, passend zur gefühlten Temperatur und Jahreszeit, nicht
  kürzlich getragen, Favoriten bevorzugt) mit Begründung, Hinweisen, „Anderer Vorschlag“ und „Heute getragen“.
- **Outfit-Kalender:** Monats- und Wochenansicht mit Wetter je Tag (bis 16 Tage), Tag planen/ändern/löschen,
  „Getragen“ nur nach ausdrücklicher Bestätigung und nicht für zukünftige Tage (legt Trage-Verlauf inkl. Zählern an),
  „Ausgelassen“, **„Nächste 7 Tage planen“** füllt freie Tage wettergerecht und ohne unnötige Wiederholungen.

## [0.7.0] – 2026-11-28 – Phase 4 abgeschlossen: Produktsuche
### Hinzugefügt
- **Produktsuche** (mit Zustimmung eingerichtet): „Produkte suchen“ bei Kaufempfehlungen und allgemeinen Wünschen auf der
  Wunschliste, optional mit Beschreibung und Höchstpreis. Claude sucht per Websuche nach konkreten Modellen in Shops mit
  Versand nach Deutschland; angezeigt werden nur Produktseiten, deren Link tatsächlich in den Suchergebnissen stand,
  Preise ausdrücklich „laut Suche“. „Prüfen“ übernimmt den Treffer in die Kaufberatung (echte Produktdaten +
  Kompatibilität). Kosten ca. 0,02–0,04 USD je Suchvorgang, im KI-Protokoll inkl. Suchgebühr erfasst.
### Geändert
- KI-Protokoll kann Zusatzkosten neben Tokens erfassen (`extraCostUsd`, z. B. Websuchen); eigenes Ratenlimit für die
  Produktsuche (4/Minute, 40/Tag).

## [0.6.0] – 2026-11-28 – Phase 4, Teil 2: Kleiderschrank-Analyse
### Hinzugefügt
- **Kleiderschrank-Analyse** im Shopping-Assistenten (ohne KI, kostenlos): Zahl der vollständigen Outfits gesamt und
  je Jahreszeit, Bereiche mit Richtwerten (z. B. mind. 5 Oberteile), Farbverteilung mit Anteil neutraler Farben,
  Formalitätsverteilung, Lücken (fehlende Bereiche, Jahreszeiten ohne Outfit, Wintermantel, formelle Basis) und
  Überschneidungen (mehrere gleiche Teile in gleicher Farbe).
- **Sinnvolle Ergänzungen:** priorisierte Empfehlungen für Arten von Teilen (z. B. „Schuhe in Dunkelbraun, leger“) mit
  gezählten neuen Outfits und Beispielen; Dopplungen werden abgewertet. „Auf die Wunschliste“ legt einen allgemeinen
  Wunsch mit Bewertung an, „Ausblenden“ blendet die Empfehlung dauerhaft aus (zurücksetzbar).

## [0.5.0] – 2026-11-28 – Phase 4, Teil 1: Shopping
### Hinzugefügt
- **Shopping-Assistent – Kaufberatung per Link:** Produktdaten werden übernommen (KI-Analyse ca. 0,002 USD, kein
  Produktfoto – das entsteht erst beim Kauf), Kategorie/Farbe/Formalität/Jahreszeit sind korrigierbar, die
  Bewertung wird sofort neu berechnet.
- **Kompatibilität 0–100, nachgerechnet statt geschätzt:** passende vorhandene Teile, Zahl der vollständigen Outfits
  (mit Beispielen und Rechenweg), Dopplungen im Schrank, fehlende Angaben werden ausgewiesen.
- **Wunschliste:** Priorität, Zielpreis („Zielpreis erreicht“), Preis mit Stand-Datum, Tabs Offen/Gekauft/Verworfen,
  Sortierung (Priorität, Kompatibilität, Preis, neu), Bewertung aktualisieren, Löschen inkl. Bild.
- **Gekauft → Kleiderschrank:** öffnet „Kleidungsstück hinzufügen“ mit allen Angaben, Bild und Kaufdatum heute; nach
  dem Speichern ist der Wunsch als gekauft markiert und mit dem Teil verknüpft.
- **Monatsbudget:** festlegen/ändern, Ausgaben laut Kaufdatum und -preis im Kleiderschrank (Teile ohne Preis werden
  gezählt, aber nicht als 0 gewertet), Summe der offenen Wunschliste.
### Behoben
- Duplikaterkennung: Ein nur „sehr ähnliches“ Bild galt als Duplikat – vereinheitlichte Produktfotos auf Weiß ähneln
  sich dafür zu stark (z. B. Hose ↔ Hemd). Bei eindeutig verschiedener Farbe zählt jetzt nur noch ein nahezu
  identisches Bild.

## [0.4.1] – 2026-11-28
### Hinzugefügt
- **Lesezeichen „In My Wardrobe übernehmen“** für Shops, die den Abruf per Link blockieren (z. B. H&M): Einrichtung unter
  „Kleidungsstück hinzufügen“ → „Shop blockiert den Link?“ (`/wardrobe/bookmarklet`, Knopf in die Favoritenleiste ziehen).
  Auf der Produktseite angeklickt, nimmt das Lesezeichen den bereits geladenen Seiteninhalt (ohne Skripte, Styles,
  Formularfelder, CSRF-/Token-Metadaten) samt sichtbarer großer Bilder und übergibt ihn per `postMessage` an
  „Kleidungsstück hinzufügen“ (`/api/import/page`). Danach läuft der normale Import (Produktdaten, KI-Analyse,
  Produktfoto); gespeichert wird erst nach Prüfung. Nachrichten ohne das persönliche Kennwort dieses Browsers
  (`localStorage`) müssen erst bestätigt werden – fremde Seiten können so keinen Import auslösen.
- Schlägt ein Link-Import wegen Blockade fehl, bietet die Fehlerkarte „Produktseite öffnen“ und „Lesezeichen einrichten“ an.
### Geändert
- Kleiderschrank ist standardmäßig **nach Kategorie** sortiert (Reihenfolge der Kategorienverwaltung, dann Unterkategorie,
  dann Name; Teile ohne Kategorie am Ende). „Zuletzt hinzugefügt“ bleibt als Sortierung wählbar.
  Bei dieser Sortierung trennt je Kategorie eine Überschrift mit feiner Linie die Gruppen (Anzahl je Gruppe, sobald alle
  Teile geladen sind).
- „Meine Outfits“ ist **nach Anlass** gegliedert (erster Anlass des Outfits; größte Gruppe zuerst, „Ohne Anlass“ am Ende),
  mit demselben Teiler wie im Kleiderschrank – auch innerhalb von Sammlungen und Favoriten.
- Outfit-Generator: Ohne vorgegebenen Anlass schlägt die KI je Outfit einen passenden Anlass vor (bevorzugt aus der
  bekannten Liste, sonst keinen); er wird angezeigt und beim Speichern übernommen (Prompt `outfit-generator@2`).
- Auswertung einer Produktseite liegt jetzt gemeinsam in `src/lib/wardrobe/import-page.ts` (Link-Import und Lesezeichen).

## [0.4.0] – 2026-11-28
### Behoben
- Outfit-Generator und KI-Stylist stürzten auf dem Handy im Heimnetz (http://192.168.…:3000) ab: `crypto.randomUUID`
  gibt es nur über HTTPS/localhost. Neue Hilfsfunktion `randomId()` funktioniert überall.
### Geändert
- Entwicklungsserver erlaubt Zugriff aus dem Heimnetz (`allowedDevOrigins` in `next.config.ts`).

### Hinzugefügt
- **Einheitliche Produktfotos:** Beim Import wird geprüft, ob der Shop ein Foto des Teils einzeln auf Weiß liefert
  (Pixeltest + Bildanalyse mit Claude Haiku: Person? einzelnes Teil? vollständig sichtbar?). Wenn ja, wird es Hauptbild;
  sonst erzeugt Google Gemini aus der besten Vorlage ein Produktfoto auf Weiß (ca. 0,034 USD), Originalbilder bleiben
  erhalten. „Bilder vereinheitlichen“ in der Kleiderschrank-Übersicht macht das nachträglich (mit Kostenschätzung,
  bereits vereinheitlichte Teile werden übersprungen). Kacheln, Galerie und Collagen nutzen den neuen Token `photo` (Weiß).
- **Outfit am KI-Model:** In der Outfit-Detailansicht erzeugt Google Gemini ein Foto eines neutralen KI-Models (Mann/Frau),
  das das komplette Outfit trägt – auf Basis der Produktbilder. Privat gespeichert, als KI-Visualisierung gekennzeichnet,
  bei Änderungen am Outfit als veraltet markiert; Kosten zählen zum KI-Limit. Neue optionale Variable `GEMINI_API_KEY`.
- **Generator mit Model-Bildern:** Schalter „Direkt am Model zeigen“ (Standard an, mit Kostenanzeige). Jeder Vorschlag wird
  automatisch von einem KI-Model getragen, Umschalten zwischen Model und Collage. Bilder ungespeicherter Vorschläge liegen
  vorläufig unter `<user>/generated/` und werden beim Neu-Generieren/Verlassen gelöscht; beim Speichern wandert das Bild
  zum Outfit. Ratenlimit für Bilder auf 12/Minute, 60/Tag angehoben.
- Outfit-Kacheln (Meine Outfits, Startseite, „Outfits mit diesem Teil“) zeigen das KI-Model-Bild statt der Collage, sofern
  es zu den aktuellen Teilen passt; Kacheln im Hochformat 3:4.

## [0.3.1] – 2026-11-28
### Behoben
- Foto-Upload von iPhone-Fotos (HEIC) schlug mit Serverfehler fehl: Der Browser behielt die kleinere Datei (das HEIC)
  statt des umgewandelten JPEGs, und der Server kann HEVC-komprimiertes HEIC nicht lesen. HEIC wird jetzt im Browser immer
  in JPEG umgewandelt (Safari; Rückfall über `<img>`), sonst erscheint ein klarer Hinweis; der Server meldet
  nicht lesbare Bilder verständlich statt mit Fehler 500.
- Dialoge (u. a. „Teil löschen?“) blieben in Safari unsichtbar, nur der verschwommene Hintergrund erschien: Der
  Weichzeichner auf `::backdrop` entfällt; widersprüchliche Ränder bereinigt, lange Dialoge scrollen.
- Kleiderschrank-Übersicht zeigt lange Namen zweizeilig (vorher nur das Dashboard).
- KI-Analyse beim Import scheiterte mit „KI-Dienst nicht erreichbar“: Das Antwortschema hatte 24 nullable Felder, die Claude
  API erlaubt höchstens 16. Textfelder nutzen jetzt leere Texte, Konfidenzen „unknown“ (Prompt `item-analysis@2`).
  Neuer Test prüft alle KI-Schemata auf dieses Limit.
- Produktlink-Import: Bilder fehlten bei Shops, die in JSON-LD mehrere Bildgrößen im srcset-Format in ein Feld schreiben
  (z. B. walbusch.de) – die Adresse wurde als Ganzes abgerufen (404). Jetzt wird zerlegt und die größte Variante genommen.
- Produktlink-Import bei Produktgruppen: Statt der ersten Variante wird die zur verlinkten Artikelnummer bzw. Farbe im Link
  passende übernommen. Ist das nicht eindeutig, werden keine Farbe und keine Bilder fremder Varianten übernommen
  (stattdessen das Seitenbild).

 – 2026-11-28 – Phase 3: KI & Outfits
### Hinzugefügt
- Meine Outfits, Sammlungen, manueller Outfit-Editor (Antippen/Drag & Drop) mit Collage, Getragen/Wäsche, Bewertung, Feedback.
- Outfit-Generator (Claude) mit validierten Vorschlägen aus dem eigenen Schrank, Teile fixieren/tauschen.
- KI-Stylist mit Streaming, Gesprächsverlauf, Fotos, Produktlinks und geprüften Outfit-Vorschlägen (`/api/stylist`).
- Stilprofil inkl. Maße/Größen (Migration `20261128000005_style_profile_body.sql`) und gelernte Präferenzen.
- Detailansicht eines Teils: „Outfit zusammenstellen“ und „Outfits generieren“ mit diesem Teil.
### Geändert
- KI-Client: gemeinsame Vorprüfung `beginAiCall()` für strukturierte und gestreamte Aufrufe.
- „Outfit des Tages“ auf dem Dashboard ehrlich Phase 5 zugeordnet (mit Verweis auf den Generator).

 – 2026-11-28 – Ende-zu-Ende-Test Phase 1+2

### Behoben
- **Fehlende Tabellenrechte:** Neuere Supabase-Projekte geben Tabellen nicht mehr automatisch für die API-Rollen frei –
  jede Abfrage scheiterte mit „permission denied“. Neue Migration `20261128000004_role_grants.sql` vergibt die Rechte
  explizit (RLS bleibt maßgeblich; `anon` weiterhin ohne Zugriff). `db:verify` bildet dieses Verhalten jetzt nach und
  prüft die Rechte jeder Tabelle.
- Produktimport: Händler wurde übernommen, obwohl der Shop in `og:site_name` nur den Produktnamen liefert (bergzeit.de);
  jetzt Rückfall auf den Domainnamen.
- Duplizieren übernahm den Status des Originals (z. B. „In der Wäsche“); die Kopie startet jetzt als „Verfügbar“.
- Produktkarten zeigen lange Namen zweizeilig statt nach wenigen Zeichen abgeschnitten.

 – 2026-11-28 – Phase 2: Digitaler Kleiderschrank

### Hinzugefügt
- Kleiderschrank-Übersicht mit Produktkarten, Favoriten, Statusmenü, Mehrfachauswahl, Stapelbearbeitung und Nachladen.
- Suche (deutscher Volltext + Teilwort), kombinierbare Filter (Kategorie, Marke, Farbe, Material, Passform, Größe, Muster,
  Stil, Saison, Temperatur, Anlass, Formalität, Verfügbarkeit, Favoriten, Preis, Tags) und 9 Sortierungen.
- KI-Suche in natürlicher Sprache (übersetzt in geprüfte Filter).
- Detailansicht, Bearbeiten, Duplizieren, Archivieren, Löschen; Kategorienverwaltung.
- Hinzufügen per Produktlink (auch mehrere), Bildern, Screenshots und Kamera; Mehrfachimport mit Fortschritt.
- SSRF-geschützter Abruf externer Seiten; Extraktion aus JSON-LD, Open Graph und Microdata.
- Serverseitige Bildverarbeitung (Metadaten-Entfernung, Varianten, Wahrnehmungs-Hash) und Hintergrundentfernung im Browser.
- KI-Analyse von Kleidungsstücken (Claude Haiku 5.5) mit Konfidenz je Feld, Cache, Kosten- und Ratenlimit, Protokollierung.
- Duplikaterkennung (Produktlink, Marke/Modell, Namensähnlichkeit, Farbe, Bildähnlichkeit).
- Migration `20261128000003_wardrobe_functions.sql` (Duplikatsuche, Filter-Facetten).
- Live-Test für den Produktimport (`npm run test:live`).

### Geändert
- Produktlink-Import bricht ab, wenn eine Seite keine Produktdaten liefert (z. B. Weiterleitung auf eine Kategorieseite),
  statt den Seitentitel als Produktnamen zu übernehmen.
- TypeScript-Ziel auf ES2022; Vitest läuft sequentiell.

## [0.1.0] – 2026-11-28 – Phase 1: Technische Grundlage

### Hinzugefügt
- Next.js-16.4-Projekt (App Router, TypeScript, Tailwind CSS 4), Vitest, ESLint.
- Datenbankschema mit 29 Tabellen, Row Level Security, zusammengesetzten Fremdschlüsseln, Triggern
  (Registrierung, Volltextsuche, Statusverlauf, Tragezähler), privatem Storage-Bucket und 51 Systemkategorien.
- Migrationsprüfung ohne Docker (`npm run db:verify`, PGlite) mit 21 Sicherheits- und Funktionstests.
- Supabase-Auth: Registrierung, Anmeldung, Abmeldung, Passwort-Reset, E-Mail-Bestätigung (token_hash und PKCE).
- Proxy mit Session-Refresh und Zugriffsschutz; Einrichtungsseite bei fehlender Konfiguration.
- Designsystem (Cremeweiß/Anthrazit, Cormorant Garamond + Geist, Light/Dark/System) und Basiskomponenten.
- App-Shell: Desktop-Seitenleiste, mobile Tab-Leiste, „Mehr“-Menü, iOS Safe Areas.
- Dashboard mit echten Abfragen (Kennzahlen, zuletzt hinzugefügt, Outfits, Favoriten, geplant, selten getragen).
- Einstellungen: Profilname, Designmodus, KI-Kostenlimit mit Monatsübersicht, Datenexport (JSON), Account-Löschung.
- PWA: Manifest, App-Icons, Service Worker (Offline-Fallback, kein Caching privater API-Daten), Offline-Seite.
- KI-Grundgerüst: Modellwahl je Aufgabe, Preistabelle, Kostenschätzung, Kostenlimit-Prüfung.
- Platzhalterseiten für alle späteren Bereiche, eindeutig als „noch nicht verfügbar“ gekennzeichnet.
- Dokumentation: CLAUDE.md, README, Architektur, Datenbank, Designsystem, KI-System, Sicherheit, Deployment, Roadmap.
