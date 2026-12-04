import type { Actor } from '../domain/auth.ts';
import { MENU } from '../domain/menu.ts';
import type { MenuEvent, NewItem } from '../domain/menuEdits.ts';
import type { SectionSetting } from '../domain/sections.ts';
import type { Category, CustomSizeId, MenuItem } from '../domain/types.ts';

/*
 * Bata Kade's menu (possaas, 2026-11-16): ERP's counter, copied as it is, sells Bata Kade's food. The
 * menu goes in as ERP's own menu events (sections, items, the printed CheesyBeez items hidden), sent
 * by the shop server on the counter's first pull (server/firstMenu.ts).
 *
 * The full menu upgrade (owner-confirmed, 2026-12-04, menu.txt): five tabs after Popular, one row,
 * by time of day (Breakfast, Rice, Kottu & Fried Rice, Short Eats, Drinks & Desserts). One card per
 * dish or brand: its sizes are chips on the card (a tab's sizes, or the dish's own, e.g. String
 * Hoppers 10 / 15 / 20, Water 500 ml / 1 L / 1.5 L; Fanta 400 ml only = one price).
 * Every item is sold all day. Rice & curry has a breakfast price and a lunch & dinner price: two tabs
 * the cashier picks from (MEAL_TABS). ERP has one kitchen: everything goes to it.
 *
 * Shops that stored the first menu (2026-11-14) get this one from the `bk-menu2-*` events, stored
 * after the old ones when the shop server next starts, so they win: a dish that stays keeps its id
 * (its sales stay together) and is defined again; a dish whose shape changed (one price → sizes) is
 * a new id; every old dish not on the new menu is taken back (kept for old bills); emptied tabs go.
 */

/** Who added the menu: the POS itself, not a person (it shows in the audit as this). */
export const MENU_INSTALLER: Actor = { id: 'lume-pos', name: 'Lume POS', role: 'owner' };

type Sizes = NonNullable<SectionSetting['sizes']>;
const sizes = (...labels: string[]): Sizes => labels.map((label, i) => ({ id: `x${i + 1}` as CustomSizeId, label }));
const PORTIONS = sizes('Half', 'Full');

/** Rice & curry's two prices are two tabs, both all day: the cashier opens the one he needs. */
const MEAL_TABS: Record<'sec-rice-morning' | 'sec-rice', SectionSetting> = {
  'sec-rice-morning': { name: { en: 'Breakfast', si: 'උදේ කෑම' }, cookMinutes: 3 },
  'sec-rice': { name: { en: 'Rice', si: 'දවල් / රාත්‍රී බත්' }, cookMinutes: 3 },
};

const SECTIONS: { id: `sec-${string}`; setting: SectionSetting }[] = [
  { id: 'sec-rice-morning', setting: MEAL_TABS['sec-rice-morning'] },
  { id: 'sec-rice', setting: MEAL_TABS['sec-rice'] },
  { id: 'sec-fried-rice', setting: { name: { en: 'Kottu & Fried Rice', si: 'කොත්තු / ෆ්‍රයිඩ් රයිස්' }, cookMinutes: 8, sizes: PORTIONS } },
  { id: 'sec-short-eats', setting: { name: { en: 'Short Eats', si: 'කෙටි කෑම' }, cookMinutes: 2 } },
  // The first menu's Drinks tab (one price), kept: each drink with sizes has its own.
  { id: 'sec-drinks', setting: { name: { en: 'Drinks & Desserts', si: 'බීම / අතුරුපස' }, cookMinutes: 1 } },
];

/** The first menu's tabs that the upgrade empties: taken off (their setting as it was stored, so the change checks). */
const RETIRED_SECTIONS: { id: `sec-${string}`; setting: SectionSetting }[] = [
  { id: 'sec-kottu', setting: { name: { en: 'Kottu', si: 'කොත්තු' }, cookMinutes: 8, sizes: PORTIONS } },
  { id: 'sec-meals', setting: { name: { en: 'Meals', si: 'ආහාර' }, cookMinutes: 3 } },
  { id: 'sec-other', setting: { name: { en: 'Other', si: 'වෙනත් ආහාර' }, cookMinutes: 2 } },
];

