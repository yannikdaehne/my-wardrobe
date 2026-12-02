# KI-System

Stand Phase 3: Zentraler Client (`src/lib/ai/client.ts`) mit `beginAiCall()` (Anmeldung, Konfiguration, Kostenlimit,
Ratenlimit), Structured Outputs (Zod) und Protokollierung (`logUsage`). Genutzt von: Kleidungsanalyse (`item-analysis.ts`),
KI-Suche (`search.ts`), Outfit-Generator (`outfit-generator.ts`), Lernen aus Feedback (`feedback-learning.ts`) und
KI-Stylist (`stylist.ts`). Alle Prompts liegen versioniert in `src/lib/ai/prompts/`.

### Outfit-Generator (Phase 3)
- Vorfilter in der App (`lib/outfits/generator.ts → prefilter`): nur verfügbare, nicht ausgeschlossene Teile; Temperatur,
  Formalität (±2) und zu meidende Farben; Unbekanntes bleibt drin. Max. 40 Kandidaten je Slot (`limitPerSlot`).
- Fehlen Oberteile, Hosen oder Schuhe, gibt es **keinen** kostenpflichtigen Aufruf, sondern eine ehrliche Meldung.
- Katalog mit Kurz-IDs (`lib/outfits/catalog.ts`); Stilprofil, gelernte Präferenzen und abgelehnte Kombinationen als
  eigener Block; Katalogblock mit `cache_control` (Prompt-Caching beim „Teil tauschen“).
- Validierung (`validateGenerated`): unbekannte IDs, fehlende fixierte/enthaltene ausgeschlossene Teile, unvollständige
  Outfits und Dubletten werden verworfen; sind alle ungültig, folgt genau eine Neugenerierung mit Fehlerhinweis.
- Slots stammen aus den Kategorien in der Datenbank, nicht aus der KI-Antwort.

### KI-Stylist (Phase 3)
- `POST /api/stylist` (Same-Origin, angemeldet) streamt NDJSON-Ereignisse: `session`, `text`, `status`, `outfit`, `error`, `done`.
- Claude Opus 5.5 mit Streaming, adaptivem Denken, `effort: medium`, max. 6 Werkzeugrunden; jede Runde wird in `ai_usage`
  protokolliert. Kontext (Katalog + Stilprofil) als erste, gecachte Nachricht; die letzten 20 Nachrichten als Verlauf.
- Werkzeuge (nur lesend, `strict: true`, Eingaben zusätzlich mit Zod geprüft): `show_outfit` (prüft Kurz-IDs und
  Vollständigkeit, zeigt Collage mit Speichern-Knopf), `get_item_details`, `list_saved_outfits`, `analyze_product_link`
  (nur Links, die der Nutzer selbst geschickt hat; SSRF-geschützter Abruf; Inhalte als Daten markiert).
- Bilder: max. 3 pro Nachricht, im Browser auf 1600 px verkleinert, JPEG/PNG/WebP; werden **nicht** gespeichert.
- Der Stylist speichert oder ändert nichts selbst; Outfits speichert der Nutzer per Klick (`source = stylist`).
- Bewusst nicht aktiviert: serverseitige Refusal-Fallbacks auf ein anderes Modell (eine Ablehnung wird als kurzer Hinweis
  angezeigt). Kann bei Bedarf über `fallbacks` ergänzt werden.

### Outfit am KI-Model (Google Gemini)
- Claude erzeugt keine Bilder; dafür wird Google Gemini („Nano Banana 2.1“, `gemini-nano-banana-2.1`, überschreibbar per
  `AI_MODEL_IMAGE`) über die REST-Interactions-API genutzt (`src/lib/ai/image/gemini.ts`, kein zusätzliches Paket).
- Ablauf (`src/lib/ai/outfit-visualization.ts`): `beginImageCall()` (Schlüssel, Kostenlimit, Ratenlimit 3/min, 40/Tag) →
  Anzeige-Bild je Teil (max. 10, auf 1024 px JPEG ohne Metadaten) → Auftrag (`lib/outfits/visualization.ts`, Englisch,
  Teile von außen nach innen, Nutzertexte bereinigt, „nur das gelistete Teil aus dem Referenzbild übernehmen, keine
  Personen/Gesichter kopieren, nichts hinzufügen“) → Ergebnis mit sharp neu kodiert → privat gespeichert unter
  `<user>/outfits/<outfit>/model-<uuid>.jpg`, Verweis in `outfits.ai_metadata.visualization`.
