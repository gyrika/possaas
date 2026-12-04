import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asBillNumber, findBills, findDishes, isBillSearch } from './search.ts';
import type { MenuItem } from './types.ts';

const dish = (id: string, en: string, si = '', aliases: string[] = [], hidden = false): MenuItem =>
  ({ id, category: 'sec-x', name: { en, si }, description: '', aliases, price: 10000, adds: [], leaveOut: [], ...(hidden ? { hidden } : {}) }) as MenuItem;

const MENU = [
  dish('new-kt-egg', 'Egg Kottu', 'බිත්තර කොත්තු', ['egg kottu']),
  dish('new-kt-chicken', 'Chicken Kottu', 'චිකන් කොත්තු', ['kottu']),
  dish('new-rc-egg', 'Egg Rice & Curry', 'බත් බිත්තර', ['egg rice']),
  dish('new-milk-rice', 'Milk Rice (1 piece)', 'කිරිබත් කෑලි 01', ['kiribath']),
  dish('new-gone', 'Kottu Special', '', [], true),
];
const names = (text: string) => findDishes(text, MENU).map((m) => m.name.en);

test('a dish is found by the start of any word of its names or typing words; hidden ones never', () => {
  assert.deepEqual(names('kottu'), ['Egg Kottu', 'Chicken Kottu']);
  assert.deepEqual(names('kot'), ['Egg Kottu', 'Chicken Kottu']);
  assert.deepEqual(names('kiribath'), ['Milk Rice (1 piece)']);
  assert.deepEqual(names('කොත්'), ['Egg Kottu', 'Chicken Kottu']);
  assert.deepEqual(names('pizza'), []);
});

test('more words matched first, then names that start with the first word; quantities and earlier parts ignored', () => {
  assert.deepEqual(names('egg'), ['Egg Kottu', 'Egg Rice & Curry']);
  assert.deepEqual(names('chicken kottu'), ['Chicken Kottu', 'Egg Kottu']);
  assert.deepEqual(names('2 chicken kottu full'), ['Chicken Kottu', 'Egg Kottu']);
  assert.deepEqual(names('egg rice, milk'), ['Milk Rice (1 piece)']);
  assert.deepEqual(names('2'), []);
});

test('three digits or more is a bill number, not a dish', () => {
  assert.equal(asBillNumber('1042'), 1042);
  assert.equal(asBillNumber('#1042'), 1042);
  assert.equal(asBillNumber('42'), null);
  assert.equal(isBillSearch('2 egg rice'), false);
  assert.deepEqual(names('1042'), []);
});

test("today's bills by their number: those that start with it first, then the newest", () => {
  const bills = [{ number: 1001 }, { number: 1010 }, { number: 1100 }, { number: 2100 }];
  assert.deepEqual(findBills('100', bills).map((b) => b.number), [1001, 2100, 1100]);
  assert.deepEqual(findBills('#1010', bills).map((b) => b.number), [1010]);
  assert.deepEqual(findBills('10', bills), []);
  assert.deepEqual(findBills('kottu', bills), []);
});