const rs = (n: number) => n * 100;
const ids = ['x1', 'x2', 'x3'] as const;
/** One price, in a tab without sizes. */
const one = (category: Category, id: string, en: string, si: string, price: number) =>
  ({ id: `new-${id}`, item: { category, name: { en, si }, description: '', prices: { one: rs(price) } } as NewItem });
/** One price in each of its tab's sizes, in order. */
const sized = (category: Category, id: string, en: string, si: string, ...prices: number[]) =>
  ({ id: `new-${id}`, item: { category, name: { en, si }, description: '', prices: Object.fromEntries(prices.map((p, i) => [ids[i], rs(p)])) } as NewItem });
/** Its own sizes, whatever its tab's ([] = one price, in a tab that has sizes). */
const own = (category: Category, id: string, en: string, si: string, kinds: [string, number][]) =>
  ({
    id: `new-${id}`,
    item: {
      category, name: { en, si }, description: '',
      sizes: kinds.length === 1 ? [] : sizes(...kinds.map(([label]) => label)),
      prices: kinds.length === 1 ? { one: rs(kinds[0][1]) } : Object.fromEntries(kinds.map(([, p], i) => [ids[i], rs(p)])),
    } as NewItem,
  });

export const BATA_KADE_ITEMS: { id: string; item: NewItem }[] = [
  // Breakfast: rice & curry at its morning price, bread and the rest, string hoppers 10 / 15 / 20
  one('sec-rice-morning', 'rc-m-vege', 'Vegetable Rice & Curry', 'බත් එළවළු', 200),
  one('sec-rice-morning', 'rc-m-egg', 'Egg Rice & Curry', 'බත් බිත්තර', 230),
  one('sec-rice-morning', 'rc-m-fish', 'Fish Rice & Curry', 'බත් මාළු', 250),
  one('sec-rice-morning', 'rc-m-chicken', 'Chicken Rice & Curry', 'බත් චිකන්', 300),
  one('sec-rice-morning', 'br-bread-dhal', 'Half Loaf Bread (Dhal)', 'පාන් 1/2 පරිප්පු', 160),
  one('sec-rice-morning', 'br-bread-egg', 'Half Loaf Bread (Egg)', 'පාන් 1/2 බිත්තර', 220),
  one('sec-rice-morning', 'br-bread-chicken', 'Half Loaf Bread (Chicken)', 'පාන් 1/2 චිකන්', 280),
  one('sec-rice-morning', 'ml-milk-rice', 'Milk Rice (1 piece)', 'කිරිබත් කෑලි 01', 100),
  one('sec-rice-morning', 'ml-pol-roti', 'Pol Roti', 'පොල් රොටි', 60),
  one('sec-rice-morning', 'ml-green-gram', 'Green Gram', 'මුං ඇට', 150),
  one('sec-rice-morning', 'ml-chickpeas', 'Chickpeas', 'කඩල', 150),
  one('sec-rice-morning', 'ml-noodles', 'Noodles', 'නූඩ්ල්ස්', 160),
  own('sec-rice-morning', 'sh-plain', 'String Hoppers', 'ඉඳි ආප්ප', [['10', 120], ['15', 160], ['20', 200]]),
  own('sec-rice-morning', 'sh-egg', 'String Hoppers (Egg)', 'ඉඳි ආප්ප බිත්තර', [['10', 170], ['15', 210], ['20', 250]]),
  own('sec-rice-morning', 'sh-chicken', 'String Hoppers (Chicken)', 'ඉඳි ආප්ප චිකන්', [['10', 240], ['15', 280], ['20', 320]]),
  // Rice: lunch & dinner
  one('sec-rice', 'rc-d-vege', 'Vegetable Rice & Curry', 'බත් එළවළු', 220),
  one('sec-rice', 'rc-d-egg', 'Egg Rice & Curry', 'බත් බිත්තර', 280),
  one('sec-rice', 'rc-d-fish', 'Fish Rice & Curry', 'බත් මාළු', 300),
  one('sec-rice', 'rc-d-chicken', 'Chicken Rice & Curry', 'බත් චිකන්', 350),
  one('sec-rice', 'rc-d-special', 'Special Rice', 'ස්පෙෂල් රයිස්', 330),
  one('sec-rice', 'ml-biriyani', 'Biriyani', 'බිරියානි', 330),
  one('sec-rice', 'rc-d-student', 'Student Rice', 'ස්ටුඩන්ට් රයිස්', 200),
  // Kottu & Fried Rice: Half / Full
  sized('sec-fried-rice', 'kt-egg', 'Egg Kottu', 'බිත්තර කොත්තු', 450, 650),
  sized('sec-fried-rice', 'kt-chicken', 'Chicken Kottu', 'චිකන් කොත්තු', 500, 750),
  sized('sec-fried-rice', 'fr-egg', 'Egg Fried Rice', 'බිත්තර ෆ්‍රයිඩ් රයිස්', 400, 650),
  sized('sec-fried-rice', 'fr-chicken', 'Chicken Fried Rice', 'චිකන් ෆ්‍රයිඩ් රයිස්', 450, 750),
  sized('sec-fried-rice', 'fr-mixed', 'Mixed Fried Rice', 'මික්ස් ෆ්‍රයිඩ් රයිස්', 600, 1200),
  // Short Eats: roti, wade, rolls and buns, sweets
  one('sec-short-eats', 'rt-egg-roti-plain', 'Egg Roti', 'බිත්තර රොටි', 100),
  one('sec-short-eats', 'rt-egg-roti-gravy', 'Egg Roti with Gravy', 'බිත්තර රොටි හොදි සමග', 120),
  one('sec-short-eats', 'rt-paratha', 'Paratha with Gravy', 'පරාටා හොදි සමග', 60),
  one('sec-short-eats', 'ml-thosai', 'Thosai', 'තෝසේ', 80),
  one('sec-short-eats', 'rt-ulundu-wade-plain', 'Ulundu Wade', 'උළුඳු වඩේ', 60),
  one('sec-short-eats', 'rt-ulundu-wade-gravy', 'Ulundu Wade with Gravy', 'උළුඳු වඩේ හොදි සමග', 70),
  one('sec-short-eats', 'rt-wade', 'Parippu Wade', 'පරිප්පු වඩේ', 30),
  one('sec-short-eats', 'rt-egg-roll-egg', 'Egg Roll', 'බිත්තර රෝල්', 100),
  one('sec-short-eats', 'rt-egg-roll-fish', 'Fish Roll', 'මාළු රෝල්', 100),
  one('sec-short-eats', 'ml-patis', 'Patties', 'පැටිස්', 60),
  one('sec-short-eats', 'se-shawarma', 'Chicken Shawarma', 'චිකන් ෂවර්මා', 150),
  one('sec-short-eats', 'se-sandwich', 'Sandwich', 'සැන්ඩ්විච්', 80),
  one('sec-short-eats', 'se-bread-toast', 'Bread Toast', 'පාන් ටෝස්ට්', 100),
  one('sec-short-eats', 'ml-pancake', 'Pancake', 'පෑන් කේක්', 50),
  one('sec-short-eats', 'ml-halapa', 'Halapa', 'හැලප', 60),
  // Drinks & Desserts: hot, then cold (each bottle its own sizes), water and juice, desserts last
  one('sec-drinks', 'hd-kahata', 'Kahata', 'කහට', 30),
  one('sec-drinks', 'ot-plain-tea', 'Plain Tea', 'ප්ලේන්ටි', 50),
  one('sec-drinks', 'ot-coffee', 'Coffee', 'කෝපි', 60),
  one('sec-drinks', 'ot-milk-tea', 'Milk Tea', 'කිරිතේ', 120),
  one('sec-drinks', 'ot-milk-coffee', 'Milk Coffee', 'කිරි කෝපි', 130),
  one('sec-drinks', 'hd-nescafe', 'Nescafe', 'නෙස්කැෆේ', 130),
  one('sec-drinks', 'ot-milo', 'Milo', 'මයිලෝ', 130),
  one('sec-drinks', 'ot-nestomalt', 'Nestomalt', 'නෙස්ටමෝල්ට්', 130),
  own('sec-drinks', 'dr-coke', 'Coca-Cola', 'කොකා කෝලා', [['400 ml', 200], ['1 L', 300], ['1.5 L', 420]]),
  own('sec-drinks', 'dr-sprite', 'Sprite', 'ස්ප්‍රයිට්', [['400 ml', 200], ['1 L', 300], ['1.5 L', 420]]),
  own('sec-drinks', 'dr-pepsi', 'Pepsi', 'පෙප්සි', [['400 ml', 200], ['1 L', 300], ['1.5 L', 420]]),
  own('sec-drinks', 'dr-fanta', 'Fanta (400 ml)', 'ෆැන්ටා 400 ml', [['400 ml', 200]]),
  own('sec-drinks', 'dr-mirinda-400', 'Mirinda (400 ml)', 'මිරින්ඩා 400 ml', [['400 ml', 200]]),
  own('sec-drinks', 'dr-7up-400', '7UP (400 ml)', 'සෙවන් අප් 400 ml', [['400 ml', 200]]),
  own('sec-drinks', 'dr-egb', 'EGB', 'ඊ.ජී.බී.', [['1 L', 300], ['1.5 L', 420]]),
  own('sec-drinks', 'dr-soda-1500', 'Cream Soda (1.5 L)', 'ක්‍රීම් සෝඩා 1.5 L', [['1.5 L', 420]]),
  own('sec-drinks', 'dr-water', 'Water', 'වතුර', [['500 ml', 80], ['1 L', 120], ['1.5 L', 150]]),
  own('sec-drinks', 'dr-buddy', 'Buddy Drink', 'බීම බඩි', [['200 ml', 100], ['300 ml', 180]]),
  one('sec-drinks', 'dr-sun-crush', 'Sun Crush', 'සන් ක්‍රෂ්', 150),
  one('sec-drinks', 'dr-md-mixed-fruit', 'MD Mixed Fruit', 'එම්.ඩී. මික්ස් ෆෘට්', 150),
  one('sec-drinks', 'dr-aloe-vera', 'MD Aloe Vera', 'එම්.ඩී. ඇලෝවේරා', 180),
  one('sec-drinks', 'dr-vibe', 'Vibe', 'වයිබ්', 180),
  one('sec-drinks', 'ot-yoghurt', 'Yoghurt', 'යෝගට්', 80),
  one('sec-drinks', 'ot-jelly', 'Jelly', 'ජෙලි', 80),
  one('sec-drinks', 'ot-watalappan', 'Watalappan', 'වටලප්පන්', 120),
];

