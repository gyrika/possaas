import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { openDrawer, printReceipt } from '../services/printer.ts';
import { setBillPrintDefault } from './billPrint.ts';
import { openBill } from './testHeld.ts';
import { App } from './App.tsx';
import { setKitchenScreen } from './kitchenScreen.ts';

// A paired counter: printing goes through the (mocked) server.
vi.mock('../services/printer.ts', () => ({ canPrint: () => true, printReceipt: vi.fn(), openDrawer: vi.fn() }));
const print = vi.mocked(printReceipt);
const drawer = vi.mocked(openDrawer);

beforeEach(() => { localStorage.clear(); print.mockReset(); print.mockResolvedValue('printed'); drawer.mockReset(); });
afterEach(cleanup);

const panel = () => within(screen.getByRole('complementary', { name: 'Current order' }));
/** Print bill, last on the bar: a switch, F7. */
const billSwitch = () => within(screen.getByRole('navigation', { name: 'Bill actions' })).getByRole('switch', { name: 'Print bill' }) as HTMLButtonElement;

const sellOne = async (user: ReturnType<typeof userEvent.setup>, how: RegExp | string) => {
  await user.click(screen.getAllByRole('button', { name: 'L 2,500' })[0]);
  await user.click(screen.getByRole('button', { name: 'Send to kitchen' }));
  await openBill(user, 1001);
  await user.click(screen.getByRole('button', { name: 'Pay' }));
  await user.click(screen.getByRole('button', { name: how }));
};

test('Print bill on: paying prints the receipt by itself; Print again prints a copy', async () => {
  setBillPrintDefault(true);
  const user = userEvent.setup();
  render(<App />);
  await sellOne(user, /Exact/);

  expect(print).toHaveBeenCalledTimes(1);
  expect(print.mock.calls[0][0]).toMatchObject({ number: 1001, tender: 'cash', total: 250000 });
  expect(print.mock.calls[0][2]).toEqual({ reprint: false, late: false });
  expect(drawer).not.toHaveBeenCalled(); // the receipt opens it
  expect(panel().queryByText('Receipt not printed')).toBeNull();

  await user.click(panel().getByRole('button', { name: 'Print again' }));
  expect(print).toHaveBeenCalledTimes(2);
  expect(print.mock.calls[1][2]).toEqual({ reprint: true, late: false });
});

test('a failed print says so quietly, and Print again retries', async () => {
  setBillPrintDefault(true);
  print.mockResolvedValueOnce('failed');
  const user = userEvent.setup();
  render(<App />);
  await sellOne(user, 'Bank transfer');

  expect(await panel().findByText('Receipt not printed')).toBeTruthy();
  await user.click(panel().getByRole('button', { name: 'Print again' }));
  expect(print).toHaveBeenCalledTimes(2);
  await vi.waitFor(() => expect(panel().queryByText('Receipt not printed')).toBeNull());
});

test('Print bill off (a new counter, to save paper): no paper at Pay, the drawer still opens for cash; Print bill prints the original', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getAllByRole('button', { name: 'L 2,500' })[0]);
  expect(billSwitch().getAttribute('aria-checked')).toBe('false');
  expect(billSwitch().textContent).toContain('Print bill: Off');
  expect(billSwitch().getAttribute('aria-keyshortcuts')).toBe('F7');
  await sellOne(user, /Exact/);

  expect(print).not.toHaveBeenCalled();
  expect(drawer).toHaveBeenCalledTimes(1);
  expect(drawer.mock.calls[0][0]).toMatchObject({ number: 1001, tender: 'cash' });
  expect(billSwitch().disabled).toBe(true); // a paid bill: greyed, never hidden

  await user.click(panel().getByRole('button', { name: 'Print bill' }));
  expect(print).toHaveBeenCalledTimes(1);
  expect(print.mock.calls[0][2]).toEqual({ reprint: false, late: true }); // the original, no drawer
  await user.click(panel().getByRole('button', { name: 'Print again' }));
  expect(print.mock.calls[1][2]).toEqual({ reprint: true, late: false }); // printed once already: a COPY
});

test('F7 turns Print bill on for this bill only, even while paying; the next bill starts Off again', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getAllByRole('button', { name: 'L 2,500' })[0]);
  await user.click(screen.getByRole('button', { name: 'Send to kitchen' }));
  await openBill(user, 1001);
  await user.keyboard('{F7}');
  expect(billSwitch().getAttribute('aria-checked')).toBe('true');
  await user.click(screen.getByRole('button', { name: 'Pay' }));
  await user.keyboard('{F7}{F7}'); // off and on again in the payment
  expect(billSwitch().getAttribute('aria-checked')).toBe('true');
  await user.click(screen.getByRole('button', { name: /Exact/ }));
  expect(print).toHaveBeenCalledTimes(1);
  expect(drawer).not.toHaveBeenCalled();

  await user.click(screen.getByRole('button', { name: 'New bill' }));
  await user.click(screen.getAllByRole('button', { name: 'L 2,500' })[0]);
  expect(billSwitch().getAttribute('aria-checked')).toBe('false');
});

// These tests send to the kitchen first: the Kitchen view on (it is off on a new counter).
beforeEach(() => setKitchenScreen(true));
