# Decisions

All eleven choices were decided by Matt on 16 November 2026, and the rest of the paper now follows the Decision column. Where a decision differs from the recommendation, the decision stands.

| Question | Options | Recommendation | Decision |
| --- | --- | --- | --- |
| How do theatres receive updates? | Fork the whole application and merge upstream; or fork a thin site template that extends a versioned platform layer | The thin template. A theatre still forks and still owns its pages, but an update is a version bump with no merge | Fork the whole application and merge upstream |
| One theatre per deployment, or many? | Single-tenant; or multi-tenant with an organisation column on every table | Single-tenant. Simpler, private by construction, and friendly to the free plan. Revisit only if a hosted service is wanted | Single-tenant |
| Which licence? | AGPL-3.0 (as Mailflare), MIT, or Apache-2.0 | AGPL-3.0, so hosted forks must share changes. MIT if adoption by venues with cautious lawyers matters more | AGPL-3.0 |
| Where does the Workers free plan stop? | Design for free only; or accept the paid plan for some features | Core and most modules on free. Queues, Durable Objects and email sending have plan limits to check against current Cloudflare pricing before Phase 1 | Hosts should be assumed to have Workers paid. |
| Which online payment provider first? | Stripe, SumUp online, Square, GoCardless | Stripe, for coverage, behind the provider interface. To be confirmed | This isn't massively important which is first |
| Which sign-in methods ship first? | Passkey only; passkey plus password; plus Google or Microsoft | Passkey plus email link, with Google as the first identity provider because NNT needs it | As recommended |
| How far do custom fields go? | Fixed schema only; typed custom fields; a full form builder | Typed custom fields on a short list of records. A form builder only if Programming needs it | I would support a full form builder with a powerful engine behind it. Get inspiration from <https://github.com/MattA-Official/form-builder> do not copy it - it's not very usable. |
| Is a visual content editor in scope? | Git only; Nuxt Studio; a built-in editor | Git only at first, with Nuxt Studio documented as an option | As recommended |
| What is the project called? | Keep Proscenium; a new name | A new name, so the NNT system and the general platform are not confused | Keep proscenium |
| Where does the new code live? | A new organisation; under an existing account | Matt to decide | Under my own account, later moved if needed |
| Does NNT migrate from Proscenium, or from the four older apps? | Either | Depends on where Proscenium's cutover stands when Phase 5 arrives | From proscenium/unified (cutover is complete for all intents and purposes) \
\
This should NOT be a major concern as we do not care about data loss moving to the new platform. If required we will build a standalone tool designed for us. |

## Research

- What comparable open-source and commercial theatre systems offer.
- Current Cloudflare plan limits and prices.
- Payment-provider terms for small charities and student groups.

All three were researched on 16 November 2026. The findings are in the Research tab.

**Backups (16 November 2026).** The consistency review found the paper promised nightly backups that no specification delivered. Matt chose to drop the promise: the platform takes no backups, records no restore points and schedules no backup story. A theatre relies on what Cloudflare keeps for its database.

**Access needs and emergency contacts (16 November 2026).** Matt ruled that emergency contacts are for members only and that access needs are an audience matter for every account. Access needs are not a module: they are a named part of the core. Matt then shaped them as an access scheme a person applies to (from the public page /access or My account), which staff accept or reject, rather than a list anybody ticks; nobody ticks needs at checkout. Being verified is a separate mark made in person, for example on seeing an Access Card, and no card number is stored. The categories follow the nine of the Nimbus Access Card in the platform's own words. Production teams do not read access needs in the first release. Checking a card with Nimbus online is a later, optional story. The detail is in the [Identity specification](https://claude.ai/artifact/BcVS8iNe7oDZCPmW4gyus5), stories ID-17 and ID-38 to ID-45.

**Show set-up and selling (17 November 2026).** A walkthrough set up a show from an empty site, sold it online and at the desk, and admitted it at the door. Ticket set-up took four screens and could not be reused, the desk drew one counter per band and type, and wheelchair spaces never took seats off sale. Matt agreed ten decisions, which code cites as "show walkthrough, decision N":

1. A Tickets tab on the production replaces the per-performance set-up page.
2. Ticket presets, with a usual one for the theatre and optionally one per space.
3. New dates go on sale straight away, with a setting to turn that off.
4. Bands are hidden unless a show prices parts of the house differently, and are then called sections.
5. A wheelchair space is a ticket of its own, kept by the access scheme as Companion is, at the lowest price open to that buyer, shown on every show.
6. Seats are kept back for unsold wheelchair spaces until a set time before the start (proposed 24 hours), as a setting.
7. The desk takes the counter till from the till mockups, with the box office additions.
8. A new site ships with Full price, Concession and an empty "Usual tickets" preset.
9. A submitted access scheme application is enough to book a wheelchair space; the booking is flagged for staff until the application is decided.
10. Wheelchair counts live on seating layouts that a show picks, not on the venue, so they can grow into assigned seating later.

