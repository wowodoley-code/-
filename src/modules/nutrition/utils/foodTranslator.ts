import { FoodReferenceItem, FoodState } from '../types/nutrition.types';
import { OFFICIAL_FOOD_CATEGORIES } from '../constants/foodCategories';

// Complete English food dictionary for reference database items (100% covered)
const FOOD_NAME_EN_MAP: Record<string, string> = {
  // Bread & Bakery
  bread_white: 'White Wheat Bread',
  bread_wheat: 'Wheat Bread',
  baton: 'Sliced Baton Loaf',
  bread_rye: 'Dark Rye Bread',
  bread_rye_wheat: 'Rye-Wheat Bread',
  bread_darnitsky: 'Darnitsky Rye-Wheat Bread',
  bread_borodinsky: 'Borodinsky Rye Bread',
  bread_whole_grain: 'Whole Grain Bread',
  bread_bran: 'Bran Bread',
  bread_toast: 'Toast Bread',
  baguette: 'French Baguette',
  lavash_thin: 'Thin Armenian Pita / Lavash',
  pita: 'Wheat Pita',
  bun_sweet: 'Sweet Bun',
  croissant_butter: 'Classic Butter Croissant',
  crackers_rusks: 'Wheat Rusks / Breadcrumbs',
  sushki: 'Sushki / Mini Bagels',
  khlebtsy_rye: 'Rye / Whole Grain Crispbreads',
  khlebtsy_rice: 'Rice / Buckwheat Crispbreads',
  cracker_dry: 'Savory Cracker',
  galettes: 'Plain Galettes',
  bliny_plain: 'Thin Pancakes (Blini)',
  oladi_plain: 'Classic Pancakes (Oladi)',
  syrniki_sweet: 'Cottage Cheese Pancakes (Syrniki)',
  pirozhok_cabbage: 'Baked Cabbage Patty',
  pirozhok_apple: 'Apple Pie Patty',

  // Grains & Cereals
  buckwheat_dry: 'Dry Buckwheat (Groats)',
  buckwheat_boiled: 'Boiled Buckwheat',
  rice_white_dry: 'Dry White Rice',
  rice_white_boiled: 'Boiled White Rice',
  rice_brown_dry: 'Dry Brown Rice',
  rice_brown_boiled: 'Boiled Brown / Wild Rice',
  rice_basmati_boiled: 'Boiled Basmati Rice',
  oats_dry: 'Rolled Oats (Hercules Dry)',
  oats_water: 'Oatmeal Porridge on Water',
  oats_milk: 'Oatmeal Porridge with Milk',
  barley_dry: 'Pearl Barley (Dry)',
  barley_boiled: 'Boiled Pearl Barley',
  millet_dry: 'Millet (Dry)',
  millet_boiled: 'Millet Porridge on Water',
  barley_grits_boiled: 'Boiled Crushed Barley Porridge',
  bulgur_dry: 'Dry Bulgur',
  bulgur_boiled: 'Boiled Bulgur',
  couscous_boiled: 'Boiled Couscous',
  quinoa_boiled: 'Boiled Quinoa',
  semolina_dry: 'Dry Semolina',
  semolina_boiled: 'Semolina Porridge with Milk',
  corn_grits_boiled: 'Cornmeal Porridge (Polenta)',
  corn_flakes: 'Unsweetened Corn Flakes',
  muesli_sugarfree: 'Baked Sugar-Free Muesli / Granola',
  flour_wheat: 'Wheat Flour (All-Purpose)',
  flour_rye: 'Whole Grain Rye Flour',

  // Pasta & Noodles
  pasta_dry: 'Dry Pasta (Durum Wheat)',
  pasta_boiled: 'Boiled Pasta (Al Dente)',
  spaghetti_boiled: 'Boiled Spaghetti',
  noodles_egg_boiled: 'Boiled Egg Noodles',
  vermicelli_boiled: 'Boiled Vermicelli',
  funchoza_boiled: 'Boiled Glass Noodles (Funchoza)',
  pasta_wholegrain_boiled: 'Boiled Whole Grain Pasta',
  pasta_bolognese: 'Pasta Bolognese with Meat Sauce',

  // Vegetables
  potato_raw: 'Raw Peeled Potatoes',
  potato_boiled: 'Boiled Potatoes',
  potato_in_skin: 'Jacket Potatoes (Boiled in Skin)',
  potato_mashed: 'Mashed Potatoes with Milk & Butter',
  potato_baked: 'Baked Potatoes',
  potato_fried: 'Pan-Fried Potatoes',
  potato_fries: 'French Fries',
  sweet_potato: 'Baked Sweet Potato (Yam)',
  corn_boiled: 'Boiled Corn on the Cob',
  corn_canned: 'Sweet Canned Corn',
  green_peas_canned: 'Canned Green Peas',
  green_peas_fresh: 'Fresh / Frozen Green Peas',
  cucumber_fresh: 'Fresh Cucumber',
  tomato_fresh: 'Fresh Tomato',
  cabbage_white: 'Fresh White Cabbage',
  cabbage_stewed: 'Braised Cabbage with Oil',
  cauliflower_boiled: 'Boiled Cauliflower',
  broccoli_boiled: 'Boiled Broccoli',
  zucchini_raw: 'Zucchini / Courgette',
  eggplant_cooked: 'Stewed / Baked Eggplant',
  carrot_fresh: 'Fresh Carrot',
  carrot_boiled: 'Boiled Carrot',
  beetroot_boiled: 'Boiled Beetroot',
  bell_pepper: 'Sweet Bell Pepper',
  onion_fresh: 'Fresh Yellow Onion',
  garlic_clove: 'Garlic Clove',
  pumpkin_baked: 'Baked Pumpkin',
  spinach_greens: 'Spinach & Salad Greens (Arugula, Iceberg)',
  radish_fresh: 'Fresh Radish',
  green_beans_cooked: 'Boiled Green Beans',
  avocado_fresh: 'Ripe Avocado',

  // Fruits
  apple_fresh: 'Fresh Apple with Skin',
  pear_fresh: 'Fresh Pear',
  banana_peeled: 'Peeled Banana',
  orange_peeled: 'Peeled Orange',
  mandarin_peeled: 'Peeled Mandarins / Tangerines',
  grapefruit_peeled: 'Peeled Grapefruit',
  lemon_fresh: 'Fresh Lemon with Peel',
  persimmon_fresh: 'Sweet Persimmon',
  grapes_fresh: 'Fresh Grapes',
  peach_fresh: 'Fresh Peach',
  nectarine_fresh: 'Fresh Nectarine',
  apricot_fresh: 'Fresh Apricots',
  plum_fresh: 'Fresh Plums',
  kiwi_fresh: 'Peeled Kiwi',
  pineapple_fresh: 'Fresh Pineapple',
  mango_fresh: 'Fresh Mango',
  pomegranate_seeds: 'Pomegranate Seeds',
  watermelon_pulp: 'Watermelon Flesh',
  melon_pulp: 'Melon Flesh',

  // Berries
  strawberry_fresh: 'Fresh Strawberries',
  raspberry_fresh: 'Fresh Raspberries',
  blueberry_fresh: 'Fresh Blueberries / Bilberries',
  sweet_cherry_fresh: 'Fresh Sweet Cherries',
  cherry_fresh: 'Fresh Sour Cherries',
  blackcurrant_fresh: 'Fresh Blackcurrants',
  redcurrant_fresh: 'Fresh Redcurrants',
  cranberry_fresh: 'Fresh Cranberries',
  lingonberry_fresh: 'Fresh Lingonberries / Cowberries',
  blackberry_fresh: 'Fresh Blackberries',

  // Dried Fruits
  raisins: 'Dried Raisins',
  dried_apricots: 'Dried Apricots (Kuraga)',
  prunes: 'Pitted Prunes',
  dates_dried: 'Dried Dates',
  figs_dried: 'Dried Figs',
  dried_apples: 'Dried Apple Slices',

  // Dairy & Plant Drinks
  milk_2_5: 'Pasteurized Milk 2.5%',
  milk_3_2: 'Whole Milk 3.2%',
  milk_1_5: 'Low-Fat Milk 1.5%',
  milk_lactose_free: 'Lactose-Free Milk 1.5-2.5%',
  milk_oat: 'Oat Drink (Nemoloko)',
  milk_almond_unsweetened: 'Unsweetened Almond Milk',
  milk_coconut: 'Coconut Milk Drink',
  kefir_2_5: 'Kefir 2.5%',
  kefir_1_0: 'Low-Fat Kefir 1.0%',
  ryazhenka_2_5: 'Ryazhenka (Baked Fermented Milk) 2.5%',
  yogurt_natural_greek: 'Natural Greek Yogurt (Unsweetened)',
  yogurt_sweet_fruit: 'Sweet Drinking Fruit Yogurt',
  cottage_cheese_5: 'Cottage Cheese (Tvorog) 5%',
  cottage_cheese_9: 'Cottage Cheese (Tvorog) 9%',
  cottage_cheese_soft: 'Soft Quark / Smooth Cottage Cheese 0-5%',
  sour_cream_15: 'Sour Cream 15%',
  sour_cream_20: 'Sour Cream 20%',
  cream_10: 'Coffee Cream 10%',
  cheese_hard_russian: 'Hard Cheese (Russian / Dutch)',
  cheese_mozzarella: 'Mozzarella Cheese',
  syrok_glazed: 'Glazed Chocolate Cottage Cheese Bar',
  condensed_milk_sugar: 'Sweetened Condensed Milk',

  // Meat
  beef_boiled: 'Boiled Lean Beef',
  pork_lean_cooked: 'Baked Lean Pork',
  veal_cooked: 'Boiled Veal',
  lamb_cooked: 'Stewed Lamb',
  minced_meat_raw: 'Raw Homemade Minced Meat (Pork & Beef)',
  cutlet_meat_homemade: 'Homemade Meat Patty (Cutlet with Bread)',
  doctor_sausage: 'Boiled Doctors Sausage',
  sausages_milk: 'Milk Frankfurters / Sausages',
  salami_sausage: 'Dry Cured Salami Sausage',

  // Poultry
  chicken_breast_cooked: 'Cooked / Baked Chicken Breast Fillet',
  chicken_thigh_cooked: 'Baked Skinless Chicken Thigh',
  turkey_breast_cooked: 'Baked Turkey Breast Fillet',
  duck_roasted: 'Roasted Duck',
  chicken_cutlet_homemade: 'Homemade Chicken Cutlet Patty',
  chicken_nuggets_breaded: 'Breaded Chicken Nuggets',

  // Fish & Seafood
  cod_boiled: 'Boiled Cod / Hake / Pollock',
  salmon_baked: 'Baked Salmon / Trout',
  mackerel_baked: 'Baked Mackerel',
  herring_salted: 'Lightly Salted Herring',
  tuna_canned: 'Canned Tuna in Brine',
  shrimp_boiled: 'Boiled Peeled Shrimp',
  squid_boiled: 'Boiled Squid Rings',
  crab_sticks: 'Crab Sticks (Surimi)',
  fish_fingers_breaded: 'Breaded Fish Sticks',

  // Eggs
  egg_chicken_boiled: 'Boiled Chicken Egg (Soft / Hard)',
  egg_fried: 'Fried Sunny-Side Up Eggs (2 pcs)',
  omelet_milk: 'Classic Omelette with Milk',
  egg_quail: 'Quail Eggs',

  // Legumes
  lentils_boiled: 'Boiled Lentils',
  beans_red_boiled: 'Boiled Red / White Beans',
  beans_canned_plain: 'Canned Beans in Brine',
  chickpeas_boiled: 'Boiled Chickpeas (Garbanzo)',
  peas_porridge_boiled: 'Boiled Split Pea Porridge',
  edamame_boiled: 'Boiled Edamame (Soybeans)',
  hummus_classic: 'Classic Chickpea Hummus',

  // Nuts & Seeds
  walnut: 'Shelled Walnuts',
  almond: 'Shelled Almonds',
  hazelnut: 'Hazelnuts',
  peanut_roasted: 'Roasted Unsalted Peanuts',
  cashew: 'Cashew Nuts',
  pistachio: 'Shelled Pistachios',
  sunflower_seeds: 'Shelled Sunflower Seeds',
  pumpkin_seeds: 'Shelled Pumpkin Seeds',
  chia_seeds: 'Chia Seeds',
  peanut_butter: 'Sugar-Free Peanut Butter',

  // Sweets & Sugar
  chocolate_dark_70: 'Dark Chocolate (70%+ Cocoa)',
  chocolate_milk: 'Milk Chocolate Bar',
  chocolate_white: 'White Chocolate Bar',
  cookie_yubileynoe: 'Classic Sweet Biscuits (Yubileynoe)',
  cookie_oatmeal: 'Classic Oatmeal Cookies',
  waffles_creme: 'Wafers with Cream Filling',
  marmalade_fruit: 'Fruit Jelly Marmalade / Gummy Candies',
  zephyr_vanilla: 'Vanilla Zefir (Marshmallow)',
  pastila_vanilla: 'Vanilla Apple Pastila',
  halva_sunflower: 'Sunflower Seed Halva',
  cake_napoleon: 'Layered Napoleon Puff Pastry Cake',

  // Beverages
  water_clean: 'Pure Drinking / Mineral Water',
  tea_no_sugar: 'Black / Green / Herbal Tea (No Sugar)',
  coffee_black_no_sugar: 'Black Coffee Espresso / Americano (No Sugar)',
  cappuccino_no_sugar: 'Cappuccino (Unsweetened, 200ml Milk)',
  latte_no_sugar: 'Caffè Latte (Unsweetened, 300ml Milk)',
  juice_tomato: 'Tomato Juice with Salt',
  kvas_classic: 'Traditional Bread Kvass',
  compote_dried_fruit: 'Dried Fruit Compote (with Sugar)',
  berry_mors_sugar: 'Berry Mors Fruit Drink (with Sugar)',
  smoothie_banana_strawberry: 'Strawberry Banana Smoothie',

  // Sauces & Condiments
  ketchup_tomato: 'Tomato Ketchup',
  mayonnaise_provansal: 'Classic Mayonnaise (67% Fat)',
  mustard_russian: 'Spicy Russian Mustard',
  soy_sauce: 'Classic Soy Sauce',
  tomato_paste: 'Concentrated Tomato Paste (25%)',

  // Prepared Dishes & Soups
  borscht_meat: 'Beef Borscht with Beetroot & Sour Cream',
  shchi_fresh_cabbage: 'Fresh Cabbage Shchi Soup with Chicken',
  soup_chicken_noodle: 'Chicken Noodle & Vermicelli Soup',
  soup_pea_smoked: 'Split Pea Soup with Smoked Meats',
  solyanka_meat: 'Solyanka Traditional Mixed Meat Soup',
  okroshka_kvas: 'Cold Okroshka Soup on Kvass',
  okroshka_kefir: 'Cold Okroshka Soup on Kefir',
  pilaf_uzbek: 'Uzbek Beef & Rice Pilaf',
  pelmeni_boiled: 'Boiled Meat Dumplings (Pelmeni)',
  vareniki_potato: 'Boiled Potato Dumplings (Vareniki)',
  vareniki_cherry: 'Sweet Cherry Vareniki Dumplings',
  vareniki_cottage_cheese: 'Sweet Cottage Cheese Vareniki',
  golubtsy_meat_rice: 'Stuffed Cabbage Rolls with Meat & Rice',
  pizza_pepperoni: 'Classic Pepperoni Pizza',
  burger_cheeseburger: 'Classic Beef Cheeseburger',
  shawarma_chicken: 'Chicken Shawarma Wrap in Thin Lavash',
  sushi_philadelphia: 'Philadelphia Salmon & Cream Cheese Roll',
  salad_olivier: 'Olivier Potato & Sausage Salad with Mayo',
  salad_vinaigrette: 'Vinaigrette Beetroot & Potato Salad',
  salad_caesar_chicken: 'Chicken Caesar Salad with Croutons',

  // Hypo Treatment
  dextrose_glucose: 'Dextrose / Glucose Tablets (Dextro Energy, HypoFree)',
  sugar_refined: 'Granulated Sugar / Sugar Cubes',
  juice_apple_pure: '100% Clear Apple Juice',
  juice_orange_pure: '100% Orange Juice',
  cola_classic_sugar: 'Classic Regular Cola (with Sugar - not Zero!)',
  honey_natural: 'Natural Blossom Honey',
  caramel_candies: 'Hard Fruit Caramel Candies',
  jam_berry_pure: 'Berry Jam / Fruit Preserves',
};