/** The first menu's dishes that are not on the new one, or are now one card with sizes: taken back, kept for old bills. */
const RETIRED_ITEMS = [
  'rc-m-special', 'br-bread-potato', 'br-bread-add-egg', 'br-bread-add-fish', 'br-bread-add-chicken',
  'sh-string-hoppers-10', 'sh-string-hoppers-15', 'sh-string-hoppers-20', 'sh-string-hoppers-add-5-more', 'sh-string-hoppers-add-10-more',
  'rt-veg-roti', 'dr-drink-buddy', 'dr-drink-medium', 'dr-water-500ml', 'dr-water-1l', 'dr-water-1-5l', 'dr-faluda',
  'dr-pepsi-400ml', 'dr-pepsi-1l', 'dr-pepsi-1-5l', 'dr-coke-400ml', 'dr-coke-1l', 'dr-coke-1-5l', 'dr-sprite-400', 'dr-egb-1000',
  'ot-popsicle', 'ot-buns', 'ot-muffin', 'ot-campa',
].map((id) => `new-${id}`);

/**
 * The menu as events, with fixed ids: the server keeps one event per id, so sending them again is a
 * no-op, and whatever the owner changes later (newer events) stays.
 */
export const bataKadeMenuEvents = (shopId: string, at: number, actor: Actor = MENU_INSTALLER): MenuEvent[] => {
  const base = { shopId, at, orderNumber: 0 as const, actor };
  return [
    ...SECTIONS.map(({ id, setting }): MenuEvent => ({ ...base, id: `bk-menu2-${id}`, type: 'menu.section_set', itemId: id, before: null, after: setting })),
    ...BATA_KADE_ITEMS.map(({ id, item }): MenuEvent => ({ ...base, id: `bk-menu2-${id}`, type: 'menu.item_added', itemId: id, item })),
    // The new menu is the owner's own, checked: a price or name changed on the old one gives way to it.
    ...BATA_KADE_ITEMS.map(({ id }): MenuEvent => ({ ...base, id: `bk-menu2-reset-${id}`, type: 'menu.item_set', itemId: id, before: {}, after: {} })),
    ...RETIRED_ITEMS.map((id): MenuEvent => ({ ...base, id: `bk-menu2-${id}`, type: 'menu.item_added', itemId: id, item: null })),
    ...RETIRED_SECTIONS.map(({ id, setting }): MenuEvent => ({ ...base, id: `bk-menu2-${id}`, type: 'menu.section_set', itemId: id, before: setting, after: null })),
    // CheesyBeez' printed pizzas, burgers and pastas: hidden (kept, so nothing old breaks).
    ...MENU.map((m): MenuEvent => ({ ...base, id: `bk-menu-hide-${m.id}`, type: 'menu.item_set', itemId: m.id, before: {}, after: { hidden: true } })),
    { ...base, id: 'bk-menu2-order', type: 'menu.sections_ordered', itemId: 'sections', before: [], after: [...SECTIONS.map((s) => s.id), 'pizza', 'burger', 'pasta'] },
  ];
};

