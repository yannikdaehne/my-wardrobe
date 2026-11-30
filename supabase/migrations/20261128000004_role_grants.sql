-- =============================================================================
-- Tabellenrechte für die Data-API-Rollen
-- Neuere Supabase-Projekte geben neue Tabellen im Schema public NICHT mehr
-- automatisch für anon/authenticated/service_role frei („auto_expose_new_tables“).
-- Ohne diese GRANTs schlägt jeder Zugriff mit „permission denied“ fehl – RLS
-- greift erst, nachdem die Rolle überhaupt ein Tabellenrecht besitzt.
-- Zugriffe auf Zeilen regeln weiterhin ausschließlich die RLS-Richtlinien.
-- Künftige Migrationen müssen Rechte für neue Tabellen selbst vergeben.
-- =============================================================================

grant usage on schema public to authenticated, service_role;

-- Angemeldete Nutzer: CRUD (eingeschränkt durch RLS)
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Nur lesbar bzw. nur per Trigger/Server beschreibbar (zusätzlich zu RLS)
revoke insert, update, delete on public.ai_usage from authenticated;
revoke insert, update on public.clothing_status_history from authenticated;
revoke insert, delete on public.user_profiles from authenticated;

-- Serverseitige Rolle (Secret Key, umgeht RLS) – nur für eng begrenzte Aufgaben
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Funktionen
grant execute on function public.ai_cost_current_month() to authenticated, service_role;
revoke execute on function public.ai_cost_current_month() from anon;

-- Anonyme Rolle erhält weiterhin keinerlei Tabellenrechte
revoke all on all tables in schema public from anon;
