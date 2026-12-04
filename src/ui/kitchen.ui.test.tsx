import { afterEach, beforeEach, expect, test } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { openBill } from './testHeld.ts';
import { App } from './App.tsx';
import { Kitchen } from './Kitchen.tsx';
import { readAll } from './eventLog.ts';
import { setKitchenScreen } from './kitchenScreen.ts';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const panel = () => within(screen.getByRole('complementary', { name: 'Current order' }));
const kitchen = () => within(screen.getByRole('main', { name: 'Orders to make' }));

/** Takes one order at the register and sends it: Devilled Chicken L, no onion. */
const sendOne = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: /^Devilled Chicken/ }));
  await user.click(screen.getByRole('button', { name: /Large/ }));
  await user.click(screen.getByRole('button', { name: /No onion/ }));
  await user.click(screen.getByRole('button', { name: /^Add ·/ }));
  await user.click(screen.getByRole('button', { name: 'Send to kitchen' }));
};

test('a sent order appears in the kitchen before payment; Start, then Done clears it; Undo brings it back', async () => {
  const user = userEvent.setup();
  render(<><App /><Kitchen /></>);
  expect(kitchen().getByText('No orders waiting')).toBeTruthy();

  await sendOne(user);
  const ticket = within(kitchen().getByRole('article', { name: 'Order 1001' }));
  expect(ticket.getByText('Devilled Chicken')).toBeTruthy();
  expect(ticket.getByText('Large')).toBeTruthy();
  expect(ticket.getByText('No onion')).toBeTruthy();
  expect(ticket.getByText('00:00')).toBeTruthy();
  expect(ticket.queryByRole('button', { name: 'Done: Order 1001' })).toBeNull();

  await user.click(ticket.getByRole('button', { name: 'Start: Order 1001' }));
  expect(ticket.getByText('Cooking')).toBeTruthy();
  const started = screen.getAllByRole('status').find((el) => el.textContent?.includes('1001 started'))!;
  await user.click(within(started).getByRole('button', { name: 'Undo' }));
  expect(ticket.queryByText('Cooking')).toBeNull();

  await user.click(ticket.getByRole('button', { name: 'Start: Order 1001' }));
  await user.click(ticket.getByRole('button', { name: 'Done: Order 1001' }));
  expect(kitchen().getByText('No orders waiting')).toBeTruthy();

  // Both screens share this test page, so pick the kitchen's toast, not the register's.
  const toast = screen.getAllByRole('status').find((el) => el.textContent?.includes('1001 done'))!;
  await user.click(within(toast).getByRole('button', { name: 'Undo' }));
  expect(kitchen().getByRole('article', { name: 'Order 1001' })).toBeTruthy();
});

test('undoing the send at the register recalls the ticket', async () => {
  const user = userEvent.setup();
  render(<><App /><Kitchen /></>);
  await sendOne(user);
  expect(kitchen().getByRole('article', { name: 'Order 1001' })).toBeTruthy();
  const toast = screen.getAllByRole('status').find((el) => el.textContent?.includes('Sent 1001'))!;
  await user.click(within(toast).getByRole('button', { name: 'Undo' }));
  expect(kitchen().queryByRole('article', { name: 'Order 1001' })).toBeNull();
  expect(panel().getByText('Devilled Chicken')).toBeTruthy(); // back on the register, unsent
});

test('a later round arrives as its own "added" ticket; paying does not touch the kitchen', async () => {
  const user = userEvent.setup();
  render(<><App /><Kitchen /></>);
  await sendOne(user);
  await openBill(user, 1001);
  await user.click(screen.getAllByRole('button', { name: 'M 1,450' })[0]); // + Margherita M
  await user.click(screen.getByRole('button', { name: 'Send to kitchen' }));

  const more = within(kitchen().getByRole('article', { name: 'Order 1001, added items' }));
  expect(more.getByText('Margherita')).toBeTruthy();
  expect(more.queryByText('Devilled Chicken')).toBeNull(); // only the new round
  expect(kitchen().getAllByRole('article').length).toBe(2);

  await openBill(user, 1001);
  await user.click(screen.getByRole('button', { name: 'Pay' }));
  await user.click(screen.getByRole('button', { name: /Exact/ }));
  expect(kitchen().getAllByRole('article').length).toBe(2);
});

