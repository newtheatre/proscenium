# 12. As built

Where the build departs from, or is narrower than, parts 1 to 10. The build is the reference from here on.

## Bar tabs: floating tabs and "Add to tab" (BAR-24, 30 November 2026)

- **A sale on a tab is stored as `awaiting_payment` with its `tab_id` and no intent.** Part 2 gives `bar_sales` a new state, `on_tab`. Adding a value to the state's CHECK makes Drizzle Kit rebuild `bar_sales`, and D1 cannot rebuild it: the old table's rows are still referred to by `bar_sale_lines` and `bar_age_checks`, and the rename fails while `bar_sale_lines`' triggers name the dropped table. So "on a tab" is `state = 'awaiting_payment' AND tab_id IS NOT NULL`. A payment in hand always has an intent and never a tab, so the two cannot be confused. Bar sales screens and their filter show it as "On a tab" (`on_tab`); closing an opening waits only for sales awaiting a payment of their own.
- **`tab_id` is plain text,** like `intent_id`, not a foreign key. The charge trigger checks that the tab exists, is open and has room.
- **The guards are database triggers** in the migration `bar-tabs`, beside the CHECKs and partial unique indexes of part 2:
  - a tab starts open and empty;
  - its kind, outlet, opening, currency and opener never change;
  - it moves only open to settling, written off or joined, and settling to open or settled;
  - a settled or written-off tab changes only its name, holder, address, digest and receipt time, which erasure and the receipt need;
  - its total is always the sum of the sales charged to it (not void) and of the tabs joined to it, kept by triggers on `bar_sales` and on joining;
  - a sale is charged once, from open, to an open tab within its limit, and a sale on a tab never takes an intent or a part of its own;
  - only a staff tab's holder serves themselves, at a self-service outlet;
  - an opening does not close while a floating tab there is open or settling.
  The sale's life-cycle trigger is made again so a sale on a tab can be taken off (to void, while the tab is open) and paid (when its tab is settling or settled, or joined to one), and is never released to open.
- **One live floating tab per name** at an outlet compares names without regard to case: "priya" is refused beside "Priya".
- **The till.** The bar panel's "Tabs" button (labelled "Add to tab" while the sale has drinks) opens the tabs open at this outlet, each with what it owes against its limit. With drinks in the sale, each tab offers "Add 10.20", and a name can be typed to open a tab and add to it at once. A charge that needs the age check asks it first. A tab that would pass its limit cannot be chosen, and the server refuses a charge past it with both figures. The basket is charged at its list prices: the till's codes and promotions apply to payments, not to charges.
- **What a charge does,** in one batch: the outlet's opening if it was not trading, the sale and its lines, the move to the tab, the age check and the stock, by the recipes current at the charge. Nothing is posted to the ledger.
- **Abilities and settings.** `bar.tab.open` (on an outlet) is declared here. `bar.tab.hold`, `tab.view`, `tab.write-off` and `sale.void-any` come with the slices that use them, as the conformance check requires. The settings `bar.tabs.*` and `bar.retention.tab-names` are declared with part 6's defaults; tabs are off until `bar.tabs.enabled` is switched on.
- **Not yet built:** settling and taking off (BAR-25), closing, writing off and erasure (BAR-26), staff tabs and "My bar tab" (BAR-27), and receipts (BAR-28).

## Exports: the sales list and the licensing file (BAR-40, BAR-44, 30 November 2026)

- **Both files are built in the request, not by the `bar.build-export` job** of part 5. Other modules' exports (members, Finance, Invoicing) are built the same way, and a bar's month of sales or a licensing range is far below the 10,000 rows one file takes (`EXPORT_LIMIT` in `server/exports.ts`). Nothing is kept in the file store, so there is no job to run twice. Each download is an audit entry of action `export` naming the file and the row count.
- **`bar.report.export`** is privileged, read-only (`audit: 'read'`, no fresh sign-in), and implies nothing: part 7 has it imply `report.view`, which is held on a production, while the files cover the whole bar. Whoever is given it is given `bar.sale.view` and `bar.age-check.view` to reach the screens with the buttons.
- **Bar sales' Export** downloads the list as filtered on screen, every sale the filters find up to the limit: reference, time, outlet, items, total, refunded and state. Times are the theatre's wall clock (`YYYY-MM-DD HH:MM`) and money is in units with two decimals.
- **The register's Licensing export** asks for a range of days (the register's filter, else the days the next check would cover) and downloads one CSV file of four titled tables with a blank line between: Openings (day, outlet, performance, opened, closed), Refusals (time, outlet, product refused or "The whole sale", reason, description where kept), Register checks overlapping the days (from, to, outlet or "Every outlet", refusals, signed), and Restricted products sold (day, product, quantity, from sales paid or charged to a tab, whatever was refunded after). It names no one, as T-I29 asks: no seller, refuser or signer, and no account id.
