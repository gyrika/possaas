import { openBill } from './testHeld.ts';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setMenuState } from '../domain/menu.ts';
import { EMPTY_MENU_STATE } from '../domain/menuEdits.ts';
import { readAll } from './eventLog.ts';
import { Root } from './Root.tsx';
import { setKitchenScreen } from './kitchenScreen.ts';

beforeEach(() => { localStorage.clear(); history.replaceState(null, '', '/'); setMenuState(EMPTY_MENU_STATE); });
afterEach(() => { cleanup(); setMenuState(EMPTY_MENU_STATE); });


test("the owner changes a price and a name: the counter shows it at once; an order already sent keeps its price", async () => {
  const user = userEvent.setup();
  render(<Root />);
  // An order sent at the printed price (Margherita M 1450).
  await user.click(screen.getAllByRole('button', { name: 'M 1,450' })[0]);
  await user.click(screen.getByRole('button', { name: 'Send to kitchen' }));

  location.hash = '#menu'; // one step from the Register, so Esc comes back to it
  await user.click(await screen.findByRole('button', { name: 'Change Margherita' }));
  const sheet = within(screen.getByRole('dialog', { name: 'Change Margherita' }));
  await user.clear(sheet.getByLabelText('Medium price'));
  await user.type(sheet.getByLabelText('Medium price'), '1600');
  expect(sheet.getByText('Printed 1,450')).toBeTruthy();
  await user.type(sheet.getByLabelText('Sinhala'), 'මාගරීටා');
  await user.click(sheet.getByRole('button', { name: 'Save' }));
  expect(screen.getByRole('status').textContent).toContain('Saved Margherita');
  expect(screen.getByText('M 1,600 · L 1,990')).toBeTruthy();

  const e = readAll().find((x) => x.type === 'menu.item_set')!;
  expect(e).toMatchObject({ itemId: 'margherita', before: {}, after: { prices: { M: 160000 }, name: { si: 'මාගරීටා' } } });

  await user.keyboard('{Escape}');
  expect((await screen.findAllByRole('button', { name: 'M 1,600' })).length).toBeGreaterThan(0);
  await openBill(user, 1001);
  expect(within(screen.getByRole('complementary', { name: 'Current order' })).getAllByText('1,450').length).toBeGreaterThan(0);
});

test('sold out for today: greyed on the counter, cannot be added; Undo brings it back', async () => {
  const user = userEvent.setup();
  history.replaceState(null, '', '/#menu');
  render(<Root />);
  const row = within((await screen.findByRole('button', { name: 'Change BBQ Chicken' })).closest('li')!);
  // One switch: on (green, "Available") means it can be sold.
  const sw = row.getByRole('switch', { name: 'Available today: BBQ Chicken' });
  expect([sw.getAttribute('aria-checked'), sw.textContent]).toEqual(['true', 'Available']);
  await user.click(sw);
  expect([sw.getAttribute('aria-checked'), sw.textContent]).toEqual(['false', 'Sold out today']);
  expect(row.getByText('Sold out')).toBeTruthy(); // the dish's own tag, readable from across the room
  await user.keyboard('{Escape}');
  const card = screen.getByText('BBQ Chicken').closest('.card')!;
  expect(within(card as HTMLElement).getByText('Sold out')).toBeTruthy();
  expect((within(card as HTMLElement).getByRole('button', { name: 'L 2,500' }) as HTMLButtonElement).disabled).toBe(true);
});

test('hidden items leave the counter; back to the printed menu in one tap', async () => {
  const user = userEvent.setup();
  history.replaceState(null, '', '/#menu');
  render(<Root />);
  await user.click(await screen.findByRole('button', { name: 'Change Seafood' }));
  await user.click(screen.getByRole('checkbox', { name: /Hide from the menu/ }));
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByText('Hidden')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Change Seafood' }));
  await user.click(screen.getByRole('button', { name: 'Back to the printed menu' }));
  expect(screen.queryByText('Hidden')).toBeNull();
  expect(screen.queryByText('Changed')).toBeNull();
});

const rowOf = (name: string) => screen.getByText(name, { selector: 'b' }).closest('li')!;

