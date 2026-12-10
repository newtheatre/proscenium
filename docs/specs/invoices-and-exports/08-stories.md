# 7. Stories

Forty-three stories, IE-01 to IE-43. The gate is the exports half, because NNT used the students' union export in the old system and has had only Finance's plain CSV since the 19 November cutover. Invoices and bills follow in the first release, with VAT on both (IE-31, IE-41, IE-42); ten stories are later.

|  | Gate | Rest of first release | Later | All |
| --- | --- | --- | --- | --- |
| Stories | 6 | 27 | 10 | 43 |

## Order of work

1. Gate, IE-01 to IE-06: the module, profiles, the union preset, coverage, runs. Needs nothing from any other spec.
2. Finance amendment F-A1 and Payments P-A2 (each its own pull request into the built module, tests first), then invoices out, IE-07 to IE-18.
3. Payments P-A1, then bills, IE-19 to IE-24.
4. Finance amendment F-A2 (its own pull request, tests first), then VAT on invoices and bills, IE-31, IE-41 and IE-42.
5. Line owners and the rest, IE-25 to IE-30, as Companies and Fundraising are built.

Cut order if the first release must shrink, last cut first: IE-30, IE-26, IE-21 (keep `journal` only), IE-27, IE-17, IE-12.

The VAT stories are not in the cut order: VAT is in the first release by decision, and a VAT-registered theatre could not issue an invoice without them.

## Gate

| Id | As | I want | So that | Acceptance | Rests on |
| --- | --- | --- | --- | --- | --- |
| IE-01 | developer | the module declared: manifest, ten tables, record types, abilities, settings, the five ledger accounts | everything else has somewhere to stand | Switching it on makes the accounts, the default series and (student-society) the union profile; switching it off hides every screen and keeps every row | Finance, kit |
| IE-02 | treasurer | an export profile with a code for each ledger account, and an override per posting kind | each line goes out under the other books' code | Every account with entries is listed, grouped by module; a code is up to 50 characters; clearing it makes the account explicitly unmapped; each change is audited with old and new code (E-06, E-14) | IE-01 |
| IE-03 | treasurer | to see before downloading what the file covers | I know whether it is final and complete | The screen shows the first and last day, line count, unmapped lines and accounts, and Closed or Open, and updates as the period changes (E-05, E-08); a range over 50,000 entries is refused with the count (E-07) | IE-02 |
| IE-04 | treasurer at NNT | the students' union export as the old system made it | the union's yearly return costs one download | The preset's six leading columns and the rest are as old Proscenium's decision 0130 and story I-108; one row per entry, refunds negative, the total line last; a test compares a fixture year against a file from the old system byte for byte, apart from the trace columns' new sources | IE-02, IE-03 |
| IE-05 | treasurer | every export recorded with its fingerprint | taking a closed year again proves it is the same file | A run row is written per download with range, rows, closed, map digest and SHA-256; S8 says Same file or Would differ for each past run (E-09) | IE-03 |
| IE-06 | treasurer | the `journal` format and a daily summary | any accounting package can take the ledger | Entry and daily granularity; the file balances (E-04); amounts as plain numbers in major units (E-11); formula guard on text cells (E-10); no personal data (E-15) | IE-02 |

## Rest of the first release

