-- =============================================================================
-- My Wardrobe – Initiales Datenbankschema
-- -----------------------------------------------------------------------------
-- Grundsätze:
--  * Jede nutzerbezogene Tabelle hat user_id -> auth.users(id) ON DELETE CASCADE.
--    Das Löschen eines Accounts entfernt damit sämtliche Daten (Storage separat).
--  * Row Level Security ist auf allen Tabellen aktiv: Nutzer sehen nur eigene Zeilen.
--  * Verknüpfungstabellen verwenden zusammengesetzte Fremdschlüssel (id, user_id),
--    damit niemals Objekte verschiedener Nutzer miteinander verknüpft werden können.
--  * Aufzählungen sind als text + CHECK modelliert (leichter erweiterbar als ENUMs).
--  * Unbekannte Werte bleiben NULL – sie werden nie als 0 interpretiert.
-- =============================================================================

create extension if not exists pg_trgm with schema extensions;

-- -----------------------------------------------------------------------------
-- Hilfsfunktionen
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Prüft, ob ein text[] nur erlaubte Werte enthält
create or replace function public.array_subset(arr text[], allowed text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select arr is null or arr <@ allowed;
$$;

-- -----------------------------------------------------------------------------
-- Profile & Einstellungen
-- -----------------------------------------------------------------------------
create table public.user_profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  display_name    text check (char_length(display_name) <= 100),
  height_cm       numeric(5, 1) check (height_cm between 50 and 260),
  weight_kg       numeric(5, 1) check (weight_kg between 20 and 400),
  body_proportions text check (char_length(body_proportions) <= 2000),
  fit_requirements text check (char_length(fit_requirements) <= 2000),
  -- Kleidergrößen frei strukturierbar, z. B. {"tops":"M","waist":"32","inseam":"32"}
  sizes           jsonb not null default '{}'::jsonb,
  shoe_size       text check (char_length(shoe_size) <= 20),
  location_name   text check (char_length(location_name) <= 200),
  latitude        double precision check (latitude between -90 and 90),
  longitude       double precision check (longitude between -180 and 180),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table public.user_settings (
  user_id               uuid primary key references auth.users (id) on delete cascade,
  locale                text not null default 'de' check (locale in ('de', 'en')),
  theme                 text not null default 'system' check (theme in ('system', 'light', 'dark')),
  currency              text not null default 'EUR' check (char_length(currency) = 3),
  ai_enabled            boolean not null default true,
  -- Monatliches KI-Kostenlimit in USD (Abrechnungswährung der Claude API)
  ai_monthly_limit_usd  numeric(10, 2) not null default 10.00 check (ai_monthly_limit_usd >= 0),
  weather_enabled       boolean not null default true,
  use_device_location   boolean not null default false,
  notifications         jsonb not null default '{}'::jsonb,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create table public.style_preferences (
  user_id             uuid primary key references auth.users (id) on delete cascade,
  preferred_fits      text[] not null default '{}',
  preferred_colors    text[] not null default '{}',
  disliked_colors     text[] not null default '{}',
  preferred_materials text[] not null default '{}',
  preferred_brands    text[] not null default '{}',
  preferred_shops     text[] not null default '{}',
  -- Gewichtete Stilrichtungen, z. B. {"old_money": 0.6, "minimalist": 0.4}
  style_weights       jsonb not null default '{}'::jsonb,
  work_occasions      text[] not null default '{}',
  private_occasions   text[] not null default '{}',
  general_notes       text check (char_length(general_notes) <= 4000),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- Aus Feedback abgeleitete, einsehbare und korrigierbare Präferenzen
create table public.learned_preferences (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  kind            text not null check (kind in (
                    'color_combination', 'fit', 'item', 'style', 'material',
                    'rejected_combination', 'occasion', 'other')),
  statement       text not null check (char_length(statement) between 1 and 500),
  subject         jsonb not null default '{}'::jsonb,
  -- -1 = starke Ablehnung, +1 = starke Vorliebe
  weight          numeric(3, 2) not null default 0 check (weight between -1 and 1),
  confidence      numeric(3, 2) not null default 0.5 check (confidence between 0 and 1),
  evidence_count  integer not null default 1 check (evidence_count >= 0),
  source          text not null default 'feedback' check (source in ('feedback', 'chat', 'manual', 'usage')),
  is_active       boolean not null default true,
  user_edited     boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index learned_preferences_user_idx on public.learned_preferences (user_id, is_active);

-- -----------------------------------------------------------------------------
-- Kategorien (hierarchisch). user_id NULL = Systemkategorie (für alle lesbar).
-- -----------------------------------------------------------------------------
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references auth.users (id) on delete cascade,
  parent_id   uuid references public.categories (id) on delete cascade,
  slug        text not null check (slug ~ '^[a-z0-9_-]{1,64}$'),
  name        text not null check (char_length(name) between 1 and 80),
  -- Standard-Outfit-Slot, z. B. top, bottom, outerwear, shoes, accessory
  default_slot text check (default_slot in (
                 'top', 'mid_layer', 'bottom', 'outerwear', 'shoes', 'belt',
                 'watch', 'accessory', 'bag', 'one_piece', 'underwear', 'socks', 'other')),
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint categories_unique_slug unique nulls not distinct (user_id, parent_id, slug)
);
create index categories_parent_idx on public.categories (parent_id);
create index categories_user_idx on public.categories (user_id);

-- -----------------------------------------------------------------------------
-- Kleidungsstücke
-- -----------------------------------------------------------------------------
create table public.clothing_items (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users (id) on delete cascade,
  name                text not null check (char_length(name) between 1 and 200),
  brand               text check (char_length(brand) <= 120),
  model               text check (char_length(model) <= 120),
  category_id         uuid references public.categories (id) on delete set null,
  subcategory_id      uuid references public.categories (id) on delete set null,
  primary_color       text check (char_length(primary_color) <= 60),
  secondary_colors    text[] not null default '{}',
  color_shade         text check (char_length(color_shade) <= 60),
  pattern             text check (char_length(pattern) <= 60),
  materials           text[] not null default '{}',
  fit                 text check (char_length(fit) <= 60),
  cut                 text check (char_length(cut) <= 60),
  size                text check (char_length(size) <= 40),
  styles              text[] not null default '{}',
  -- 1 = sehr leger … 5 = sehr formell
  formality           smallint check (formality between 1 and 5),
  occasions           text[] not null default '{}',
  seasons             text[] not null default '{}'
                        check (public.array_subset(seasons, array['spring', 'summer', 'autumn', 'winter'])),
  temp_min_c          smallint check (temp_min_c between -40 and 50),
  temp_max_c          smallint check (temp_max_c between -40 and 50),
  purchase_price      numeric(10, 2) check (purchase_price >= 0),
  currency            text not null default 'EUR' check (char_length(currency) = 3),
  purchase_date       date,
  retailer            text check (char_length(retailer) <= 120),
  product_url         text check (char_length(product_url) <= 2048),
  product_url_normalized text check (char_length(product_url_normalized) <= 2048),
  description         text check (char_length(description) <= 8000),
  notes               text check (char_length(notes) <= 4000),
  care_instructions   text check (char_length(care_instructions) <= 2000),
  condition           text check (condition in ('new', 'very_good', 'good', 'worn', 'damaged')),
  status              text not null default 'available' check (status in (
                        'available', 'laundry', 'dry_cleaning', 'lent', 'stored', 'unavailable', 'archived')),
  wear_count          integer not null default 0 check (wear_count >= 0),
  last_worn_on        date,
  is_favorite         boolean not null default false,
  source              text not null default 'manual' check (source in (
                        'manual', 'url', 'image', 'camera', 'wishlist', 'stylist', 'import')),
  -- KI-Metadaten: pro Feld Herkunft/Konfidenz ("confirmed" vs. "guess"), Rohanalyse
  ai_metadata         jsonb not null default '{}'::jsonb,
  is_test_data        boolean not null default false,
  search_vector       tsvector,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint clothing_items_id_user_unique unique (id, user_id),
  constraint clothing_items_temp_range check (temp_min_c is null or temp_max_c is null or temp_min_c <= temp_max_c)
);
create index clothing_items_user_created_idx on public.clothing_items (user_id, created_at desc);
create index clothing_items_user_status_idx on public.clothing_items (user_id, status);
create index clothing_items_user_category_idx on public.clothing_items (user_id, category_id, subcategory_id);
create index clothing_items_user_brand_idx on public.clothing_items (user_id, lower(brand));
create index clothing_items_url_idx on public.clothing_items (user_id, product_url_normalized) where product_url_normalized is not null;
create index clothing_items_search_idx on public.clothing_items using gin (search_vector);
create index clothing_items_styles_idx on public.clothing_items using gin (styles);
create index clothing_items_occasions_idx on public.clothing_items using gin (occasions);
create index clothing_items_seasons_idx on public.clothing_items using gin (seasons);
create index clothing_items_name_trgm_idx on public.clothing_items using gin (name extensions.gin_trgm_ops);

create or replace function public.clothing_items_search_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.search_vector :=
    setweight(to_tsvector('pg_catalog.german', coalesce(new.name, '')), 'A') ||
    setweight(to_tsvector('pg_catalog.simple', coalesce(new.brand, '') || ' ' || coalesce(new.model, '')), 'A') ||
    setweight(to_tsvector('pg_catalog.german',
      coalesce(new.primary_color, '') || ' ' || coalesce(new.color_shade, '') || ' ' ||
      array_to_string(new.secondary_colors, ' ') || ' ' || array_to_string(new.materials, ' ') || ' ' ||
      coalesce(new.pattern, '') || ' ' || coalesce(new.fit, '')), 'B') ||
    setweight(to_tsvector('pg_catalog.german',
      coalesce(new.description, '') || ' ' || coalesce(new.notes, '')), 'C');
  return new;
end;
$$;

create trigger clothing_items_search_trg
  before insert or update on public.clothing_items
  for each row execute function public.clothing_items_search_update();

create table public.clothing_images (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  item_id       uuid not null,
  -- Pfad im privaten Bucket "wardrobe": <user_id>/items/<item_id>/<datei>
  storage_path  text not null check (char_length(storage_path) <= 512),
  kind          text not null default 'original' check (kind in ('original', 'display', 'no_background', 'thumbnail')),
  -- Verweist bei abgeleiteten Bildern auf das Original (Original bleibt immer erhalten)
  derived_from  uuid references public.clothing_images (id) on delete cascade,
  mime_type     text check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/avif')),
  width         integer check (width > 0),
  height        integer check (height > 0),
  bytes         integer check (bytes > 0),
  is_primary    boolean not null default false,
  sort_order    integer not null default 0,
  source_url    text check (char_length(source_url) <= 2048),
  -- Wahrnehmungs-Hash zur Duplikaterkennung (Bildähnlichkeit)
  perceptual_hash text check (char_length(perceptual_hash) <= 64),
  created_at    timestamptz not null default now(),
  constraint clothing_images_item_fk foreign key (item_id, user_id)
    references public.clothing_items (id, user_id) on delete cascade
);
create index clothing_images_item_idx on public.clothing_images (item_id, sort_order);
create unique index clothing_images_one_primary on public.clothing_images (item_id) where is_primary;

create table public.tags (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 50),
  created_at  timestamptz not null default now(),
  constraint tags_id_user_unique unique (id, user_id)
);
create unique index tags_user_name_unique on public.tags (user_id, lower(name));

create table public.clothing_tags (
  item_id     uuid not null,
  tag_id      uuid not null,
  user_id     uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (item_id, tag_id),
  constraint clothing_tags_item_fk foreign key (item_id, user_id)
    references public.clothing_items (id, user_id) on delete cascade,
  constraint clothing_tags_tag_fk foreign key (tag_id, user_id)
    references public.tags (id, user_id) on delete cascade
);
create index clothing_tags_tag_idx on public.clothing_tags (tag_id);

create table public.clothing_status_history (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  item_id      uuid not null,
  from_status  text,
  to_status    text not null,
  note         text check (char_length(note) <= 500),
  changed_at   timestamptz not null default now(),
  constraint clothing_status_history_item_fk foreign key (item_id, user_id)
    references public.clothing_items (id, user_id) on delete cascade
);
create index clothing_status_history_item_idx on public.clothing_status_history (item_id, changed_at desc);

-- security definer: der Verlauf ist für Nutzer schreibgeschützt (keine Insert-Policy)
create or replace function public.log_clothing_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.clothing_status_history (user_id, item_id, from_status, to_status)
    values (new.user_id, new.id, case when tg_op = 'UPDATE' then old.status end, new.status);
  end if;
  return new;
end;
$$;

create trigger clothing_items_status_history_trg
  after insert or update of status on public.clothing_items
  for each row execute function public.log_clothing_status_change();

-- -----------------------------------------------------------------------------
-- Outfits
-- -----------------------------------------------------------------------------
create table public.outfits (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 200),
  description   text check (char_length(description) <= 4000),
  rationale     text check (char_length(rationale) <= 4000),
  styles        text[] not null default '{}',
  occasions     text[] not null default '{}',
  seasons       text[] not null default '{}'
                  check (public.array_subset(seasons, array['spring', 'summer', 'autumn', 'winter'])),
  temp_min_c    smallint check (temp_min_c between -40 and 50),
  temp_max_c    smallint check (temp_max_c between -40 and 50),
  formality     smallint check (formality between 1 and 5),
  source        text not null default 'manual' check (source in ('manual', 'generator', 'stylist', 'calendar', 'trip')),
  is_favorite   boolean not null default false,
  rating        smallint check (rating between 1 and 5),
  notes         text check (char_length(notes) <= 4000),
  -- Collage-Layout (Positionen/Skalierung je Bestandteil) und KI-Vorschläge
  layout        jsonb not null default '{}'::jsonb,
  ai_metadata   jsonb not null default '{}'::jsonb,
  wear_count    integer not null default 0 check (wear_count >= 0),
  last_worn_on  date,
  is_test_data  boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint outfits_id_user_unique unique (id, user_id)
);
create index outfits_user_created_idx on public.outfits (user_id, created_at desc);
create index outfits_user_favorite_idx on public.outfits (user_id) where is_favorite;

create table public.outfit_items (
  outfit_id   uuid not null,
  item_id     uuid not null,
  user_id     uuid not null references auth.users (id) on delete cascade,
  slot        text not null default 'other' check (slot in (
                'top', 'mid_layer', 'bottom', 'outerwear', 'shoes', 'belt',
                'watch', 'accessory', 'bag', 'one_piece', 'underwear', 'socks', 'other')),
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  primary key (outfit_id, item_id),
  constraint outfit_items_outfit_fk foreign key (outfit_id, user_id)
    references public.outfits (id, user_id) on delete cascade,
  constraint outfit_items_item_fk foreign key (item_id, user_id)
    references public.clothing_items (id, user_id) on delete cascade
);
create index outfit_items_item_idx on public.outfit_items (item_id);

create table public.outfit_collections (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  description text check (char_length(description) <= 1000),
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint outfit_collections_id_user_unique unique (id, user_id)
);
create unique index outfit_collections_user_name_unique on public.outfit_collections (user_id, lower(name));

create table public.outfit_collection_items (
  collection_id uuid not null,
  outfit_id     uuid not null,
  user_id       uuid not null references auth.users (id) on delete cascade,
  added_at      timestamptz not null default now(),
  primary key (collection_id, outfit_id),
  constraint oci_collection_fk foreign key (collection_id, user_id)
    references public.outfit_collections (id, user_id) on delete cascade,
  constraint oci_outfit_fk foreign key (outfit_id, user_id)
    references public.outfits (id, user_id) on delete cascade
);
create index outfit_collection_items_outfit_idx on public.outfit_collection_items (outfit_id);

-- -----------------------------------------------------------------------------
-- Shopping
-- -----------------------------------------------------------------------------
create table public.shopping_recommendations (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null references auth.users (id) on delete cascade,
  title                   text not null check (char_length(title) between 1 and 200),
  category_id             uuid references public.categories (id) on delete set null,
  color                   text check (char_length(color) <= 60),
  fit                     text check (char_length(fit) <= 60),
  material                text check (char_length(material) <= 60),
  style                   text check (char_length(style) <= 60),
  rationale               text check (char_length(rationale) <= 4000),
  priority                smallint not null default 3 check (priority between 1 and 5),
  matching_item_ids       uuid[] not null default '{}',
  example_outfits         jsonb not null default '[]'::jsonb,
  -- Nachvollziehbar berechnete Zahl zusätzlicher Kombinationen (NULL = nicht berechnet)
  additional_combinations integer check (additional_combinations >= 0),
  combination_method      text check (char_length(combination_method) <= 1000),
  price_min               numeric(10, 2) check (price_min >= 0),
  price_max               numeric(10, 2) check (price_max >= 0),
  currency                text not null default 'EUR' check (char_length(currency) = 3),
  status                  text not null default 'open' check (status in ('open', 'dismissed', 'wishlisted', 'purchased')),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint shopping_recommendations_id_user_unique unique (id, user_id)
);
create index shopping_recommendations_user_idx on public.shopping_recommendations (user_id, status, priority);

create table public.wishlist_items (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users (id) on delete cascade,
  name                  text not null check (char_length(name) between 1 and 200),
  brand                 text check (char_length(brand) <= 120),
  product_url           text check (char_length(product_url) <= 2048),
  product_url_normalized text check (char_length(product_url_normalized) <= 2048),
  retailer              text check (char_length(retailer) <= 120),
  image_path            text check (char_length(image_path) <= 512),
  category_id           uuid references public.categories (id) on delete set null,
  color                 text check (char_length(color) <= 60),
  size                  text check (char_length(size) <= 40),
  price                 numeric(10, 2) check (price >= 0),
  target_price          numeric(10, 2) check (target_price >= 0),
  currency              text not null default 'EUR' check (char_length(currency) = 3),
  price_checked_at      timestamptz,
  priority              smallint not null default 3 check (priority between 1 and 5),
  notes                 text check (char_length(notes) <= 4000),
  compatibility_score   smallint check (compatibility_score between 0 and 100),
  compatibility_details jsonb not null default '{}'::jsonb,
  matching_item_ids     uuid[] not null default '{}',
  possible_outfits      jsonb not null default '[]'::jsonb,
  product_data          jsonb not null default '{}'::jsonb,
  price_tracking        boolean not null default false,
  status                text not null default 'open' check (status in ('open', 'purchased', 'dismissed')),
  recommendation_id     uuid references public.shopping_recommendations (id) on delete set null,
  purchased_item_id     uuid references public.clothing_items (id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint wishlist_items_id_user_unique unique (id, user_id)
);
create index wishlist_items_user_idx on public.wishlist_items (user_id, status, priority);

create table public.product_price_history (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users (id) on delete cascade,
  wishlist_item_id  uuid not null,
  price             numeric(10, 2) not null check (price >= 0),
  currency          text not null default 'EUR' check (char_length(currency) = 3),
  in_stock          boolean,
  source            text not null check (char_length(source) <= 120),
  checked_at        timestamptz not null default now(),
  constraint pph_wishlist_fk foreign key (wishlist_item_id, user_id)
    references public.wishlist_items (id, user_id) on delete cascade
);
create index product_price_history_item_idx on public.product_price_history (wishlist_item_id, checked_at desc);

create table public.budgets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  period      text not null check (period in ('monthly', 'yearly')),
  -- NULL = Gesamtbudget, sonst Budget für eine Hauptkategorie
  category_id uuid references public.categories (id) on delete cascade,
  amount      numeric(10, 2) not null check (amount >= 0),
  currency    text not null default 'EUR' check (char_length(currency) = 3),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint budgets_unique unique nulls not distinct (user_id, period, category_id)
);

-- -----------------------------------------------------------------------------
-- Kalender, Tragehistorie, Feedback
-- -----------------------------------------------------------------------------
create table public.calendar_entries (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users (id) on delete cascade,
  entry_date        date not null,
  outfit_id         uuid,
  occasion          text check (char_length(occasion) <= 120),
  notes             text check (char_length(notes) <= 2000),
  -- "worn" darf nur nach ausdrücklicher Bestätigung durch den Nutzer gesetzt werden
  status            text not null default 'planned' check (status in ('planned', 'worn', 'skipped')),
  weather_snapshot  jsonb,
  -- Vorbereitung für externe Kalender (z. B. iCal/Google)
  external_source   text check (char_length(external_source) <= 60),
  external_id       text check (char_length(external_id) <= 512),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint calendar_entries_id_user_unique unique (id, user_id),
  constraint calendar_entries_outfit_fk foreign key (outfit_id, user_id)
    references public.outfits (id, user_id) on delete set null (outfit_id)
);
create index calendar_entries_user_date_idx on public.calendar_entries (user_id, entry_date);
create unique index calendar_entries_external_unique on public.calendar_entries (user_id, external_source, external_id)
  where external_id is not null;

create table public.outfit_wear_history (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users (id) on delete cascade,
  -- NULL, wenn einzelne Teile ohne gespeichertes Outfit getragen wurden
  outfit_id         uuid,
  calendar_entry_id uuid,
  worn_on           date not null default current_date,
  notes             text check (char_length(notes) <= 1000),
  created_at        timestamptz not null default now(),
  constraint outfit_wear_history_id_user_unique unique (id, user_id),
  constraint owh_outfit_fk foreign key (outfit_id, user_id)
    references public.outfits (id, user_id) on delete set null (outfit_id),
  constraint owh_calendar_fk foreign key (calendar_entry_id, user_id)
    references public.calendar_entries (id, user_id) on delete set null (calendar_entry_id)
);
create index outfit_wear_history_user_idx on public.outfit_wear_history (user_id, worn_on desc);
create index outfit_wear_history_outfit_idx on public.outfit_wear_history (outfit_id);

-- Welche Kleidungsstücke wurden bei einem Trage-Ereignis tatsächlich getragen
create table public.wear_history_items (
  wear_id         uuid not null,
  item_id         uuid not null,
  user_id         uuid not null references auth.users (id) on delete cascade,
  sent_to_laundry boolean not null default false,
  primary key (wear_id, item_id),
  constraint whi_wear_fk foreign key (wear_id, user_id)
    references public.outfit_wear_history (id, user_id) on delete cascade,
  constraint whi_item_fk foreign key (item_id, user_id)
    references public.clothing_items (id, user_id) on delete cascade
);
create index wear_history_items_item_idx on public.wear_history_items (item_id);

-- Hält wear_count / last_worn_on der Kleidungsstücke und Outfits konsistent
create or replace function public.apply_wear_item()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_worn_on date;
begin
  if tg_op = 'INSERT' then
    select worn_on into v_worn_on from public.outfit_wear_history where id = new.wear_id;
    update public.clothing_items
       set wear_count = wear_count + 1,
           last_worn_on = greatest(coalesce(last_worn_on, v_worn_on), v_worn_on),
           status = case when new.sent_to_laundry then 'laundry' else status end
     where id = new.item_id and user_id = new.user_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.clothing_items ci
       set wear_count = greatest(ci.wear_count - 1, 0),
           last_worn_on = (
             select max(h.worn_on)
               from public.wear_history_items w
               join public.outfit_wear_history h on h.id = w.wear_id
              where w.item_id = old.item_id and w.wear_id <> old.wear_id)
     where ci.id = old.item_id and ci.user_id = old.user_id;
    return old;
  end if;
  return null;
end;
$$;

create trigger wear_history_items_apply_trg
  after insert or delete on public.wear_history_items
  for each row execute function public.apply_wear_item();

create or replace function public.apply_outfit_wear()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and new.outfit_id is not null then
    update public.outfits
       set wear_count = wear_count + 1,
           last_worn_on = greatest(coalesce(last_worn_on, new.worn_on), new.worn_on)
     where id = new.outfit_id and user_id = new.user_id;
  elsif tg_op = 'DELETE' and old.outfit_id is not null then
    update public.outfits o
       set wear_count = greatest(o.wear_count - 1, 0),
           last_worn_on = (select max(h.worn_on) from public.outfit_wear_history h
                            where h.outfit_id = old.outfit_id and h.id <> old.id)
     where o.id = old.outfit_id and o.user_id = old.user_id;
  end if;
  return coalesce(new, old);
end;
$$;

create trigger outfit_wear_history_apply_trg
  after insert or delete on public.outfit_wear_history
  for each row execute function public.apply_outfit_wear();

create table public.outfit_feedback (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users (id) on delete cascade,
  outfit_id             uuid,
  recommendation_id     uuid,
  -- Snapshot der Teile (auch für nicht gespeicherte KI-Vorschläge)
  item_ids              uuid[] not null default '{}',
  reaction              text check (reaction in ('like', 'dislike')),
  rating                smallint check (rating between 1 and 5),
  comment               text check (char_length(comment) <= 2000),
  -- Explizit abgelehnte Kombinationen, z. B. [{"item_ids":["…","…"],"reason":"…"}]
  rejected_combinations jsonb not null default '[]'::jsonb,
  processed_at          timestamptz,
  created_at            timestamptz not null default now(),
  constraint outfit_feedback_has_signal check (
    reaction is not null or rating is not null or comment is not null
    or jsonb_array_length(rejected_combinations) > 0),
  constraint of_outfit_fk foreign key (outfit_id, user_id)
    references public.outfits (id, user_id) on delete set null (outfit_id),
  constraint of_recommendation_fk foreign key (recommendation_id, user_id)
    references public.shopping_recommendations (id, user_id) on delete set null (recommendation_id)
);
create index outfit_feedback_user_idx on public.outfit_feedback (user_id, created_at desc);
create index outfit_feedback_unprocessed_idx on public.outfit_feedback (user_id) where processed_at is null;

-- -----------------------------------------------------------------------------
-- Reisen & Packlisten
-- -----------------------------------------------------------------------------
create table public.trips (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users (id) on delete cascade,
  destination         text not null check (char_length(destination) between 1 and 200),
  latitude            double precision check (latitude between -90 and 90),
  longitude           double precision check (longitude between -180 and 180),
  start_date          date not null,
  end_date            date not null,
  activities          text[] not null default '{}',
  special_occasions   text[] not null default '{}',
  luggage_constraints text check (char_length(luggage_constraints) <= 500),
  laundry_available   boolean,
  notes               text check (char_length(notes) <= 4000),
  weather_snapshot    jsonb,
  ai_metadata         jsonb not null default '{}'::jsonb,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint trips_id_user_unique unique (id, user_id),
  constraint trips_dates check (end_date >= start_date)
);
create index trips_user_idx on public.trips (user_id, start_date desc);

create table public.packing_lists (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  trip_id     uuid,
  name        text not null check (char_length(name) between 1 and 200),
  notes       text check (char_length(notes) <= 4000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint packing_lists_id_user_unique unique (id, user_id),
  constraint packing_lists_trip_fk foreign key (trip_id, user_id)
    references public.trips (id, user_id) on delete cascade
);
create index packing_lists_trip_idx on public.packing_lists (trip_id);

create table public.packing_list_items (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  packing_list_id uuid not null,
  item_id         uuid,
  custom_label    text check (char_length(custom_label) <= 200),
  quantity        smallint not null default 1 check (quantity between 1 and 99),
  is_packed       boolean not null default false,
  sort_order      integer not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint pli_has_content check (item_id is not null or custom_label is not null),
  constraint pli_list_fk foreign key (packing_list_id, user_id)
    references public.packing_lists (id, user_id) on delete cascade,
  constraint pli_item_fk foreign key (item_id, user_id)
    references public.clothing_items (id, user_id) on delete set null (item_id)
);
create index packing_list_items_list_idx on public.packing_list_items (packing_list_id, sort_order);

-- -----------------------------------------------------------------------------
-- KI-Stylist, KI-Nutzung, Cache
-- -----------------------------------------------------------------------------
create table public.chat_sessions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  title            text not null default 'Neue Unterhaltung' check (char_length(title) between 1 and 200),
  last_message_at  timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint chat_sessions_id_user_unique unique (id, user_id)
);
create index chat_sessions_user_idx on public.chat_sessions (user_id, last_message_at desc nulls last);

create table public.chat_messages (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users (id) on delete cascade,
  session_id            uuid not null,
  role                  text not null check (role in ('user', 'assistant')),
  -- Vollständige Inhaltsblöcke (Text, Bilder, Tool-Aufrufe) für die Wiedergabe
  content               jsonb not null default '[]'::jsonb,
  text_content          text check (char_length(text_content) <= 100000),
  referenced_item_ids   uuid[] not null default '{}',
  referenced_outfit_ids uuid[] not null default '{}',
  created_at            timestamptz not null default now(),
  constraint chat_messages_session_fk foreign key (session_id, user_id)
    references public.chat_sessions (id, user_id) on delete cascade
);
create index chat_messages_session_idx on public.chat_messages (session_id, created_at);

create table public.ai_usage (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users (id) on delete cascade,
  feature             text not null check (char_length(feature) <= 60),
  provider            text not null default 'anthropic' check (char_length(provider) <= 40),
  model               text not null check (char_length(model) <= 80),
  input_tokens        integer not null default 0 check (input_tokens >= 0),
  output_tokens       integer not null default 0 check (output_tokens >= 0),
  cache_read_tokens   integer not null default 0 check (cache_read_tokens >= 0),
  cache_write_tokens  integer not null default 0 check (cache_write_tokens >= 0),
  estimated_cost_usd  numeric(12, 6) not null default 0 check (estimated_cost_usd >= 0),
  status              text not null default 'success' check (status in ('success', 'error', 'refused', 'blocked_limit')),
  request_id          text check (char_length(request_id) <= 200),
  duration_ms         integer check (duration_ms >= 0),
  created_at          timestamptz not null default now()
);
create index ai_usage_user_created_idx on public.ai_usage (user_id, created_at desc);

-- Cache für teure Analysen (Produktseiten, Bildanalysen) – verhindert doppelte KI-Kosten
create table public.analysis_cache (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  feature     text not null check (char_length(feature) <= 60),
  cache_key   text not null check (char_length(cache_key) <= 256),
  result      jsonb not null,
  expires_at  timestamptz,
  created_at  timestamptz not null default now(),
  constraint analysis_cache_unique unique (user_id, feature, cache_key)
);

-- Summe der geschätzten KI-Kosten im laufenden Kalendermonat (UTC)
create or replace function public.ai_cost_current_month()
returns numeric
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(sum(estimated_cost_usd), 0)
    from public.ai_usage
   where user_id = (select auth.uid())
     and created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc';
$$;

-- -----------------------------------------------------------------------------
-- updated_at-Trigger
-- -----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'user_profiles', 'user_settings', 'style_preferences', 'learned_preferences', 'categories',
    'clothing_items', 'outfits', 'outfit_collections', 'shopping_recommendations', 'wishlist_items',
    'budgets', 'calendar_entries', 'trips', 'packing_lists', 'packing_list_items', 'chat_sessions'
  ]
  loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_updated_at', t);
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  -- Tabellen mit Spalte user_id: vollständiger CRUD-Zugriff nur auf eigene Zeilen
  foreach t in array array[
    'learned_preferences', 'clothing_items', 'clothing_images', 'tags', 'clothing_tags',
    'clothing_status_history', 'outfits', 'outfit_items', 'outfit_collections',
    'outfit_collection_items', 'shopping_recommendations', 'wishlist_items',
    'product_price_history', 'budgets', 'calendar_entries', 'outfit_wear_history',
    'wear_history_items', 'outfit_feedback', 'trips', 'packing_lists', 'packing_list_items',
    'chat_sessions', 'chat_messages', 'analysis_cache', 'user_settings', 'style_preferences'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))',
      t || '_select_own', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))',
      t || '_insert_own', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_update_own', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))',
      t || '_delete_own', t);
  end loop;
