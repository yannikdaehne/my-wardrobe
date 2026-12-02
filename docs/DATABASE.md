# Datenbank

PostgreSQL (Supabase). Migrationen: `supabase/migrations/`. Prüfung ohne Docker: `npm run db:verify`
(führt alle Migrationen in PGlite aus und testet RLS, Trigger, Fremdschlüssel und Funktionen – 23 Prüfungen).

## Grundsätze
- **Primärschlüssel** `uuid` (`gen_random_uuid()`), außer 1:1-Tabellen zum Nutzer (`user_id` bzw. `id` = `auth.users.id`).
- **Besitz:** Jede Tabelle hat `user_id → auth.users(id) ON DELETE CASCADE`. Account-Löschung entfernt alle Daten
  (Storage-Dateien werden von `DELETE /api/account` separat gelöscht).
- **Mandantensichere Verknüpfungen:** Elterntabellen haben `unique (id, user_id)`; Verknüpfungen referenzieren
  `(fremd_id, user_id)`. Damit ist es auf Datenbankebene unmöglich, z. B. das Kleidungsstück eines anderen Nutzers
  in ein eigenes Outfit aufzunehmen – selbst bei einem Fehler im Anwendungscode.
- **Aufzählungen** als `text` + `CHECK` (leichter erweiterbar als ENUM).
- **Unbekannt = NULL.** Preise, Temperaturen, Formalität usw. sind nullable. Nie 0 als Ersatz.
- **Zeitstempel** `created_at`, `updated_at` (Trigger `set_updated_at`).
- **Testdaten** werden über `is_test_data = true` (Kleidung, Outfits) gekennzeichnet und können gezielt gelöscht werden.

## Entitäten

| Tabelle | Zweck | Wichtige Felder / Regeln |
|---|---|---|
| `auth.users` | Supabase-Nutzer (entspricht „users“) | – |
| `user_profiles` | Persönliches Profil, Maße | Größe, Gewicht (optional), Proportionen, Passform-Anforderungen, `sizes` (JSON), Schuhgröße, Standort |
| `user_settings` | Einstellungen | Sprache, Theme, Währung, KI an/aus, **KI-Kostenlimit (USD)**, Wetter, Standortfreigabe, Heimatort (Name, gerundete Koordinaten, Zeitzone – Migration 0006), `onboarding_completed_at` (Fragenkatalog erledigt/übersprungen – 0007) |
| `style_preferences` | Stilprofil (1:1) | Bevorzugte/unerwünschte Farben, Materialien, Marken, Shops, Passformen, **gewichtete Stilrichtungen** (`style_weights`), Anlässe, Maße/Größen (0005); persönliches Profil (0007): `department` (men/women/all), `birth_year`, `body_type`, `occupation`, `dress_code`, `hobbies`, `budget_level`, `shopping_values`, `model_appearance` (JSON: Hautton, Haarfarbe/-länge, Bart) |
| `learned_preferences` | Aus Feedback abgeleitete Präferenzen | `kind`, `statement`, `weight` (−1…1), `confidence`, `evidence_count`, `is_active`, `user_edited` – einsehbar/korrigierbar/löschbar |
| `categories` | Hierarchische Kategorien | `user_id NULL` = System (11 Haupt-, 52 Unterkategorien; Damenmode seit Migration 0009: Kleider und Jumpsuits, Blusen, Tops, Röcke, Leggings, Pumps, Ballerinas, Stiefeletten, Mules, Sandaletten), eigene Kategorien mit `user_id`; `default_slot` für Outfits |
| `clothing_items` | Kleidungsstücke | Alle Felder aus Anforderung 6.3; `status`, `wear_count`, `last_worn_on`, `ai_metadata` (Konfidenz je Feld), `search_vector` (Volltext, Trigger), `product_url_normalized` (Duplikate) |
| `clothing_images` | Bilder je Teil | `kind` (original/display/no_background/thumbnail), `derived_from` (Original bleibt erhalten), `perceptual_hash` (Bildähnlichkeit), genau ein `is_primary` |
| `tags`, `clothing_tags` | Individuelle Tags | Name pro Nutzer eindeutig (case-insensitiv) |
| `clothing_status_history` | Statusverlauf | Nur per Trigger geschrieben, für Nutzer schreibgeschützt |
| `outfits` | Outfits | Stil, Anlässe, Saison, Temperatur, Formalität, Quelle, Favorit, Bewertung, Notizen, `layout` (Collage) |
| `outfit_items` | Bestandteile | `slot` (top, bottom, outerwear, shoes …), `position` |
| `outfit_collections`, `outfit_collection_items` | Sammlungen | 9 Standard-Sammlungen werden bei Registrierung angelegt |
| `outfit_feedback` | Bewertungen | Like/Dislike, Sterne, Kommentar, abgelehnte Kombinationen, `processed_at` für die Präferenz-Auswertung |
| `outfit_wear_history`, `wear_history_items` | Tragehistorie | Trigger pflegen `wear_count`/`last_worn_on` und setzen optional „In der Wäsche“ |
| `calendar_entries` | Outfit-Kalender | `status` planned/worn/skipped („worn“ nur nach Bestätigung), Wetter-Snapshot, `external_*` für externe Kalender |
| `trips`, `packing_lists`, `packing_list_items` | Reisen & Packlisten | Packlisteneintrag = Kleidungsstück oder freier Text, `is_packed` |
| `wishlist_items` | Wunschliste | Preis, Zielpreis, Priorität, Kompatibilität (0–100 + Begründung), passende Teile, `purchased_item_id` |
| `product_price_history` | Preisbeobachtung | Preis, Verfügbarkeit, Quelle, Zeitpunkt |
| `shopping_recommendations` | Kaufempfehlungen | Priorität, Begründung, passende Teile, `additional_combinations` + `combination_method` (nachvollziehbar) |
| `budgets` | Budgets | monatlich/jährlich, gesamt oder je Kategorie |
| `chat_sessions`, `chat_messages` | KI-Stylist-Verläufe | Inhaltsblöcke als JSON, referenzierte Teile/Outfits |
| `ai_usage` | KI-Nutzung & Kosten | Tokens, geschätzte Kosten, Status; **nur serverseitig beschreibbar** |
| `analysis_cache` | Cache teurer Analysen | `(user_id, feature, cache_key)` eindeutig, optional `expires_at` |
| `catalog_feeds` | Händler-Feeds (Migration 0008) | `id` = `netzwerk:kennung`, `last_imported_at` (Beginn des letzten erfolgreichen Imports), `product_count`, `last_error` |
| `catalog_products` | Produktkatalog aus Feeds (0008) | Gemeinsam für alle, **keine Nutzerdaten**: Name, Marke, Partnerlink `url`, `product_url`, Bild, Preis, Farbe, lieferbare `sizes`, `gender`, `in_stock`, `seen_at`; Volltext `search` (german). Lesen: `authenticated`; Schreiben nur `service_role` (Import-Job). Suche über `search_catalog(must, should, gender, max_price, size, limit)` – nur lieferbar und aus Feeds der letzten 48 Stunden |

