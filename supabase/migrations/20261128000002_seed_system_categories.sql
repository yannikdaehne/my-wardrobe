-- =============================================================================
-- Vordefinierte Systemkategorien (user_id = NULL). Dies sind Stammdaten, keine
-- Testdaten. Eigene Kategorien legen Nutzer zusätzlich mit ihrer user_id an.
-- =============================================================================

with parents (slug, name, default_slot, sort_order) as (
  values
    ('tops',        'Oberteile',          'top',       10),
    ('bottoms',     'Hosen',              'bottom',    20),
    ('outerwear',   'Jacken und Mäntel',  'outerwear', 30),
    ('shoes',       'Schuhe',             'shoes',     40),
    ('accessories', 'Accessoires',        'accessory', 50),
    ('suits',       'Anzüge',             'one_piece', 60),
    ('sportswear',  'Sportbekleidung',    'other',     70),
    ('underwear',   'Unterwäsche',        'underwear', 80),
    ('socks',       'Socken',             'socks',     90),
    ('other',       'Sonstiges',          'other',    100)
)
insert into public.categories (user_id, parent_id, slug, name, default_slot, sort_order)
select null, null, slug, name, default_slot, sort_order from parents;

with children (parent_slug, slug, name, default_slot, sort_order) as (
  values
    ('tops', 't_shirts',      'T-Shirts',            'top',       1),
    ('tops', 'polos',         'Poloshirts',          'top',       2),
    ('tops', 'shirts',        'Hemden',              'top',       3),
    ('tops', 'sweaters',      'Pullover',            'mid_layer', 4),
    ('tops', 'knitwear',      'Strickpullover',      'mid_layer', 5),
    ('tops', 'cardigans',     'Cardigans',           'mid_layer', 6),
    ('tops', 'sweatshirts',   'Sweatshirts',         'mid_layer', 7),
    ('tops', 'hoodies',       'Hoodies',             'mid_layer', 8),
    ('tops', 'turtlenecks',   'Rollkragenpullover',  'mid_layer', 9),
    ('tops', 'vests',         'Westen',              'mid_layer', 10),

    ('bottoms', 'jeans',          'Jeans',          'bottom', 1),
    ('bottoms', 'chinos',         'Chinos',         'bottom', 2),
    ('bottoms', 'trousers',       'Stoffhosen',     'bottom', 3),
    ('bottoms', 'suit_trousers',  'Anzughosen',     'bottom', 4),
    ('bottoms', 'shorts',         'Shorts',         'bottom', 5),
    ('bottoms', 'casual_pants',   'Freizeithosen',  'bottom', 6),
    ('bottoms', 'sport_pants',    'Sporthosen',     'bottom', 7),

    ('outerwear', 'leather_jackets',    'Lederjacken',      'outerwear', 1),
    ('outerwear', 'bomber_jackets',     'Bomberjacken',     'outerwear', 2),
    ('outerwear', 'transition_jackets', 'Übergangsjacken',  'outerwear', 3),
    ('outerwear', 'winter_jackets',     'Winterjacken',     'outerwear', 4),
    ('outerwear', 'wool_coats',         'Wollmäntel',       'outerwear', 5),
    ('outerwear', 'trench_coats',       'Trenchcoats',      'outerwear', 6),
    ('outerwear', 'sport_coats',        'Sakkos',           'outerwear', 7),
    ('outerwear', 'blazers',            'Blazer',           'outerwear', 8),

    ('shoes', 'sneakers',       'Sneaker',         'shoes', 1),
    ('shoes', 'chelsea_boots',  'Chelsea Boots',   'shoes', 2),
    ('shoes', 'boots',          'Stiefel',         'shoes', 3),
    ('shoes', 'loafers',        'Loafer',          'shoes', 4),
    ('shoes', 'derbies',        'Derby-Schuhe',    'shoes', 5),
    ('shoes', 'oxfords',        'Oxford-Schuhe',   'shoes', 6),
    ('shoes', 'sport_shoes',    'Sportschuhe',     'shoes', 7),
    ('shoes', 'sandals',        'Sandalen',        'shoes', 8),

    ('accessories', 'watches',     'Uhren',         'watch',     1),
    ('accessories', 'belts',       'Gürtel',        'belt',      2),
    ('accessories', 'scarves',     'Schals',        'accessory', 3),
    ('accessories', 'beanies',     'Mützen',        'accessory', 4),
    ('accessories', 'sunglasses',  'Sonnenbrillen', 'accessory', 5),
    ('accessories', 'ties',        'Krawatten',     'accessory', 6),
    ('accessories', 'bags',        'Taschen',       'bag',       7),
    ('accessories', 'jewelry',     'Schmuck',       'accessory', 8)
)
insert into public.categories (user_id, parent_id, slug, name, default_slot, sort_order)
select null, p.id, c.slug, c.name, c.default_slot, c.sort_order
  from children c
  join public.categories p on p.slug = c.parent_slug and p.parent_id is null and p.user_id is null;
