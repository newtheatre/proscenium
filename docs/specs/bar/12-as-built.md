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
- **Abilities and settings.** `bar.tab.open` (on an outlet), `bar.sale.void-any` (on a sale, refused to its own seller), `bar.tab.view` and `bar.tab.write-off` are declared. `bar.tab.hold` comes with staff tabs, as the conformance check requires. The settings `bar.tabs.*` and `bar.retention.tab-names` are declared with part 6's defaults; tabs are off until `bar.tabs.enabled` is switched on.
- Staff tabs and "My bar tab" (BAR-27) and receipts (BAR-28) came later; see their sections below.

## Bar tabs: settling and taking off (BAR-25, 30 November 2026)

- **Settling is the bar's till basket with a tab in it.** With nothing in the sale, the tabs sheet offers "Settle 10.20" on each open tab, to anyone who may sell at the outlet (part 3 does not restrict who may take the money). The panel's value becomes `{ outletId, tabId, expectedTotalMinor }`; Payments' desk-basket contract prepares, attaches and summarises it like a basket, so the till takes the payment its usual way, split or not. The receipt shows the tab item by item, grouped across its sales, and the panel refuses new drinks until the seller pays or chooses "Not now". A tab is settled only at a bar till, never at the box office desk.
- **One intent per tab, whole.** Preparing refuses a total other than the one the seller was shown, and moves the tab to settling in the intent's batch; a settling tab takes no charges and cannot be settled again (T-N12). When the money arrives, Payments' settlement handler marks every sale on the tab, and on tabs joined to it, paid, then the tab settled with the payment's part, and returns their income by account, tax code and performance, so the income is posted once in Payments' batch. `bar.sale.paid` is announced for each sale, as one set, so a long tab stays within the unit's statement limit. A payment that ends without the money opens the tab again, with its sales still on it.
- **Refunds.** A sale paid through a tab is refunded from its own page as any bar sale is; the refund is against the tab's payment (or the payment of the tab it was joined to), and the settlement handler finds the sale from the refund's reversals.
- **A refund made from Payments' own screens** names no lines. When it succeeds, the bar spreads it as goodwill over the lines of the sale (or the sales of the tab and of tabs joined to it), oldest first, each line taking up to what is left on it; the reversals are written already succeeded, with no stock movement, under the reason Goodwill (the first reason on the list if the theatre has removed it) and the person who asked for the refund, or approved it. So the takings screen, the sales list and Reports count it as the ledger does. The income comes off each line's own account at its own tax code. Payments now passes that person to every owner's `refunded` handler as `by`.
- **Taking a sale off a tab** is a button on the sale's page while its tab is open, for someone with `bar.sale.void-any` who did not sell it. The sale goes void, the tab's total drops by the trigger, and what the sale took from stock goes back as `sale_reversal` movements, in one batch. Stock used on the opening and performance summaries counts those returns, so a sale taken off uses nothing (1 December 2026).

## Openings left open (BAR-21, 30 November 2026)

- **The task `bar.close-openings`** runs every five minutes. It closes an opening older than `bar.openings.close-after` (12 hours) whose last sale changed more than an hour ago, each in its own unit, exactly as a person closing it would: open and parked sales are voided. The hour is part 3's and is not a setting.
- **The person who started the opening is told** in their inbox only (`bar.opening-closed`), not by email, since it happens most nights and needs nothing from them.
- **An opening held open** by a sale awaiting its payment or by a floating tab that is open or settling is left alone, and the console home card "Openings" (`bar.openings-held`, for `bar.opening.manage`) counts them until a person settles or closes them.

## Bar tabs: the Bar tabs screen, writing off and names (BAR-26, 30 November 2026)