## Funktionen & Trigger
| Name | Wirkung |
|---|---|
| `handle_new_user()` | Nach Registrierung: Profil, Einstellungen, Stilprofil, Standard-Sammlungen |
| `clothing_items_search_update()` | Pflegt den deutschen Volltext-Suchvektor (gewichtet A–C) |
| `log_clothing_status_change()` | Protokolliert Statuswechsel (security definer) |
| `apply_wear_item()` / `apply_outfit_wear()` | Zähler und letztes Tragedatum bei Hinzufügen/Löschen von Trage-Einträgen |
| `ai_cost_current_month()` | Summe der geschätzten KI-Kosten des Nutzers im aktuellen Monat (UTC) |
| `find_duplicate_candidates(...)` | Mögliche Duplikate: gleiche normalisierte URL, gleiches Modell oder Namensähnlichkeit ≥ 0,35 (Trigramm); security invoker |
| `wardrobe_facets()` | Vorhandene Filterwerte mit Häufigkeit (Marken, Farben, Materialien …); security invoker |

## Indizes (Auswahl)
`(user_id, created_at desc)`, `(user_id, status)`, `(user_id, category_id, subcategory_id)`, `lower(brand)`,
normalisierte Produkt-URL (Duplikate), GIN auf `search_vector`, `styles`, `occasions`, `seasons`,
Trigramm-Index auf `name` (unscharfe Duplikatsuche), Kalender `(user_id, entry_date)`.

## Löschregeln
- Nutzer gelöscht → alles kaskadierend gelöscht.
- Kleidungsstück gelöscht → Bilder, Tags, Outfit-Zuordnungen, Statusverlauf, Trage-Positionen gelöscht;
  Packlisteneinträge behalten ihre Zeile (`item_id` → NULL); Wunschliste `purchased_item_id` → NULL.
- Outfit gelöscht → Bestandteile und Sammlungszuordnungen gelöscht; Kalender/Tragehistorie/Feedback behalten
  ihren Eintrag (`outfit_id` → NULL, Spaltenliste bei `SET NULL`, damit `user_id` erhalten bleibt).
- Archivieren statt Löschen: `status = 'archived'`.

## Row Level Security
- Alle Tabellen: RLS aktiv; `select/insert/update/delete` nur, wenn `user_id = auth.uid()`.
- `categories`: Systemkategorien für alle angemeldeten Nutzer lesbar, nicht änderbar.
- `ai_usage`: nur lesbar; Schreiben ausschließlich serverseitig mit Secret Key.
- `clothing_status_history`: nur lesen/löschen; Schreiben nur per Trigger.
- Rolle `anon` hat keine Tabellenrechte.
- Storage-Bucket `wardrobe` (privat, max. 15 MB, nur JPEG/PNG/WebP/AVIF): Zugriff nur auf `<user_id>/…`.

## Storage-Struktur
```
wardrobe/<user_id>/staging/<uuid>-<dhash>/{original,display,thumbnail}-<b>x<h>.<ext>   (Import, vor dem Speichern)
wardrobe/<user_id>/items/<item_id>/<image_id>-original.jpg
wardrobe/<user_id>/items/<item_id>/<image_id>-display.webp
wardrobe/<user_id>/items/<item_id>/<image_id>-nobg.png
wardrobe/<user_id>/wishlist/<wishlist_id>/<datei>
wardrobe/<user_id>/chat/<session_id>/<datei>
```

## Migrationen anwenden
Siehe [DEPLOYMENT.md](DEPLOYMENT.md#3-supabase-einrichten). Neue Änderungen immer als neue Datei
`supabase/migrations/<YYYYMMDDHHMMSS>_<beschreibung>.sql`; bereits angewendete Dateien nie nachträglich ändern.
