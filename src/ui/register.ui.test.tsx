import { afterEach, beforeEach, expect, test } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { openBill } from './testHeld.ts';
import { App } from './App.tsx';
import { readAll } from './eventLog.ts';
import { setKitchenScreen } from './kitchenScreen.ts';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const panel = () => within(screen.getByRole('complementary', { name: 'Current order' }));
const sendBtn = () => screen.getByRole('button', { name: 'Send to kitchen' }) as HTMLButtonElement;

/** Customers eat first: send, then later open the order by its number and pay. */
const sendThenOpen = async (user: ReturnType<typeof userEvent.setup>, number: number) => {
  await user.click(sendBtn());
  await openBill(user, number);
  await user.click(screen.getByRole('button', { name: 'Pay' }));
};

test('tap size → send → waiting → charge exact → paid → undo payment', async () => {
  const user = userEvent.setup();
  render(<App />);
  expect(sendBtn().disabled).toBe(true);

  await user.click(screen.getAllByRole('button', { name: 'L 2,500' })[0]); // Devilled Chicken L
  expect(panel().getByText('Devilled Chicken')).toBeTruthy();
  expect(panel().getAllByText('2,500').length).toBeGreaterThan(0);
  expect(screen.getByRole('status').textContent).toContain('Added Devilled Chicken');

  await user.click(sendBtn());
  expect(screen.getByRole('status').textContent).toContain('Sent 1001 to kitchen');
  expect(panel().queryByText('Devilled Chicken')).toBeNull(); // register is free for the next customer
  expect(panel().getByText('1002')).toBeTruthy();

  await openBill(user, 1001);
  await user.click(screen.getByRole('button', { name: 'Pay' }));
  await user.click(screen.getByRole('button', { name: /Exact/ }));
  expect(panel().getByText('Paid')).toBeTruthy();

  await user.click(panel().getByRole('button', { name: 'Undo payment' }));
  expect(screen.getByRole('button', { name: 'Pay' })).toBeTruthy();
});

test('a second round on an open order: only new lines go out', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getAllByRole('button', { name: 'M 1,450' })[0]); // Margherita M
  await user.click(sendBtn());
  await openBill(user, 1001);
  await user.click(screen.getAllByRole('button', { name: 'M 1,450' })[0]); // another one
  expect(panel().getAllByText('Margherita').length).toBe(2); // not merged into the sent line
  await user.click(sendBtn());
  expect(screen.getByRole('status').textContent).toContain('Sent more for 1001');
  await openBill(user, 1001);
  expect(panel().getAllByText('2,900').length).toBeGreaterThan(0); // both rounds on 1001
});

test('cash over total shows change', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getAllByRole('button', { name: 'M 1,450' })[0]);
  await sendThenOpen(user, 1001);
  await user.click(screen.getByRole('button', { name: '2,000' }));
  expect(panel().getByText('Change')).toBeTruthy();
  expect(panel().getByText('550')).toBeTruthy();
});

test('extras sheet prices the line and edits it', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('button', { name: /^Devilled Chicken/ }));
  await user.click(screen.getByRole('button', { name: /Large/ }));
  await user.click(screen.getByRole('button', { name: /Full cheese/ }));
  await user.click(screen.getByRole('button', { name: /No onion/ }));
  const add = screen.getByRole('button', { name: /^Add ·/ });
  expect(add.textContent).toContain('3,100'); // matches the design: Large 2,500 + Full cheese 600
  await user.click(add);
  expect(panel().getByText('Large · Full cheese · No onion')).toBeTruthy();
  expect(panel().getAllByText('3,100').length).toBeGreaterThan(0);
});

test('typing shorthand builds the order after one Enter', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.keyboard('2 l margherita, burger no tomato');
  const input = screen.getByLabelText('Search dishes or bills') as HTMLInputElement;
  expect(input.value).toBe('2 l margherita, burger no tomato');
  await screen.findByText('2 × Margherita · Large');
  await user.keyboard('{Enter}');
  expect(within(panel().getByRole('group', { name: 'How many Margherita' })).getByText('2')).toBeTruthy();
  expect(panel().getByText('Chicken Burger')).toBeTruthy();
  // 2 × 1990 + 450 = 4,430
  expect(panel().getAllByText('4,430').length).toBeGreaterThan(0);
});