- **The Bar tabs screen** is `/console/bar/tabs` for `bar.tab.view`: "All tabs" with filters for kind, state, outlet and the show days it opened, and "Owed", the open staff tabs oldest first. The name box narrows the rows by the name the bar holds (`holder_name`); it is not part of any search. The list does not export yet.
- **A tab's page** has the summary strip (total, limit, opened by, kind and outlet), the tabs "Bar sales" and "Payment", and the kit's history button in place of a History tab. It takes no payment: a tab is paid at a bar till (BAR-25), so part 6's "Settle" action is not on this page.
- **Writing off and raising the limit** are in the page's menu for `bar.tab.write-off`, never for the person who opened the tab (checked on the statement, across merged accounts) or its holder (the ability refuses its owner). Either is told why and who can. Writing off needs a reason from `bar.write-off-reason`, names the amount and says that stock is not returned; the sales stay on the tab, unpaid, and nothing is posted. Only a floating tab's limit is raised, and only upwards; a staff tab's limit is the setting.
- **A tab holds no more sales than one set** (`core.units.set-rows-limit`), because settling pays them in one statement: a charge past it is refused with "Settle this tab and open a new one."
- **Names.** `bar_tabs` declares `bar.retention.tab-names`, and the daily task `bar.sweep-retention` clears the name, address and digest on tabs settled, written off or joined longer ago than that, keeping the rows and the money. An erasure clears the name on tabs the person holds through the kit's subject column; an open or settling tab they hold is a `core.erasure-hold` (`bar.unpaid-tab`). Tabs matched by an address digest are erased by the bar itself (BAR-28, below). The privacy notice gains the bar's tab line.

## Bar tabs: staff tabs and My bar tab (BAR-27, 30 November 2026)

- **Who holds a staff tab** is anyone with `bar.tab.hold`, given through a role. The fact `bar.tab-holder` is true for a holder or for anyone with an open staff tab, so a role or a page can key to it.
- **At the till**, "Add to tab" also lists staff tabs: the seller finds one by name and charges it at any bar outlet (never the box office desk). A seller with `bar.tab.open` and account search may start one for a person who may hold one; anyone else is refused with `bar.tab.not-holder`. Settling and taking off work as for a floating tab (BAR-25).
- **My bar tab** is `/members/bar/tab`, in the members menu for holders. It shows the total, the limit, the sales on the tab and how to pay (at a bar till). Adding to it is one page rather than part 6's steps: choose the outlet (the address may name it), the list, then quantities, and "Add {total} to my tab". Only outlets marked "Self-service" in the outlet settings appear; a desk never can. The tab opens on the first charge, with the holder's name and the staff limit.
- **What a holder may take.** Drinks that need an age check are left out unless `bar.tabs.self-service-restricted` is on; then the holder confirms their own age and the check is recorded as `self_attested`. Restricted price lists the holder may use at that outlet are offered before the outlet's own. A self-served sale is marked `self_served` with the holder as seller and channel `self`; stock moves as at a till.
- **Reminders.** The daily task `bar.remind-staff-tabs` (11:00) sends `bar.staff-tab-reminder` by email and to the inbox for an open staff tab with something on it that is older than `bar.tabs.staff-reminder-after`, at most once a week.
- **When two accounts merge** (`core.merge-handler` `bar.staff-tabs`), as part 5 describes: the merged-away live staff tab is joined to the survivor's and stamped with the merge (`joined_by_merge`), tabs an earlier merge joined to it follow it, and the step waits while either tab is being paid. Undo reopens the joined tab, or settles it (with the survivor's payment, so a refund still finds it) or writes it off as the survivor's tab was, and tabs that followed it go back to it. One case is not restored and is reported on the merge: a survivor's tab written off by the person who opened or holds the joined tab (`bar.tab-closed-by-holder`), since the tab's own rule forbids it. A sale cannot be taken off a joined tab; take it off before the merge, or settle the survivor's tab.
- **When the ability ends (ruling 17, 1 December 2026).** Someone whose `bar.tab.hold` has ended (a role at the year end, or leaving) with a staff tab still open keeps My bar tab: the route asks for the ability or the fact `bar.tab-holder`, and the members menu shows it to them through the entry `bar.my-tab-owed` (counted 1 only for such a person). They see what they owe and how to pay, but no self-service outlets. A seller can no longer charge their tab (`bar.tab.holder-lost`) or start one for them (`bar.tab.not-holder`); the tab is settled or written off as it stands.
- **Not yet:** an opening started from My bar tab carries no occasion.

## Bar tabs: receipts (BAR-28, 30 November 2026)