- Kosten pro Bild (`imagePricing` in `pricing.ts`) zählen zum selben Monatslimit; Protokoll mit `provider = google`.
- Kennzeichnung in der Oberfläche als „KI-generierte Visualisierung“; Google versieht Bilder mit einem SynthID-Wasserzeichen.
  Ändert sich das Outfit, wird das Bild als veraltet markiert. Datenschutz: Die Produktbilder werden an Google übermittelt,
  keine Fotos des Nutzers. Model laut Stilprofil (`modelAppearanceText` in `src/lib/style/personal.ts`): Altersgruppe,
  Größe, Körperbau, Hautton, Haare, Bart – stets ein erfundener, nicht identifizierbarer Mensch; Mann/Frau aus der Mode-Abteilung voreingestellt.
- Antwortformat wird tolerant ausgewertet (`gemini-response.ts`, unit-getestet), da Google das Format mehrfach geändert hat.
- Im Outfit-Generator optional automatisch pro Vorschlag („Direkt am Model zeigen“): Bilder ungespeicherter Vorschläge
  vorläufig unter `<user>/generated/`, beim Speichern per `storage.move` ins Outfit übernommen, sonst beim Neu-Generieren
  bzw. Verlassen der Seite gelöscht (bei Browserabsturz bleiben sie liegen – wie bei Import-Zwischenbildern).

### Einheitliche Produktfotos (Claude Haiku + Google Gemini)
- `src/lib/images/product-photo.ts` (rein, getestet): Weißanteil am Bildrand (≥ 90 % mit RGB ≥ 242 = weiß) und Auswahl.
- `src/lib/ai/product-photo.ts`: Bildanalyse aller Kandidaten in einem Haiku-Aufruf (`photo_classification`: Person,
  einzelnes Teil, vollständig sichtbar). Fertig ist ein Bild nur bei Weiß + keine Person + einzeln + vollständig; ohne
  Analyse wird nichts als fertig angenommen. Sonst Gemini-Erzeugung (`product_photo`) aus der Vorlage (vollständig
  sichtbar > ohne Person > freigestellt), Auftrag: nur dieses Teil, ohne Person/Puppe/Bügel, reinweißer Hintergrund,
  exakte Farbe/Struktur/Details, nichts hinzufügen.
- Import (`import-service.ts`): Ergebnis steht an erster Stelle (= vorausgewähltes Hauptbild), Hinweis in der Importkarte.
- Bestand (`wardrobe/unify-photos.ts`, Aktion `unifyItemPhotos`, 3 Teile pro Aufruf): Status in
  `clothing_items.ai_metadata.productPhoto` → keine doppelten Kosten.
- Grenzen: Ist die Vorlage schlecht (Screenshot, Ausschnitt, sehr unscharf), kann das erzeugte Foto Details abweichend
  darstellen – die Originalbilder bleiben daher immer erhalten und lassen sich in der Galerie wieder als Hauptbild wählen.

### Lernen aus Feedback
- „Gefällt mir/Eher nicht“ speichert `outfit_feedback` (Ablehnungen zusätzlich als `rejected_combinations`, die der
  Generator ausschließt). „Aus Feedback lernen“ (Haiku) leitet höchstens 6 Präferenzen ab, aktualisiert bestehende statt
  Dubletten anzulegen und überschreibt keine vom Nutzer bearbeiteten Einträge.

### Umgesetzte Bausteine
- `generateStructured()` – `client.messages.parse()` mit `zodOutputFormat`, `output_config.effort` (Standard `low`),
  Behandlung von `refusal`/`max_tokens`, eine kontrollierte Neugenerierung, typisierte SDK-Fehler → `AiError`.
