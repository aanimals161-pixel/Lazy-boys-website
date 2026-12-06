-- Initial Lazy Boys catalog. Run after schema.sql on a brand-new database.
-- Safe to run again: existing ids are left untouched.

insert into public.catalog_categories (id, label, icon, description, sort_order, active)
values
  ('burger', 'Beef burgers', '🍔', 'Smashed, stacked and seriously saucy.', 0, true),
  ('chicken-burger', 'Chicken burgers', '🍗', 'Crispy, juicy, and seriously craveable.', 1, true),
  ('wrap', 'Wrap', '🌯', 'One wrap. Zero regrets.', 2, true),
  ('fries', 'Fries', '🍟', 'Six crispy personalities. Pick your mood.', 3, true),
  ('addons', 'Add-ons', '＋', 'Small upgrades. Big main-character energy.', 4, true)
on conflict (id) do nothing;

insert into public.catalog_products
  (id, category_id, name, price, description, image, tags, emoji, note, tone, customizable, active, sort_order)
values
  ('classic-smash', 'burger', 'Lazy Boys Classic Burger', 149, 'Juicy beef patty, melted cheese, fresh toppings, and our signature sauce.', '/images/burger-classic.jpg', '["Bestseller"]', '🍔', '', 'mustard', true, true, 0),
  ('double-trouble', 'burger', 'Butter Garlic Burger', 229, 'Beef patty loaded with buttery garlic flavor, melted cheese, and a rich finish.', '/images/burger-double.jpg', '["Most loved"]', '🍔', '', 'sky', true, true, 1),
  ('smoky-bbq', 'burger', 'Lazy Cheese Burger', 249, 'A cheesy beef burger made for comfort cravings, stacked and satisfying.', '/images/burger-bbq.jpg', '["Cheesy"]', '🍔', '', 'peach', true, true, 2),
  ('truffle-af', 'burger', 'Lazzinger Burger', 279, 'Crispy, saucy, and bold — a lazy favorite with a serious crunch.', '/images/burger-truffle.jpg', '["Signature"]', '🍔', '', 'lilac', true, true, 3),
  ('firestarter', 'chicken-burger', 'Laidback Chick Burger', 259, 'Crispy chicken, fresh layers, and creamy sauce in a perfectly laidback bite.', '/images/burger-spicy.jpg', '["Chicken"]', '🍗', '', 'mint', true, true, 4),
  ('lazy-kebab-wrap', 'wrap', 'Chipotle Chicken Wrap', 189, 'Grilled chicken, chipotle-style sauce, and fresh crunch wrapped warm.', '/images/wrap.jpg', '["Wrap"]', '🌯', '', 'mustard', true, true, 5),
  ('fries-classic', 'fries', 'Curly Fries', 79, 'Golden curly fries, crispy on the outside and fluffy inside.', '/images/fries-classic.jpg', '["Crispy"]', '🍟', '', 'cream', false, true, 6),
  ('fries-masala', 'fries', 'Saucy Curly', 99, 'Curly fries tossed in a saucy, crave-worthy coating.', '/images/fries-masala.jpg', '["Saucy"]', '🍟', '', 'mustard', false, true, 7),
  ('fries-cheesy', 'fries', 'Loaded Curly', 139, 'Curly fries loaded with toppings for a bigger, messier bite.', '/images/fries-loaded.jpg', '["Loaded"]', '🍟', '', 'sky', false, true, 8),
  ('fries-peri', 'fries', 'Straight Fries', 109, 'Classic straight-cut fries, golden and perfectly salted.', '/images/fries-spicy.jpg', '["Classic"]', '🍟', '', 'peach', false, true, 9),
  ('fries-chilli-garlic', 'fries', 'Saucy Straight', 109, 'Straight fries coated in sauce for extra flavor in every bite.', '/images/fries-garlic.jpg', '["Saucy"]', '🍟', '', 'mint', false, true, 10),
  ('fries-truffle', 'fries', 'Loaded Straight', 159, 'Straight fries piled with loaded toppings for the full Lazy Boys treatment.', '/images/fries-truffle.jpg', '["Loaded"]', '🍟', '', 'lilac', false, true, 11),
  ('chicken-tenders', 'addons', 'Chicken Tenders (3 pcs)', 89, '', '', '[]', '🍗', 'Crispy, golden, and made for dipping.', 'mustard', false, true, 12),
  ('spicy-saucy-tenders', 'addons', 'Spicy Saucy Tenders (3 pcs)', 99, '', '', '[]', '🔥', 'Saucy, spicy, and seriously addictive.', 'mustard', false, true, 13),
  ('extra-dip-sauce', 'addons', 'Extra Dip Sauce', 29, '', '', '[]', '🥣', 'One more dunk won''t hurt.', 'mustard', false, true, 14),
  ('extra-patty', 'addons', 'Extra Beef Patty', 89, '', '', '[]', '🥩', 'Because one is never enough.', 'mustard', false, true, 15)
on conflict (id) do nothing;

insert into public.tax_settings (id, name, rate_percent, enabled, applies_to_delivery)
values (1, 'Sales Tax', 0, false, false)
on conflict (id) do nothing;