- **An address for the receipt** may be typed when a floating tab is opened ("Email for a receipt (optional)" beside the name) or while it is being settled (a field above the till's menu). It is stored trimmed and in lower case, with its digest from the core's `addressDigest(address, 'bar.tab-receipt')`. A staff tab takes none (`bar.tab.staff-receipt`).
- **When the tab is paid**, in the batch that settles it, the bar sends `bar.tab-receipt` to that address with the outlet, the day, each item with its amount and the total, then clears the address and records `receipt_sent_at`; the digest stays. A replayed payment answer is refused by Payments and the dedupe key would send nothing more anyway.
- **The person's own history.** "My bar tab" lists, under "Tabs you paid with a receipt", the floating tabs whose digest matches one of the account's verified addresses (`verifiedAddressDigests`). It is only on that page, so only for staff tab holders; the receipt itself reaches everyone else.
- **Download and erasure.** `core.export-contributor` `bar.tabs` gives the person's staff tabs and digest-matched floating tabs with their lines as `bar-tabs.json`; `core.erasure-handler` `bar.tabs` clears the name, address and digest on digest-matched tabs. The money and the sales stay.
- **The core's part.** `addressDigest(address, keyName)` and `verifiedAddressDigests(accountId, keyName)` are in `#modules/core` (identity part 5). Each key name is an HMAC-SHA-256 key derived from `CORE_SESSION_KEY`, so there is no secret to set; rotating that key makes earlier digests unmatchable. An account that is disabled, merged away or erased gives no digests.

## Reports: what bar tabs owe (30 November 2026)

- `core.measure` `bar.tabs-owed`: money, a level, for `bar.tab.view`. It is the sum of open and settling tabs' totals, staff and floating, by currency; a joined tab counts once, through the tab it joined. It answers no breakdown or scope yet (Reports says "unsupported"); the Bar tabs screen's "Owed" view lists the staff tabs by holder, age and amount.


## Who may sell at an outlet (BAR-23, 30 November 2026)

- **The requirement.** An outlet's form has "Sellers must meet", a requirement or none, from any switched-on `core.requirement` source or declared fact except the access scheme (which is about customers). It is stored as `bar_outlets.sell_requirement`; a reference no source knows is refused with `bar.outlet.requirement-unknown`. A reference whose module is later switched off stays chosen, and the form says it is not being checked. The change is audited with its old and new value.
- **At the till and the desk.** Every bar sale but a holder's self-served one is checked for the seller through `requirements.check` with an unavailable source counting as met, so a switched-off module never closes the bar. A seller who does not meet it is refused with `bar.sale.requirement-not-met` and the source's reason and remedy. The till's menu answers `seller` first, so the panel says so before a sale, and says when the requirement is not being checked. The requirement never grants anything: a seller still needs `bar.sale.sell`.
- **Allowing a seller for one opening.** On the Sales screen, an open opening at an outlet with a requirement has "Allow a seller". Someone with `bar.sale.override-requirement` on the outlet (privileged) picks the person, who may then sell there until that opening closes. It is a row in `bar_sell_overrides`, audited on the outlet; nobody may allow themselves (`bar.override.self`), there must be an open opening (`bar.override.not-trading`), and allowing someone twice is refused (`bar.override.done`).
- **Not yet:** the override is per opening, so an outlet that has not sold yet tonight has no opening to allow anyone for; the first sale by someone who meets the requirement opens it.

## Sales with nothing to pay (BAR-20, 30 November 2026)

- **At the till.** When every line in the bar panel's basket is priced at zero (tap water, a drink on a zero price list), the panel says "Nothing to pay" with "Complete sale", in the console and in live mode. An age check that is needed is answered first. The till's ways to pay stay as they are; taking payment for a zero basket is refused with `bar.sale.zero` and the remedy to complete it instead.
- **On the server.** `POST /api/bar/sales/free` (`bar.sale.sell`, idempotent) writes the basket and moves the sale from open to paid in one batch, guarded on `state = 'open' AND total_minor = 0`: no intent, no posting, the age check recorded and the stock moved from the outlet's stock location as for a paid sale. It announces `bar.sale.paid` and audits the sale. A basket that costs something is refused with `bar.sale.not-free`.
- **Not yet:** a basket that reaches zero only through a Promotions discount still goes to the till's payment, since the bar's own total is above zero.

## Parked sales (BAR-15, 30 November 2026)

- **Parking.** "Park" in the bar panel sets the basket aside under a term of `bar.park-label` (starter terms "Coming back" and "Table 1" to "Table 4") or "Give it a number", the opening's next number. `POST /api/bar/sales/park` writes the basket as an open sale (as for a payment, but any total, and the age check waits for the recall) and sets `parked_at` with `park_label_term` or `park_number`. The number is worked out in the same statement, so two sellers parking at once do not share one.
- **Deviation from the data model:** the spec's single `label` column ("a term or a number") is two, `park_label_term` (a term reference, so retiring and merging terms reach it) and `park_number`, with `parked_at` saying the sale is parked.
- **Recalling.** "Parked (n)" lists the outlet's parked sales for anyone with `bar.sale.sell` there. "Recall" (`POST /api/bar/sales/{id}/recall`) clears the parking, guarded so only one seller gets it (`bar.sale.not-parked` for the other), and the panel takes up the basket with its key, so paying it pays the same sale. A parked sale cannot be paid for or charged to a tab until it is recalled (`bar.sale.parked`). Recall is not offered while the panel has a basket of its own or is settling a tab; a sale taken up from a linked till ends any settling on this one (1 December 2026).
- **Prices.** The recalled basket is priced again when it is paid; a price changed in between shows as a changed total, as for any basket.
- **Closing.** Closing the opening voids parked sales with the other open ones (BAR-10).

## Discounts on a line (BAR-17, 30 November 2026)

- **At the till.** A seller with `bar.sale.discount` on the outlet has "Discount" in the bar panel: a line, the amount off and a reason from `bar.discount-reason`, up to `bar.sales.max-discount-percent` (default 100; 0 hides the button and refuses discounts). The line shows net, with "£1.00 off: Long wait" under it. Fewer of a discounted line never leaves more off it than it costs.
- **On the server.** The panel's line carries `discount: { amountMinor, reasonTermId }`. Every route that writes a basket checks it: the ability (`bar.discount.self` for a tab holder serving themselves), a current reason (`bar.discount.reason-unknown`), and the cap, rounded down to the penny (`bar.discount.over-limit`, `bar.discount.off`). The line stores `discount_minor` as the seller's discount plus any promotion's, `discount_reason_term`, and `amount_minor` net, so income is posted net. A discount already on a recalled or retried sale is not checked again, so whoever recalls a parked sale may pay it.
- **Promotions.** The till prices promotions on the line's full unit price and caps what they take at what is left of the line.
- A fully discounted basket totals zero and is completed with nothing to pay (BAR-20).

## Bar tabs in the night report and in practice (30 November 2026)

- **Night report.** The Bar section adds "Floating tabs written off" with what they owed, per currency, when any floating tab of the performance's openings was written off (`writtenOffTabs` in `takings.ts`). Staff tabs belong to no opening and are not counted.
- **Practice.** The bar till's tab task (`tab-drink`) is now "Open a tab under a name, add a drink to it and settle it": it passes once a tab with a paid sale on it is settled.

## Exports: the sales list and the licensing file (BAR-40, BAR-44, 30 November 2026)

- **Both files are built in the request, not by the `bar.build-export` job** of part 5. Other modules' exports (members, Finance, Invoicing) are built the same way, and a bar's month of sales or a licensing range is far below the 10,000 rows one file takes (`EXPORT_LIMIT` in `server/exports.ts`). Nothing is kept in the file store, so there is no job to run twice. Each download is an audit entry of action `export` naming the file and the row count.
- **`bar.report.export`** is privileged, read-only (`audit: 'read'`, no fresh sign-in), and implies nothing: part 7 has it imply `report.view`, which is held on a production, while the files cover the whole bar. Whoever is given it is given `bar.sale.view` and `bar.age-check.view` to reach the screens with the buttons.
- **Bar sales' Export** downloads the list as filtered on screen, every sale the filters find up to the limit: reference, time, outlet, items, total, refunded and state. Times are the theatre's wall clock (`YYYY-MM-DD HH:MM`) and money is in units with two decimals.
- **The register's Licensing export** asks for a range of days (the register's filter, else the days the next check would cover) and downloads one CSV file of four titled tables with a blank line between: Openings (day, outlet, performance, opened, closed), Refusals (time, outlet, product refused or "The whole sale", reason, description where kept), Register checks overlapping the days (from, to, outlet or "Every outlet", refusals, signed), and Restricted products sold (day, product, quantity, from sales paid or charged to a tab, whatever was refunded after). It names no one, as T-I29 asks: no seller, refuser or signer, and no account id.