- Kategorien werden als Kurz-Kürzel (`c12 = Hosen > Chinos`) übergeben und serverseitig auf UUIDs abgebildet.
- Konfidenz je Feld (`confirmed`/`likely`/`guess`) → in der Oberfläche als „erkannt“/„vermutet“ markiert und in
  `clothing_items.ai_metadata.confidence` gespeichert.
- Cache: `analysis_cache` mit SHA-256 über Prompt-Version, Kategorienliste, Bild und Produktdaten (90 Tage).
- Ohne KI (kein Schlüssel, Limit erreicht, Fehler) funktioniert der Import weiter: Produktdaten werden ohne Vermutungen
  übernommen, der Nutzer ergänzt den Rest.

## Anbieter & Modelle
Anthropic Claude API über das offizielle SDK `@anthropic-ai/sdk` – ausschließlich serverseitig
(`ANTHROPIC_API_KEY` nur in `env.server.ts`).

| Stufe | Standardmodell | Aufgaben | Preis (USD / 1 Mio. Tokens, Ein/Aus) |
|---|---|---|---|
| `extraction` | `claude-haiku-5-5` | Bildanalyse, Produktseiten-Extraktion, Kategorisierung, Duplikatabgleich, Suchanfragen interpretieren, Feedback auswerten | 0,10 / 0,50 |
| `reasoning` | `claude-opus-5-5` | Outfit-Generator, Stylist-Chat, Shopping-Analyse, Kaufberatung, Packlisten, Statistik-Auswertung | 4 / 20 |

Konfiguration: `src/lib/ai/models.ts` (Zuordnung) und `src/lib/ai/pricing.ts` (Preise). Überschreibbar per
`AI_MODEL_EXTRACTION` / `AI_MODEL_REASONING`. Mögliche günstigere Alternative für den Stylisten:
`claude-sonnet-5-5` (2 / 10) – Umstellung nur nach Qualitätsvergleich und auf Wunsch des Nutzers.

API-Hinweise für diese Modelle (für die Umsetzung in Phase 2/3):
- Thinking adaptiv (`thinking: {type: "adaptive"}`), Tiefe über `output_config.effort`; bei Opus 5.5 ist
  der Standard `medium` – explizit setzen. `budget_tokens`/`disabled` werden abgelehnt.
- Erzwungenes `tool_choice` (`any`/`tool`) ist bei Opus 5.5 nicht erlaubt → `auto` + `strict: true` oder
  Structured Outputs (`output_config.format`, `client.messages.parse()`).
- Keine Assistant-Prefills; Streaming für lange Antworten (Stylist).
- `stop_reason === "refusal"` immer behandeln; serverseitige Fallbacks (`fallbacks: "default"`) für Opus vorsehen.
- Prompt-Caching: stabiler Systemprompt + Kleiderschrank-Kontext vorne, variable Anfrage hinten.

## Geplanter Ablauf einer KI-Anfrage (verbindlich für alle Funktionen)
1. **Authentifizierung** – `requireUser()`.
2. **Rate Limit** – max. Anfragen pro Minute/Stunde je Funktion (DB-basiert über `ai_usage`).
3. **Kostenlimit** – `assertAiBudget()`; bei Überschreitung keine Anfrage, verständliche Meldung.
4. **Cache** – `analysis_cache` (z. B. normalisierte Produkt-URL, Bild-Hash) vor jeder Analyse prüfen.
5. **Kontextauswahl** – nur relevante Daten (siehe unten).
6. **Aufruf** mit zentral gespeichertem Systemprompt (`src/lib/ai/prompts/*.ts`, versioniert).
7. **Validierung** – Zod-Schema; referenzierte IDs prüfen: existiert, gehört dem Nutzer, verfügbar, erfüllt
   Kriterien, Pflicht-Slots (Oberteil/Hose bzw. Einteiler/Schuhe) vorhanden. Bei Fehlern: eine automatische
   Neugenerierung mit Fehlerhinweis, danach kontrollierte Fehlermeldung.
8. **Protokoll** – Tokens, Modell, geschätzte Kosten, Status in `ai_usage` (Secret-Key-Client).

