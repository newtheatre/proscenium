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

**Deviation.** Reports' spec has Budgets' and Companies' figures join this report when those modules are
on. A ready-made report lists a fixed set of figures and is refused while any is unknown, and its rows can
only use a breakdown every figure shares; budgets and settlements have no account to be broken down by.
They are left out here, and can be set beside Finance's figures in a report built from the catalogue.
