import { label, type LabelKey } from './labels.ts';

/** One button on the bar: always there, greyed (never hidden) when it cannot be done now. */
export interface BarAction {
  id: 'pay' | 'send' | 'void' | 'clear' | 'new' | 'print' | 'printBill';
  /** The button's words; PAY may say what it does instead ("Charge 500 more", "Close · Free"). */
  text?: string;
  /** The button's look, when it does another job for now ("Change item" on a paid bill is not red). */
  tone?: string;
  run: () => void;
  disabled: boolean;
  /** A switch, not an action (Print bill, 2026-12-05): its state, shown as On / Off. */
  on?: boolean;
}

const WORDS: Record<BarAction['id'], { key: LabelKey; f: string; tone: string }> = {
  pay: { key: 'pay', f: 'F2', tone: 'pay' },
  send: { key: 'send', f: 'F3', tone: 'main' },
  void: { key: 'voidItem', f: 'F4', tone: 'danger-line' },
  clear: { key: 'clearBill', f: 'F5', tone: 'danger' },
  new: { key: 'newBill', f: 'F6', tone: 'plain' },
  print: { key: 'printLast', f: 'F8', tone: 'plain' },
  printBill: { key: 'printBill', f: 'F7', tone: 'switch' },
};

/** The order the bar keeps, left to right, whatever order the actions are given in. */
const ORDER: BarAction['id'][] = ['pay', 'send', 'void', 'clear', 'new', 'print', 'printBill'];

/**
 * The counter's every-day actions in one bar along the bottom (recognition over recall): each a
 * labelled button with its key printed on it, in the same place on every bill. PAY is the largest.
 */
export function ActionBar({ actions, shine = 0 }: { actions: BarAction[]; /** Goes up each time an item is added: PAY shines once. */ shine?: number }) {
  const byId = new Map(actions.map((a) => [a.id, a]));
  return (
    <nav className="actbar" aria-label="Bill actions">
      {ORDER.map((id) => {
        const a = byId.get(id);
        if (!a) return null;
        const w = WORDS[id];
        const isSwitch = a.on !== undefined;
        const text = a.text ?? (isSwitch ? `${label(w.key)}: ${a.on ? 'On' : 'Off'}` : label(w.key));
        return (
          <button
            key={id}
            type="button"
            className={`actbar__btn actbar__btn--${a.tone ?? w.tone}${a.on ? ' actbar__btn--on' : ''}`}
            aria-label={isSwitch ? label(w.key) : text}
            role={isSwitch ? 'switch' : undefined}
            aria-checked={isSwitch ? a.on : undefined}
            aria-keyshortcuts={w.f}
            disabled={a.disabled}
            onClick={a.run}
          >
            {/* A new key each time restarts the sweep; it sits under the words, never over them. */}
            {id === 'pay' && shine > 0 && !a.disabled && <span key={shine} className="actbar__shine" aria-hidden="true" />}
            {isSwitch && <span className="actbar__dot" aria-hidden="true" />}
            <span className="actbar__text" aria-hidden="true">{text}</span>
            <kbd aria-hidden="true">{w.f}</kbd>
          </button>
        );
      })}
    </nav>
  );
}
