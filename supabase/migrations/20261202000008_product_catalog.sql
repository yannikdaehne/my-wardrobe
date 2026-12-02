-- =============================================================================
-- Produktkatalog aus Händler-Feeds (Affiliate-Netzwerke wie Awin).
-- Gemeinsamer, nur lesbarer Katalog für alle angemeldeten Nutzer: Der tägliche Import-Job
-- (service_role) schreibt, Nutzer lesen nur. Enthält keine personenbezogenen Daten.
-- Angezeigt werden nur Artikel aus Feeds, die in den letzten 48 Stunden eingelesen wurden.
-- =============================================================================

create table public.catalog_feeds (
  -- z. B. 'awin:11590' (Netzwerk + Feed-/Händler-ID)
  id               text primary key check (id ~ '^[a-z0-9_-]{2,20}:[A-Za-z0-9_.-]{1,60}$'),
  network          text not null check (char_length(network) between 2 and 20),
  merchant         text not null check (char_length(merchant) between 1 and 120),
  last_imported_at timestamptz,
  product_count    integer not null default 0 check (product_count >= 0),
  last_error       text check (char_length(last_error) <= 500),
  updated_at       timestamptz not null default now()
);

create table public.catalog_products (
  feed_id      text not null references public.catalog_feeds (id) on delete cascade,
  -- Artikel-ID im Feed (bei Größenvarianten die Gruppen-ID)
  external_id  text not null check (char_length(external_id) between 1 and 120),
  merchant     text not null check (char_length(merchant) between 1 and 120),
  brand        text check (char_length(brand) <= 120),
  name         text not null check (char_length(name) between 1 and 300),
  description  text check (char_length(description) <= 1000),
  -- Kauflink (Tracking-Link des Netzwerks, sonst Produktseite)
  url          text not null check (url ~ '^https://' and char_length(url) <= 2000),
  -- Produktseite beim Händler ohne Tracking (für Dubletten-Abgleich und Anzeige des Shops)
  product_url  text check (product_url ~ '^https://' and char_length(product_url) <= 2000),
  image_url    text check (image_url ~ '^https://' and char_length(image_url) <= 2000),
  price        numeric(10, 2) not null check (price > 0 and price < 100000),
  old_price    numeric(10, 2) check (old_price > 0 and old_price < 100000),
  currency     char(3) not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  category     text check (char_length(category) <= 300),
  color        text check (char_length(color) <= 80),
  -- Lieferbare Größen in Großbuchstaben, z. B. {"M","L","32/32"}; leer = unbekannt
  sizes        text[] not null default '{}' check (cardinality(sizes) <= 80),
  gender       text check (gender in ('men', 'women', 'unisex')),
  in_stock     boolean not null default true,
  -- Zeitpunkt des Importlaufs, in dem der Artikel zuletzt im Feed stand
  seen_at      timestamptz not null default now(),
  search       tsvector generated always as (
    setweight(to_tsvector('german', coalesce(name, '')), 'A') ||
    setweight(to_tsvector('german', coalesce(brand, '') || ' ' || coalesce(color, '')), 'B') ||
    setweight(to_tsvector('german', coalesce(category, '')), 'C')
  ) stored,
  primary key (feed_id, external_id)
);

create index catalog_products_search_idx on public.catalog_products using gin (search);
create index catalog_products_filter_idx on public.catalog_products (gender, price) where in_stock;
create index catalog_products_seen_idx on public.catalog_products (feed_id, seen_at);

alter table public.catalog_feeds enable row level security;
alter table public.catalog_products enable row level security;

-- Lesen: alle angemeldeten Nutzer. Schreiben: nur service_role (umgeht RLS), keine Policies dafür.
create policy catalog_feeds_read on public.catalog_feeds for select to authenticated using (true);
create policy catalog_products_read on public.catalog_products for select to authenticated using (true);

revoke all on public.catalog_feeds, public.catalog_products from anon, authenticated;
grant select on public.catalog_feeds, public.catalog_products to authenticated;
grant all on public.catalog_feeds, public.catalog_products to service_role;

-- -----------------------------------------------------------------------------
-- Suche im Katalog. must_query/should_query sind tsquery-Ausdrücke, die die App aus
-- bereinigten Einzelwörtern baut (nur Buchstaben/Ziffern, verbunden mit | und &).
-- must_query: mindestens eine Artbezeichnung (z. B. 'chino | hose'); should_query: Farbe,
-- Material, Marke … (nur für die Reihenfolge). Nur lieferbare Artikel aus frischen Feeds.
-- -----------------------------------------------------------------------------
create function public.search_catalog(
  must_query   text,
  should_query text default null,
  p_gender     text default null,
  p_max_price  numeric default null,
  p_size       text default null,
  p_limit      integer default 30
)
returns table (
  feed_id text, external_id text, merchant text, brand text, name text, url text, product_url text,
  image_url text, price numeric, old_price numeric, currency text, category text, color text,
  sizes text[], gender text, size_match boolean, rank real
)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  with q as (
    select to_tsquery('german', must_query) as must,
           case when coalesce(should_query, '') = '' then null else to_tsquery('german', should_query) end as should
  )
  select p.feed_id, p.external_id, p.merchant, p.brand, p.name, p.url, p.product_url,
         p.image_url, p.price, p.old_price, p.currency::text, p.category, p.color,
         p.sizes, p.gender,
         (p_size is not null and upper(p_size) = any (p.sizes)) as size_match,
         (ts_rank(p.search, q.must) + coalesce(ts_rank(p.search, q.should), 0) * 2)::real as rank
  from public.catalog_products p
  join public.catalog_feeds f on f.id = p.feed_id
  cross join q
  where p.in_stock
    and f.last_imported_at > now() - interval '48 hours'
    and p.seen_at >= f.last_imported_at
    and p.search @@ q.must
    and (p_gender is null or p.gender is null or p.gender = p_gender or p.gender = 'unisex')
    and (p_max_price is null or p.price <= p_max_price)
    -- Ist eine Größe gewünscht und nennt der Feed Größen, muss sie dabei sein
    and (p_size is null or cardinality(p.sizes) = 0 or upper(p_size) = any (p.sizes))
  order by size_match desc, rank desc, p.price asc
  limit least(greatest(coalesce(p_limit, 30), 1), 100)
$$;

revoke all on function public.search_catalog(text, text, text, numeric, text, integer) from public, anon;
grant execute on function public.search_catalog(text, text, text, numeric, text, integer) to authenticated, service_role;
