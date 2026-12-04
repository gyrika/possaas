import type { UserEvent } from '@testing-library/user-event';

/**
 * Opens one of today's bills, held or paid, the way the counter does with no bills list (owner,
 * 2026-12-04): its number typed on its own, then Enter (SCRUM-247).
 */
export const openBill = async (user: UserEvent, number: number) => {
  (document.activeElement as HTMLElement | null)?.blur();
  await user.keyboard(`${number}{Enter}`);
};