| Id | As | I want | So that | Acceptance | Rests on |
| --- | --- | --- | --- | --- | --- |
| IE-07 | treasurer | invoice series with a prefix and padding | numbers follow the theatre's style with no gaps | Make, rename, archive a series; one default per kind; numbers given only at issue (I-12) | IE-01 |
| IE-08 | treasurer | to draft an invoice to a company, a person or a one-off name | I can prepare it before sending | Party picker from `invoicing.counterparty`; lines with quantity, price and account; totals by the server; drafts may be deleted (I-01 to I-07) | IE-07 |
| IE-09 | treasurer | to issue an invoice | it is numbered, frozen and in the ledger once | One batch: number, state, posting (I-12, I-13); the frozen columns cannot change afterwards (I-14); 50 people issuing at once get 50 consecutive numbers | IE-08, F-A1 |
| IE-10 | customer | a PDF of the invoice | I can file and pay it | Made from the frozen row at issue, stored as a core file, retried by a job if it fails (I-16) | IE-09 |
| IE-11 | customer | the invoice by email with a link to a page | I can see what I owe and download it | Email with PDF and T1 link; page shows outstanding and the theatre's bank details (I-17, I-18) | IE-10 |
| IE-11a | treasurer | to copy an open invoice's payment link | I can send it by another way, such as a message to the customer | `POST /api/invoicing/invoices/[id]/link` under `invoicing.invoice.issue` answers the link's address: the current link while it lasts, otherwise a fresh one; refused unless the invoice is open; audited (I-18) | IE-11 |
| IE-12 | customer | to pay by card from that page | paying takes a minute | Payments' card form, offered only once the treasurer turns `invoicing.pay.online` on, which is off by default even with Stripe set up; a payment that arrives after the invoice closed is refused and returned (I-22) | IE-11, Stripe |
| IE-13 | treasurer | to record a bank transfer or cheque received | the invoice shows paid | Office channel (P-A2); date and reference; over-payment refused quoting both figures (I-21, I-22) | IE-09, P-A2 |
| IE-14 | treasurer | part payments, and to undo a payment recorded against the wrong invoice | the outstanding figure is always right | Allocations add up; a reversal row reopens the invoice (I-22, I-25) | IE-13 |
| IE-15 | treasurer | credit notes for invoices out and from suppliers | a mistake is corrected without editing history | Any lines or part amounts up to what is left; the reverse posting; owners' credit handlers called; two people (owner refuses) (I-27, I-28) | IE-09 |
| IE-16 | treasurer | to give back money on a credit note | the customer is repaid | A card refund through Payments, or a disbursement (I-29) | IE-15, IE-22 |
| IE-17 | treasurer | reminders before and after the due date | I chase less | The daily task sends each step once; not to paid invoices or on closed days (I-31 to I-35) | IE-11 |
| IE-18 | treasurer | a debtors list with ageing | I know who owes what and for how long | Bands and sort as I-34; a row per party expanding to invoices | IE-09 |
| IE-19 | technical manager | to log a supplier's bill with its PDF | the treasurer can pay it | PDF required; duplicate supplier number refused naming the earlier bill (I-11) | IE-01 |
| IE-20 | treasurer | to approve or send back a bill | only checked bills reach the ledger | Approver is never the logger (I-10); approval posts once; send-back needs a reason | IE-19, F-A1 |
| IE-21 | treasurer | Xero, QuickBooks, Sage and FreeAgent layouts | I can import without editing the file | Each format's header row matches the vendor's downloadable template on the day the story is built; Xero's system-account restriction explained on S11 | IE-06 |
| IE-22 | treasurer | to record paying a bill | the payable clears | Payments' disbursement (P-A1) with method, date and reference; bank details from payees, masked | IE-20, P-A1 |
| IE-23 | treasurer at a society | to mark a bill paid by the parent body | the union's payments are recorded | Method parent-body posts to `payments.parent-body`; a filter on S5 lists bills for the union | IE-22 |
| IE-24 | producer | to charge a bill line to a budget line | spend shows against the budget | Picker and warning from `invoicing.cost-coding`; the entry carries `budget_line_id`; a spending request is fulfilled in the approving unit | IE-20, Budgets |
| IE-25 | treasurer | invoices and bills raised from Companies' settlements | hire fees and company shares are invoiced without retyping | Draft made on `companies.settlement.approved`; owner lines locked; Companies' entries posted at issue; paid and credited events reach Companies (I-19, I-36 to I-39) | IE-09, Companies |
| IE-26 | fundraising lead | sponsorship invoices | sponsors are invoiced the same way | As IE-25 for `fundraising.sponsorship.agreed` | IE-25, Fundraising |
| IE-27 | chair | to write off a debt | the books stop carrying money that will not come | After `write-off.min-overdue`; a reason; never by whoever issued it (I-26) | IE-09 |
| IE-28 | treasurer | a check that invoices and the ledger agree | a fault is found the day it happens | Health check `invoicing.ledger-agrees` (I-40) and `invoicing.unmapped-accounts` | IE-09 |
| IE-29 | treasurer | a party's terms, reference and default account on its own page | I set them once | Record tab on Companies' page and the account page; never shown twice | IE-08 |
| IE-30 | treasurer | a scheduled export to the union | the monthly return sends itself | Reports' cadence shape; waits for close (E-12); emails a link, not the file (E-13) | IE-05 |
| IE-31 | treasurer of a VAT-registered theatre | VAT on invoices and bills, with a VAT invoice's legal fields | what we charge and reclaim is right and every invoice is a valid VAT invoice | Codes per line from party, owner or setting; VAT worked per line (I-42), typed on bills with a warning (I-43); posted to Finance's VAT accounts (I-44); the PDF carries every field of I-41; issue refused without the theatre's VAT number; nothing about VAT shows while unregistered (I-06) | IE-09, IE-20, F-A2 |
| IE-41 | treasurer of a VAT-registered theatre | a VAT report for any range of dates | I can fill in the VAT return from one screen | S15's figures by code, on the standard or cash basis (I-46); bad debt relief listed once due (I-45); download as CSV; agrees with the movement on Finance's VAT accounts from this module | IE-31 |
| IE-42 | treasurer | each export profile to map tax codes to the other books' names | the package imports VAT without editing | Tax map on S11; package presets filled; unmapped codes counted (E-16) | IE-21, IE-31 |

## Later

| Id | Story | Why later |
| --- | --- | --- |
| IE-32 | Matching bank statement lines to invoices and bills | Needs a bank feed or a statement import |
| IE-33 | Invoices in another currency | The ledger is single-currency per site today |
| IE-34 | A company contact sees and pays its invoices from Companies' contact view | Follows Companies' contact view |
| IE-35 | Logging a bill by forwarding the supplier's email to an address (Email Routing) | Useful, not needed to start |
| IE-36 | Statements of account sent to a party | Reminders cover the need at first |
| IE-37 | Recurring invoices (a monthly rehearsal-room hire) | Few theatres need it at first |
| IE-38 | Sending exports to Xero or QuickBooks by their API | Credentials in-app, OAuth, and a supported connection; files first |
| IE-39 | The point `invoicing.export-format` for a fork's own parent body layout | Custom columns cover the known cases |
| IE-40 | Purchase orders the theatre raises, matched to bills | A bigger process than a society runs |
| IE-43 | Sending VAT returns to HMRC through Making Tax Digital | Needs HMRC's API and credentials in-app; the report (IE-41) is enough to file by hand |