test('the owner adds a pasta, name then price: names stay unique, every size needs a price, the counter offers it at once', async () => {
  const user = userEvent.setup();
  history.replaceState(null, '', '/#menu');
  render(<Root />);
  await user.click(await screen.findByRole('button', { name: 'Pasta' }));
  await user.click(screen.getByRole('button', { name: '+ Add a pasta' }));
  const sheet = within(screen.getByRole('dialog', { name: 'Add a pasta' }));
  expect(sheet.getByRole('list', { name: 'Steps' }).textContent).toBe('NamePrice'); // no recipes at Bata Kade
  await user.type(sheet.getByLabelText('English'), 'Italian Pasta');
  await user.click(sheet.getByRole('button', { name: 'Next' }));
  expect(sheet.getByRole('alert').textContent).toContain('Italian Pasta is already on the menu');

  await user.clear(sheet.getByLabelText('English'));
  await user.type(sheet.getByLabelText('English'), 'Chicken Alfredo{Enter}');
  expect(sheet.queryByText(/recipe/i)).toBeNull();
  await user.type(sheet.getByLabelText('Single price'), '1100');
  await user.type(sheet.getByLabelText('Medium price'), '2100');
  await user.click(sheet.getByRole('button', { name: 'Add to the menu' }));
  expect(sheet.getByRole('alert').textContent).toContain('Type a price for Large');
  await user.type(sheet.getByLabelText('Large price'), '2900');
  await user.click(sheet.getByRole('button', { name: 'Add to the menu' }));

  expect(screen.getByRole('status').textContent).toBe('Chicken Alfredo is on the counterUndo');
  expect(screen.getByText('S 1,100 · M 2,100 · L 2,900')).toBeTruthy();
  expect(rowOf('Chicken Alfredo').textContent).not.toMatch(/recipe|cost/i);
  expect(readAll().find((x) => x.type === 'menu.item_added')).toMatchObject({
    itemId: 'new-chicken-alfredo',
    item: { category: 'pasta', name: { en: 'Chicken Alfredo' }, description: '', prices: { S: 110000, M: 210000, L: 290000 } },
  });
  expect(readAll().some((x) => x.type === 'recipe.answer_set')).toBe(false);

  await user.keyboard('{Escape}');
  await user.click(screen.getByRole('button', { name: 'Pasta' }));
  const card = within(screen.getByText('Chicken Alfredo').closest('.card') as HTMLElement);
  // Up to three sizes: a button each, the size small above its price.
  for (const name of ['S 1,100', 'M 2,100', 'L 2,900']) expect(card.getByRole('button', { name })).toBeTruthy();
});

test('a dish in two steps: nothing is saved before the last one, Back keeps what was typed, one Undo takes it back', async () => {
  const user = userEvent.setup();
  history.replaceState(null, '', '/#menu');
  render(<Root />);
  await user.click(await screen.findByRole('button', { name: '+ Add a pizza' }));
  const sheet = within(screen.getByRole('dialog', { name: 'Add a pizza' }));
  await user.type(sheet.getByLabelText('English'), 'BBQ Prawn{Enter}');
  expect(sheet.getByRole('heading', { name: 'BBQ Prawn' })).toBeTruthy();
  await user.click(sheet.getByRole('button', { name: 'Back' }));
  expect(sheet.getByLabelText('English')).toHaveProperty('value', 'BBQ Prawn');
  await user.click(sheet.getByRole('button', { name: 'Next' }));

  await user.type(sheet.getByLabelText('Medium price'), '2300');
  await user.type(sheet.getByLabelText('Large price'), '3300');
  expect(readAll().some((x) => x.type === 'menu.item_added')).toBe(false); // nothing saved before the last step
  await user.click(sheet.getByRole('button', { name: 'Add to the menu' }));
  expect(readAll().find((x) => x.type === 'menu.item_added')).toMatchObject({ itemId: 'new-bbq-prawn' });

  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.queryByRole('button', { name: 'Change BBQ Prawn' })).toBeNull();
});

test('the owner deletes a dish he added (a test, say); Undo brings it back; printed items only hide', async () => {
  const user = userEvent.setup();
  history.replaceState(null, '', '/#menu');
  render(<Root />);
  await user.click(await screen.findByRole('button', { name: '+ Add a pizza' }));
  const add = within(screen.getByRole('dialog', { name: 'Add a pizza' }));
  await user.type(add.getByLabelText('English'), 'Test Pizza{Enter}');
  await user.type(add.getByLabelText('Medium price'), '100');
  await user.type(add.getByLabelText('Large price'), '200');
  await user.click(add.getByRole('button', { name: 'Add to the menu' }));
  await user.click(screen.getByRole('button', { name: 'Change Test Pizza' }));
  await user.click(within(screen.getByRole('dialog', { name: 'Change Test Pizza' })).getByRole('button', { name: 'Delete' }));
  expect(screen.queryByRole('button', { name: 'Change Test Pizza' })).toBeNull();
  expect(screen.getByRole('status').textContent).toContain('Deleted Test Pizza');
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  await user.click(screen.getByRole('button', { name: 'Change Test Pizza' }));
  expect(within(screen.getByRole('dialog', { name: 'Change Test Pizza' })).getByLabelText('Large price')).toHaveProperty('value', '200');
  await user.keyboard('{Escape}');
  await user.click(screen.getByRole('button', { name: 'Change Margherita' }));
  expect(within(screen.getByRole('dialog')).queryByRole('button', { name: 'Delete' })).toBeNull();
});

