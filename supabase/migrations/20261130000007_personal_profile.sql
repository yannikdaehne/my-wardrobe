-- =============================================================================
-- Persönliches Profil im Stilprofil: Angaben aus dem Fragenkatalog nach der Registrierung.
-- Grundlage für persönlichere Kaufideen, Outfit-Vorschläge und das KI-Model in Bildern.
-- Alle Angaben optional – unbekannte Werte bleiben NULL bzw. leer.
-- =============================================================================

alter table public.style_preferences
  -- Welche Mode-Abteilung passt: Herren, Damen oder beides
  add column department    text check (department in ('men', 'women', 'all')),
  -- Geburtsjahr statt Alter (veraltet nicht); genutzt wird nur die Altersgruppe
  add column birth_year    smallint check (birth_year between 1900 and 2100),
  add column body_type     text check (body_type in ('slim', 'athletic', 'average', 'broad', 'full')),
  add column occupation    text check (char_length(occupation) between 1 and 100),
  add column dress_code    text check (dress_code in ('none', 'casual', 'smart_casual', 'business_casual', 'business', 'uniform')),
  add column hobbies       text[] not null default '{}' check (cardinality(hobbies) <= 15),
  add column budget_level  text check (budget_level in ('budget', 'mid', 'premium', 'luxury')),
  -- Worauf beim Kauf geachtet wird, z. B. {"Nachhaltigkeit","Langlebigkeit"}
  add column shopping_values text[] not null default '{}' check (cardinality(shopping_values) <= 10),
  -- Aussehen des KI-Models in Bildern, z. B. {"skin_tone":"medium","hair_color":"brown"}
  add column model_appearance jsonb not null default '{}'::jsonb check (jsonb_typeof(model_appearance) = 'object');

-- Fragenkatalog abgeschlossen oder übersprungen (NULL = noch nicht gezeigt)
alter table public.user_settings
  add column onboarding_completed_at timestamptz;
