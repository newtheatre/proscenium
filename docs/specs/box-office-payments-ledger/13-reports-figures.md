# Part 13: Finance and Payments in Reports (REP-20)

Finance and Payments give Reports four figures through `core.measure`, and Finance gives the ready-made
Per-show finance report. Reading any of them needs `finance.ledger.view`. Reports' own rules (its part 2,
rules M1 to M11) apply: aggregates only, money never added across currencies, a row of nought left out.

## The figures

| Figure | Unit and combine | What it counts | Breakdowns | Filters |
| --- | --- | --- | --- | --- |
| `finance.income` | money, sum | Credits less debits on income accounts, from sealed postings made in the period, so refunds take away. Ticket money becomes income on the night of its performance | production, performance, season, day, month, `finance.account-kind` | `finance.account-kind` |
| `finance.deferred-income` | money, level | The balance, at the period's end, of liability entries tagged with a performance: money held for nights still to come, such as tickets sold in advance | production, performance, season, `finance.account-kind` | `finance.account-kind` |
| `payments.takings` | money, sum | Every payment attempt that succeeded, at the moment it was answered, whatever it paid for | day, month, `payments.method-account`, `payments.till` | both keys |
| `payments.refunds-paid` | money, sum | Refunds that went back, on the day they succeeded, by the payment they went back to | day, month, `payments.method-account`, `payments.till` | both keys |

- **Days.** Every figure places a posting, payment or refund on the theatre's operating day of the moment
  it happened (from `core.locale.day-start`, 04:00 by default), so a sale at 02:00 counts on the night before.
- **Tags.** Finance keys a row by the production and performance its entry was tagged with; an entry with
  no performance tag is keyed `none`. A season is the tagged production's season.
- **Scopes.** Finance answers a production, performance or season scope from the same tags. Payments knows
  no production (part 2), so any scope is unsupported; ticket money per show comes from Box office's
  figures and Finance's.

## The breakdown keys (`reports.key`)

- `finance.account-kind`, "Account": each income and liability account, by its name (Ticket income, Bar
  income, Deferred ticket income). The spec named it a kind; a row per ledger account is what the treasurer
  reads, and it is what Per-show finance's rows are.
- `payments.method-account`, "How it was paid": each payment-method account (a card machine, cash, the
  online provider) by its label.
- `payments.till`, "Till": the name each till was opened under, and "Online, with no till".

## Per-show finance

Ready-made report `finance.per-show`: scope a production, over its performances' days, rows by account,
figures `finance.income` and `finance.deferred-income`. It lists only while Finance and Reports are on.

**Budgets' figures** `budgets.budgeted`, `budgets.committed` and `budgets.spent` join it as extra figures
(Reports rule K4) while Budgets is on and the reader may see them. They have no account to break down by,
so their cells on the account rows are blank and their totals show. Companies' figures are later (CO-42).

## Passes in Reports

Box office gives Reports three figures for passes, read with `box-office.report.view`:

| Figure | What it counts | Breakdowns |
| --- | --- | --- |
| `box-office.passes-sold` | Passes issued from a sale (not given by staff or imported) and still active, on the operating day each was issued | day, month, `box-office.pass-type` |
| `box-office.pass-income` | Credits less debits on the Pass income account, from sealed postings, so a pass's price, the ticket money a cover moves to it and its refunds | day, month |
| `box-office.pass-entries` | Valid tickets booked with a pass, on their performance's operating day | the performance keys and `box-office.pass-type` |

A pass belongs to no performance, so passes sold and pass income answer no production, performance or
season scope. A pass's entries are kept on one hidden ticket type, so Box office's ticket figures treat
them as their own kind: **Tickets sold** and **Complimentary tickets** leave them out, **Tickets issued**
keeps them, and a breakdown by ticket type shows them under each pass's name ("Season pass (pass
entry)", value `pass:<pass type>`), never under the hidden type. Productions' royalty returns read
Tickets sold, so a pass's entries are not in a licence return.