test('what the parser cannot read is logged once: Enter keeps the rest for fixing, Esc on it adds nothing more', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.keyboard('2 l margherita, bbq chkn');
  await screen.findByText('2 × Margherita · Large');
  await screen.findByText('? bbq chkn');
  await user.keyboard('{Enter}');
  expect((screen.getByLabelText('Search dishes or bills') as HTMLInputElement).value).toBe('bbq chkn');
  await user.keyboard('{Escape}');
  const misses = readAll().filter((e) => e.type === 'shorthand.missed');
  expect(misses).toHaveLength(1);
  expect(misses[0]).toMatchObject({ text: '2 l margherita, bbq chkn', unresolved: ['bbq chkn'], gaveUp: false, orderNumber: 0 });
});

test('Esc on text the parser cannot read logs that the cashier gave up', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.keyboard('qwerty special');
  await screen.findByText('? qwerty special');
  await user.keyboard('{Escape}');
  expect(readAll().filter((e) => e.type === 'shorthand.missed')).toMatchObject([{ text: 'qwerty special', unresolved: ['qwerty special'], gaveUp: true }]);
});

test('Undo removes the last add', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getAllByRole('button', { name: 'M 1,450' })[0]);
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(sendBtn().disabled).toBe(true);
});

test('Escape (+ New order) leaves an opened order waiting; a stray tap never does; menu taps add a round', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getAllByRole('button', { name: 'M 1,450' })[0]);
  await user.click(sendBtn());

  await openBill(user, 1001);
  expect(panel().getByText('Margherita')).toBeTruthy();
  await user.click(screen.getByRole('main')); // empty space beside the menu: nothing happens
  expect(panel().getByText('Margherita')).toBeTruthy();
  await user.keyboard('{Escape}');
  expect(panel().queryByText('Margherita')).toBeNull();

  await openBill(user, 1001); // still there
  expect(panel().getByText('Margherita')).toBeTruthy();
  await user.click(screen.getAllByRole('button', { name: '450' })[0]); // a menu tap adds a round, it does not leave
  expect(panel().getByText('Chicken Burger')).toBeTruthy();
});

test('+ New order with something on the order: it keeps its number and waits, not sent', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getAllByRole('button', { name: 'M 1,450' })[0]);
  await user.click(screen.getByRole('button', { name: 'New bill' }));
  expect(panel().queryByText('Margherita')).toBeNull();

  await user.click(screen.getAllByRole('button', { name: '450' })[0]); // the next customer
  await user.click(sendBtn());
  expect(screen.getByRole('status').textContent).toContain('Sent 1002 to kitchen');
  expect(readAll().filter((e) => e.type === 'order.sent')).toHaveLength(1);

  // Back to 1001: its line is there, and it goes to the kitchen with its own number.
  await openBill(user, 1001);
  expect(panel().getByText('Margherita')).toBeTruthy();
  await user.click(sendBtn());
  expect(screen.getByRole('status').textContent).toContain('Sent 1001 to kitchen');
});

test('pay first, send after: the kitchen sees nothing until Send; the sale counts at once', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getAllByRole('button', { name: 'L 2,500' })[0]);
  await user.click(screen.getByRole('button', { name: 'Pay' }));
  await user.click(screen.getByRole('button', { name: /Exact/ }));
  await user.click(screen.getByRole('button', { name: 'New bill' }));

  // Paid, held: the sale and its lines are written, the kitchen is not told.
  const sent = readAll().filter((e) => e.type === 'order.sent');
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ orderNumber: 1001, held: true });
  expect(readAll().some((e) => e.type === 'order.paid')).toBe(true);

  // Elsewhere and back: Send is still there.
  await user.click(screen.getAllByRole('button', { name: '450' })[0]);
  expect(panel().getByText('Chicken Burger')).toBeTruthy(); // a new order, not added to the paid one
  await user.keyboard('{Escape}');
  await openBill(user, 1001);
  await user.click(screen.getByRole('button', { name: 'Send to kitchen' }));
  expect(readAll().filter((e) => e.type === 'order.released')).toMatchObject([{ orderNumber: 1001, ticketId: sent[0].type === 'order.sent' ? sent[0].ticketId : '' }]);
});

