-- =============================================================================
-- Phase 2: Funktionen für Kleiderschrank (Duplikatsuche, Filter-Facetten)
-- Alle Funktionen laufen als SECURITY INVOKER → RLS bleibt wirksam.
-- =============================================================================

-- Kandidaten für mögliche Duplikate. Kombiniert exakte Produkt-URL, Modell sowie
-- unscharfe Ähnlichkeit (Trigramm) von Name und Marke. Bildähnlichkeit wird in der
-- Anwendung über perceptual_hash ergänzt.
create or replace function public.find_duplicate_candidates(
  p_name    text,
  p_brand   text default null,
  p_model   text default null,
  p_color   text default null,
  p_url     text default null,
  p_exclude uuid default null,
  p_limit   integer default 8
)
returns table (
  id               uuid,
  name             text,
  brand            text,
  model            text,
  primary_color    text,
  product_url_normalized text,
  name_similarity  real,
  url_match        boolean,
  model_match      boolean,
  brand_match      boolean,
  color_match      boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    ci.id, ci.name, ci.brand, ci.model, ci.primary_color, ci.product_url_normalized,
    extensions.similarity(lower(ci.name), lower(coalesce(p_name, ''))) as name_similarity,
    (p_url is not null and ci.product_url_normalized = p_url) as url_match,
    (p_model is not null and ci.model is not null and lower(ci.model) = lower(p_model)) as model_match,
    (p_brand is not null and ci.brand is not null and lower(ci.brand) = lower(p_brand)) as brand_match,
    (p_color is not null and ci.primary_color is not null and lower(ci.primary_color) = lower(p_color)) as color_match
  from public.clothing_items ci
  where ci.user_id = (select auth.uid())
    and (p_exclude is null or ci.id <> p_exclude)
    and (
      (p_url is not null and ci.product_url_normalized = p_url)
      or (p_model is not null and ci.model is not null and lower(ci.model) = lower(p_model))
      or extensions.similarity(lower(ci.name), lower(coalesce(p_name, ''))) >= 0.35
    )
  order by url_match desc, model_match desc, name_similarity desc
  limit least(greatest(p_limit, 1), 25);
$$;

-- Verfügbare Filterwerte mit Häufigkeit (nur eigene, nicht archivierte Teile)
create or replace function public.wardrobe_facets()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with items as (
    select * from public.clothing_items
     where user_id = (select auth.uid()) and status <> 'archived'
  ),
  agg as (
    select 'brands' as k, brand as v from items where brand is not null
    union all select 'colors', primary_color from items where primary_color is not null
    union all select 'materials', unnest(materials) from items
    union all select 'fits', fit from items where fit is not null
    union all select 'sizes', size from items where size is not null
    union all select 'styles', unnest(styles) from items
    union all select 'occasions', unnest(occasions) from items
    union all select 'patterns', pattern from items where pattern is not null
  ),
  counted as (
    select k, v, count(*) as n from agg group by k, v
  )
  select coalesce(
    jsonb_object_agg(k, vals),
    '{}'::jsonb
  )
  from (
    select k, jsonb_agg(jsonb_build_object('value', v, 'count', n) order by n desc, v) as vals
      from counted group by k
  ) s;
$$;

grant execute on function public.find_duplicate_candidates(text, text, text, text, text, uuid, integer) to authenticated;
grant execute on function public.wardrobe_facets() to authenticated;
revoke execute on function public.find_duplicate_candidates(text, text, text, text, text, uuid, integer) from anon;
revoke execute on function public.wardrobe_facets() from anon;