/** What staff type for each item ("egg rice", "kottu", "tea"); sizes by their name ("coke 1 l", "string hoppers 15"). */
const ALIASES: Readonly<Record<string, string[]>> = {
  'new-rc-m-vege': ['vegetable rice', 'vege rice', 'veg rice', 'elawalu bath'],
  'new-rc-m-fish': ['fish rice', 'malu bath'],
  'new-rc-m-egg': ['egg rice', 'biththara bath'],
  'new-rc-m-chicken': ['chicken rice', 'chicken bath'],
  'new-rc-d-vege': ['vegetable rice', 'vege rice', 'veg rice', 'elawalu bath'],
  'new-rc-d-fish': ['fish rice', 'malu bath'],
  'new-rc-d-egg': ['egg rice', 'biththara bath'],
  'new-rc-d-chicken': ['chicken rice', 'chicken bath'],
  'new-rc-d-special': ['special rice', 'special'],
  'new-rc-d-student': ['student rice', 'student'],
  'new-ml-biriyani': ['biriyani', 'biryani', 'buriyani'],
  'new-br-bread-dhal': ['bread', 'paan', 'bread dhal', 'bread parippu', 'dhal bread'],
  'new-br-bread-egg': ['bread egg', 'egg bread'],
  'new-br-bread-chicken': ['bread chicken', 'chicken bread'],
  'new-ml-milk-rice': ['milk rice', 'kiribath', 'kiribat'],
  'new-ml-pol-roti': ['coconut roti', 'pol roti'],
  'new-ml-green-gram': ['green gram', 'mung', 'mun ata'],
  'new-ml-chickpeas': ['chickpeas', 'kadala'],
  'new-ml-noodles': ['noodles', 'noodle'],
  'new-sh-plain': ['string hoppers', 'string hopper', 'idiyappam', 'indiappa', 'plain string hoppers'],
  'new-sh-egg': ['egg string hoppers', 'string hoppers egg'],
  'new-sh-chicken': ['chicken string hoppers', 'string hoppers chicken'],
  'new-fr-chicken': ['chicken fried rice', 'chicken fried', 'fried rice'],
  'new-fr-egg': ['egg fried rice', 'egg fried'],
  'new-fr-mixed': ['mixed fried rice', 'mix fried rice', 'mixed fried'],
  'new-kt-egg': ['egg kottu'],
  'new-kt-chicken': ['chicken kottu', 'kottu'],
  'new-rt-egg-roti-plain': ['egg roti', 'egg roti plain', 'plain egg roti'],
  'new-rt-egg-roti-gravy': ['egg roti gravy', 'gravy egg roti'],
  'new-rt-paratha': ['paratha', 'parata'],
  'new-ml-thosai': ['thosai', 'thosey', 'dosa', 'dosai'],
  'new-rt-ulundu-wade-plain': ['ulundu wade', 'ulundu', 'ulundu wade plain', 'plain ulundu wade'],
  'new-rt-ulundu-wade-gravy': ['ulundu wade gravy', 'ulundu gravy', 'gravy ulundu wade'],
  'new-rt-wade': ['parippu wade', 'dhal wade', 'wade', 'vadai'],
  'new-rt-egg-roll-egg': ['roll', 'rolls', 'egg roll', 'egg rolls'],
  'new-rt-egg-roll-fish': ['fish roll', 'fish rolls'],
  'new-ml-patis': ['patis', 'patties', 'patty'],
  'new-se-shawarma': ['shawarma', 'chicken shawarma', 'shawama'],
  'new-se-sandwich': ['sandwich', 'sandwiches'],
  'new-se-bread-toast': ['bread toast', 'toast'],
  'new-ml-pancake': ['pancake', 'pancakes'],
  'new-ml-halapa': ['halapa', 'halapaya'],
  'new-hd-kahata': ['kahata', 'plain tea no sugar', 'black tea'],
  'new-ot-plain-tea': ['plain tea', 'plaintea', 'tea'],
  'new-ot-milk-tea': ['milk tea', 'kiri the', 'kirithe'],
  'new-ot-coffee': ['coffee', 'kopi'],
  'new-ot-milk-coffee': ['milk coffee', 'kiri kopi'],
  'new-hd-nescafe': ['nescafe', 'nes'],
  'new-ot-nestomalt': ['nestomalt', 'nesto'],
  'new-ot-milo': ['milo'],
  'new-dr-coke': ['coke', 'coca cola', 'cola'],
  'new-dr-sprite': ['sprite'],
  'new-dr-pepsi': ['pepsi'],
  'new-dr-fanta': ['fanta'],
  'new-dr-mirinda-400': ['mirinda'],
  'new-dr-7up-400': ['7up', 'seven up'],
  'new-dr-egb': ['egb', 'ginger beer'],
  'new-dr-soda-1500': ['cream soda', 'soda'],
  'new-dr-water': ['water', 'wathura'],
  'new-dr-buddy': ['buddy', 'drink', 'buddy drink', 'beema'],
  'new-dr-sun-crush': ['sun crush', 'suncrush'],
  'new-dr-md-mixed-fruit': ['md mixed fruit', 'mixed fruit', 'md'],
  'new-dr-aloe-vera': ['aloe vera', 'aloevera', 'aloe', 'md aloe vera'],
  'new-dr-vibe': ['vibe'],
  'new-ot-yoghurt': ['yoghurt', 'yogurt', 'curd'],
  'new-ot-jelly': ['jelly'],
  'new-ot-watalappan': ['watalappan', 'watalappam'],
};

/** The menu with Bata Kade's typing words added, for typed shorthand (ShorthandBar). */
export const withShopAliases = (items: readonly MenuItem[]): MenuItem[] =>
  items.map((m) => (ALIASES[m.id] ? { ...m, aliases: [...new Set([...m.aliases, ...ALIASES[m.id]])] } : m));