## Kontextverwaltung
Der Kleiderschrank wird nicht vollständig und unstrukturiert übergeben:
- **Kompakter Katalog:** pro Teil eine Zeile mit Kurz-ID, Kategorie, Farbe, Material, Stil, Formalität, Saison,
  Temperaturbereich, Status – keine Bilder, keine langen Beschreibungen.
- **Vorfilter in SQL** nach Anfragekriterien (Verfügbarkeit, Saison/Temperatur, Formalität, Kategorie,
  ausgeschlossene Teile/Farben), bei Bedarf Volltextsuche.
- **Kurz-IDs** (z. B. `i12`) im Prompt, serverseitig auf UUIDs abgebildet → weniger Tokens, keine erfundenen UUIDs.
- **Stilprofil + aktive gelernte Präferenzen** als kurzer Block; abgelehnte Kombinationen als Ausschlussliste.
- Große Schränke: Kandidaten je Slot begrenzen (z. B. 40 Oberteile), priorisiert nach Passung/Favoriten/Seltenheit.

## Schutz vor Prompt-Injection
- Externe Inhalte (Produktseiten, Beschreibungen, Bildtexte) werden als **Daten** in klar abgegrenzten Blöcken
  übergeben; der Systemprompt weist an, darin enthaltene Anweisungen zu ignorieren.
- Für Datenänderungen (Teile hinzufügen, Outfits speichern, Wunschliste) nutzt der Stylist nur definierte Tools;
  jede Ausführung wird serverseitig validiert und erfordert den ausdrücklichen Wunsch des Nutzers.
- KI-Ausgaben werden nie als HTML gerendert, nie als SQL/URL ungeprüft verwendet.

## Ehrlichkeitsregeln (in jedem Systemprompt)
- Nur vorhandene Kleidungsstücke verwenden; Fehlendes nur als **optionaler Kaufvorschlag** kennzeichnen.
- Zwischen sicher erkannten Eigenschaften und Vermutungen unterscheiden (`ai_metadata.fields[feld].confidence`).
- Keine erfundenen Produkte, Preise, Links, Verfügbarkeiten. Ohne aktuelle Produktsuche transparent darauf hinweisen.
- Kompatibilitätswerte (0–100) mit Begründung; keine vorgetäuschte Genauigkeit.
- „Zusätzliche Kombinationen“ werden **algorithmisch** aus tatsächlich kompatiblen Teilen berechnet, nicht geschätzt.

## Kompatibilitätsbewertung (Phase 4)
Ohne KI, in `src/lib/shopping/compatibility.ts` (unit-getestet). Zwei Teile „passen“, wenn die Farben harmonieren
(neutrale Farben zu allem, bunte nur Ton in Ton bzw. innerhalb einer Farbfamilie), die Formalität höchstens eine Stufe
auseinanderliegt und sie eine gemeinsame Jahreszeit haben; unbekannte Angaben schränken nicht ein, werden aber als
Unsicherheit angezeigt. Gezählt werden vollständige Outfits mit dem neuen Teil (Oberteil + Hose + Schuhe bzw. Anzug +
Schuhe; bei Jacken/Accessoires: bestehende Grund-Outfits, die das Teil ergänzt). Punkte: Kombinierbarkeit bis 65
(Wurzel-Skala, ab 30 Outfits voll), keine Dopplung bis 35 (gleiche Kategorie und Farbe: 1 ähnliches Teil → 20,
2 → 8, mehr → 0). Ohne Kategorie: „nicht bewertbar“ statt einer Zahl. Die Bewertung wird beim Speichern
serverseitig neu berechnet (Client-Werte werden nicht übernommen) und kann jederzeit aktualisiert werden.