end;
$$;

-- Statusverlauf wird ausschließlich per Trigger geschrieben
drop policy clothing_status_history_insert_own on public.clothing_status_history;
drop policy clothing_status_history_update_own on public.clothing_status_history;

-- KI-Nutzung: Nutzer darf lesen, aber nicht manipulieren (Schreiben nur serverseitig
-- über den Service-Role-Key, der RLS umgeht).
alter table public.ai_usage enable row level security;
create policy ai_usage_select_own on public.ai_usage
  for select to authenticated using (user_id = (select auth.uid()));

-- Profile: Primärschlüssel ist die Nutzer-ID
alter table public.user_profiles enable row level security;
create policy user_profiles_select_own on public.user_profiles
  for select to authenticated using (id = (select auth.uid()));
create policy user_profiles_update_own on public.user_profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Kategorien: Systemkategorien für alle angemeldeten Nutzer lesbar, eigene voll verwaltbar
alter table public.categories enable row level security;
create policy categories_select on public.categories
  for select to authenticated using (user_id is null or user_id = (select auth.uid()));
create policy categories_insert_own on public.categories
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy categories_update_own on public.categories
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy categories_delete_own on public.categories
  for delete to authenticated using (user_id = (select auth.uid()));

-- Anonyme Rolle erhält keinerlei Tabellenrechte
revoke all on all tables in schema public from anon;

-- -----------------------------------------------------------------------------
-- Neuer Nutzer: Profil, Einstellungen, Stilprofil und Standard-Sammlungen anlegen
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_profiles (id, display_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'display_name', ''));

  insert into public.user_settings (user_id) values (new.id);
  insert into public.style_preferences (user_id) values (new.id);

  insert into public.outfit_collections (user_id, name, sort_order)
  select new.id, n, ord
    from unnest(array['Büro', 'Freizeit', 'Business Casual', 'Smart Casual', 'Sommer',
                      'Winter', 'Urlaub', 'Restaurant', 'Besondere Anlässe'])
         with ordinality as c(n, ord);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Storage: privater Bucket, Ordnerstruktur <user_id>/...
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wardrobe', 'wardrobe', false, 15728640,
        array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do nothing;

create policy wardrobe_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy wardrobe_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy wardrobe_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy wardrobe_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text);