## As built: the gate (IE-01 to IE-06)

Built in layer `layers/invoicing`. Where the build differs from the parts above:

- The gate made only the three export tables (profiles, codes, runs). The table `invoicing_export_schedules` and `invoicing_export_runs.schedule_id` came on 30 November 2026, in Budgets' BC-45 migration, ahead of IE-30, which brings `invoicing.exports.keep-files-for` and the screens. The schedule's `send_to` is an office's address, not a person's, so it is internal rather than personal; `schedule_id` is a plain id, as runs are append-only. Runs carry `file_id` for kept copies, which IE-30 fills for scheduled runs.
- Switching on makes the five ledger accounts and one profile. Presets are not applied at run time yet, so the `student-society` preset works through the setting `invoicing.exports.starter`; S10 can also make the union profile at any time.
- Formats `journal` and `custom` only; the package formats are IE-21.
- `signs` gains `credit` (one amount, credits positive), so the union return keeps sales positive and refunds negative while the ledger is double entry. The total line is always money in positive.
- The union return has one row per ledger entry, so each sale shows twice: once on its money account (tender "Money") and once on its income account ("Not money"). Filtering the tender column on "Not money" gives the old file's rows. Categories come from `kind_labels`; the ledger no longer tells a collected ticket from a walk-up, so both read "Ticket sale".
- The source column is the posting's source record (type and id) and the reference the posting id, rather than a title from `core.record-resolver`: resolving every source of a year's file would take more queries than one Worker request may make.
- A code is letters and digits joined by dots, dashes or underscores, so it can be written to the audit row (E-14).
- Taking an export and checking a past run are GET routes, as Finance's own export is: `invoicing.export.take` skips the fresh sign-in, which the kit allows only for reads. The run row is the audited record of the read.
- Coverage counts entries through Finance's new `entryCounts`; Finance also exports `rangeOf`, `ledgerRangeOf` (whole periods read by the period filed in), `rangeClosed`, `listPeriods` and `ledgerAccounts` for the exports.
- E-07's refusal at 50,000 entries is in place but not exercised by a test, which would need 50,001 entries.

## As built: invoices out, slice 1 (IE-07 to IE-09, IE-13, IE-14)

Series, drafts, issuing and money received, with screens S1, S2, S6 and S9. Where the build differs from
the parts above:

- Tables `invoicing_series`, `invoicing_parties`, `invoicing_invoices`, `invoicing_lines` and
  `invoicing_allocations` (append-only). Bills (`direction = 'in'`) and credit notes share the tables
  and arrive with their stories.
- An issued invoice is frozen by its service, not a trigger: every change is predicated on
  `state = 'draft'` and the version, and issue on the total shown as well (decision 0004).
- An invoice's subject is its party's account, with unlinked rows staff-only. A one-off party's
  email is a personal column on the row rather than a second subject, which the kit does not allow.
- Money received is Payments' new `recordReceived`: a desk intent with no till session and an
  attested attempt on an Other payment-method account, settled through Invoices' `payments.settlement`
  handler in the same batch. No new `office` channel was needed. Payments' `Part` gains `receivedOn`,
  so the allocation and the posting carry the day the money arrived rather than the day it was typed.