/**
 * Translate food name to English if isEn is active
 */
export function getLocalizedFoodName(item: FoodReferenceItem, isEn: boolean): string {
  if (!isEn) return item.name;

  // Check ID map first
  if (FOOD_NAME_EN_MAP[item.id]) {
    return FOOD_NAME_EN_MAP[item.id];
  }

  // Fallback pattern matching for common words
  let name = item.name;

  // If item already contains English letters primarily, return as-is
  if (/^[A-Za-z0-9\s\-\.\,\/\(\)]+$/.test(name)) {
    return name;
  }

  return name;
}

/**
 * Translate unit label (e.g. шт, кусок, лист, ст. ложка)
 */
export function getLocalizedUnitLabel(unitLabel: string | undefined, isEn: boolean): string {
  if (!unitLabel) return isEn ? 'pcs' : 'шт';
  if (!isEn) return unitLabel;

  const clean = unitLabel.toLowerCase().trim();
  switch (clean) {
    case 'шт':
    case 'шт.':
    case 'штука':
    case 'штуки':
      return 'pcs';
    case 'кусок':
    case 'ломтик':
      return 'slice';
    case 'лист':
      return 'sheet';
    case 'ст. ложка':
    case 'ст.л.':
    case 'ст.л':
      return 'tbsp';
    case 'ч. ложка':
    case 'ч.л.':
    case 'ч.л':
      return 'tsp';
    case 'зубчик':
      return 'clove';
    case 'долька':
      return 'piece / square';
    case 'стакан':
      return 'cup';
    case 'г':
      return 'g';
    case 'мл':
      return 'ml';
    case 'порция':
      return 'portion';
    default:
      return unitLabel;
  }
}

