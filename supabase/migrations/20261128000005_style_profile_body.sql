-- =============================================================================
-- Stilprofil: Körpermaße, Größen und Passform-Anforderungen (Phase 3)
-- Alle Angaben optional – unbekannte Werte bleiben NULL bzw. leer.
-- =============================================================================

alter table public.style_preferences
  add column height_cm smallint check (height_cm between 120 and 230),
  -- Konfektionsgrößen je Bereich, z. B. {"top":"M","shirt":"40","bottom":"32/32","shoes":"43"}
  add column sizes jsonb not null default '{}'::jsonb check (jsonb_typeof(sizes) = 'object'),
  add column fit_notes text check (char_length(fit_notes) <= 1000);