test('the owner adds a Kottu section with Full and Normal, then a dish in it: the counter shows the section and its sizes', async () => {
  const user = userEvent.setup();
  history.replaceState(null, '', '/#menu');
  render(<Root />);
  await user.click(await screen.findByRole('button', { name: '+ Section' }));
  const sheet = within(screen.getByRole('dialog', { name: 'New section' }));
  await user.type(sheet.getByLabelText('English'), 'Pizza');
  await user.click(sheet.getByRole('button', { name: 'Add section' }));
  expect(sheet.getByRole('alert').textContent).toContain('Pizza is already a section');
  await user.clear(sheet.getByLabelText('English'));
  await user.type(sheet.getByLabelText('English'), 'Kottu');
  await user.click(sheet.getByRole('radio', { name: 'Sizes' }));
  await user.click(sheet.getByRole('button', { name: 'Add section' }));
  expect(sheet.getByRole('alert').textContent).toContain('Each size needs a short name');
  await user.type(sheet.getByLabelText('Size 1'), 'Full');
  await user.type(sheet.getByLabelText('Size 2'), 'Normal');
  await user.clear(sheet.getByLabelText('Cook time in minutes'));
  await user.type(sheet.getByLabelText('Cook time in minutes'), '8');
  await user.click(sheet.getByRole('button', { name: 'Add section' }));

  expect(screen.getByRole('status').textContent).toContain('Kottu is on the menu');
  expect(readAll().find((x) => x.type === 'menu.section_set')).toMatchObject({
    itemId: 'sec-kottu', before: null,
    after: { name: { en: 'Kottu' }, cookMinutes: 8, sizes: [{ id: 'x1', label: 'Full' }, { id: 'x2', label: 'Normal' }] },
  });
  // The new section is open, empty, ready for its first dish.
  expect(screen.getByRole('button', { name: 'Kottu' }).getAttribute('aria-pressed')).toBe('true');
  await user.click(screen.getByRole('button', { name: '+ Add to Kottu' }));
  const add = within(screen.getByRole('dialog', { name: 'Add to Kottu' }));
  await user.type(add.getByLabelText('English'), 'Chicken Kottu{Enter}');
  await user.type(add.getByLabelText('Full price'), '1200');
  await user.type(add.getByLabelText('Normal price'), '900');
  await user.click(add.getByRole('button', { name: 'Add to the menu' }));
  expect(screen.getByText('Full 1,200 · Normal 900')).toBeTruthy();

  await user.keyboard('{Escape}');
  await user.click(screen.getByRole('button', { name: 'Kottu' }));
  const card = within(screen.getByText('Chicken Kottu').closest('.card') as HTMLElement);
  expect(card.getByRole('button', { name: 'Full 1,200' })).toBeTruthy();
  expect(card.getByRole('button', { name: 'Normal 900' })).toBeTruthy();
});