/**
 * Get category name localized
 */
export function getLocalizedCategoryName(catId: string, defaultName: string, isEn: boolean): string {
  if (!isEn) return defaultName;
  const found = OFFICIAL_FOOD_CATEGORIES.find((c) => c.id === catId);
  return found ? found.nameEn : defaultName;
}

/**
 * Get state label localized (raw/cooked/etc.)
 */
export function getLocalizedStateLabel(state: FoodState, isEn: boolean): string {
  if (!isEn) {
    if (state === 'RAW') return 'сухой/сырой';
    if (state === 'COOKED') return 'готовый';
    if (state === 'DRIED') return 'сушеный';
    if (state === 'CANNED') return 'консервы';
    if (state === 'FROZEN') return 'заморозка';
    return '';
  }

  switch (state) {
    case 'RAW':
      return 'raw/dry';
    case 'COOKED':
      return 'cooked';
    case 'DRIED':
      return 'dried';
    case 'CANNED':
      return 'canned';
    case 'FROZEN':
      return 'frozen';
    default:
      return '';
  }
}

/**
 * Localize clinical notes if applicable
 */
export function getLocalizedClinicalNote(note: string | undefined, isEn: boolean): string {
  if (!note) return '';
  if (!isEn) return note;

  // Common clinical notes translation helpers
  let translated = note;
  translated = translated.replace(/1 кусок \(\~25г\) = 1\.0 ХЕ \(12г\) \/ 1\.2 ХЕ \(10г\)/g, '1 slice (~25g) = 1.0 BU (12g) / 1.2 BU (10g)');
  translated = translated.replace(/1 кусок \(\~30г\) = 1\.0 ХЕ, умеренный ГИ/g, '1 slice (~30g) = 1.0 BU, moderate GI');
  translated = translated.replace(/1 кусок \(\~29г\) = 1\.0 ХЕ, богат клетчаткой, медленный подъем/g, '1 slice (~29g) = 1.0 BU, rich in fiber, slow glucose spike');
  translated = translated.replace(/2 ст\. л\. с горкой \(\~57г\) = 1\.0 ХЕ, порция 150г = 2\.6 ХЕ/g, '2 heaped tbsp (~57g) = 1.0 BU, 150g portion = 2.6 BU');
  translated = translated.replace(/2 ст\. л\. с горкой \(\~42г\) = 1\.0 ХЕ, порция 150г = 3\.5 ХЕ/g, '2 heaped tbsp (~42g) = 1.0 BU, 150g portion = 3.5 BU');
  translated = translated.replace(/1 ст\. ложка с горкой/g, '1 heaped tablespoon');
  translated = translated.replace(/1 средний блин/g, '1 medium pancake');
  translated = translated.replace(/1 оладушек/g, '1 pancake (oladi)');
  translated = translated.replace(/1 крупный сырник/g, '1 large syrnik');
  translated = translated.replace(/учитывайте высокое содержание жиров!/g, 'note high fat content!');
  translated = translated.replace(/1 ХЕ = 12г/g, '1 BU = 12g');
  translated = translated.replace(/1 ХЕ/g, '1 BU');
  translated = translated.replace(/ХЕ/g, 'BU');
  return translated;
}
