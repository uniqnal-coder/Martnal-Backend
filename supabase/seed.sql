-- MartNal development seed: the catalog from the designs. Runs on `supabase db reset` (local)
-- and in `pnpm test:db`; never on production (`supabase db push` skips it).

update public.store_settings
   set shipping_fee = 10, free_shipping_threshold = 500, delivery_min_days = 2, delivery_max_days = 3,
       support_phone = '+964 750 000 0000', support_email = 'support@martnal.com'
 where id = 1;

insert into public.categories (slug, name, icon, sort_order, description) values
  ('engine-parts',   'Engine Parts',   'engine',      1, 'Pistons, gaskets, spark plugs and more'),
  ('brake-system',   'Brake System',   'brakes',      2, 'Discs, pads, calipers and hoses'),
  ('filters',        'Filters',        'filters',     3, 'Oil, air, fuel and cabin filters'),
  ('suspension',     'Suspension',     'suspension',  4, 'Shocks, struts and control arms'),
  ('batteries',      'Batteries',      'battery',     5, '12V car batteries'),
  ('lights',         'Lights',         'lights',      6, 'Headlights, tail lights and bulbs'),
  ('belts-hoses',    'Belts & Hoses',  'belts',       7, 'Timing belts, serpentine belts, hoses'),
  ('cooling-system', 'Cooling System', 'cooling',     8, 'Radiators, thermostats, water pumps'),
  ('electrical',     'Electrical',     'electrical',  9, 'Alternators, starters, sensors');

insert into public.categories (slug, name, icon, sort_order, parent_id)
select v.slug, v.name, 'brakes', v.sort_order, (select id from public.categories where slug = 'brake-system')
  from (values ('brake-discs', 'Disc', 1), ('brake-pads', 'Pads', 2),
               ('brake-calipers', 'Calipers', 3), ('brake-hoses', 'Hoses', 4)) as v(slug, name, sort_order);

insert into public.products
  (category_id, sku, slug, name, brand, description, price, compare_at_price, stock, is_featured, features, compatible_with)
select (select id from public.categories where slug = v.category), v.sku, v.slug, v.name, v.brand, v.description,
       v.price, v.compare_at, v.stock, v.featured, v.features, v.compatible
  from (values
    ('brake-discs', 'BRK-DSC-F01', 'brake-disc-front', 'Brake Disc (Front)', 'MartNal Pro',
     'Premium quality brake disc for maximum safety and performance.', 79.99, 99.99, 42, true,
     array['High Performance', 'Long Life', 'Perfect Fit'], array['BMW 5 Series 2017-2023', 'BMW 3 Series 2019-2024']),
    ('brake-pads', 'BRK-PAD-S01', 'brake-pads-set', 'Brake Pads (Set)', 'MartNal Pro',
     'Low-dust ceramic brake pads, a full axle set.', 39.99, 49.99, 120, true,
     array['Low Dust', 'Quiet Braking', 'Perfect Fit'], array['BMW 5 Series 2017-2023', 'Toyota Camry 2018-2024']),
    ('brake-calipers', 'BRK-CAL-R01', 'brake-caliper', 'Brake Caliper', 'Brembo',
     'Four-piston performance caliper with red powder coat.', 129.99, null, 14, false,
     array['High Performance', 'Corrosion Resistant'], array['BMW 5 Series 2017-2023']),
    ('brake-hoses', 'BRK-HOS-01', 'brake-hose', 'Brake Hose', 'MartNal',
     'Reinforced rubber brake hose.', 24.99, null, 60, false,
     array['Long Life'], array['Universal']),
    ('batteries', 'BAT-12V-70', 'car-battery-12v-70ah', 'Car Battery 12V 70Ah', 'MartNal',
     'Maintenance-free 12V 70Ah battery with 640A cold cranking.', 129.99, null, 35, true,
     array['Maintenance Free', '2 Year Warranty'], array['Most sedans and SUVs']),
    ('filters', 'FLT-OIL-01', 'oil-filter', 'Oil Filter', 'Mann',
     'High-efficiency oil filter.', 9.99, 12.99, 300, false,
     array['High Filtration', 'Perfect Fit'], array['Toyota Corolla 2014-2024', 'Hyundai Elantra 2016-2023']),
    ('filters', 'FLT-AIR-01', 'air-filter', 'Air Filter', 'Bosch',
     'Engine air filter for clean intake air.', 14.99, null, 180, false,
     array['High Airflow'], array['Kia Sportage 2016-2022']),
    ('engine-parts', 'ENG-SPK-04', 'spark-plugs-set-of-4', 'Spark Plugs (Set of 4)', 'NGK',
     'Iridium spark plugs for smooth ignition.', 34.99, 44.99, 90, true,
     array['Iridium Tip', 'Long Life'], array['Toyota Camry 2018-2024', 'Honda Accord 2018-2022']),
    ('suspension', 'SUS-SHK-F01', 'shock-absorber-front', 'Shock Absorber (Front)', 'Monroe',
     'Gas-charged front shock absorber.', 69.99, 84.99, 28, false,
     array['Smooth Ride', 'Perfect Fit'], array['Nissan Patrol 2010-2020']),
    ('lights', 'LGT-HDL-L01', 'led-headlight', 'LED Headlight', 'Philips',
     'Projector LED headlight assembly.', 189.99, 229.99, 12, true,
     array['Bright LED', 'Plug and Play'], array['BMW 5 Series 2017-2023']),
    ('belts-hoses', 'BLT-TMG-01', 'timing-belt-kit', 'Timing Belt Kit', 'Gates',
     'Timing belt with tensioner and idler.', 89.99, null, 22, false,
     array['Complete Kit'], array['Hyundai Sonata 2011-2019']),
    ('cooling-system', 'COL-RAD-01', 'radiator', 'Radiator', 'Denso',
     'Aluminium core radiator.', 149.99, 179.99, 9, false,
     array['Efficient Cooling'], array['Toyota Land Cruiser 2008-2021']),
    ('electrical', 'ELC-ALT-01', 'alternator', 'Alternator', 'Bosch',
     '150A alternator, remanufactured to OE spec.', 219.99, null, 4, false,
     array['OE Quality'], array['Chevrolet Tahoe 2015-2020'])
  ) as v(category, sku, slug, name, brand, description, price, compare_at, stock, featured, features, compatible);

insert into public.banners (title, highlight, subtitle, cta_label, link_type, sort_order) values
  ('High Quality', 'Car Spare Parts', 'Original • Reliable • Best Price', 'Shop Now', 'offers', 1),
  ('Premium', 'Up to 40% OFF', 'Brakes, filters and more', 'Shop Now', 'offers', 2);
