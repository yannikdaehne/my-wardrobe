# Designsystem

Leitbild: ruhig, hochwertig, zeitlos – wie ein digitales Modemagazin, nicht wie ein Admin-Dashboard.
Viel Weißraum, große Produktbilder, feine Linien statt Schatten, Typografie als Hauptgestaltungsmittel.

## Farben (Tokens in `src/app/globals.css`)

| Token | Hell | Dunkel | Verwendung |
|---|---|---|---|
| `canvas` | `#f6f3ed` Cremeweiß | `#121110` | Seitenhintergrund |
| `surface` | `#fbfaf7` Off-White | `#1a1917` | Karten, Navigation, Eingaben |
| `sunken` | `#efebe3` | `#22201d` | Bildflächen, Hover, Segment-Hintergrund |
| `ink` | `#1d1c1a` | `#ece8e1` | Text, Primäraktion |
| `ink-soft` | `#3a3733` Anthrazit | `#d6d0c6` | Sekundär-Text in Listen |
| `muted` | `#6e685f` | `#a19a8f` | Beschriftungen, Hinweise (AA-Kontrast auf canvas) |
| `line` / `line-strong` | `#e2dcd1` / `#cfc6b7` | `#2d2a26` / `#3d3933` | Trennlinien, Rahmen |
| `sand` | `#d8c9b1` Beige | `#6b5d4b` | Akzentflächen, Textauswahl |
| `taupe` | `#8a7764` Braun | `#b5a18a` | Icons, Akzente, Fokusring |
| `danger` / `success` | gedecktes Rot / Grün | aufgehellt | Fehler / Bestätigung |

Regeln: Keine Farbverläufe, keine Sättigung außerhalb von Fehler/Erfolg. Farbe kommt aus den Produktbildern.

## Typografie
- **Display:** Cormorant Garamond 400–600 (`font-display`) – Seitentitel, Abschnittstitel, Kennzahlen.
- **Text:** Geist (`font-sans`) – UI, Fließtext (15 px), Beschriftungen (12–13 px).
- **Eyebrow:** 11 px, Versalien, Laufweite 0,14 em, `muted` (`.eyebrow`) – über Titeln und für Marken.
- Hierarchie: Seitentitel 36/48 px → Abschnitt 24 px → Kartentitel 14–15 px.
- Zahlen in Statistiken: `tabular-nums`.

## Layout
- Desktop: Seitenleiste 256 px, Inhalt max. 1280 px, großzügige Ränder (bis 56 px).
- Mobil: Kopfzeile 56 px + Safe Area oben, Tab-Leiste 64 px + Safe Area unten (`pb-tabbar`), Seitenränder
  `px-page` (mind. 20 px bzw. Safe Area).
- Raster: Produktkarten 2 (mobil) → 3 → 4 → 8 Spalten; Seitenverhältnis Produktbild 4:5, Outfit-Collage 1:1.
- Abschnittsabstand 56–80 px. Gruppierte Kacheln über `gap-px` auf `bg-line` (Haarlinien-Raster).

## Komponenten (`src/components/ui`)
| Komponente | Hinweise |
|---|---|
| `Button` / `ButtonLink` / `buttonClasses()` | Varianten `primary` (ink), `secondary` (Rahmen), `ghost`, `danger`; Größen sm/md/lg/icon; Radius 2 px |
| `Input`, `Label`, `FieldError` | 44 px hoch (Touch), Fehler über `aria-invalid` + `role="alert"` |
| `Card`, `SectionHeader` | Rahmen statt Schatten |
| `Badge`, `PhaseBadge` | `PhaseBadge` kennzeichnet noch nicht verfügbare Funktionen |
| `EmptyState` | Gestrichelter Rahmen, Display-Titel, optionale Aktion |
| `PageHeader` | Eyebrow, großer Titel, Beschreibung, Aktionen |
| `ItemCard` | Produktkarte: Bild 4:5, Marke als Eyebrow, Name, Status-Hinweis |
| `OutfitTile` | 2×2-Collage aus echten Produktbildern |
| `ComingSoon` | Ehrlicher Platzhalter für Bereiche späterer Phasen |

## Icons
lucide-react, Strichstärke 1,25 (dekorativ) bis 1,75 (aktiver Tab); Größe 16–22 px; dekorative Icons `aria-hidden`.

## Bewegung
- Übergänge 200 ms, Kurve `--ease-quiet` (cubic-bezier(0.22, 0.61, 0.36, 1)).
- Bild-Hover: Zoom 1,03 über 700 ms. Keine Federn/Bounces.
- `prefers-reduced-motion` schaltet Animationen ab.

## Interaktionsmuster
- Primäraktion je Ansicht genau einmal in `primary`.
- „Hinzufügen“ ist immer mit einem Tipp erreichbar (Seitenleiste bzw. „+“ in der mobilen Kopfzeile).
- Weitere Bereiche mobil über das Profil-Symbol („Mehr“).
- Nicht verfügbare Funktionen: Hinweis „bald“ in der Navigation + `PhaseBadge`/`ComingSoon`, nie eine stumme Schaltfläche.
- Formulare: serverseitige Validierung mit verständlichen deutschen Meldungen; Eingaben bleiben nach Fehlern erhalten.

## Barrierefreiheit
Sprunglink „Zum Inhalt springen“, `aria-current` in der Navigation, sichtbarer Fokusring (`taupe`), Kontraste
mindestens WCAG AA, Touch-Ziele ≥ 40 px, semantische Überschriften, `role="alert"`/`status` für Rückmeldungen.
