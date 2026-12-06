# Print bill toggle (2026-12-05)

**Why:** save paper. Most Bata Kade customers do not take the bill, yet Pay printed one every time.

**Goals:** the cashier decides per bill whether the receipt prints at Pay, in one tap or key, before or while paying. A bill not printed can still be printed afterwards, as the original (not COPY).
**Non-goals:** no change to delivery-app tenders (print nothing), the changed-bill slip, split-bill part slips, or the receipt layout.
**Anti-goals:** the cash drawer must still open for cash when no bill prints; no dialog or question at Pay.

## Approaches
- A. Never print at Pay, F8 when asked: least UI, but easy to forget with a customer waiting.
- **B. Per-bill toggle, back to the counter's default on each new bill (picked by the owner).**
- C. Sticky toggle: left ON wastes paper all day, left OFF misses a customer who wanted one.

## Design
- Settings › This counter: **Print bill** default Off / On (`src/ui/billPrint.ts`, kept on this PC, default Off).
- Register: **PRINT BILL F7**, the last button on the bottom bar (owner, 2026-12-05: matching the bar, not in the bill), a switch: grey Off with a hollow dot, green On with a filled dot. Greyed (never hidden) on an empty or paid bill and where nothing prints. The bar stays under the payment, so it and F7 work while paying. B was not free: letters go to the search field, and B is a tender while paying.
- Each new bill (another bill number on screen) starts at the default.
- Pay with it On: as before (receipt, drawer for cash). Off: no paper; cash still kicks the drawer alone (`openDrawer()` in `src/services/printer.ts`).
- A bill paid without printing: its "Print again" link reads "Print bill", and it and F8 print the original (no COPY, no drawer). Remembered for this visit only; after a reload F8 prints a COPY.