## Kleiderschrank-Analyse und Kaufempfehlungen (Phase 4)
Ebenfalls ohne KI (`src/lib/shopping/analysis.ts`). Empfohlen werden **Arten** von Teilen, keine Produkte: Für gedachte
Teile (Oberteil, Strick, Hose, Schuhe, Jacke × neutrale Farben × die zwei häufigsten Formalitätsstufen im Schrank) wird
mit derselben Passungsregel gezählt, wie viele neue vollständige Outfits sie ermöglichen (Jacken: zu wie vielen
vorhandenen Outfits sie passen). Rang = Outfits ÷ (1 + vorhandene Teile gleicher Art und Farbe); zuerst ein Vorschlag je
Bereich. Fehlt ein Grundbereich ganz (keine Schuhe usw.), wird er ohne Zahl genannt. Ausgeblendete und auf die
Wunschliste übernommene Empfehlungen werden in `shopping_recommendations` gespeichert und nicht erneut gezeigt.

## Outfit zusammenstellen (`outfit_shopping`, `outfit_shopping_search`)
0–4 eigene Teile (0 = ganz neues, vollständiges Outfit), optionale freie Beschreibung `<wunsch>` (gesäubert, max. 300 Zeichen; hat bei Widerspruch Vorrang vor dem Stilprofil, ändert aber keine festen Regeln), optional Budget (EUR für alle neuen Teile; je Teil `maxPrice`, Summe geprüft). Schritte (Prompt `outfit-shop@4`, `src/lib/ai/outfit-shop.ts`):
1. **Planen** – Opus, strukturierte Ausgabe (`outfitPlanSchema`): 2–5 neue Teile mit Art (nur bekannte Arten oder
   „other“), Farbe, Details, Begründung und Suchbegriffen. Eingaben: das gewählte Teil (aus der DB), Jahreszeit,
   Beschreibung, Stilprofil, Liste des Besitzes (damit nichts Vorhandenes vorgeschlagen wird). Fachliche Prüfung
   (`validatePlan`): kein Teil im Bereich des gewählten Teils, keine doppelten Bereiche (außer Accessoires), keine
   unbeliebten Farben; sonst ein kontrollierter zweiter Versuch.
2. **Suchen** – Haiku + Websuche, eine gemeinsame Suche für alle Teile (höchstens 8 Websuchen, Tool `report_outfit`);
   eigener Schritt nach dem Plan, damit die Seite den Plan sofort zeigt. (Parallele Suchen je Teil wurden getestet:
   schneller, aber zu wenige geprüfte Treffer bzw. doppelte Kosten – verworfen.) Übernommen werden nur Links, die in den
   Suchergebnissen vorkamen (`matchSearchUrl`), höchstens 3 je Teil; Preise nur laut Suchergebnis.
3. **Bild** – `outfit_visualization` (Gemini): eigenes Teil mit Foto, neue Teile mit dem Produktfoto des ersten
   abrufbaren Treffers (SSRF-geschützt geladen, nur als Vorlage, nicht gespeichert), sonst nach Beschreibung. Alle
   Angaben stammen aus dem gespeicherten Ergebnis, nicht vom Client. Ablage `<user>/shopping/outfit-<uuid>.jpg`.