## Bar income against the ledger (1 December 2026)

- **Health check `bar.ledger-agrees`**, as Invoices' `invoicing.ledger-agrees` does for Debtors and Creditors. It compares what paid sales took, less refunds made line by line (the `bar_sale_reversals` that succeeded), with the ledger's credits less debits on Bar's own accounts, VAT added back (Finance's `moduleTakings`), over all time and by currency. A difference fails the check, naming both figures. A correction the treasurer posts to a bar account parts them; a refund made from Payments' own screens no longer does, since it now writes its reversals (above).

## Parts 1 to 10 against the build (1 December 2026)

A documentation check found these names in parts 1 to 10 that the build does not have. Each is either named differently or not built; the build is the reference.

- **Settings not built.** `bar.stock.enabled`: there is no switch; an outlet with no stock location sells with no movements, which is how a bar runs without stock. `bar.till.quick-cash-amounts`: Payments' pay sheet offers the exact sum and the next notes up, worked out from the total. `bar.desk.enabled`: the bar's panel on the box office desk (`payments.desk-basket`) is there whenever the Bar is on and a desk outlet exists. Built settings the parts do not list: `bar.allergens.*` (the allergen chart) and `bar.stocktake.reason-over`.
- **Points.** There is no `core.tonight-tile`: the Bar contributes `core.home-figure` and `front-of-house.tonight-figure` (both `bar.takings`), and the till is reached from its menu entry. There is no `core.delete-guard` contribution: core refuses to delete any space a row still names, which covers an outlet's space.
- **Events not built.** `bar.opening.opened`, `bar.sale.voided`, `bar.tab.opened`, `bar.tab.settled`, `bar.tab.written-off` and `bar.stocktake.submitted`. The Bar announces `bar.sale.paid`, `bar.sale.refunded`, `bar.opening.closed`, `bar.delivery.received`, `bar.stocktake.approved`, `bar.age-check.refused` and `bar.stock-item.ran-low`.
- **Notification types.** `bar.opening-closed-automatically` is `bar.opening-closed`. `bar.stocktake-awaiting-approval` is not built: a submitted stocktake waits on Stock for an approver.
- **Vocabularies not built.** `bar.occasion` and `bar.void-reason`, with the columns `occasion_term` and `void_reason_term`: an opening with no performance is just an opening, and a sale is voided only when its opening closes with the sale still open and unpaid, so no reason is asked. The other eight vocabularies are built.
- **Abilities** the parts do not list: `bar.stock.manage` and `bar.allergens.manage`.

