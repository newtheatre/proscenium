# Third-round integration rulings, 23 and 24 November 2026

The fifteen third-round specifications (programme planning to festival-ready changes, plus Availability)
were checked against each other and against `next` before they were built. These are the rulings that
came out of it, continuing the first round's R-01 to R-27 ([integration-rulings.md](integration-rulings.md))
as R3-01 onward. Code and specs cite them by number. The owner of a name wins and the non-owner cites it.
A ruling marked assumed stands unless Matt says otherwise. Matt answered the twelve cross-module questions
on 24 November 2026, all as recommended; where a ruling rests on his answer it says so.

Each ruling below is a summary. Where a module has since been built, its as-built note
(`docs/specs/<module>/12-as-built.md` or `12-build-notes.md`) says how it landed and prevails.

## Boundaries

| # | Ruling |
| --- | --- |
| R3-01 | No module is merged or split further. Festival hands its board to Programme planning and its acts to Companies; Rehearsals is its own module and requires Productions and Spaces; Invoices and exports is one module, `invoicing`, with two menu entries; Reports is a module plus the kit point `core.measure`; Practice mode is a kit capability, not a module. |
| R3-02 | Each new module id joins `RESERVED_MODULE_IDS` the day its spec is accepted, because the registry refuses a `uses` entry that is neither built nor reserved. `gallery` is not a module (an image set is core's `gallery` file slot). |
| R3-03 | The occupancy engine is a support module, `occupancy` (Matt, 23 November). A support module has no switch of its own: it is on whenever a switchable module that requires it is on, and its migrations always run. Admin > Modules lists it as on or off with the modules that need it, not toggleable. |
| R3-04 | `core.person-busy` is the one "busy elsewhere" read. Contributors: core (performances), Front of house (shifts), Rehearsals (published calls), Training (sessions), Programme planning (pencils, tentative). Amended by R3-26: Availability owns stated unavailability. Busy rows carry a source field. |
| R3-05 | Auditions, casting and the backstage board (FH-36, the later "show call") belong to Productions as a later slice (Matt, 24 November). |
| R3-06 | Patrons and Friends stay Membership's supporters' schemes; sponsors' organisations live in Companies. Amended by Matt on 24 November: grants are tracked in Fundraising, and Budgets learns of awards only through `fundraising.grant.awarded` and `fundraising.grant.closed`. The Small Donations Scheme is in the first release; it needs Payments to record each till part's card entry method (PAY-09) and a Spaces picker for community buildings (SP-55). |
| R3-26 | Assumed. Availability is a switchable module, `availability`, that requires core and uses Communications, Spaces, Productions, Rehearsals, Governance, Training and Front of house. It owns stated unavailability and contributes it to `core.person-busy` as firm, labelled Unavailable and never with a reason; its arranged meetings are firm too. Its events carry no levels and no reasons. Rehearsals' stated conflicts move to it and Rehearsals requires it. Calendar imports (Google, Microsoft, any ICS address) are in the first release (Matt, Availability Q6); imported busy is contributed as plain stated busy. The calendar consent is a connection, never a sign-in, so the Workspace-only Google rule is untouched. |

## Shared names and vocabularies

| # | Ruling |
| --- | --- |
| R3-07 | One core vocabulary, `core.department`, owned by core domain (Matt, 24 November, Q3). It is seeded with Productions' twelve production terms and Budgets' six organisation terms; each term carries a kind (production or organisation), built as a keyed heading (`core_term_groups.key`). Modules read it with `listTerms('core.department', { groupKey })` from `#modules/core` and never query `core_term_groups` themselves. Inventory keeps its own kit departments with an optional link to a term. |
| R3-08 | `core.public-wording` (C-67) is the mechanism for festival words, on public pages and public notices only. |
| R3-09 | Services are plain named exports, as built (`listTeam`, `readMeasure`). Governance's services are `listPosts`, `nextTerm`, `currentTerms` and `documentsForRecord`. |
| R3-10 | Events must exist before they are heard. Core announces no `core.performance.created`: Companies hears `core.performance.scheduled`. |
| R3-11 | There is no `core.role-preset` point. Role defaults go in the manifest's `presets` field. The one new preset key is Programme planning's `programmer`, the sixteenth (Matt, 23 November, amending R-03). |
| R3-12 | One personal calendar feed, owned by core (Matt, 24 November, Q2): the point `core.calendar-feed` (C-70), to which Front of house, Rehearsals, Training and Festival contribute, with one token per person. No module keeps a feed of its own. |
| R3-25 | Under-18 status is one core fact owned by Identity (C-74; Matt, 24 November, Q10). It holds only the date the person turns 18, only for people under 18, and a nightly job deletes it once passed. Modules never read the date: they call `ageStatus(person, on)` and get under-18 or unknown, and unknown is not adult. The Bar refuses alcohol to a known under-18 at the till; Rehearsals and Productions mark team members and warn when a call ends after `core.under-18.latest-finish`; Front of house marks shift rosters only. The marker never appears on public pages, member directories or exports, and erasure deletes it. No parental contact. |

## Money

| # | Ruling |
| --- | --- |
| R3-13 | Finance gains `finance_postings.purpose` and `finance_entries.budget_line_id` by adding columns, with `accountsOf(module, kind?)` (Matt, 24 November, Q1). New postings use the existing kind `transfer` with a purpose (expense, disbursement, bill, invoice, credit note, write-off). No append-only table is rebuilt (G6, decision 0010). |
| R3-14 | Finance's account-module trigger accepts `invoicing` beside `payments`. A trigger swap is not a table rebuild, so G6 allows it. |
| R3-15 | Payments gains outgoing payments once: `payments_disbursements`, the point `payments.disbursement`, and `payments_payees` as the only store of bank details. Budgets, Companies and Invoices cite it. |
| R3-16 | Payments gains `payments.checkout-extra` and `receiveTransfer` (for Fundraising). Box office's `donation` order-line kind stays in the CHECK, withdrawn and never written, until that table is rebuilt for another reason. |
| R3-17 | Four-eyes rules are not own-record rules, so the Owner exemption does not reach them: whoever prepares a settlement, logs a bill, issues an invoice or makes a claim never approves, writes off or pays it, an Owner included (Matt, 24 November, Q8). Elections' ballots and counts are likewise never exempt. |
| R3-18 | Recurring payments (regular giving, membership renewals) are one later Payments capability, designed once; Fundraising and Membership wait for it. |

## Figures

| # | Ruling |
| --- | --- |
| R3-19 | Box office's measures are one story, BO-76 (tickets sold, issued, comp, admitted, capacity, capacity filled, gross, refunds, net, net of VAT, orders, bookers). "Issued" counts tickets, "admitted" counts scans at the door, "headcount" counts people through a counted door. |
| R3-20 | Reports' Festival row is replaced by what Festival contributes (`festival.planners`, `festival.stars`); headcounts come from Box office. |
| R3-21 | The `core.measure` gate (REP-01 to REP-04) is built in stage 3, because Productions' royalties, Festival's headcounts and Governance's handover read it (Matt, 24 November, Q4). |
| R3-27 | `core.measure` stays aggregates only. A sibling kit point, `core.person-measure` (service `readPersonMeasure`), gives `{ person, value }` rows combined only by sum or distinct, for members-side participation only, never audience, special-category or free-text data. Each contribution declares a privileged ability and a purpose; only Reports reads it and every read is audited without names. `core.measure` gains an optional filter of one key and at most 20 values, honoured only where a contribution declares the key. First person contributors: Front of house (FH-54) and Rehearsals. |

## Kit and numbering

| # | Ruling |
| --- | --- |
| R3-22 | A requirement source may call `requirements.check` while answering it (Training's recognised routes). The kit adds a depth limit that answers "unavailable", and Training refuses indirect loops. |
| R3-23 | Elections' ballots and register use random ids and store no times; the kit adds a table option for no timestamps and `WITHOUT ROWID`. |
| R3-24 | Story numbers in built specs are handed out by integration, in order. The next of any series asks integration first. |
| R3-28 | A module may offer its own abilities to another module's fact with `factOffers` (docs/kit/README.md, Identity and access). The fact must belong to core or to a module the offering module lists under `requires` or `uses`; the abilities must be its own and not privileged. |

## Stories numbered for built modules

Numbered on 24 November 2026 for specs that were already built. Each is written into the spec it changes
or, where noted, into the spec that drove it.

| Story | What | Written in |
| --- | --- | --- |
| BO-73, BO-74 | Door headcount; festival-ready contributions | festival-ready-changes |
| BO-75 | Guest issuer for Companies | companies |
| BO-76 | Box office measures (R3-19) | festival-ready-changes, reports |
| BO-77 | Practice scenarios `box-office.door-scan` and `box-office.desk-sale`, sample set `box-office.sold-house` | practice-mode |
| BO-78, BAR-60 | A tax code on ticket types and bar products, VAT posted at sale | box-office-payments-ledger, bar |
| BAR-59 | Practice scenario `bar.till`, sample set `bar.stocked` | practice-mode |
| PAY-09 | Each till part's card entry method, for the Small Donations Scheme | box-office-payments-ledger, fundraising |
| PAY-10 | Practice scenario `payments.till`, sample set `payments.float`, the practice reader | practice-mode |
| FH-54 | Minutes and shifts worked, to `core.person-measure` | festival-ready-changes, reports |
| FH-55 | Practice scenarios `front-of-house.night` and `front-of-house.incident`, sample set `front-of-house.on-shift` | practice-mode |
| C-70 | The personal calendar feed (R3-12) | festival-ready-changes |
| C-74 | The under-18 fact (R3-25) | identity |
| C-75 | Public lines (`core.public-lines`) | festival-ready-changes, productions |
| C-76 | Practice sample sets `core.tonight` and `core.people` | practice-mode |
| SP-49 to SP-55 | Spaces changes for Inventory, Companies, Availability and Fundraising | inventory, companies, availability, fundraising |
| FB-513, FB-515 | Answer keys and marking; the quiz template | form-builder (14-changes-2026-11-24.md) |
