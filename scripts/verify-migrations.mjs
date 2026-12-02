// Prüft alle Migrationen in einer echten Postgres-Instanz (PGlite/WASM) ohne Docker.
// Die Supabase-Schemas auth/storage werden minimal nachgebildet. Anschließend
// werden RLS-Isolation, Trigger und zusammengesetzte Fremdschlüssel getestet.
// Aufruf: npm run db:verify
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { readdir, readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const db = new PGlite({ extensions: { pg_trgm } });

// --- Minimaler Supabase-Unterbau -------------------------------------------
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema extensions;
  create schema auth;
  create schema storage;
  grant usage on schema public, extensions, auth, storage to anon, authenticated, service_role;
  -- Wie neuere Supabase-Projekte: KEINE automatischen Tabellenrechte (auto_expose_new_tables = false).
  -- Die Migrationen müssen Rechte selbst vergeben.

  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant all on storage.objects to authenticated;
`);

// --- Migrationen ausführen ---------------------------------------------------
const dir = new URL("../supabase/migrations/", import.meta.url);
const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
for (const f of files) {
  await db.exec(await readFile(new URL(f, dir), "utf8"));
  console.log("✓ Migration", f);
}

// --- Rechte: jede Tabelle muss für authenticated/service_role freigegeben sein, nie für anon
{
  const missing = await db.query(`select c.relname, r.rolname from pg_class c
    join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
    cross join (values ('authenticated'), ('service_role')) r(rolname)
    where c.relkind = 'r' and not has_table_privilege(r.rolname, c.oid, 'select')`);
  assert.deepEqual(missing.rows, [], "Tabellen ohne SELECT-Recht: " + JSON.stringify(missing.rows));
  const anon = await db.query(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and has_table_privilege('anon', c.oid, 'select')`);
  assert.deepEqual(anon.rows, [], "anon darf keine Tabelle lesen");
  console.log("✓ Rechte: alle Tabellen für authenticated/service_role freigegeben, für anon gesperrt");
}

// --- Hilfsfunktionen ---------------------------------------------------------
const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";

async function as(userId, fn) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${userId}', false);`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
}
const one = async (sql, params) => (await db.query(sql, params)).rows[0];
const rejects = async (p, label) => {
  await assert.rejects(p, undefined, label);
  console.log("✓", label);
};

