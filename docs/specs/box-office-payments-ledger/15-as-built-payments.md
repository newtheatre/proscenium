# Payments and Finance as built: names

A documentation check on 1 December 2026 compared the names in parts 3 to 7 with the build. Where they differ for Payments and Finance, the build is the reference and the differences are below. Box office's own departures are not yet gathered in one place; promotions are in [14-promotions.md](14-promotions.md) and VAT in [12-vat-report.md](12-vat-report.md).

- **Counts.** Needs attention and Refunds count with `payments.attention` and `payments.refunds-waiting` (part 5 now says so). Payments also counts `payments.bank-details` (bank details waiting to be checked, R3-15).
- **Notification types not built.** `payments.attempt-unknown` and `payments.refund-awaiting-approval`: the counts above, on the menu and the console home, are the alarm. `payments.refund-sent`: Payments tells the payer nothing when a refund succeeds. A cancellation refunds through Box office, whose `box-office.order-cancelled` email states the refund; a refund made on its own from Payments' Refunds screen sends no message.
- **Tasks.** There is no `payments.fetch-fees`: provider fees are entered by hand per payout (PAY-06's first release); fetching them is later. The built tasks are `payments.expire-intents`, `payments.close-quiet-sessions`, `payments.reconcile-attempts`, `payments.till-receipts`, `payments.prune-webhooks` and `payments.prune-payees`, with the jobs `payments.handle-webhook` and `payments.send-refund`.
- **Settings.** `payments.retention` in part 6 is the name of the settings group; its one setting is `payments.retention.webhooks`.