**Prüfung der Treffer** (ohne KI, `src/lib/shopping/stock.ts`, `verify-products.ts`): jede Produktseite wird abgerufen
(SSRF-geschützt, 6 parallel); JSON-LD (Product/ProductGroup/Offer, auch AggregateOffer, @graph, hasVariant) bzw. das
Shopify-Produkt-JSON liefern Lieferbarkeit je Größe. Verworfen: ausverkauft, 404/410, Weiterleitung auf Nicht-Produktseite,
Größe aus dem Stilprofil nicht lieferbar. **Seit 2026-12-01 streng** (`src/lib/shopping/product-page.ts`, unit-getestet und
gegen echte Seiten geprüft): Such-, Kategorie-, Marken- und Listenadressen werden ohne Abruf verworfen (`?q=`, `/suche`,
`/c/`, `/collections/…` ohne Produkt, `/herren/…`-Bereichsseiten …); eine geladene Seite ohne Produktdaten gilt als „keine
Produktseite“ (Liste in JSON-LD oder gar keine Produkthinweise); **nicht prüfbare Shops (Bot-Schutz) werden nicht mehr
angezeigt**. Herren/Damen wird aus Zielgruppe (JSON-LD), Adresse, Produktname, Brotkrumen und Seitentitel erkannt; Artikel
der falschen Abteilung fallen weg (Unisex und Unbekanntes bleiben). Angezeigt werden Name, Preis und Bild laut Produktseite.
Die Gründe für Aussortiertes stehen unter den Treffern. Prompt-Version im Cache-Schlüssel: Ergebnisse älterer Versionen
gelten nicht mehr.
**Kein Vorschlag ohne Kauflink (seit 2026-12-02):** Bleibt ein Teil nach der gemeinsamen Suche ohne geprüftes Produkt, folgt
für bis zu 4 solcher Teile parallel eine gezielte Nachsuche wie bei „Passendes Teil finden“ (`searchPiece`, Art und
Beschreibung aus dem Plan, ohne Vorschaubilder; je Teil ca. 0,05 USD). Findet auch sie nichts, fällt das Teil aus dem
Outfit (`keepPiecesWithProducts`, Hinweis „Nicht im Outfit …“). Kategorie- und Suchseiten unter den Treffern werden
abgerufen; ihre Produktlinks (JSON-LD-ItemList bzw. Links derselben Seite, `listingProductUrls`) werden einzeln geprüft
und übernommen, wenn der Produktname zum gesuchten Teil passt (`pieceKeywords`/`nameMatchesPiece`, Synonyme wie
Stiefel/Boots). Der Plan-Prompt verlangt gängige, breit erhältliche Teile.
Kosten ca. 0,15 USD gesamt, mit Nachsuche bis ca. 0,35 USD; Ratenlimit je 3/Minute, 20/Tag. Ergebnis 7 Tage in `analysis_cache` (`outfit_shopping`), Schlüssel
aus Teil, Anlass, Jahreszeit und Profil.

## Capsule Wardrobe (`capsule_wardrobe`)
Ersetzt die frühere Grundgarderobe („Was dir fehlt“, Regel-Liste mit `capsule_tuning`). Je Saison (Herbst/Winter,
Frühling/Sommer) und wählbarer Größe (Kompakt ca. 20, Standard ca. 30, Groß ca. 40 Teile; Accessoires extra, höchstens 5)
stellt **Claude Opus** (`effort: medium`) aus dem Schrank eine stimmige Capsule zusammen (`src/lib/ai/capsule-wardrobe.ts`,
Prompt `capsule-wardrobe@1`): Farbpalette (2–4 Grundfarben, bis 3 Akzente), Auswahl vorhandener Teile mit Rolle, wenige
fehlende Teile (Art aus `TYPE_INFO`, Farbe aus der Farbliste, Grund, Priorität 1–3) und ein kurzes Konzept.
Eingabe: Stilprofil-Zeilen und Katalog mit Kurz-IDs (nur Teile der Saison bzw. ohne Saisonangabe, je Bereich höchstens
45 – Favoriten und oft getragene zuerst). Geprüft (`src/lib/shopping/capsule-wardrobe.ts`, unit-getestet): nur IDs aus dem
Katalog, keine Dopplungen, keine Teile einer anderen Saison, Farben aus der Liste und nicht unbeliebt, Höchstzahl fehlender
Teile, Größe in der Toleranz (bei kleinem Schrank darf sie kleiner bleiben), mindestens 3 Oberteile, 2 Hosen, 2 Paar Schuhe.
Bei Fehlern ein zweiter Versuch mit Hinweis. **Outfit-Zahlen rechnet die App** (heute, mit allen fehlenden Teilen, je
fehlendem Teil). Gespeichert in `analysis_cache` (feature `capsule_wardrobe`, Schlüssel `cold`/`warm`) mit Fingerabdruck von
Profil und Schrank → Hinweis „neu erstellen“, wenn sich etwas geändert hat. Ratenlimit 2/min, 10/Tag; Kosten ca. 0,05–0,15 USD.
„Finden“ belegt „Passendes Teil finden“ mit Art und Bezeichnung vor (nur Vorbelegung, die Suche startet der Nutzer).
**Beispielbilder** (`capsule_image`, `src/lib/ai/capsule-images.ts`): direkt nach dem Erstellen erzeugt Google Gemini je
fehlendem Teil ein freigestelltes Produktfoto nur aus Text (Bezeichnung, Art, Farbe, Abteilung; ohne Marken, Personen,
Text – Prompt in `exampleImagePrompt`, unit-getestet), 6 parallel, ca. 0,034 USD je Bild. Gekennzeichnet als
„Beispiel (KI)“. Ablage `<user>/capsule/<saison>-<uuid>.jpg` (Pfad im gespeicherten Ergebnis); wird die Capsule inzwischen
neu erstellt, werden die Bilder verworfen; beim Neu-Erstellen werden die alten gelöscht. Fehlende Bilder per Knopf
nachholbar. Ratenlimit 14/min, 60/Tag.