test('undoing a payment made before Send takes the held send back too', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getAllByRole('button', { name: 'L 2,500' })[0]);
  await user.click(screen.getByRole('button', { name: 'Pay' }));
  await user.click(screen.getByRole('button', { name: /Exact/ }));
  await user.click(panel().getByRole('button', { name: 'Undo payment' }));
  expect(readAll().map((e) => e.type)).toEqual(['order.sent', 'order.paid', 'order.send_undone', 'order.payment_undone']);
  expect(screen.getByRole('button', { name: 'Send to kitchen' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Pay' })).toBeTruthy();
});

test('an opened bill says clearly how it stands: waiting, not paid, or paid', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getAllByRole('button', { name: 'M 1,450' })[0]);
  await user.click(sendBtn()); // 1001
  await user.click(screen.getAllByRole('button', { name: '450' })[0]);
  await user.click(sendBtn()); // 1002
  await openBill(user, 1001);
  // The opened order: its number as a badge, how it stands in one word, and Charge (so: not paid).
  expect(within(panel().getByText('1001').parentElement!).getByText('Bill No')).toBeTruthy();
  expect(panel().getByText('Waiting')).toBeTruthy();
  expect(panel().queryByText('Unpaid')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Pay' }));
  expect(panel().getByText('Paying')).toBeTruthy(); // Charge opens in the panel itself
  await user.click(screen.getByRole('button', { name: '2,000' }));
  await user.click(screen.getByRole('button', { name: 'New bill' }));

  await openBill(user, 1002);
  expect(panel().getByText('Waiting')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Pay' })).toBeTruthy(); // not paid
  // The paid bill opens on the right too, to see it or print it again.
  await openBill(user, 1001);
  expect(within(panel().getByRole('status')).getByText(/Cash 2,000/)).toBeTruthy();
});

test('bank transfer pays the full total in one tap', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getAllByRole('button', { name: 'M 1,450' })[0]);
  await sendThenOpen(user, 1001);
  await user.click(screen.getByRole('button', { name: 'Bank transfer' }));
  expect(readAll().find((e) => e.type === 'order.paid')).toMatchObject({ orderNumber: 1001, tender: 'transfer' });
});

test('the toast never covers an open sheet', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getAllByRole('button', { name: 'M 1,450' })[0]);
  await user.click(sendBtn());
  expect(screen.getByText('Sent 1001 to kitchen')).toBeTruthy();
  await openBill(user, 1001);
  await user.click(screen.getByRole('button', { name: 'Pay' }));
  expect(screen.queryByText('Sent 1001 to kitchen')).toBeNull();
  expect(screen.getByRole('button', { name: 'Card' })).toBeTruthy();
});

test('typing a printed menu number adds that pizza: "5 L" is a large Devilled Chicken', async () => {
  const user = userEvent.setup();
  render(<App />);
  expect(screen.getAllByText('5').length).toBeGreaterThan(0); // the number is on the card, so staff learn it
  await user.keyboard('5');
  await user.keyboard(' L{Enter}');
  expect(panel().getByText(/Devilled Chicken/)).toBeTruthy();
  expect(panel().getByText(/Large/)).toBeTruthy();
});

test('half-and-half: pick the other half in the pizza sheet, priced half of each', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getAllByRole('button', { name: /Margherita/ }).find((b) => b.classList.contains('card__title'))!);
  const sheet = within(screen.getByRole('region', { name: 'Margherita extras' }));
  expect(screen.queryByRole('dialog')).toBeNull(); // in the order panel, not a pop-up
  await user.click(sheet.getByRole('button', { name: 'Half & half…' }));
  await user.click(sheet.getByRole('button', { name: '½ Seafood' }));
  expect(sheet.getByRole('heading', { name: '½ Margherita + ½ Seafood' })).toBeTruthy();
  await user.click(sheet.getByRole('button', { name: /^Large/ }));
  await user.click(sheet.getByRole('button', { name: 'No tomato' })); // Seafood's leave-out
  await user.click(sheet.getByRole('button', { name: 'Add · 2,595' }));

  expect(panel().getByText('½ Margherita + ½ Seafood')).toBeTruthy();
  expect(panel().getByText('Large · No tomato')).toBeTruthy();
  expect(screen.getByRole('status').textContent).toContain('Added ½ Margherita + ½ Seafood');

  // Back to a whole pizza drops the leave-out only Seafood had.
  await user.click(panel().getByText('½ Margherita + ½ Seafood'));
  const edit = within(screen.getByRole('region', { name: 'Margherita extras' }));
  await user.click(edit.getByRole('button', { name: 'Whole pizza' }));
  expect(edit.queryByRole('button', { name: 'No tomato' })).toBeNull();
  await user.click(edit.getByRole('button', { name: 'Update · 1,990' }));
  expect(panel().getByText('Margherita')).toBeTruthy();
});

