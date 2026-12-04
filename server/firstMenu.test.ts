import assert from 'node:assert/strict';
import { test } from 'node:test';
import { menuStateFromEvents, effectiveMenu, type MenuEvent } from '../src/domain/menuEdits.ts';
import { MENU } from '../src/domain/menu.ts';
import { sectionsOf } from '../src/domain/sections.ts';
import { firstMenu } from './firstMenu.ts';
import { memoryStore } from './store.ts';

test("Bata Kade's menu is stored on the counter's first pull, once; CheesyBeez' printed items are hidden", async () => {
  const store = memoryStore();
  const { device: counter } = await store.addDevice('bata-kade-ab12', 'Bata Kade', 'counter');
  const { device: kitchen } = await store.addDevice('bata-kade-ab12', 'Bata Kade', 'kitchen');
  const seed = firstMenu({ store, shopId: () => 'bata-kade-ab12', now: () => 1_000 });

  assert.deepEqual(await seed(kitchen), [], 'only the counter brings it');
  const stored = await seed(counter);
  assert.ok(stored.length > 30);
  assert.deepEqual(await seed(counter), [], 'asked again: nothing more');
  // A restarted server sends the same events again: their ids are already stored, so nothing doubles.
  const again = await firstMenu({ store, shopId: () => 'bata-kade-ab12', now: () => 2_000 })(counter);
  assert.deepEqual(again, []);

  const events = (await store.pull('bata-kade-ab12', 0, 1000)).map((r) => r.event);
  const state = menuStateFromEvents(events);
  const offered = effectiveMenu(MENU, state, 3_000).filter((m) => !m.hidden);
  const sizes = (en: string) => offered.find((m) => m.name.en === en)?.variants?.map((v) => `${v.label} ${v.price}`).join();
  assert.equal(sizes('Chicken Kottu'), 'Half 50000,Full 75000');
  assert.ok(offered.some((m) => m.name.en === 'Plain Tea' && m.price === 5000));
  assert.ok(!offered.some((m) => m.id === 'margherita'), 'no pizza');
  // menu.txt (2026-12-04): five tabs after Popular, one row, by time of day.
  assert.deepEqual(sectionsOf(state).filter((s) => !s.printed).map((s) => s.label), [
    'Breakfast', 'Rice', 'Kottu & Fried Rice', 'Short Eats', 'Drinks & Desserts',
  ]);
  assert.ok(sectionsOf(state).every((s) => s.hours === null), 'every section all day');
  const price = (tab: string, name: string) => offered.filter((m) => m.category === tab && m.name.en === name).map((m) => m.price);
  assert.deepEqual(price('sec-rice-morning', 'Vegetable Rice & Curry'), [20000]);
  assert.deepEqual(price('sec-rice', 'Vegetable Rice & Curry'), [22000]);
  assert.deepEqual([price('sec-rice-morning', 'Egg Rice & Curry'), price('sec-rice', 'Egg Rice & Curry')], [[23000], [28000]]);
  assert.deepEqual(price('sec-rice', 'Student Rice'), [20000]);
  assert.deepEqual(price('sec-rice', 'Biriyani'), [33000]);
  assert.deepEqual(price('sec-rice-morning', 'Half Loaf Bread (Chicken)'), [28000]);
  // One card per kind or brand, its sizes as chips: the tab's, or its own.
  assert.equal(sizes('String Hoppers (Chicken)'), '10 24000,15 28000,20 32000');
  assert.equal(sizes('Mixed Fried Rice'), 'Half 60000,Full 120000');
  assert.equal(sizes('Coca-Cola'), '400 ml 20000,1 L 30000,1.5 L 42000');
  assert.equal(sizes('EGB'), '1 L 30000,1.5 L 42000');
  assert.equal(sizes('Water'), '500 ml 8000,1 L 12000,1.5 L 15000');
  assert.equal(sizes('Buddy Drink'), '200 ml 10000,300 ml 18000');
  assert.ok(offered.some((m) => m.name.en === 'Fanta (400 ml)' && m.price === 20000 && !m.variants));
  for (const [name, section, cents] of [
    ['Kahata', 'sec-drinks', 3000], ['Coffee', 'sec-drinks', 6000], ['Milo', 'sec-drinks', 13000],
    ['Chicken Shawarma', 'sec-short-eats', 15000], ['Thosai', 'sec-short-eats', 8000], ['Parippu Wade', 'sec-short-eats', 3000],
    ['MD Aloe Vera', 'sec-drinks', 18000], ['Watalappan', 'sec-drinks', 12000],
  ] as const) {
    assert.ok(offered.some((m) => m.name.en === name && m.category === section && m.price === cents), name);
  }
  assert.equal(offered.find((m) => m.name.en === 'Ulundu Wade')?.name.si, 'උළුඳු වඩේ');
  assert.ok(offered.every((m) => m.name.si), 'every dish has its Sinhala name');
});