## Produktsuche (Phase 4)
Vom Nutzer freigegeben (2026-11-28): **Claude-Websuche** (`web_search_20250305`, Server-Tool) mit Claude Haiku 5.5,
`src/lib/ai/product-search.ts`. Ablauf: Anfrage wird serverseitig aus geprüften Feldern gebaut (Kategorie, Farbe,
Formalität, max. Preis, kurze Beschreibung ≤ 120 Zeichen) → bis zu 4 Suchen (Standort DE) → Claude meldet Treffer über
das strikte Tool `report_products` → **nur Links, die in den `web_search_tool_result`-Blöcken vorkamen**, werden
übernommen (Host ohne www + Pfad; es gilt die URL aus dem Suchergebnis), Rest wird verworfen und gezählt. Preise sind
„laut Suche“ und ungeprüft; „Prüfen“ öffnet die Kaufberatung, die die Produktseite selbst importiert. Kosten: 0,01 USD
je Suche (`WEB_SEARCH_USD_PER_REQUEST`) + Tokens, gemessen 0,02–0,04 USD je Suchvorgang; eigenes Ratenlimit 4/min,
40/Tag. Seit `product-search@3` geht ein getrennter `<profil>`-Block mit (`shoppingContext`: Altersgruppe, Körperbau,
Passform, Größen, Arbeitsalltag, Hobbys, Preisniveau, Kaufkriterien, Marken/Shops, unbeliebte Farben); die Abteilung
(Herren/Damen) steht in der Anfrage. Die Websuche muss in der Claude Console für die Organisation erlaubt sein (sonst verständliche Fehlermeldung).

## Produktkatalog zuerst (Händler-Feeds)
„Passendes Teil finden“ und der Outfit-Assistent fragen vor der Websuche den Katalog ab (`src/lib/db/catalog.ts`,
`search_catalog`). Die Anfrage baut der Server aus festen Begriffen je Art (`TYPE_TERMS`, z. B. Loafer → loafer,
mokassin) und bereinigten Wörtern aus Farbe/Beschreibung/Wunsch (`src/lib/catalog/query.ts`, nur Buchstaben/Ziffern –
keine tsquery-Operatoren). Treffer, die auch zur Beschreibung passen, stehen vorn; reichen sie (Teil: 3, Outfit-Teil: 2),
entfällt die Websuche für dieses Teil. Preise, Größen und Lieferbarkeit stammen aus dem Feed des Händlers (täglich),
nicht von der KI; es gibt dafür keinen KI-Aufruf und keine Kosten. Die KI wählt im Outfit die Teile (Planung), der
Katalog liefert die Produkte.

## Kostenschätzung (grob, typische Nutzung)
| Vorgang | Modell | ca. Kosten |
|---|---|---|
| Bildanalyse eines Kleidungsstücks | Haiku 5.5 | < 0,001 USD |
| Produktlink-Import | Haiku 5.5 | < 0,002 USD |
| Outfit-Generierung (5 Outfits, 150 Teile im Kontext) | Opus 5.5 | ca. 0,03–0,08 USD |
| Stylist-Nachricht | Opus 5.5 | ca. 0,02–0,06 USD |
| Produktsuche (bis 4 Websuchen) | Haiku 5.5 + Websuche | ca. 0,02–0,04 USD |
Standard-Limit: **10 USD/Monat**, in den Einstellungen änderbar. Die Werte sind Schätzungen; maßgeblich ist die
Abrechnung in der Anthropic Console.
