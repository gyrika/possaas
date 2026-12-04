import type { MenuItem } from './types.ts';

/*
 * The Register's one search field (owner, 2026-12-04): dishes by any of their names, bills by
 * their number. Pure, so the field, the menu and the tests read the same answer.
 */

/** "1042" or "#1042": a bill number typed on its own (bills start at 1001), else null. */
export const asBillNumber = (text: string): number | null => {
  const m = /^#?(\d{3,6})$/.exec(text.trim());
  return m ? Number(m[1]) : null;
};

/** Digits only, three or more: the cashier is looking for a bill, not a dish. */
export const isBillSearch = (text: string): boolean => asBillNumber(text) !== null;

const words = (s: string): string[] => s.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);

/**
 * The dishes that match what is being typed now: the last part after a comma ("egg rice, kot" →
 * "kot"), quantities left out ("2 chicken kottu" → chicken, kottu). A word matches the start of any
 * word of the English name, the Sinhala name or a typing word ("kiribath"); the most words matched
 * come first, then names that start with the first word, then the menu's own order. Hidden dishes
 * are never found; sold-out ones are, so the cashier sees why.
 */
export const findDishes = (text: string, items: readonly MenuItem[]): MenuItem[] => {
  if (isBillSearch(text)) return [];
  const part = text.split(',').at(-1) ?? '';
  const asked = words(part).filter((w) => !/^\d+$/.test(w));
  if (!asked.length) return [];
  const scored = items.flatMap((item, at) => {
    if (item.hidden) return [];
    const own = [...words(item.name.en), ...words(item.name.si ?? ''), ...item.aliases.flatMap(words)];
    const score = asked.filter((a) => own.some((w) => w.startsWith(a))).length;
    if (!score) return [];
    const first = words(item.name.en)[0]?.startsWith(asked[0]) || words(item.name.si ?? '')[0]?.startsWith(asked[0]);
    return [{ item, score, first: first ? 1 : 0, at }];
  });
  return scored.sort((a, b) => b.score - a.score || b.first - a.first || a.at - b.at).map((s) => s.item);
};

/** Today's bills whose number holds the digits typed: those that start with them first, then the newest. */
export const findBills = <T extends { number: number }>(text: string, bills: readonly T[]): T[] => {
  const digits = text.trim().replace(/^#/, '');
  if (!/^\d{3,6}$/.test(digits)) return [];
  return bills
    .map((b, at) => ({ b, at, starts: String(b.number).startsWith(digits) ? 1 : 0 }))
    .filter(({ b }) => String(b.number).includes(digits))
    .sort((x, y) => y.starts - x.starts || y.b.number - x.b.number || y.at - x.at)
    .map(({ b }) => b);
};