test('a shop that stored the timed "Rice & Curry" sections gets the Breakfast and Lunch tabs', async () => {
  const store = memoryStore();
  const { device: counter } = await store.addDevice('bata-kade-ab12', 'Bata Kade', 'counter');
  const actor = { id: 'lume-pos', name: 'Lume POS', role: 'owner' as const };
  const timed = (id: string, from: number, to: number): MenuEvent => ({
    id: `bk-menu-${id}`, shopId: 'bata-kade-ab12', at: 500, orderNumber: 0, actor, type: 'menu.section_set', itemId: id,
    before: null, after: { name: { en: 'Rice & Curry' }, cookMinutes: 3, hours: { from, to } },
  });
  await store.push(counter, [timed('sec-rice-morning', 300, 660), timed('sec-rice', 660, 300)], 500);
  await firstMenu({ store, shopId: () => 'bata-kade-ab12', now: () => 1_000 })(counter);
  const state = menuStateFromEvents((await store.pull('bata-kade-ab12', 0, 1000)).map((r) => r.event));
  const rice = sectionsOf(state).filter((s) => s.id === 'sec-rice-morning' || s.id === 'sec-rice');
  assert.deepEqual(rice.map((s) => [s.label, s.hours]), [['Breakfast', null], ['Rice', null]]);
});

test('a shop with the first menu (2026-11-14) gets the new one: kept dishes keep their id, the rest are taken back', async () => {
  const store = memoryStore();
  const { device: counter } = await store.addDevice('bata-kade-ab12', 'Bata Kade', 'counter');
  const actor = { id: 'lume-pos', name: 'Lume POS', role: 'owner' as const };
  const old = { shopId: 'bata-kade-ab12', at: 500, orderNumber: 0 as const, actor };
  const meals = { name: { en: 'Meals', si: 'ආහාර' }, cookMinutes: 3 };
  const kottu = { name: { en: 'Kottu' }, cookMinutes: 8, sizes: [{ id: 'x1' as const, label: 'Half' }, { id: 'x2' as const, label: 'Full' }] };
  const added = (itemId: string, category: `sec-${string}`, en: string, prices: Record<string, number>): MenuEvent =>
    ({ ...old, id: `bk-menu-${itemId}`, type: 'menu.item_added', itemId, item: { category, name: { en }, description: '', prices } });
  await store.push(counter, [
    { ...old, id: 'bk-menu-sec-meals', type: 'menu.section_set', itemId: 'sec-meals', before: null, after: meals },
    { ...old, id: 'bk-menu-sec-drinks', type: 'menu.section_set', itemId: 'sec-drinks', before: null, after: { name: { en: 'Drinks' }, cookMinutes: 1 } },
    { ...old, id: 'bk-menu-sec-kottu', type: 'menu.section_set', itemId: 'sec-kottu', before: null, after: kottu },
    added('new-ot-coffee', 'sec-drinks', 'Coffee', { one: 7000 }),
    added('new-dr-coke-400ml', 'sec-drinks', 'Coca-Cola (400 ml)', { one: 20000 }),
    added('new-ml-thosai', 'sec-meals', 'Thosai', { one: 8000 }),
    added('new-kt-egg', 'sec-kottu', 'Egg Kottu', { x1: 45000, x2: 65000 }),
    // The owner had changed a price on the old menu.
    { ...old, id: 'owner-milo', type: 'menu.item_set', itemId: 'new-ot-milo', before: {}, after: { prices: { one: 12500 } } },
  ], 500);
  await firstMenu({ store, shopId: () => 'bata-kade-ab12', now: () => 1_000 })(counter);
  const state = menuStateFromEvents((await store.pull('bata-kade-ab12', 0, 1000)).map((r) => r.event));
  const all = effectiveMenu(MENU, state, 3_000);
  const byId = (id: string) => all.find((m) => m.id === id);
  assert.deepEqual([byId('new-ot-coffee')?.category, byId('new-ot-coffee')?.price], ['sec-drinks', 6000]);
  assert.equal(byId('new-ml-thosai')?.category, 'sec-short-eats');
  assert.equal(byId('new-kt-egg')?.category, 'sec-fried-rice');
  assert.equal(byId('new-ot-milo')?.price, 13000, 'the confirmed menu wins over the old change');
  assert.ok(byId('new-dr-coke-400ml')?.hidden, 'the old 400 ml card is taken back, kept for old bills');
  assert.equal(byId('new-dr-coke-400ml')?.price, 20000);
  assert.ok(!byId('new-dr-coke')?.hidden);
  const tabs = sectionsOf(state).map((s) => s.id);
  assert.ok(!tabs.includes('sec-meals') && !tabs.includes('sec-kottu'), 'emptied tabs are gone');
  assert.equal(sectionsOf(state).find((s) => s.id === 'sec-drinks')?.label, 'Drinks & Desserts');
});
