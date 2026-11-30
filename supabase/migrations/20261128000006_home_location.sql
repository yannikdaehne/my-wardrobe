-- =============================================================================
-- Heimatort für Wetter (Phase 5): Name + Koordinaten + Zeitzone.
-- Gesetzt über die Ortssuche in den Einstellungen (Open-Meteo-Geocoding) oder den
-- Gerätestandort (nur auf Wunsch, gerundet). NULL = kein Ort hinterlegt → kein Wetter.
-- =============================================================================

alter table public.user_settings
  add column home_location_name text check (char_length(home_location_name) between 1 and 120),
  add column home_latitude      double precision check (home_latitude between -90 and 90),
  add column home_longitude     double precision check (home_longitude between -180 and 180),
  add column home_timezone      text check (char_length(home_timezone) between 1 and 60),
  add constraint user_settings_home_complete check (
    (home_latitude is null and home_longitude is null)
    or (home_latitude is not null and home_longitude is not null)
  );