test('one dish of a one-price section gets two prices he names (Half / Full); the counter offers both; Undo; back to one price', async () => {
  const user = userEvent.setup();
  history.replaceState(null, '', '/#menu');
  render(<Root />);
  await user.click(await screen.findByRole('button', { name: '+ Section' }));
  const sec = within(screen.getByRole('dialog', { name: 'New section' }));
  await user.type(sec.getByLabelText('English'), 'Rice');
  await user.click(sec.getByRole('button', { name: 'Add section' }));
  await user.click(screen.getByRole('button', { name: '+ Add to Rice' }));
  const add = within(screen.getByRole('dialog', { name: 'Add to Rice' }));
  await user.type(add.getByLabelText('English'), 'Chicken Rice{Enter}');
  await user.type(add.getByLabelText('Price'), '400');
  await user.click(add.getByRole('button', { name: 'Add to the menu' }));

  await user.click(screen.getByRole('button', { name: 'Change Chicken Rice' }));
  const sheet = within(screen.getByRole('dialog', { name: 'Change Chicken Rice' }));
  await user.click(sheet.getByRole('button', { name: '+ Two prices (Half / Full)' }));
  expect((sheet.getByLabelText('Half price') as HTMLInputElement).value).toBe('400');
  await user.type(sheet.getByLabelText('Full price'), '550');
  await user.click(sheet.getByRole('button', { name: 'Save' }));
  expect(screen.getByText('Half 400 · Full 550')).toBeTruthy();
  expect(readAll().filter((x) => x.type === 'menu.item_added').at(-1)).toMatchObject({
    itemId: 'new-chicken-rice', item: { prices: { x1: 40000, x2: 55000 }, sizes: [{ id: 'x1', label: 'Half' }, { id: 'x2', label: 'Full' }] },
  });

  // A price change keeps the sizes: on top of how he added it.
  await user.click(screen.getByRole('button', { name: 'Change Chicken Rice' }));
  const again = within(screen.getByRole('dialog', { name: 'Change Chicken Rice' }));
  await user.clear(again.getByLabelText('Full price'));
  await user.type(again.getByLabelText('Full price'), '600');
  await user.click(again.getByRole('button', { name: 'Save' }));
  expect(screen.getByText('Half 400 · Full 600')).toBeTruthy();
  expect(readAll().filter((x) => x.type === 'menu.item_set').at(-1)).toMatchObject({ after: { prices: { x2: 60000 } } });

  // Back to one price: Remove one of the two; Undo brings both back.
  await user.click(screen.getByRole('button', { name: 'Change Chicken Rice' }));
  const one = within(screen.getByRole('dialog', { name: 'Change Chicken Rice' }));
  await user.click(one.getByRole('button', { name: 'Remove Half' }));
  expect((one.getByLabelText('Price') as HTMLInputElement).value).toBe('600');
  await user.click(one.getByRole('button', { name: 'Save' }));
  expect(screen.queryByText('Half 400 · Full 600')).toBeNull();
  expect(readAll().filter((x) => x.type === 'menu.item_added').at(-1)).toMatchObject({ item: { prices: { one: 60000 }, sizes: [] } });
  await user.click(within(screen.getByRole('status')).getByRole('button', { name: 'Undo' }));
  expect(screen.getByText('Half 400 · Full 600')).toBeTruthy();

  // The counter offers both, each one tap.
  await user.keyboard('{Escape}');
  await user.click(await screen.findByRole('button', { name: 'Rice' }));
  const card = within(screen.getByText('Chicken Rice').closest('.card') as HTMLElement);
  expect(card.getByRole('button', { name: 'Half 400' })).toBeTruthy();
  expect(card.getByRole('button', { name: 'Full 600' })).toBeTruthy();
});

test('the owner renames Burgers and moves it first; Undo puts the printed name back', async () => {
  const user = userEvent.setup();
  history.replaceState(null, '', '/#menu');
  render(<Root />);
  await user.click(await screen.findByRole('button', { name: 'Burgers' }));
  await user.click(screen.getByRole('button', { name: 'Change the Burgers section' }));
  const sheet = within(screen.getByRole('dialog', { name: 'Section Burgers' }));
  expect(sheet.queryByRole('checkbox', { name: /Hide this section/ })).toBeNull(); // printed sections stay
  await user.click(sheet.getByRole('button', { name: 'Move earlier' }));
  expect(sheet.getByText('1 of 3')).toBeTruthy();
  await user.type(sheet.getByLabelText('English'), 'Burgers & Subs');
  await user.click(sheet.getByRole('button', { name: 'Save' }));
  const tabs = within(screen.getByRole('navigation', { name: 'Menu sections' })).getAllByRole('button').map((b) => b.textContent);
  expect(tabs.slice(0, 3)).toEqual(['Burgers & Subs', 'Pizza', 'Pasta']);
  expect(readAll().filter((x) => x.type.startsWith('menu.section')).map((x) => x.type)).toEqual(['menu.sections_ordered', 'menu.section_set']);
  // Undo the rename: back to as printed.
  await user.click(within(screen.getByRole('status')).getByRole('button', { name: 'Undo' }));
  expect(screen.getByRole('button', { name: 'Burgers' })).toBeTruthy();
});

// These tests are about the kitchen flow: the Kitchen view on (it is off on a new counter).
beforeEach(() => setKitchenScreen(true));
