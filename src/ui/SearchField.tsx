import { useEffect, useRef, useState } from 'react';
import { asBillNumber, findBills } from '../domain/search.ts';
import { menuItems, itemById, soldNow } from '../domain/menu.ts';
import { ShorthandInterpreter } from '../domain/parser.ts';
import type { LineSpec, OrderDraft, OrderInterpreter } from '../domain/types.ts';
import { useMenu } from './menuStore.ts';
import { leaveOutsOf, lineItemName, secondHalf } from '../domain/halves.ts';
import { missFrom } from '../domain/shorthandMisses.ts';
import { currentCashier } from '../services/auth.ts';
import { appendEvent } from './eventLog.ts';
import { withShopAliases } from '../shop/bataKade.ts';

/**
 * The screen only knows OrderInterpreter. Swap this implementation for a voice or
 * LLM implementation later; nothing else in the UI changes.
 */
export const describe = (l: LineSpec): string => {
  const item = itemById(l.itemId);
  const size = item.variants?.find((v) => v.id === l.size)?.label;
  const outs = leaveOutsOf(item, secondHalf(l));
  const mods = [
    ...l.adds.map((id) => item.adds.find((o) => o.id === id)?.label),
    ...l.outs.map((id) => outs.find((o) => o.id === id)?.label),
    l.note,
  ].filter(Boolean);
  return [`${l.qty > 1 ? `${l.qty} × ` : ''}${lineItemName(l)}`, size, ...mods].filter(Boolean).join(' · ');
};

/** One of today's bills as the search lists it. */
export interface BillHit { number: number; what: string; total: string; state: string }

interface Props {
  /** What is in the field; '' = empty (the menu shows its tab). */
  text: string;
  onText: (text: string) => void;
  onSubmit: (specs: LineSpec[]) => void;
  /** Today's bills, held and paid, for a number typed on its own. */
  bills: BillHit[];
  onOpenBill: (n: number) => void;
}

/**
 * The Register's one search field, in the header (owner, 2026-12-04): always in sight, and any
 * letter or digit typed anywhere on the Register lands here. Words find dishes (the menu shows them)
 * and Enter adds what the preview says, as typed shorthand ("2 chicken kottu full, egg rice");
 * three digits or more find today's bills, ↑ ↓ and Enter (or a tap) open one. Esc clears it.
 */
export function SearchField({ text, onText, onSubmit, bills, onOpenBill }: Props) {
  const menuVersion = useMenu();
  const [draft, setDraft] = useState<OrderDraft>({ lines: [], unresolved: [] });
  const [pick, setPick] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const latest = useRef(0);
  /** The leftover text Enter already recorded, so Esc on it right after is not counted twice. */
  const recorded = useRef<string | null>(null);

  // Typing started somewhere else on the Register: the field takes it, the caret at the end.
  useEffect(() => {
    const el = inputRef.current;
    if (el && text && document.activeElement !== el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
  }, [text]);

  useEffect(() => {
    const id = ++latest.current;
    if (!text.trim()) { setDraft({ lines: [], unresolved: [] }); return; }
    const interpreter: OrderInterpreter = new ShorthandInterpreter(withShopAliases(menuItems().filter((m) => !m.hidden && soldNow(m))));
    Promise.resolve(interpreter.interpret(text)).then((d) => { if (id === latest.current) setDraft(d); });
  }, [text, menuVersion]);

  useEffect(() => setPick(0), [text]);

  const offered = (line: LineSpec) => {
    return [line.itemId, ...(line.half ? [line.half] : [])].map(itemById).every((item) => !item.soldOut && !item.hidden);
  };
  const availableLines = draft.lines.filter(offered);
  const unavailableLines = draft.lines.filter((line) => !offered(line));

  /** What the parser could not read goes to the miss log (SCRUM-143), for better rules or a language model later. */
  const recordMiss = (gaveUp: boolean) => {
    const miss = missFrom(text, draft.unresolved);
    if (!miss) return;
    appendEvent({ type: 'shorthand.missed', at: Date.now(), orderNumber: 0, actor: currentCashier(), ...miss, gaveUp });
  };

  const number = asBillNumber(text);
  const hits = findBills(text, bills);
  const exact = number !== null && hits.some((b) => b.number === number) ? number : null;
  const clear = () => { onText(''); inputRef.current?.blur(); };

  const open = (n: number) => { onOpenBill(n); clear(); };

  const submit = () => {
    if (number !== null) {
      const chosen = hits[pick]?.number ?? exact;
      if (chosen !== null && chosen !== undefined) open(chosen);
      return;
    }
    if (!availableLines.length) return;
    onSubmit(availableLines);
    if (draft.unresolved.length) {
      recordMiss(false);
      const left = draft.unresolved.join(', ');
      recorded.current = left;
      onText(left); // keep only what needs fixing
    } else clear();
  };

  const escape = () => {
    if (text.trim() && text.trim() !== recorded.current) recordMiss(true);
    clear();
  };

  const listing = number !== null;
  return (
    <div className="search" role="search">
      <input
        ref={inputRef}
        className="search__field"
        type="search"
        value={text}
        onChange={(e) => onText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); submit(); }
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); escape(); }
          if (listing && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            setPick((p) => (e.key === 'ArrowDown' ? Math.min(p + 1, Math.max(0, hits.length - 1)) : Math.max(p - 1, 0)));
          }
        }}
        placeholder="Dish or bill no…"
        aria-label="Search dishes or bills"
        spellCheck={false}
        autoComplete="off"
      />
      {text.trim() !== '' && (
        <div className="search__drop" aria-live="polite">
          {listing ? (
            hits.length ? (
              <ul className="search__bills" aria-label="Bills found">
                {hits.slice(0, 8).map((b, i) => (
                  <li key={b.number}>
                    <button type="button" className="search__bill" aria-current={i === pick || undefined}
                      onMouseDown={(e) => e.preventDefault()} onClick={() => open(b.number)}>
                      <span className="search__no num">{b.number}</span>
                      <span className="search__what">{b.what}</span>
                      <span className="search__state">{b.state}</span>
                      <span className="search__total num">{b.total}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="search__none">No bill {text.trim()} today</p>
          ) : (availableLines.length > 0 || unavailableLines.length > 0 || draft.unresolved.length > 0) && (
            <p className="search__preview">
              {availableLines.length > 0 && <span className="search__enter">Enter adds</span>}
              {availableLines.map((l, i) => <span key={i}>{describe(l)}</span>)}
              {unavailableLines.map((l, i) => (
                <span key={`blocked${i}`} className="search__bad">
                  {itemById(l.itemId).name.en}: {itemById(l.itemId).hidden ? 'not on the menu' : 'sold out'}
                </span>
              ))}
              {draft.unresolved.map((u, i) => <span key={`u${i}`} className="search__bad">? {u}</span>)}
            </p>
          )}
          {exact !== null && <p className="search__preview"><span>Enter opens bill {exact}</span></p>}
        </div>
      )}
    </div>
  );
}
