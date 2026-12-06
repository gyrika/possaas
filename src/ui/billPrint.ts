import { storageKey } from './storage.ts';

/**
 * Does a bill print by itself at Pay on this counter (owner, 2026-12-05: save paper)?
 * Off by default: most customers do not take the bill, so the cashier turns it on for one who
 * does (the Register's Print bill toggle, F7), and every new bill starts at this default again.
 * Kept on this PC (Settings › This counter), like the Kitchen screen.
 */
const KEY = () => storageKey('billPrint');

export const billPrintDefault = (): boolean => {
  try { return localStorage.getItem(KEY()) === '1'; } catch { return false; }
};

export const setBillPrintDefault = (on: boolean): void => {
  try {
    if (on) localStorage.setItem(KEY(), '1'); else localStorage.removeItem(KEY());
  } catch { /* private mode: this visit only */ }
};