// --- Tests -------------------------------------------------------------------
await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values
  ('${A}', 'a@example.test', '{"display_name":"Anna"}'), ('${B}', 'b@example.test', '{}')`);

let r = await one(`select
  (select count(*) from public.user_profiles) as profiles,
  (select count(*) from public.user_settings) as settings,
  (select count(*) from public.style_preferences) as styles,
  (select count(*) from public.outfit_collections where user_id = $1) as collections,
  (select display_name from public.user_profiles where id = $1) as name`, [A]);
assert.equal(Number(r.profiles), 2);
assert.equal(Number(r.settings), 2);
assert.equal(Number(r.collections), 9);
assert.equal(r.name, "Anna");
console.log("✓ Registrierungs-Trigger legt Profil, Einstellungen, Stilprofil und 9 Sammlungen an");

r = await one(`select count(*) filter (where parent_id is null) as parents, count(*) filter (where parent_id is not null) as children from public.categories`);
assert.equal(Number(r.parents), 11);
assert.equal(Number(r.children), 52);
console.log("✓ 11 Haupt- und 52 Unterkategorien angelegt (inkl. Damenmode)");

const itemA = await as(A, () =>
  one(`insert into public.clothing_items (user_id, name, brand, primary_color, materials, seasons)
       values ($1, 'Dunkelblaue Jeans', 'Levi''s', 'Dunkelblau', '{Denim}', '{spring,autumn}') returning id, search_vector`, [A]),
);
assert.ok(itemA.search_vector.includes("jean"), "Suchvektor gefüllt");
console.log("✓ Kleidungsstück angelegt, Volltext-Suchvektor befüllt");

r = await as(B, () => one(`select count(*) as n from public.clothing_items`));
assert.equal(Number(r.n), 0);
console.log("✓ RLS: Nutzer B sieht Kleidungsstücke von A nicht");

r = await as(B, () => one(`with u as (update public.clothing_items set name = 'gehackt' where id = $1 returning 1) select count(*) as n from u`, [itemA.id]));
assert.equal(Number(r.n), 0);
console.log("✓ RLS: Nutzer B kann Kleidungsstücke von A nicht ändern");

await rejects(
  as(B, () => db.query(`insert into public.clothing_items (user_id, name) values ($1, 'Fremd')`, [A])),
  "RLS: Nutzer B kann nicht im Namen von A einfügen",
);

await rejects(
  as(A, () => db.query(`insert into public.clothing_items (user_id, name, seasons) values ($1, 'X', '{monsoon}')`, [A])),
  "CHECK: ungültige Jahreszeit wird abgewiesen",
);

const outfitB = await as(B, () => one(`insert into public.outfits (user_id, name) values ($1, 'B-Outfit') returning id`, [B]));
await rejects(
  as(B, () => db.query(`insert into public.outfit_items (outfit_id, item_id, user_id, slot) values ($1, $2, $3, 'bottom')`, [outfitB.id, itemA.id, B])),
  "Fremdschlüssel: fremdes Kleidungsstück kann nicht in eigenes Outfit",
);

const outfitA = await as(A, () => one(`insert into public.outfits (user_id, name) values ($1, 'Büro-Look') returning id`, [A]));
await as(A, () => db.query(`insert into public.outfit_items (outfit_id, item_id, user_id, slot) values ($1, $2, $3, 'bottom')`, [outfitA.id, itemA.id, A]));

const wear = await as(A, () =>
  one(`insert into public.outfit_wear_history (user_id, outfit_id, worn_on) values ($1, $2, '2026-11-20') returning id`, [A, outfitA.id]),
);
await as(A, () =>
  db.query(`insert into public.wear_history_items (wear_id, item_id, user_id, sent_to_laundry) values ($1, $2, $3, true)`, [wear.id, itemA.id, A]),
);
r = await as(A, () => one(`select wear_count, last_worn_on::text as last, status from public.clothing_items where id = $1`, [itemA.id]));
assert.deepEqual([r.wear_count, r.last, r.status], [1, "2026-11-20", "laundry"]);
r = await as(A, () => one(`select wear_count from public.outfits where id = $1`, [outfitA.id]));
assert.equal(r.wear_count, 1);
console.log("✓ Tragen: Zähler, letztes Tragedatum und Wäsche-Status werden per Trigger gepflegt");

r = await as(A, () => one(`select array_agg(coalesce(from_status,'∅') || '→' || to_status order by changed_at) as h from public.clothing_status_history where item_id = $1`, [itemA.id]));
assert.deepEqual(r.h, ["∅→available", "available→laundry"]);
console.log("✓ Statusverlauf wird automatisch protokolliert");

await rejects(
  as(A, () => db.query(`insert into public.clothing_status_history (user_id, item_id, to_status) values ($1, $2, 'lent')`, [A, itemA.id])),
  "Statusverlauf ist für Nutzer schreibgeschützt",
);

await as(A, () => db.query(`delete from public.outfit_wear_history where id = $1`, [wear.id]));
r = await as(A, () => one(`select wear_count, last_worn_on from public.clothing_items where id = $1`, [itemA.id]));
assert.deepEqual([r.wear_count, r.last_worn_on], [0, null]);
console.log("✓ Löschen eines Trage-Eintrags korrigiert die Zähler");

await rejects(
  as(A, () => db.query(`insert into public.ai_usage (user_id, feature, model) values ($1, 'x', 'y')`, [A])),
  "KI-Nutzung kann vom Nutzer nicht manipuliert werden",
);
await db.query(`insert into public.ai_usage (user_id, feature, model, estimated_cost_usd) values ($1, 'stylist_chat', 'claude-opus-5-5', 0.42)`, [A]);
r = await as(A, () => one(`select public.ai_cost_current_month() as c`));
assert.equal(Number(r.c), 0.42);
r = await as(B, () => one(`select public.ai_cost_current_month() as c`));
assert.equal(Number(r.c), 0);
console.log("✓ KI-Kosten des Monats werden pro Nutzer korrekt summiert");

await rejects(
  as(A, () => db.query(`insert into public.categories (user_id, slug, name) values (null, 'hack', 'Hack')`)),
  "Systemkategorien können nicht von Nutzern angelegt werden",
);
await as(A, () => db.query(`insert into public.categories (user_id, slug, name) values ($1, 'trachten', 'Trachten')`, [A]));
r = await as(B, () => one(`select count(*) as n from public.categories where slug = 'trachten'`));
assert.equal(Number(r.n), 0);
console.log("✓ Eigene Kategorien sind privat");

await as(A, () =>
  db.query(`update public.clothing_items set product_url_normalized = 'https://shop.example/p/501', model = '501' where id = $1`, [itemA.id]),
);
let dups = await as(A, () => db.query(`select * from public.find_duplicate_candidates('dunkelblaue jeans 501', 'Levi''s', null, null, null)`));
assert.equal(dups.rows.length, 1);
assert.ok(dups.rows[0].name_similarity > 0.35 && dups.rows[0].brand_match);
dups = await as(A, () => db.query(`select * from public.find_duplicate_candidates('Völlig anderes', null, null, null, 'https://shop.example/p/501')`));
assert.equal(dups.rows[0]?.url_match, true);
dups = await as(B, () => db.query(`select * from public.find_duplicate_candidates('Dunkelblaue Jeans', null, null, null, 'https://shop.example/p/501')`));
assert.equal(dups.rows.length, 0);
console.log("✓ Duplikatsuche: Namensähnlichkeit, URL-Treffer, nur eigene Teile");

r = await as(A, () => one(`select public.wardrobe_facets() as f`));
assert.equal(r.f.brands[0].value, "Levi's");
assert.equal(r.f.materials[0].value, "Denim");
r = await as(B, () => one(`select public.wardrobe_facets() as f`));
assert.deepEqual(r.f, {});
console.log("✓ Filter-Facetten liefern nur eigene Werte");

await as(A, () => db.query(`insert into storage.objects (bucket_id, name) values ('wardrobe', $1)`, [`${A}/items/x/original.jpg`]));
await rejects(
  as(B, () => db.query(`insert into storage.objects (bucket_id, name) values ('wardrobe', $1)`, [`${A}/items/x/evil.jpg`])),
  "Storage: Upload in fremden Ordner verhindert",
);
r = await as(B, () => one(`select count(*) as n from storage.objects`));
assert.equal(Number(r.n), 0);
console.log("✓ Storage: fremde Bilder nicht sichtbar");

await as(A, () => db.query(`update public.style_preferences set height_cm = 182, sizes = '{"shoes":"43"}', fit_notes = 'lange Arme' where user_id = $1`, [A]));
r = await as(B, () => one(`select count(*) as n from public.style_preferences where height_cm is not null`));
assert.equal(Number(r.n), 0);
await rejects(
  as(A, () => db.query(`update public.style_preferences set height_cm = 400 where user_id = $1`, [A])),
  "Stilprofil: unplausible Körpergröße wird abgewiesen",
);
console.log("✓ Stilprofil: Maße/Größen speicherbar und privat");

await as(A, () => db.query(
  `update public.style_preferences set department = 'men', birth_year = 1994, body_type = 'athletic', occupation = 'Berater',
     dress_code = 'business_casual', hobbies = '{Wandern,Golf}', budget_level = 'mid', shopping_values = '{Langlebigkeit}',
     model_appearance = '{"skin_tone":"light"}' where user_id = $1`, [A]));
await as(A, () => db.query(`update public.user_settings set onboarding_completed_at = now() where user_id = $1`, [A]));
r = await as(B, () => one(`select count(*) as n from public.style_preferences where birth_year is not null or department is not null`));
assert.equal(Number(r.n), 0);
await rejects(
  as(A, () => db.query(`update public.style_preferences set body_type = 'riesig' where user_id = $1`, [A])),
  "Persönliches Profil: unbekannter Körperbau abgewiesen",
);
await rejects(
  as(A, () => db.query(`update public.style_preferences set model_appearance = '[]' where user_id = $1`, [A])),
  "Persönliches Profil: Model-Aussehen muss ein Objekt sein",
);
console.log("✓ Persönliches Profil: speicherbar, privat, nur gültige Werte");

await as(A, () => db.query(`update public.user_settings set home_location_name = 'Hamburg', home_latitude = 53.55, home_longitude = 9.99, home_timezone = 'Europe/Berlin' where user_id = $1`, [A]));
r = await as(B, () => one(`select count(*) as n from public.user_settings where home_latitude is not null`));
assert.equal(Number(r.n), 0);
await rejects(
  as(A, () => db.query(`update public.user_settings set home_longitude = null where user_id = $1`, [A])),
  "Heimatort: Koordinaten nur vollständig",
);
await rejects(
  as(A, () => db.query(`update public.user_settings set home_latitude = 123 where user_id = $1`, [A])),
  "Heimatort: unplausible Koordinaten abgewiesen",
);
console.log("✓ Heimatort: speicherbar, privat, nur gültige und vollständige Koordinaten");

// --- Produktkatalog: nur service_role schreibt, alle Angemeldeten lesen, Suche nur frische Feeds
await db.exec(`set role service_role`);
await db.exec(`insert into public.catalog_feeds (id, network, merchant, last_imported_at) values
  ('awin:1', 'awin', 'Shop Eins', now() - interval '1 minute'), ('awin:2', 'awin', 'Alter Shop', now() - interval '3 days')`);
await db.exec(`insert into public.catalog_products (feed_id, external_id, merchant, brand, name, url, price, color, sizes, gender, category, seen_at) values
  ('awin:1', 'a1', 'Shop Eins', 'Gant', 'Chino Slim Fit', 'https://shop.example/a1', 89.95, 'Beige', '{"32/32","33/32"}', 'men', 'Herren > Hosen', now()),
  ('awin:1', 'a2', 'Shop Eins', 'Gant', 'Chino Regular', 'https://shop.example/a2', 129, 'Navy', '{}', 'men', 'Herren > Hosen', now()),
  ('awin:1', 'a3', 'Shop Eins', 'Mango', 'Chino Damen', 'https://shop.example/a3', 49, 'Beige', '{}', 'women', 'Damen > Hosen', now()),
  ('awin:1', 'a4', 'Shop Eins', 'Gant', 'Chino ausverkauft', 'https://shop.example/a4', 79, 'Beige', '{}', 'men', 'Herren > Hosen', now()),
  ('awin:2', 'b1', 'Alter Shop', 'X', 'Chino alt', 'https://old.example/b1', 59, 'Beige', '{}', 'men', 'Hosen', now() - interval '3 days')`);
await db.exec(`update public.catalog_products set in_stock = false where external_id = 'a4'; reset role;`);
r = await as(B, () => db.query(`select external_id, size_match from public.search_catalog('chino', 'beig', 'men', 100, '32/32', 10)`));
assert.deepEqual(r.rows.map((x) => x.external_id), ["a1"], "Suche: Abteilung, Preis, lieferbar, frisch: " + JSON.stringify(r.rows));
assert.equal(r.rows[0].size_match, true);
r = await as(B, () => db.query(`select external_id from public.search_catalog('chino', null, 'men', null, null, 10)`));
assert.deepEqual(r.rows.map((x) => x.external_id).sort(), ["a1", "a2"]);
console.log("✓ Katalog: Suche filtert Abteilung, Preis, Größe, Lieferbarkeit und veraltete Feeds");
await db.exec(`set role service_role; insert into public.catalog_products (feed_id, external_id, merchant, name, url, price, color, gender, category) values
  ('awin:1', 'c1', 'Shop Eins', 'Stretch-Chinohose', 'https://shop.example/c1', 69, 'Navyblau', 'men', 'Herren'),
  ('awin:1', 'c2', 'Shop Eins', 'Sneakers Leder', 'https://shop.example/c2', 99, 'Weiß', 'men', 'Herren > Schuhe'),
  ('awin:1', 'c3', 'Shop Eins', 'Slim Fit Stretch', 'https://shop.example/c3', 79, 'Oliv', 'men', 'Herren > Hosen > Chinos'); reset role;`);
r = await as(B, () => db.query(`select external_id from public.search_catalog('chino:* | chinohose:* | chinos:*', 'navy:*', 'men', null, null, 10)`));
assert.equal(r.rows[0].external_id, "c1", "Präfixsuche findet zusammengesetzte Wörter, Farbe zuerst: " + JSON.stringify(r.rows));
assert.ok(r.rows.some((x) => x.external_id === "c3"), "Kategorie zählt");
assert.ok(!r.rows.some((x) => x.external_id === "c2"));
r = await as(B, () => db.query(`select external_id from public.search_catalog('sneaker:*', null, 'men', null, null, 10)`));
assert.deepEqual(r.rows.map((x) => x.external_id), ["c2"]);
console.log("✓ Katalog: Präfixsuche (Chinohose), Kategorie und Farbe in der Reihenfolge");
await rejects(
  as(B, () => db.query(`insert into public.catalog_products (feed_id, external_id, merchant, name, url, price) values ('awin:1', 'x', 'x', 'x', 'https://x.example', 1)`)),
  "Katalog: Nutzer können nichts eintragen",
);
await rejects(as(B, () => db.query(`update public.catalog_products set price = 1`)), "Katalog: Nutzer können nichts ändern");
await rejects(db.query(`set role anon; select * from public.catalog_products`).finally(() => db.exec("reset role")), "Katalog: anon hat keinen Zugriff");
await rejects(
  db.query(`insert into public.catalog_products (feed_id, external_id, merchant, name, url, price) values ('awin:1', 'y', 'x', 'x', 'http://unsicher.example', 1)`),
  "Katalog: nur https-Links",
);
console.log("✓ Katalog: nur lesbar für Nutzer, nicht änderbar");

await db.query(`delete from auth.users where id = $1`, [A]);
r = await one(`select (select count(*) from public.clothing_items where user_id = $1) + (select count(*) from public.outfits where user_id = $1)
  + (select count(*) from public.user_profiles where id = $1) + (select count(*) from public.ai_usage where user_id = $1) as n`, [A]);
assert.equal(Number(r.n), 0);
console.log("✓ Account-Löschung entfernt alle Daten (ON DELETE CASCADE)");

console.log("\nAlle Datenbankprüfungen bestanden.");
await db.close();