- A refund of that payment (Payments' own refund flow) reverses the allocation and reopens the
  invoice. A payment may be reversed in parts, so `reverses_id` is indexed but not unique.
- VAT uses Finance's `finance.tax.default-code`; there is no `invoicing.tax.default-code`. A party's
  own default code is read from `invoicing_parties`, set on the party's Invoicing tab (IE-29).
- Issue posts kind `transfer`, purpose `invoice`: Dr Debtors the gross; Cr each line's income account
  its net with its VAT code and VAT; Cr Finance's output VAT account the VAT.
- Lines post to Invoices' own income accounts (`accountsOf('invoicing', 'income')`); choosing any
  income account in the ledger waits for Finance to offer one list for every module.
- The treasurer's role template gains `invoicing.invoice.issue` and `invoicing.payment.record`.
- Card payment on the public page (IE-12) came on 30 November 2026; see "As built: paying by card".
  The over-payment give-back is IE-16.

## As built: sending, slice 2 (IE-10, IE-11, IE-17, IE-18)

The PDF, the email and its public page, reminders, and Owed to us (S5's debtors half). Where the build
differs from the parts above:

- The PDF is made by the job `invoicing.after-issue`, queued in the issuing batch, rather than in the
  issuing request; the queue retries it, and the email waits for it. It is drawn with `pdf-lib` and
  the standard Helvetica, so a letter outside Windows-1252 loses its accent or prints as a question
  mark. The theatre's name, address and numbers come from the organisation settings when it is made,
  not from the frozen row; no logo yet.
- The email carries the link to the page, not the PDF: core's email has no attachments yet. The page
  offers the PDF.
- The link's token is derived from the invoice and the link's expiry with the kit's keyed hash, and
  only its hash is stored, so each message sent while the link lasts carries the same link (I-32). A
  send after it lapses makes a new one, and the old dies. Paying the invoice keeps the link, so the
  page can say nothing is owed.
- `invoicing_reminders` records the first send as step `sent` as well as the reminder steps, each
  unique per invoice, so a retried job never sends twice. Only an invoice whose first email went is
  chased; one marked to send by hand waits for a person, who can send it from S2.
- Reminders run hourly and send once the theatre's local time passes `reminders.send-at`. None go
  while a closure of the whole theatre in Core covers the moment (I-33, from 1 December 2026); a
  venue's closure or a public holiday stops nothing, so those days send as usual. A day missed is
  caught up on the next open day, since each step is sent once it is due.
- Ageing adds a "Not yet due" band before I-34's four. S5's creditors tab follows with bills.
- `/invoice` joins the reserved address prefixes.

## As built: bills, slice 3 (IE-19, IE-20)

Logging a supplier's bill with their invoice, submitting it, and approving or sending it back. Where
the build differs from the parts above:

- A bill is a row of `invoicing_invoices` with direction `in`, no series, and the supplier's own
  invoice number in `number`. The supplier is a one-off name for now; a supplier as a party (an
  account or a company) follows with Companies.
- I-11's duplicate check matches a party's bills by party and a one-off supplier's by name, ignoring
  case, and runs when the bill is saved as well as when it is submitted, so the unique index never
  refuses first. The refusal names the earlier bill.
- The supplier's file goes into the file slot `invoicing.bill-file` (PDF, PNG or JPEG, cleaned) and
  is checked before it can be attached; the screen waits for the check. Submitting needs the file,
  the supplier's number and date, and a line with an amount. With no due date given, the bill falls
  due after the usual terms.
- Lines take an active expense account that Invoicing posts to (I-07): its own, and any added on
  Finance's Accounts screen for Invoicing. Another module's expense account (such as Budgets'
  `budgets.expenses` or Payments' fees) is not offered, since only an account's own module may post
  to it; a line coded to one is refused with `invoicing.line.account` (422) when the bill is saved,
  and a submitted bill that still has one is refused at approval (409) so it can be sent back. While
  VAT-registered each line keeps the VAT typed from the supplier's invoice (I-43); with none typed it
  takes the rate's.
- I-10 is a guard in the service over the logger's merged accounts, so it binds an Owner too. A send
  back needs a reason, which is kept in `returned_note` and shown on the draft until it is submitted
  again.
- Approval posts at the moment of approval, with purpose `bill`: Dr each line's account its net with
  the line's code and VAT, Dr `finance.vat-input` the VAT (for Finance), Cr `invoicing.payable` the
  gross. It announces `invoicing.bill.approved` with the total rather than a source.
- `invoicing.bill.log` implies `invoicing.bill.view`, as part 7 says, so whoever logs bills sees them
  all. The treasurer's role template gains log and approve; the producer's gains log.
- Not yet: the `invoicing.bill-waiting` notification to approvers, paying a bill (IE-22, which needs
  Budgets' disbursement route), budget lines on bill lines (IE-24, slice 8) and S5's creditors tab.

## As built: credit notes and write-offs, slice 4 (IE-15, IE-27)

Credit notes out and writing off a debt. Where the build differs from the parts above:

- A credit note out has no draft: making one numbers it from the default credit note series, posts
  it and allocates it in one batch. Its lines name the original's lines, each whole or for part of
  its net; a part takes VAT at the rate copied onto the original line (a code's rate cannot change
  once used, so the original rate and today's are the same). A predicate on the insert keeps credit
  notes together within the original's total, and another keeps each line within its net, for
  credit notes out and from suppliers alike. A request names each line once. A credit note's line
  keeps no link to the line it credits, so lines alike in description, account, owner, VAT code and
  rate, production and budget line count as one line.
- The posting is the reverse of issue with purpose `credit_note`. What is allocated is the least of
  the credit and what is outstanding; a credit note with money left over stays `open`, shown "To give
  back", and is given back as IE-16's section below says. Its PDF is made
  by the after-issue job, titled "Credit note" with the invoice it is against; it is not emailed.
- Line owners' credit handlers wait until another module raises invoices with owned lines.
- A write-off records its reason as a term of `invoicing.write-off-reason` on the allocation
  (`reason_term`, added by ALTER TABLE). It posts at once with purpose `write_off`.
- An invoice's shown state gains Credited and Written off, from the last allocation that settled it.
- Supplier credit notes (bill credit notes, approved like a bill) follow with paying bills.
- The treasurer's role template gains `invoicing.invoice.credit`; write-off is left to the Owner.

## As built: the VAT report, health checks and what we owe, slice 5 (IE-41, IE-28, S5)

The VAT report, the two health checks, the notice to approvers that slice 3 left out, and S5's We owe
tab. Where the build differs from the parts above:

- The report reads this module's own invoices, credit notes and bills from its own rows, because only
  it knows their time of supply and which payment met which invoice; every other module's coded
  entries come through Finance's `taxTotals`, leaving this module out. Under the standard scheme a
  line counts on its invoice's `supplied_on`, else `issue_on`; under cash accounting each payment (and
  reversal) counts on its allocation date for its share of the invoice's lines, rounded per code.
  A payment's allocation is dated the day it was received or, for a bill paid or money given back
  through Payments, the day it was paid (the disbursement's `paidOn`), not the day it was recorded.
  Credit allocations are not money, so under cash accounting a credit note changes nothing until
  money moves.
- Other modules' VAT on Finance's two VAT accounts that no coded entry accounts for (a journal, such
  as a bad debt relief claim) is shown as "Other VAT entries" and counts in the totals, so the totals
  always equal the accounts' movement.
- Bad debt relief (I-45) lists a written-off VAT invoice once six months have passed since the later
  of its due date and time of supply, with the written-off share of its VAT, under the standard
  scheme only. "Record the claim" records `relief_claimed_on` and `relief_claimed_by` on the invoice
  (two columns added by ALTER TABLE) under the new ability `invoicing.vat.claim`, which the
  treasurer's role template gains. Since FIN-07 it also posts the claim (Finance has no journal
  screen): the relief it was shown is sent and checked, then debited to `finance.vat-input` and
  credited to `invoicing.bad-debts`, and the VAT return counts it as input VAT on that day.
- The screen and its download need `invoice.view` and `bill.view` together; the download is the same
  figures as a CSV, amounts in pounds as plain numbers. The screen says so when the theatre is not
  registered rather than hiding the menu entry, since navigation cannot follow a setting.
- `invoicing.ledger-agrees` compares Debtors with open invoices out less open credit notes' money to
  give back, and Creditors with open bills, quoting a difference in the theatre's currency through the
  kit's `moneyFormatter` ("£12.50"); `invoicing.unmapped-accounts` runs each unarchived
  profile's coverage over the whole ledger.
- `invoicing.bill-waiting` (email and inbox) goes on each submission to every holder of
  `bill.approve` for the bill but its logger, deduplicated per submission, so a bill sent back and
  submitted again is announced again. There is no bulk lane in core's notifications yet.
- S5 gains tabs, Owed to us and We owe, the second for holders of `bill.view`: approved bills not yet
  paid, soonest due first, with the total and what is overdue.

## As built: paying bills, slice 6 (IE-22, IE-23)

Recording what was paid against an approved bill. Where the build differs from the parts above:

- A holder of `payments.disbursement.record` records a payment on the bill's screen (S4): the amount
  (starting at what is still owed), how it was paid, the day and an optional reference. Payments
  records the disbursement (P-A1) and credits the method's account: `payments.bank` for a bank
  transfer, cheque or the theatre's card, `payments.cash` for petty cash, `payments.parent-body` for
  a bill the parent body paid. This module's `payments.disbursement` handler allocates it against
  the bill's gross (I-30), debits Creditors and closes the bill once nothing is owed; more than is
  owed is refused. A payment reversed through Payments adds a reversal allocation and reopens the bill.
- The bill's supplier, where it is a known party, is the payee: its bank details, masked, are shown
  and the payment is made to them when they are on file.
- With the students' union export starter, "Paid by the parent body" is the first method offered.
- S5's We owe gains a "Paid by the parent body" view: each payment the parent body made for a bill,
  newest first, leaving out reversed ones, so a society can give the union one list.
- The allocation's date is the day the payment is recorded; the disbursement keeps the day it was paid.
- Budget lines on bill lines came with slice 8.

## As built: credit notes from suppliers, slice 7 (IE-15, I-29)

The rest of IE-15. Where the build differs from the parts above:

- A holder of `invoicing.bill.log` logs a supplier's credit note from an approved bill's screen: the
  lines it credits, each whole or for part of its net (VAT at the line's rate, as for credit notes
  out), the supplier's own credit note number and its date. It waits as `submitted`, listed among
  the bills, and is approved by a holder of `invoicing.bill.approve` other than whoever logged it
  (I-10), Owners included. Credit notes together never come to more than the bill (I-27), and the
  same number is refused twice on one bill.
- It is never sent back: one logged in error, or not accepted, is discarded while it waits.
- Approval posts with purpose `credit_note`: Dr Creditors the total, Cr each line's account its net
  with its code and VAT, Cr input VAT. It is allocated against the bill up to what the bill still
  owes. Whatever is left (a bill already paid) is money the supplier owes back: the credit note
  stays open and records it as a payment received, through Payments' office channel, crediting
  Creditors (I-29). The ledger check (I-40) already counts it.

## As built: budget lines on bill lines, slice 8 (IE-24)

Charging a bill line to a budget line. Where the build differs from the parts above:

- This module declares the point `invoicing.cost-coding` (contract `server/points/cost-coding.ts`)
  and Budgets answers it. The contract is three functions rather than a picker component: `lines()`
  lists the spending lines of approved budgets with what is left on each and the approved requests
  still open on them; `check(lineId, { amountMinor, requestId })` says whether the line is offered,
  whether the request is open on it, and how far over the line the spend would take it, counting
  only what the request does not already hold; `fulfil(unit, requestId, by)` fulfils a request in
  the caller's unit. The editor draws its own picker from `lines()`, so Invoicing serves the choices
  and Budgets keeps no route for them.
- While Budgets is on, each bill line offers a budget line and, where that line has open requests,
  the request it fulfils. A line no longer offered, or a request not open on it, is refused as the
  bill is saved; a request needs its line. Going over warns inline, on the editor as it is typed and
  on the bill's screen while it waits for approval, and never blocks.
- Approval carries each line's budget line onto its expense entry, so the spend shows against the
  budget, and fulfils each named request by the line's net in the same unit, up to the request's
  amount; Budgets audits that against the request. A request closed in the meantime is left alone.
- A credit note from a supplier carries the credited line's budget line onto its entry, so the
  budget's spend falls with it.

## As built: invoices raised by other modules, slice 9 (IE-26; I-04, I-19, I-36 to I-39)

The mechanism for line owners, first used by Fundraising's sponsorships. Where the build differs from
the parts above:

- This module declares `invoicing.line-owner` (`server/points/line-owner.ts`) and
  `invoicing.counterparty` (`server/points/counterparty.ts`). It listens for
  `fundraising.sponsorship.agreed` and drafts an invoice out, once per source record, with the
  source and owner on the invoice and each line's `owner_key` set and no account. Only invoices out
  are raised so far; a bill raised by an owner (Companies' share) waits for Companies.
- A raised draft cannot be edited (`invoicing.invoice.owned`), only deleted; the screen shows it
  read-only with Issue. Issuing asks the owner again, and if it has nothing left to invoice (the
  record was withdrawn) the issue is refused with a remedy to delete the draft, rather than the draft
  being deleted in the same refused unit.
- Issue and credit post the owner's entries for each owned line, on the owner's behalf
  (`for_module`), checked to total the line's net exactly, with the line's VAT on the first entry signed like the net (a settlement's lines can run both ways). An
  owner switched off refuses the issue or credit, naming the module (I-38).
- `invoicing.invoice.issued` and `.credited` gain the source record, as `.paid` already had (I-39).
- The counterparty is a name, an address and an email; the spec's address lines, postcode and country
  wait for Companies' answer.

## As built: scheduled exports (IE-30, E-12, E-13)

Where the build differs from the parts above:

- The cadence is Reports' own: `nextSlot` moved from Reports into the kit (`#kit/cadence`) with
  `lastPeriod`, so both modules work out slots and last week or last month alike. Invoices offers
  weekly or monthly (day 1 to 28), last week or last month.
- A holder of `invoicing.export.manage` who may also see the ledger makes a schedule; it is taken as
  them. The hourly task `invoicing.send-export-schedules` sends each schedule whose slot has come. With
  `only_closed` it leaves the slot due until every day of the range is closed, so the close is picked
  up within the hour rather than by listening to `finance.period.closed`. The slot is claimed by a
  conditional write on `next_due_at`, which moves to the slot after the one sent, so a range that
  waited a month is still sent before the next one.
- What a run takes (cross-module ruling R3, 5 December 2026). A range of whole periods is read by the
  period each posting was filed in, as any export is (ruling 1). Any other range, such as a week or a
  month on quarterly periods, takes what was posted since the schedule's last run, whatever its date:
  each run takes the postings dated from the schedule's first range up to the end of its own range and
  posted by the run, less those an earlier run already took. So a refund or invoice dated into a week
  already sent goes out once, in the next week's file, with its true date. A posting stamped in the last
  minute before a run is left to the next one, so one still committing is never missed (the run's
  `created_at` less a minute marks what it took). Checking a scheduled run again rebuilds the same share.
- A whole-period range always waits for its close (week review ruling 22, 10 December 2026; INV-W3).
  Sent open, it would be read by the periods filed in at the run, and anything filed into them later
  would reach no file. So making a schedule with `only_closed` off is refused
  (`invoicing.schedule.whole-periods`, its words in the module's catalogue) when its first range is whole
  periods, judged by the periods as they stand or as `finance.year.starts` and the period length will
  make them (Finance's `isWholePeriods`), and a schedule made earlier with it off waits for the close
  anyway. A week, or a month on quarterly or mid-month periods, may still be sent open.
- At each send the maker's grants are checked as they stand (`export.take` and `finance.ledger.view`);
  without them the schedule pauses, and Resume starts again from the next slot after now.
- The run keeps a copy of the file in the slot `invoicing.export-file`, owned by the profile, expiring
  after `invoicing.exports.keep-files-for` (400 days, 30 to 3653), when the files sweep removes it. An
  open range's file is named `-open`.
- The email (`invoicing.export-scheduled`) carries a link to the kept file, never the file. Opening it
  needs sign-in, `invoicing.export.take` and `finance.ledger.view`. Past exports mark scheduled runs
  and offer the kept file while it lasts.
- A schedule is deleted rather than ended; its runs keep their `schedule_id`.

## As built: settlements from Companies (IE-25; I-19, I-36 to I-39)

- **Raised.** `companies.settlement.approved` drafts a document from Companies' `invoicing.line-owner`: a
  bill when the company is owed (the balance is positive), an invoice when it owes, judged on the gross,
  VAT included (week review ruling 11, 10 December 2026, INV-W2): when the VAT on the lines turns a
  balance owed to the company into one it owes, or the other way, the other document is raised with every
  line turned, so its total is always more than nothing. A company share of 1,000.00 less a hire of 950.00
  with 190.00 VAT is an invoice for 140.00, its net -50.00. A gross of exactly nothing, net not nothing,
  is raised as an invoice, the theatre's VAT invoice for its supply, so the company can reclaim the VAT:
  a person issues it as any other; it totals 0.00, posts its lines and VAT as an issued invoice does with
  nothing to Debtors, is closed at once with nothing to pay, and `invoicing.invoice.paid` settles the
  settlement (Week review ruling 23 (Matt, 10 Dec 2026 09:16Z)). A share of 1,200.00 less a hire of 1,000.00 with 200.00 VAT
  is such an invoice. A raised bill has no
  series and no reminders, is dated the day it is raised, and takes the settlement's reference
  ("Medea, settlement 1") as its supplier's number.
- **Lines.** One line per settlement line that posts, less a deposit kept (Companies M2), each with its
  own tax code (cross-module ruling R6, 5 December 2026). A line that runs against the document's total
  (a company share on an invoice for a hire fee, a bar tab on a bill for a share) is a deduction: a
  negative line, which only an owner's line may be (`invoicing_lines_amounts`). The company share and its
  top-up are coded `none` by default, as the company's own supply outside the theatre's VAT; every other
  line takes the usual code. So the document's net equals the settlement's figure, VAT is charged only on
  what the theatre supplies, and a `none` line never counts as a standard sale in the VAT return. A
  deduction on a bill is the theatre's own supply: its VAT is output VAT, posted to `finance.vat-output`
  on approval and reported under sales, never as negative input VAT (I-44). A
  document raised before the ruling keeps its one netted line, which Companies still splits back by line,
  in proportion on a part credit.
- **Credited.** A deduction line is credited with the lines it was taken from, and any part of it up to
  its size may be credited, as with any line: the rule as built is that a credit note that would come to
  nothing or less is refused (`invoicing.credit.deduction-alone`), so a credit of part of a deduction
  and part of another line is accepted when it comes to more than nothing.
- **Locked.** Neither the invoice nor the bill can be edited (`invoicing.invoice.owned`), and a supplier's
  credit note cannot be logged against a raised bill (`invoicing.credit.owned`). A raised bill needs no
  supplier's file or number to submit; whoever submits it stands as its logger, so someone else approves it.
- **Posting.** Approving a raised bill posts the owner's entries for its lines, totalling plus the net
  (I-36), with Creditors credited the gross. `OwnedPosting` gains `amountMinor`, the total the owner's
  entries must reach, and the action `approve`.
- **Events.** A bill paid in full announces `invoicing.invoice.paid` with its source, as an invoice does.
  `invoicing.invoice.credited` gains `inFull`, true when nothing is left to credit.
- **Withdrawn (1 December 2026).** When Companies supersedes an approved settlement whose document is
  not issued yet, it announces `companies.settlement.withdrawn`, and Invoices deletes what it raised
  from it: a draft invoice, or a raised bill still a draft or waiting for approval (neither has posted
  anything). Each deletion is audited on the document. An issued invoice or approved bill is left alone,
  since Companies refuses to supersede once its document is issued; it is credited by a person.

## As built: a party's standing terms (IE-29)

- **Where.** An Invoicing tab (`core.record-tab`) on a company's page and on a person's account page,
  for holders of `invoicing.invoice.view`; changed by `invoicing.invoice.draft`, since the spec names no
  party ability. Never on a second screen.
- **What.** Days to pay (empty uses `invoicing.terms.days`), a standing reference, whether reminders go,
  the VAT rate a new line starts on (only while registered), a staff note and, for a person, the address
  invoices print. The row is made on first save and audited as `invoicing.party`.
- **Read.** A new draft takes the standing reference when none is typed and its reminders from the
  party; a raised invoice out takes the company's reference over the owner's, its reminders and its VAT
  rate; the due date already read the party's days.
- **Expense account.** The tab also keeps the expense account a new bill line starts on
  (`default_account_id`), any active expense account bills post to (I-07). `GET /api/invoicing/bills/party`
  (`invoicing.bill.log`) answers it with the VAT rate for the bill editor, which fills it in on lines
  with no account when the supplier is chosen.
- **Parties on documents.** An invoice's customer and a bill's supplier may be a name typed there, a
  person with an account, or, while Companies is on, a company it keeps, found through Companies'
  `companies.companies` search source. A company gives its legal name (else its name), its address
  with the postcode, and its invoice email, each of which a typed value overrides.

## As built: paying by card from the invoice (IE-12, 30 November 2026)

- **Offered.** `invoicing.pay.online` (off by default) on, an online provider set up, and the invoice open: the public page shows "Pay £x by card" for what is owed. The setting's key follows the module's `pay.` group rather than the `pay-online` the story names.
- **Paying.** `POST /api/invoicing/pay/<token>/card` makes one online intent for what is owed, with half an hour to pay, and starts it with the first online method: Payments' card form on the page, or the provider's own page and back. Paying again while it is open takes up the same intent; Payments resumes the waiting attempt where its provider can. `POST /api/invoicing/pay/<token>/check` asks the provider for the answer before its webhook brings it. The payment settles through the module's existing settle handler, so it is allocated like a bank transfer and closes the invoice.
- **Late money (I-22).** Recording a bank transfer or cheque gives up a card payment still open on the invoice first (Payments' `cancelIntent`); if the card is taken after all, Payments holds it and refunds it in full. A card payment that lands once the invoice has closed some other way, such as a credit note, is refused by the settle handler, and Payments holds it as unfulfilled and gives it back.
- **Payments.** A new read service, `openIntentOf(owner)`, finds the open intent for an owner's record.

## As built: giving back on a credit note (IE-16, I-29)

Where the build differs from the parts above:

- What is left to give back is the credit note's total less what it has allocated, less refunds asked
  for on the invoice's payments and not yet done, so one refund cannot be asked for twice.
- **To the card.** While the credited invoice was paid by card online with something left to refund,
  "Refund to the card" asks Payments for a refund of that payment (`payments` `requestRefund`, route
  `invoices/[id]/refund`, ability `invoicing.payment.record`). It follows Payments' own approval: above
  `payments.refunds.self-approve-up-to` it waits on the Refunds screen. When it succeeds, this module's
  settlement handler gives it back on the credit note instead of reopening the invoice, which stays paid;
  a refund too large for any open credit note against the invoice reopens it as before (I-25).
- **Paid back another way.** "Record money given back" records a Payments disbursement against the credit
  note (route `invoices/[id]/give-back`, ability `payments.disbursement.record`), with the methods and
  payee details a bill's payment offers. The disbursement handler tells a credit note from a bill.
- Either way the credit note gains a `payment` allocation and Debtors is debited; it closes when nothing
  is left. Under cash accounting the VAT report takes each such payment's share of the credit note's
  VAT off, as a payment on an invoice adds its share.

## As built: names in parts 1 to 9 (1 December 2026)

A documentation check found these names in parts 1 to 9 that the build does not have. Parts 3 to 6 now use the built names; the rest stand here.

- Settings: `invoicing.pay-online` is `invoicing.pay.online`. There is no `invoicing.tax.default-code` (see slice 1): a line starts from its party's code, then its owner's, then Finance's `finance.tax.default-code`.
- Notification types: `invoicing.invoice-sent` is `invoicing.invoice`, and `invoicing.export-ready` is `invoicing.export-scheduled`.
- Events: there is no `invoicing.invoice.settled`. An invoice or bill that closes with every allocation a payment announces `invoicing.invoice.paid`; one closed by credit or write-off announces `invoicing.invoice.credited` or `invoicing.invoice.written-off` and nothing more. The built payloads name the source as `sourceModule`, `sourceType` and `sourceId` rather than one `source`, and `invoicing.invoice.paid` carries no `direction` or `amountMinor`.
- Abilities: there is no `invoicing.invoice.redact`. Invoices declare `subject: { account: 'party_account_id', unlinked: 'staff' }`, so staff find a person's unlinked rows by search as for every module (docs/kit/README.md). `invoicing.vat.claim` (slice 5) is added to part 6.
- Services: there is no `invoicing.raise` service. Fundraising and Companies raise invoices through the point `invoicing.line-owner` and Invoices' own routes (slices 9 and the settlements slice).


## As built: the records sweep (part 2, Erasure; 1 December 2026)

- **Daily task `invoicing.sweep-records`** (04:20). An invoice, credit note or bill out of draft whose finance year ended at least `invoicing.records.keep-for` ago has its party's name anonymised ("Former member"), its address and email cleared, and its PDF deleted, in one batch. A sales invoice's PDF is made again from the anonymised row if anyone opens it; a supplier's bill has no PDF after the sweep. Drafts are left to erasure, which deletes them. Nothing is swept while the theatre's time zone is unset.
- **Erasure screen.** The reason `invoicing.erasure.legal-record` now has its staff and person wording.

## As built: the invoices list (S1; 2 December 2026)

- **List.** S1 is a `PageList` over `invoicing.invoices` (`shared/lists.ts`): views "Drafts and owed" (the default), "Settled" and "All"; filters state, production (a line's production, through `GET /api/invoicing/productions/lookup`) and the issue date; sorts by due date (the default, so drafts, which have none, come first) and by issue date; columns number, party, issued, due, total, outstanding and state. Credit notes are not listed, as before.
- **Search.** Every word must be found in the number, the party's name or the reference; the route applies it, so there is no search index.
- **Row menu.** Open, Send a reminder (or the invoice, if it never went), Record a payment, Make a credit note and Copy number, each only where the viewer may. A payment or credit note opens the invoice with its dialog up (`?then=payment` or `?then=credit`).
- **Bills (S3).** The same over `invoicing.bills`: views "Not yet paid" (the default), "Waiting for my approval" (only for an approver, who opens on it), "Paid" and "All"; filters state, waiting for my approval, production and the bill's date; search by number or supplier. "Waiting for my approval" holds submitted bills the viewer did not log (rule I-10), and nothing for someone who may not approve. Row menu: Open, Record a payment (opening the bill with its dialog up) and Copy number.
- **Not built.** A party filter: search finds a party by name. Raised drafts' source tag is not shown in the list.

## As built: changing an issued invoice (I-15; 2 December 2026)

- **Route.** `PATCH /api/invoicing/invoices/[id]` (`invoicing.invoice.issue`) takes the email the invoice goes to, the note for us and whether reminders go, with the invoice's version; a draft is refused (`invoicing.invoice.draft`) because it changes in its editor. The audit names what changed (`email: corrected` or `removed`, `note: changed`, `remindersOn`) with no address or note in it.
- **S2.** "Change email or reminders" in the menu of an issued invoice or credit note opens a dialog with those three fields; reminders show only on an invoice. An open invoice whose reminders are off says so in its facts. "Send by email" or "Send a reminder" then goes to the corrected address.
- **Drafts.** A draft takes its reminders from its party when made, and again when it is moved to another party; saving it with the same party keeps what it had.

## As built: a person party on merge (part 2, Merge; 2 December 2026)

- **Handler `invoicing.parties`** (`core.merge-handler`). A person party and its invoices are found by `party_id`, which holds the account id but is not an account column, so the handler carries it. With one party row, it moves to the survivor. With two, the older row takes the survivor's id, the newer one's terms fill only what the older left empty (days, reference, VAT rate, expense account, address, note), and the newer row is set aside until the undo window closes. Invoices and bills move with it, except a person's bill whose number the survivor already has from them, which keeps its `party_id` (its `party_account_id` still moves).
- **Undo.** The rows go back to the accounts they came from. Terms the newer row filled into the older stay there.