**Third-round integration (23 and 24 November 2026).** The rulings that fitted the fifteen third-round specifications together, cited in code and specs as R3-01 to R3-28, are in [docs/consistency-review/third-round-rulings.md](../consistency-review/third-round-rulings.md), after the first round's R-01 to R-27 in [integration-rulings.md](../consistency-review/integration-rulings.md).

**Append-only with named exceptions (24 November 2026).** Decision 0010 (Foundations rule G6) keeps the ledger, stock, incidents, age checks, prices, records and audit wholly append-only: a correction supersedes, never edits. The kit's `appendOnly: { except: [...] }` adds one narrower form for a versioned row whose terms are fixed but whose state moves: the triggers still refuse every delete and every change except to the named columns. Its first and only use is Companies' `companies_agreements` (spec 3, rule A1), where a version's `state` moves along part 3's moves and `sent_at` is set when it is sent; changing the terms writes a new version. The kit refuses the option on decision 0010's tables (any `finance_` table, `core_audit`, and tables ending `_stock_movements`, `_incidents`, `_incident_updates`, `_age_checks`, `_prices` or `_records`), so a later table of those kinds cannot use it.

**Seasons, categories and collections (1 December 2026).** Three ways of grouping productions had blurred: help text told staff a festival was a collection while the Festival module builds a festival on a season, seasons were hidden in Admin while eleven modules key to them, and Fundraising also had a screen called Collections. Matt chose to keep all three models and give each word one job (option A of the "Seasons and collections: untangling proposal" doc): a **season** is when a show is on (one each; a festival is a season), a **category** is what kind of show it is (one each, from the vocabulary, no page of its own), and a **collection** is a curated set with a page of its own (any number, optionally bound to one season as a strand). Seasons became a listed console screen beside Productions; Fundraising's screen became Cash collections; production pages link their season; What's on filters by collection; season and collection pages say which kind they are; the collection breakdown in reports warns that its rows can overlap. Merging the models, or moving collections to undated strands, was not taken up.

**Merge suggestions (1 December 2026).** The identity specification had ruled out guessing duplicates by name. Matt asked (26 November) for an account merge suggestion tool that is never automatic but suggests from the factors available. Identity now suggests pairs from names, phone numbers and email addresses, scored in core with the reasons shown in words (ID-49); staff still merge on the ordinary screen, and can say a pair is two people. Factors held by other modules (a Gift Aid postal address, for instance) are not used yet; a contribution point can add them later.

**Branded printing (1 December 2026).** Matt asked that every print button give a nice-looking, branded image or PDF. Ten print buttons drew the browser's plain print of the screen, and one (the bar's allergen chart) set A4 landscape for every page printed after it. The kit now has one way to print: `PrintSheet` and `usePrint` (docs/kit/interface.md, Printing) give a head with the theatre's logo, the title in the brand's heading font and a rule in its colour, a foot with the theatre, the time and page numbers, light colours on paper whatever the screen's mode, and named page shapes. Matt chose to keep the browser's print dialog, where "Save as PDF" makes the file, and also to add a Download PDF button that renders the same pages on the server with Cloudflare Browser Rendering. The download is `POST /api/core/print/pdf`: Browser Run's `pdf` quick action opens the page as the person asking and prints it, so nothing is drawn twice. It uses Browser Run time from the account's allowance, and a fork without the binding offers Print alone.

**Mentions of a person erased (1 December 2026).** The erasure scan found that another person's inbox messages and notifications can name the person erased, such as a treasurer's "claim to approve" from a claimant. Matt chose to redact rather than keep or delete them: the message stays, so the recipient's trail of what happened survives, and each whole-word mention of the erased person's name or one of their addresses becomes "a former member". Core's `core.mentions` erasure handler does it; the scan fails any file that leaves a mention behind.

**Numbered decisions.** Where code or a specification cites "decision 0004" or another four-digit number, it means a decision record of the previous Proscenium, kept in [newtheatre/proscenium-old, docs/decisions](https://github.com/newtheatre/proscenium-old/tree/main/docs/decisions) since this repository took over the name on 19 November 2026. They are cited for the rule they set (0004 the append-only ledger in pence, 0010 append-only tables, 0011 erasure as anonymisation, 0014 London dates and the show night), which this platform keeps; the platform's own decisions are recorded on this page.