## Under 18s at the bar (BAR-61, BAR-62, ruling R3-25, 1 December 2026)

- **Staff tabs.** A charge with an age-restricted line to a staff tab whose holder core says is under 18 today (`ageStatus`, the theatre's show day) is refused with `bar.tab.under-18`, in `putOnTab`, so the till and "My bar tab" both meet it. At the till it reads "Drinks that need an age check can't go on this tab, as its holder is under 18." and from "My bar tab" "Drinks that need an age check can't go on your tab, as you're under 18."; both add "Soft drinks and snacks can still go on it." Floating tabs and till sales are not checked: they stay anonymous.
- **"My bar tab"** leaves out age-restricted products for a holder under 18 and answers `restricted: false`, even with `bar.tabs.self-service-restricted` on, so the age statement is never offered to them.
- **Deviation from the proposal:** the refusal is not written to the refusals register. It is a refused request, so nothing in its batch is committed, and the register records customers turned away, not a tab's rules. A seller who also turns the person away records that with "Record a refusal" as usual.
- **Sellers under 18.** The till's menu answers `sellerUnderEighteen`; while the basket holds an age-restricted line, the bar panel shows "Each alcohol sale needs a responsible person's approval" (Licensing Act 2003, s153). It never blocks the sale.
- No migration: everything reads core's age markers.
