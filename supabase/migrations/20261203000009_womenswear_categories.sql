-- =============================================================================
-- Damenmode in den Systemkategorien: Kleider und Jumpsuits als eigener Bereich,
-- dazu Blusen, Tops, Röcke, Leggings und typische Damenschuhe. Nur Ergänzungen –
-- bestehende Kategorien und Kleidungsstücke bleiben unverändert (bis auf den Namen
-- „Hosen“ → „Hosen und Röcke“). Stammdaten, keine Testdaten.
-- =============================================================================

insert into public.categories (user_id, parent_id, slug, name, default_slot, sort_order)
values (null, null, 'dresses', 'Kleider und Jumpsuits', 'one_piece', 65);

update public.categories set name = 'Hosen und Röcke'
 where user_id is null and parent_id is null and slug = 'bottoms';

with children (parent_slug, slug, name, default_slot, sort_order) as (
  values
    ('tops',    'blouses',       'Blusen',        'top',       11),
    ('tops',    'tops',          'Tops',          'top',       12),
    ('bottoms', 'skirts',        'Röcke',         'bottom',     8),
    ('bottoms', 'leggings',      'Leggings',      'bottom',     9),
    ('shoes',   'pumps',         'Pumps',         'shoes',      9),
    ('shoes',   'ballerinas',    'Ballerinas',    'shoes',     10),
    ('shoes',   'ankle_boots',   'Stiefeletten',  'shoes',     11),
    ('shoes',   'mules',         'Mules',         'shoes',     12),
    ('shoes',   'heeled_sandals','Sandaletten',   'shoes',     13),
    ('dresses', 'dresses',       'Kleider',       'one_piece',  1),
    ('dresses', 'jumpsuits',     'Jumpsuits',     'one_piece',  2)
)
insert into public.categories (user_id, parent_id, slug, name, default_slot, sort_order)
select null, p.id, c.slug, c.name, c.default_slot, c.sort_order
  from children c
  join public.categories p on p.slug = c.parent_slug and p.parent_id is null and p.user_id is null;
