# Changelog

Format angelehnt an [Keep a Changelog](https://keepachangelog.com/de/1.1.0/).

## [Unveröffentlicht] – Capsule Wardrobe
### Neu
- **Damenmode gleichwertig:** neue Systemkategorien (Migration 0009, nur lokal geprüft): Hauptbereich „Kleider und
  Jumpsuits“, dazu Blusen, Tops, Röcke, Leggings, Pumps, Ballerinas, Stiefeletten, Mules und Sandaletten; „Hosen“ heißt
  jetzt „Hosen und Röcke“. Die Foto-Erkennung nutzt sie automatisch. Outfit-Assistent, Capsule und „Passendes Teil
  finden“ kennen die neuen Arten – Herren bekommen reine Damenarten nicht angeboten, bei Damenmode stehen sie vorn.
  Neue Größe „Kleider und Röcke“ im Stilprofil. Outfit-Generator und KI-Stylist sind nicht mehr auf Herrenmode
  festgelegt (`outfit-generator@3`, `stylist@2`, `outfit-shop@12`, `capsule-wardrobe@2`, `piece-search@7`,
  `product-search@4`). Ohne Angabe im Stilprofil gilt „Damen- oder Herrenmode“ statt bisher „Herrenmode“.
  Startseite: Beispiel-Outfit umschaltbar Damen/Herren (sechs weitere KI-Bilder).
- **Öffentliche Startseite** für Besucher ohne Anmeldung: Unter `/` (und `/info`) stellt sich die App vor – Funktionen,
  Ablauf, Datenschutz und Partnerlinks, „Konto erstellen“/„Anmelden“, Links zu Impressum und Datenschutz. Angemeldete
  Nutzer sehen unter `/` wie bisher die Übersicht. Keine erfundenen Zahlen. Das Beispiel-Outfit zeigt sechs
  KI-erzeugte Produktbilder (Gemini, einmalig, `public/landing/`, ohne Marken oder Personen).
- **Impressum und Datenschutzerklärung** (`/impressum`, `/datenschutz`), ohne Anmeldung erreichbar und verlinkt auf
  Anmelde-/Registrierungsseite, in den Einstellungen und unter „Mehr“. Anbieterangaben kommen aus `LEGAL_NAME`,
  `LEGAL_STREET`, `LEGAL_CITY`, `LEGAL_EMAIL` (optional `LEGAL_PHONE`, `LEGAL_COUNTRY`); fehlen sie, zeigen die Seiten
  einen deutlichen Hinweis. Die Datenschutzerklärung beschreibt die tatsächlichen Datenflüsse (Supabase, Vercel,
  Anthropic, Google Gemini, Open-Meteo, IMG.LY, Shops, Partnerlinks).
- **Produktkatalog aus Händler-Feeds (Grundgerüst, noch ohne echte Feeds).** Tabellen `catalog_feeds` und
  `catalog_products` (Migration 0008, nur lokal geprüft), täglicher Import `/api/cron/catalog` (Vercel Cron 04:00 UTC)
  für die in `CATALOG_FEEDS` hinterlegten Feeds: CSV (Komma/Tab/Pipe/Semikolon) oder JSON Lines, gzip, Spaltennamen von
  Awin (Standard- und Google-Format) und anderen Netzwerken; nur Mode für Erwachsene, Größenvarianten zusammengefasst,
  nur https-Links; nicht mehr enthaltene Artikel werden entfernt, Feeds älter als 48 Stunden nicht angezeigt.
- **Katalog zuerst:** „Passendes Teil finden“ und der Outfit-Assistent suchen zuerst im Katalog (Volltextsuche mit
  engen Begriffen je Art, Abteilung, Preisgrenze, Größe laut Feed). Reichen die passenden Treffer (Teil: 3, je
  Outfit-Teil: 2), entfällt die Websuche für dieses Teil – schneller und ohne KI-Kosten. Sonst ergänzt die Websuche wie
  bisher. Partnerlinks sind als „Partnerlink“ gekennzeichnet (`rel="sponsored"`); Merken und „Prüfen“ nutzen die
  Produktseite ohne Tracking. Ohne Feeds oder ohne Migration verhält sich alles wie vorher.
### Geändert
- **Outfit: kein Teil ohne Kauflink.** Findet die gemeinsame Produktsuche für ein geplantes Teil nichts Geprüftes,
  sucht die App dieses Teil gezielt einzeln nach (bis zu 4 Teile parallel, je ca. 0,05 USD). Bleibt es ohne Produkt,
  wird es nicht mehr vorgeschlagen; ein Hinweis nennt es. Die Planung bevorzugt gängige, breit erhältliche Teile
  (`outfit-shop@11`).
- **Kategorieseiten werden genutzt statt nur verworfen:** Liefert die Websuche eine Kategorie- oder Suchseite, liest die
  App daraus die Produktlinks (strukturierte Daten bzw. Links derselben Seite) und prüft bis zu 3–4 davon einzeln;
  übernommen werden nur Produkte, deren Name zum gesuchten Teil passt (mit Synonymen, genauere Namen zuerst). Gilt
  für „Passendes Teil finden“ und den Outfit-Assistenten. Funktioniert bei Shops, die ihre Listen serverseitig
  ausliefern (z. B. Bergzeit), nicht bei solchen, die sie erst im Browser laden.
- **Shopping-Assistent übersichtlicher:** Startseite `/shopping` mit Kacheln in zwei Gruppen – „Kaufen“ (Outfit
  zusammenstellen, Passendes Teil finden, Lohnt sich dieser Kauf?) und „Planen“ (Capsule Wardrobe mit Fortschritt,
  Schrank-Check mit Outfit-Zahl). Jedes Werkzeug hat eine eigene Seite (`/shopping/outfit`, `/piece`, `/check`, `/capsule`,
  `/analysis`) mit Zurück-Link; doppelte Überschriften entfallen. „Finden“ in der Capsule öffnet die Teil-Suche vorbelegt
  (`/shopping/piece?type=…&wish=…`). Alte Links (`/shopping?anchor=`, `?check=`) werden weitergeleitet.
- **Capsule übersichtlicher:** kompakter Kopf (Farbpunkte der Palette mit Konzept in einer Zeile, Fortschrittsbalken mit
  Outfit-Zahlen), Filter „Fehlt · Vorhanden · Alle“ über einem einzigen Raster (fehlende Teile nach Priorität, sonst nach
  Bereich; jedes Teil nur einmal). Ein Tipp auf ein fehlendes Teil öffnet ein Fenster mit großem Beispielbild, Begründung,
  „Merken“ und „Passend finden“. Konzept und Palette, Neu erstellen und Beispielbilder im Menü ⋯.
### Behoben
- Datenschutzerklärung: Speicherort der Datenbank korrigiert (Supabase-Region eu-west-1, Irland – nicht Frankfurt).
- **„Neues Outfit erstellen“ / „Vorschläge finden“ reagierten nach dem Tippen erst beim zweiten Klick:** Die kurze
  Nachschau nach gespeicherten Ergebnissen sperrte den Knopf genau in dem Moment, in dem man ihn anklickte.
- **Falsche Produktvorschläge** (Passendes Teil finden, Outfit-Assistent): Such- und Kategorieseiten werden an der Adresse
  und am Seiteninhalt erkannt und verworfen; Shops, die keine Prüfung zulassen, werden nicht mehr angezeigt; Artikel der
  falschen Abteilung (Damen statt Herren und umgekehrt) fallen weg. Name, Preis und Bild kommen von der Produktseite.
  Prompts `piece-search@6`, `outfit-shop@11` verlangen ausdrücklich die Abteilung; alte gespeicherte Ergebnisse gelten
  nicht mehr. Unter den Treffern steht, warum wie viele aussortiert wurden.
### Hinzugefügt
- **Beispielbilder in der Capsule:** Direkt nach dem Erstellen erzeugt Google Gemini für jedes fehlende Teil ein
  freigestelltes Beispielbild (parallel, ca. 0,034 USD je Bild, ca. 0,30 USD bei 9 Teilen), gekennzeichnet als
  „Beispiel (KI)“. Fehlgeschlagene Bilder lassen sich per Knopf nachholen. Ablage privat unter `<user>/capsule/`,
  beim Neu-Erstellen der Capsule gelöscht.
- **Capsule Wardrobe** statt „Was dir fehlt“: Je Saison (Herbst/Winter, Frühling/Sommer) und wählbarer Größe (ca. 20/30/40
  Teile) wählt die KI aus dem Schrank die passenden Teile, legt eine Farbpalette fest und nennt die wenigen fehlenden Teile mit
  Grund und Priorität. Anzeige: Konzept, Palette, Zahlen (vorhanden, fehlen, Outfits heute und komplett), „Was noch fehlt“ mit
  Merken und „Finden“ (belegt „Passendes Teil finden“ vor) sowie die Capsule als Raster mit Fotos, fehlende Teile gestrichelt.
  Hinweis zum Neu-Erstellen, wenn sich Schrank oder Profil geändert haben. Prüfung der KI-Antwort und Zählung unit-getestet.
### Entfernt
- Regel-Liste der Grundgarderobe und ihre KI-Anpassung (`capsule_tuning`); gespeicherte Anpassungen werden nicht mehr gelesen.
### Behoben
- **Wunschliste ohne Bilder:** „Merken“ aus „Passendes Teil finden“ und aus dem Outfit-Assistenten übernimmt jetzt das
  Produktbild (gespeichertes Vorschaubild bzw. Bild der geprüften Produktseite, SSRF-geschützt), aufbereitet wie beim
  Link-Import. Bei Shops, die keine Prüfung zulassen, gibt es weiterhin kein Bild. Bestehende Einträge bleiben ohne Bild.

## [0.16.1] – 2026-12-01 – Auswahl per Kacheln
### Geändert
- **Passendes Teil finden:** Statt Dropdown sieben Kacheln mit Symbol (Oberteil, Pullover, Hose, Schuhe, Jacke & Mantel,
  Anzug, Accessoire); darunter optional Chips für die genaue Art (z. B. Loafer, Chelsea Boots). Auf dem iPhone zwei
  Reihen, am Desktop eine.

## [0.16.0] – 2026-12-01 – Schnellere KI-Suchen
### Geändert
- **Outfit zusammenstellen in drei Schritten:** Der Plan erscheint nach ca. 20 s und ist lesbar, während Produkte
  gesucht werden; danach die Produkte, zuletzt das Bild. Der Plan wird serverseitig gespeichert (`stage: "planned"`,
  mit Suchkontext); Schritt 2 (`findShopProductsAction`) nutzt nur diese gespeicherten Angaben. Die Produktsuche bleibt
  **eine gemeinsame Suche** für alle Teile: Getestet wurde auch je Teil parallel – mit 2 Websuchen je Teil 53 s, aber
  nur 1 von 5 Teilen mit Produkt; mit 3 Suchen und zweitem Versuch 4 von 6, aber 84 s und 0,40 USD statt 0,19 USD.
- **Passendes Teil finden:** zwei Suchen gleichzeitig mit verschiedenem Schwerpunkt (Markenshops/prüfbare Shops bzw.
  große Onlineshops), je höchstens 4 Websuchen (`piece-search@4`) – gleiche Gesamtzahl wie vorher.
- Meldung ohne Produktliste gilt als „keine Treffer“ statt als Fehler. Ratenlimit der Teil-Suche angepasst (zwei
  Anfragen je Suche). Kosten unverändert.

## [0.15.1] – 2026-12-01 – Veröffentlicht
- **Live auf Vercel** (Hobby): https://my-wardrobe-hazel.vercel.app – Deploy bei jedem Push auf `main`.
- **Schneller:** Server-Funktionen laufen in Dublin (`dub1`) neben der Datenbank (`eu-west-1`) statt in den USA.
- `maxDuration = 300` für den App-Bereich, damit lange KI-Aktionen (Outfit, Model-Bild) nicht abbrechen.
- Öffentlich geprüft: Anmeldung/Registrierung erreichbar, geschützte Seiten leiten zur Anmeldung, CSP/HSTS aktiv,
  Aufräum-Job ohne Geheimnis gesperrt (401).

## [0.15.0] – 2026-12-01 – Passendes Teil finden
### Hinzugefügt
- **Passendes Teil finden** (Shopping-Assistent, unter „Outfit zusammenstellen“): Art wählen – allgemein (z. B. „Schuhe“)
  oder genau (z. B. „Loafer“) –, optional Anlass/Stil als Freitext und ein Höchstpreis. Die KI sucht passende Produkte
  nach Stilprofil, Beschreibung (hat Vorrang) und vorhandenem Schrank (`piece-search@1`, Haiku + Websuche, höchstens
  6 Suchen, ca. 0,05 USD). Jede Produktseite wird wie beim Outfit auf Lieferbarkeit und Größe aus dem Stilprofil geprüft;
  bis zu 5 Vorschläge mit „Merken“, „Prüfen“ und Link. Ergebnis 7 Tage gespeichert, erneutes Öffnen kostenlos.
- **Ergebnisfenster mit Bildern:** Nach der Suche öffnet sich ein Fenster mit Produktkarten (Bild, Marke, Name, Preis,
  Lieferbarkeit, Begründung, „Merken“/„Prüfen“/„Shop“); unter der Suche bleibt eine Zeile mit Miniaturen und
  „Ergebnisse ansehen“. Produktbilder lädt der Server (SSRF-geschützt), verkleinert sie und legt sie privat unter
  `<user>/shopping/thumb-<uuid>.jpg` ab – fremde Bilder direkt einzubinden verbietet die CSP. Aufräum-Job nach 8 Tagen,
  bei „Neu suchen“ sofort.
- **Seriösere Treffer:** Stilbegriffe aus Profil/Beschreibung („Old Money“, „Quiet Luxury“, „Preppy“ …) werden nicht mehr
  als Suchwort verwendet, sondern in konkrete Merkmale und Marken übersetzt; bekannte Marken und etablierte Händler
  bevorzugt (`piece-search@3`, `outfit-shop@7`). Shops, die nach einem Trend-Schlagwort benannt sind (z. B.
  „wearoldmoney.com“), verwirft die App; Angebote mit Schlagwort im Produktnamen rücken nach hinten. Begründungen nennen
  Farbe und Material nur noch, wenn sie im Produktnamen oder Suchergebnis stehen (im Test stand „Braun“ bei einem roten Schuh).
- **Preis von der Produktseite:** Die Prüfung liest auch den Preis (in der gewünschten Größe, sonst das günstigste
  lieferbare Angebot). Er ersetzt den ungeprüften Preis aus dem Suchergebnis, und das Budget wird damit erneut geprüft.
### Geändert
- Meldung der Produktsuche (`report_products`) wird bei zu vielen Treffern gekürzt statt verworfen.
- **Prüfbare Shops bevorzugen:** Nach jeder Prüfung zählt die App je Shop, ob Lieferbarkeit/Größe auswertbar war oder der
  Shop blockiert (je Nutzer in `analysis_cache`, Feature `shop_hosts`; Startwerte aus Live-Tests). Teil- und Outfit-Suche
  bekommen daraus einen `<shops>`-Hinweis (bevorzugen/meiden). Die Teil-Suche nutzt bis zu 8 Suchen und prüft bis zu
  12 Kandidaten (`piece-search@2`, `outfit-shop@6`).

## [0.14.1] – 2026-12-01 – Wetter und Lagen
### Behoben
- **Outfit des Tages bei Kälte:** Der Temperaturbereich eines Outfits war die Schnittmenge aller Teile – ein Strickpullover
  „5–16 °C“ machte so auch ein Outfit mit Wintermantel bei −1 °C ungeeignet. Jetzt zählt für die Untergrenze das wärmste
  Teil am Oberkörper (Lagen werden übereinander getragen); Hosen, Schuhe und Accessoires begrenzen nur als ausgesprochene
  Sommerteile (Untergrenze ab 15 °C, z. B. Shorts, Sandalen).
- Passt bei diesem Wetter gar kein Outfit, zeigt das Outfit des Tages trotzdem das bestmögliche – mit Hinweis
  („Für −1 °C eigentlich zu kühl – eine warme Jacke oder einen Mantel ergänzen“). Die automatische Wochenplanung bleibt streng.
### Geändert
- **Temperaturangaben neuer Teile** (`item-analysis@3`): Bereich inklusive üblicher Lagen darüber – Hemden, Pullover,
  Hosen gehen unter Jacke/Mantel auch im Winter; nur Jacken/Mäntel und Sommerteile haben enge Bereiche. Bestehende Teile
  behalten ihre Werte (im Formular änderbar).

## [0.14.0] – 2026-11-30 – Outfit zusammenstellen (am Model, mit Produktlinks)
### Hinzugefügt
- **Auswahlfenster wie im Kleiderschrank:** „Kleidungsstück auswählen“ öffnet ein Fenster mit Bilderraster, Suche und
  Bereichsfiltern; bis zu 4 Teile antippen, „Übernehmen“. Gemeinsamer `Dialog` hat dafür die Größe `xl`.
- **Model-Bilder vergrößern:** Klick auf ein Model-Bild öffnet es im Vollbild (Generator, Outfit-Detail, Shopping-Ergebnis);
  auf den Outfit-Kacheln über einen kleinen Vergrößern-Knopf, damit der Klick auf die Kachel weiter das Outfit öffnet.
  Schließen per Kreuz, Escape oder Klick daneben (`ImageLightbox`, natives `<dialog>`).
- **Verfügbarkeit und Größe geprüft:** Jede gefundene Produktseite wird vor der Anzeige abgerufen (SSRF-geschützt) und
  anhand ihrer strukturierten Daten (Schema.org Product/Offer, bei Shopify-Shops zusätzlich das Produkt-JSON) geprüft:
  Seite erreichbar und wirklich ein Produkt, lieferbar, und in der Größe aus dem Stilprofil (Oberteile, Hemden, Sakko/Jacke,
  Hosen, Schuhe) vorrätig. Ausverkauftes, entfernte Seiten und fehlende Größen fallen weg; Bestätigtes steht vorn, mit
  Hinweis „In Größe 52 lieferbar“. Shops mit Bot-Schutz sind nicht prüfbar und werden so gekennzeichnet. Die Suche
  meldet dafür 4–6 Kandidaten je Teil (`outfit-shop@5`). Live-Test: `LIVE=1 STOCK_URLS="URL|Größe,…" npx vitest run tests/live/stock-check.test.ts`.
- **Model aus dem Stilprofil (überall):** keine Auswahl Mann/Frau mehr – weder im Shopping-Assistenten noch im
  Outfit-Generator oder auf der Outfit-Detailseite. Alle Bild-Aktionen leiten das Model serverseitig aus der Mode-Abteilung ab. Bei
  „Beides“ oder ohne Angabe gibt es einen Hinweis mit Link zum Stilprofil (Outfit und Links entstehen trotzdem).
- **„Outfit auf die Wunschliste“:** merkt mit einem Klick je neuem Teil das Hauptprodukt (das im Bild, sonst den ersten
  Treffer) mit Kategorie, Farbe, Preis und Link. Daten kommen aus dem gespeicherten Ergebnis; schon gemerkte Links werden
  nicht doppelt angelegt („5 waren schon drauf“).
- **Freie Beschreibung statt Anlass:** Feld „Wofür soll das Outfit sein?“ (bis 300 Zeichen). Die KI kombiniert sie mit
  dem Stilprofil; bei Widerspruch hat die Beschreibung für dieses Outfit Vorrang (auch bei sonst unbeliebten Farben und
  anderer Jahreszeit). Feste Regeln (echte Links, Budget, erlaubte Arten) bleiben (`outfit-shop@4`).
- **Ganz neues Outfit:** Ohne ausgewähltes Teil stellt der Assistent ein vollständiges Outfit (3–6 Teile) nach
  Stilprofil und Beschreibung zusammen – geprüft: mindestens Oberteil, Hose (oder Anzug/Kleid) und Schuhe (`outfit-shop@3`).
- **Mehrere eigene Teile** (bis zu 4) als Ausgangspunkt; neue Teile werden nie in deren Bereichen vorgeschlagen.
  Reicht wenig (z. B. nur Schuhe), plant die KI nur das Nötige (1–5 neue Teile).
- **Budget für das Outfit:** Obergrenze für alle neuen Teile zusammen. Die KI verteilt sie als Preisgrenze je Teil
  (geprüft: jede Grenze gesetzt, Summe im Budget); die Suche meldet nur Treffer darunter, zu teure Treffer (> +10 %)
  fallen heraus, Treffer ohne Preis bleiben hinten. Gesamtpreis wird gegen das Budget angezeigt.
- **Alternativen eingeklappt:** je neuem Teil ein Produkt sichtbar (das im Bild), weitere unter „n Alternativen“.
- **Kompakte Seite:** Auswahl und Einstellungen in zwei Zeilen; „Was dir fehlt“, „Lohnt sich dieser Kauf?“ und
  „Schrank-Check“ als einklappbare Zeilen mit Kurzinfo (öffnet sich automatisch bei „Prüfen“).
- **Bild am KI-Model:** Nach dem Zusammenstellen wird das Outfit automatisch als Model-Bild erzeugt (Gemini, ca.
  0,03 USD; Mann/Frau wählbar, aus dem Profil vorbelegt). Vorlagen: Foto des eigenen Teils und je neuem Teil das
  Produktfoto des ersten abrufbaren Treffers (Abruf über den SSRF-geschützten Fetcher, nicht gespeichert); sonst
  nach Beschreibung. Das gezeigte Produkt ist in der Liste mit „Im Bild“ markiert. Bild liegt unter `<user>/shopping/`
  und wird vom Aufräum-Job nach 8 Tagen entfernt (bzw. sofort, wenn es ersetzt wird).
- **Outfit zu einem Teil:** eigenes Teil wählen (optional Anlass) → die KI plant nach dem Stilprofil ein Outfit aus
  2–5 NEUEN Teilen und sucht je Teil 1–3 konkrete Produkte mit Link (Shop, Preis laut Suche, „Merken“, „Prüfen“,
  „Zum Shop“), dazu Gesamtpreis ab X €. Zwei Schritte: Planen (`outfit_shopping`, Opus, strukturiert, geprüft: nichts
  im Bereich des gewählten Teils, keine doppelten Bereiche, keine unbeliebten Farben, nichts, was schon im Schrank ist)
  und Suchen (`outfit_shopping_search`, Haiku + Websuche, höchstens 8 Suchen, nur Links aus den Suchergebnissen).
  Ca. 0,10 USD; Ergebnis 7 Tage gespeichert, beim erneuten Öffnen kostenlos; „Anderer Vorschlag“ plant neu.
### Behoben (beim Live-Test)
- Meldung der Produktsuche wurde bei zu vielen Treffern komplett verworfen → wird jetzt gekürzt; Fehlerursachen werden protokolliert.
- Sakko/Blazer und Mantel im selben Outfit galten als „zwei Teile im selben Bereich“ und kosteten einen zweiten Planungsversuch → erlaubt.
### Geändert
- Ersetzt „Passendes zu einem Teil“ (nur vorhandene Teile + allgemeine Idee); „Passendes dazu kaufen“ in der
  Detailansicht führt jetzt hierher. Die Websuche-Schleife ist als `runWebSearchReport` gemeinsam genutzt.

## [0.13.0] – 2026-11-30 – Shopping-Assistent neu aufgebaut
### Hinzugefügt
- **Passendes zu einem Teil:** Teil wählen (oder in der Detailansicht „Passendes dazu kaufen“) → je Bereich passende
  vorhandene Teile; fehlt etwas, eine konkrete Kaufidee (Art, Farbe, Formalität und Jahreszeit des Teils) mit gezählten
  Outfits. Produktsuche „passend zu“ diesem Teil (Beschreibung kommt aus der Datenbank, nicht aus Freitext).
- **Was dir fehlt:** Grundgarderobe aus festen Regeln (Mode-Abteilung, Kleiderordnung, Stilrichtungen, Hobbys,
  Farben) und Abgleich mit dem Schrank („7 von 20 Grundteilen“). Nach Jahreszeit gefiltert: aktuelle Saison plus die
  kommende ab ca. 7 Wochen vorher; Rest unter „Für später“. Teile ohne Unterkategorie werden am Namen erkannt.
- **Optional KI-Anpassung** der Grundgarderobe an Beruf, Hobbys und Notizen (`capsule@1`, Haiku, ca. 0,01 USD,
  einmalig; Ergebnis gespeichert, „veraltet“ bei Profiländerung; nur bekannte Arten/Schlüssel, keine unbeliebten Farben).
- **Kauf-Urteil** in der Kaufberatung: Kaufen / Überlegen / Eher nicht mit Gründen (Outfits, Dopplungen, Budget);
  Punktzahl nur noch als Detail.
- **Gespeicherte Produktsuche:** Treffer 7 Tage gespeichert, beim Öffnen kostenlos angezeigt, „Neu suchen“ bei Bedarf.
### Geändert
- Seite in vier Bereiche gegliedert; Merkliste und freies Budget oben rechts. Die bisherige Kleiderschrank-Analyse ist
  als einklappbarer **Schrank-Check** mit höchstens drei zusammengefassten Hinweisen und einem Hinweis auf fehlende
  Angaben (Formalität, Jahreszeit, Farbe) erhalten. Die alten allgemeinen Empfehlungen („Oberteil in Weiß, leger“) entfallen.

## [0.12.0] – 2026-11-30 – Persönliches Stilprofil & Fragenkatalog
### Hinzugefügt
- **Fragenkatalog nach der Registrierung** (`/welcome`): acht kurze, überspringbare Fragen zum Durchklicken – Mode
  (Herren/Damen/beides), Geburtsjahr, Körpergröße und Körperbau, Beruf und Kleiderordnung, Hobbys, Stilrichtungen und
  Farben, Preisniveau und Kaufkriterien, Aussehen des KI-Models. Erscheint einmalig (auch für bestehende Konten), lässt
  sich im Stilprofil erneut durchgehen. Button-Leiste bleibt auf dem iPhone sichtbar.
- **Stilprofil:** neue Abschnitte „Über dich“ und „KI-Model in Outfit-Bildern“; alle Angaben jederzeit änderbar.
- Neue Migration `20261130000007_personal_profile.sql` (Spalten in `style_preferences`, `onboarding_completed_at` in
  `user_settings`).
### Geändert
- **Kaufideen** (ohne KI): Lücken für den Arbeitsalltag laut Kleiderordnung, Empfehlungen auf diesem Formalitätsniveau,
  Lieblingsfarben leicht bevorzugt, unbeliebte Farben ausgeschlossen – mit Begründung im Text.
- **Produktsuche** (Prompt `product-search@3`): Abteilung aus dem Profil statt fest „Herrenmode“; Altersgruppe, Körperbau,
  Passform, Größen, Arbeitsalltag, passende Hobbys, Preisniveau, Kaufkriterien, Lieblingsmarken/-shops und unbeliebte
  Farben als getrennter `<profil>`-Block.
- **Outfit-Generator und Stylist** kennen Altersgruppe, Figur, Beruf/Kleiderordnung, Hobbys, Preisniveau und Passform.
- **Outfit am KI-Model:** Model mit ähnlichem Alter, Größe, Körperbau, Hautton, Haaren und Bart; Mann/Frau ist aus der
  Mode-Abteilung voreingestellt. Weiterhin ein erfundener, nicht identifizierbarer Mensch.
### Datenschutz
- Weitergegeben wird nur die Altersgruppe (Jahrzehnt), nie das Geburtsjahr; Aussehen nur beim Erzeugen eines Model-Bilds.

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