test('a kitchen opened later still sees earlier tickets', async () => {
  const user = userEvent.setup();
  const { unmount } = render(<App />);
  await sendOne(user);
  unmount();
  render(<Kitchen />);
  expect(screen.getByRole('article', { name: 'Order 1001' })).toBeTruthy();
});

test("the kitchen's Start and Done reach the bill; paid, it keeps its kitchen state; Given hands it over", async () => {
  const user = userEvent.setup();
  render(<><App /><Kitchen /></>);
  await sendOne(user); // 1001
  await user.click(kitchen().getByRole('button', { name: 'Start: Order 1001' }));
  await user.click(kitchen().getByRole('button', { name: 'Done: Order 1001' }));

  // A second round: the opened order shows each sent line's own state.
  await openBill(user, 1001);
  await user.click(screen.getAllByRole('button', { name: 'M 1,450' })[0]);
  await user.click(screen.getByRole('button', { name: 'Send to kitchen' }));
  await user.click(kitchen().getByRole('button', { name: 'Start: Order 1001, added items' }));
  await openBill(user, 1001);
  expect(panel().getAllByText('Cooking')).toHaveLength(2);
  expect(panel().getByText('Made')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Pay' }));
  await user.click(screen.getByRole('button', { name: /Exact/ }));
  await user.click(screen.getByRole('button', { name: 'New bill' }));
  // Paid, food still coming: not handed over until Given (Ctrl+Enter on the paid order, SCRUM-240).
  expect(readAll().some((e) => e.type === 'order.given')).toBe(false);
  await user.click(kitchen().getByRole('button', { name: 'Done: Order 1001, added items' }));
  await openBill(user, 1001);
  await user.keyboard('{Control>}{Enter}{/Control}');
  expect(readAll().filter((e) => e.type === 'order.given')).toMatchObject([{ orderNumber: 1001 }]);
});

test('paid first, cooked, waiting to be collected: Given hands it over; Undo takes that back', async () => {
  const user = userEvent.setup();
  render(<><App /><Kitchen /></>);
  await user.click(screen.getAllByRole('button', { name: 'L 2,500' })[0]);
  await user.click(screen.getByRole('button', { name: 'Pay' }));
  await user.click(screen.getByRole('button', { name: /Exact/ }));
  await user.click(screen.getByRole('button', { name: 'Send to kitchen' }));
  await user.click(kitchen().getByRole('button', { name: 'Start: Order 1001' }));
  await user.click(kitchen().getByRole('button', { name: 'Done: Order 1001' }));
  await openBill(user, 1001);
  await user.click(panel().getByRole('button', { name: 'Given' }));
  const toast = screen.getByText('Given 1001').closest('.toast') as HTMLElement;
  await user.click(within(toast).getByRole('button', { name: 'Undo' }));
  expect(readAll().map((e) => e.type).slice(-2)).toEqual(['order.given', 'order.given_undone']);
});

test('paying for a ready order hands it over too, in one step', async () => {
  const user = userEvent.setup();
  render(<><App /><Kitchen /></>);
  await sendOne(user); // 1001, not paid
  await user.click(kitchen().getByRole('button', { name: 'Start: Order 1001' }));
  await user.click(kitchen().getByRole('button', { name: 'Done: Order 1001' }));
  await openBill(user, 1001);
  expect(panel().getByRole('button', { name: 'Given' })).toBeTruthy(); // eating in: handed over, paid later
  await user.click(screen.getByRole('button', { name: 'Pay' }));
  await user.click(screen.getByRole('button', { name: /Exact/ }));
  expect(readAll().map((e) => e.type).slice(-2)).toEqual(['order.paid', 'order.given']);
});

test('no waste on the kitchen screen (owner, 2026-11-25): a started ticket has no Remake with reasons', async () => {
  const user = userEvent.setup();
  render(<><App /><Kitchen /></>);
  await sendOne(user);
  const ticket = within(kitchen().getByRole('article', { name: 'Order 1001' }));
  await user.click(ticket.getByRole('button', { name: 'Start: Order 1001' }));
  expect(ticket.queryByRole('button', { name: /^Remake/ })).toBeNull();
  expect(readAll().some((e) => e.type === 'stock.wasted')).toBe(false);
  expect(ticket.getByRole('button', { name: 'Done: Order 1001' })).toBeTruthy();
});

// These tests are about the kitchen flow: the Kitchen view on (it is off on a new counter).
beforeEach(() => setKitchenScreen(true));