test('− / + on the line just added: one more, one fewer, and below one it comes off with Undo (SCRUM-236)', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getAllByRole('button', { name: 'M 1,450' })[0]); // Margherita M
  await user.click(panel().getByRole('button', { name: 'One more Margherita' }));
  expect(within(panel().getByRole('group', { name: 'How many Margherita' })).getByText('2')).toBeTruthy();
  expect(panel().getAllByText('2,900').length).toBeGreaterThan(0);
  await user.click(panel().getByRole('button', { name: 'One fewer Margherita' }));
  await user.click(panel().getByRole('button', { name: 'Remove Margherita' }));
  expect(panel().queryByText('Margherita')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(panel().getByText('Margherita')).toBeTruthy();
});

test('every line has − / +, sent ones too: a sent line changes with the kitchen told, and Undo', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getAllByRole('button', { name: 'M 1,450' })[0]);
  await user.click(screen.getAllByRole('button', { name: '450' })[0]); // Chicken Burger
  await user.click(sendBtn());
  await openBill(user, 1001);
  await user.click(panel().getByRole('button', { name: 'One more Margherita' }));
  expect(await screen.findByText(/Changed Margherita · kitchen told/)).toBeTruthy();
  expect(within(panel().getByRole('group', { name: 'How many Margherita' })).getByText('2')).toBeTruthy();
  await user.click(panel().getByRole('button', { name: 'Remove Chicken Burger' }));
  expect(panel().queryByText('Chicken Burger')).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('Switch item: the next item tapped takes the place of the line, sent or not; Esc lets it go', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getAllByRole('button', { name: 'M 1,450' })[0]); // Margherita M
  await user.click(sendBtn());
  await openBill(user, 1001);
  await user.click(panel().getByRole('button', { name: /^Margherita/ }));
  await user.click(screen.getByRole('button', { name: 'Switch item' }));
  expect(screen.getByText('Tap the new item for Margherita')).toBeTruthy();
  await user.keyboard('{Escape}');
  expect(screen.queryByText('Tap the new item for Margherita')).toBeNull();
  await user.click(panel().getByRole('button', { name: /^Margherita/ }));
  await user.click(screen.getByRole('button', { name: 'Switch item' }));
  await user.click(screen.getAllByRole('button', { name: '450' })[0]); // Chicken Burger
  expect(panel().queryByText('Margherita')).toBeNull();
  expect(panel().getByText('Chicken Burger')).toBeTruthy();
  expect(await screen.findByText(/Changed Chicken Burger · kitchen told/)).toBeTruthy();
});

test('one search field in the head (owner, 2026-12-04): typing lands in it, a typed order adds on Enter, Esc empties it', async () => {
  const user = userEvent.setup();
  render(<App />);
  const field = screen.getByRole('searchbox', { name: 'Search dishes or bills' }) as HTMLInputElement;
  expect(field.value).toBe('');
  await user.keyboard('2 burger{Enter}');
  expect(within(panel().getByRole('group', { name: 'How many Chicken Burger' })).getByText('2')).toBeTruthy();
  expect(field.value).toBe('');
  await user.keyboard('x');
  expect(field.value).toBe('x');
  await user.keyboard('{Escape}');
  expect(field.value).toBe('');
});

test('words in the search show the dishes they find in place of the tab; a tab or a tap on a dish ends it', async () => {
  const user = userEvent.setup();
  render(<App />);
  const menu = within(screen.getByRole('main'));
  await user.keyboard('burger');
  expect(await screen.findByText(/Dishes for/)).toBeTruthy();
  expect(menu.getAllByRole('button', { name: /Burger/ }).length).toBeGreaterThan(0);
  expect(menu.queryByText('Margherita')).toBeNull();
  expect(within(screen.getByRole('navigation', { name: 'Menu' })).queryAllByRole('button', { pressed: true })).toHaveLength(0);
  await user.keyboard('zzz');
  expect(await screen.findByText(/No dish matches/)).toBeTruthy();
  await user.click(within(screen.getByRole('navigation', { name: 'Menu' })).getAllByRole('button')[0]);
  expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('');
  expect(screen.queryByText(/No dish matches/)).toBeNull();
});

test("a bill number in the search lists today's bills; Enter opens the one picked", async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.keyboard('2 burger{Enter}');
  await user.click(screen.getByRole('button', { name: /New bill/ }));
  await user.keyboard('100');
  const found = within(await screen.findByRole('list', { name: 'Bills found' }));
  expect(found.getByText('1001')).toBeTruthy();
  expect(found.getByText('Not paid')).toBeTruthy();
  await user.keyboard('1{Enter}');
  expect(within(panel().getByRole('group', { name: 'How many Chicken Burger' })).getByText('2')).toBeTruthy();
  expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('');
});

// These tests are about the kitchen flow: the Kitchen view on (it is off on a new counter).
beforeEach(() => setKitchenScreen(true));
