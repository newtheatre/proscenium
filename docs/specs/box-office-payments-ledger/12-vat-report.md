# Part 12: The VAT return (FIN-07)

Finance gives the theatre one VAT return for any range of days: VAT on sales and on purchases by tax
code, any VAT that moved with no code, and what is to pay or to reclaim. It is the screen
`/console/finance/vat` ("VAT return", needs `finance.ledger.view`) with a CSV download
(`finance.ledger.export`). Nothing is sent to HMRC; making returns digitally is Invoices' IE-43, later.

## Where the figures come from, and why

**The ledger, by the period each posting was filed in, or by when it was known.** Every sale, refund and fee already carries its code
and its VAT on the entry (part 3, "VAT on sales"), and the VAT itself sits on Finance's two VAT
accounts. Reading the ledger through `taxTotals` means every module's VAT is counted, including one
written after this report, with no module having to report its sales to Finance. A till sale or a
ticket bought online is a cash sale: the money and the supply happen together, so its tax point is the
day it was paid, which is the posting's `occurred_at`. That is true on both schemes, so the ledger's
date is right for them under standard and cash accounting alike. Over whole periods the report reads the ledger by the period each posting was filed in, so a late posting counts once (cross-module ruling R1, below); over any other range it counts by the later of that date and when the posting was recorded (week review ruling 10, FIN-W1), so a late posting goes on the next return rather than one already filed.

**Which entries are sales and which are purchases.** A coded entry on an income or liability account
is a sale (ticket money is credited to Box office's deferred ticket income, a liability, with its code),
and one on an expense or asset account is a purchase. A code whose "Goes on the VAT return" is off
(`in_scope`, false for `none` and `outside`) has no row on either side.

**Modules with their own tax point give their own figures.** An invoice's tax point is its time of
supply (`supplied_on`, else the day it was issued), which can be days before or after its posting;
under cash accounting it is each payment, in proportion to the money. The ledger cannot know either.
So a module whose documents have their own tax point contributes to the code point
`finance.vat-figures` (`figures({ from, to, scheme })` returning sales and purchases by code), and
Finance leaves that module's postings out of what it reads from the ledger
(`taxTotals(range, { exceptModules })`). A module may answer `null` for a scheme, and its postings are
then read from the ledger under that scheme. Invoices gives its figures under both schemes (rule I-46);
Budgets only under cash accounting, where a claim's input VAT counts as it is paid (ruling R8). Nothing is
counted twice and nothing is missed: a module either gives its figures or is read from the ledger.

**Other VAT.** Movement on the two VAT accounts beyond the coded entries is shown as its own line,
"Other VAT entries", on the side it belongs to. A contributor may give VAT with no code beside its
figures (`otherOutputMinor`, `otherInputMinor`): Invoices gives the bad debt relief claimed in the
range, by the day each claim was recorded, as input VAT (HMRC's box 4). Output VAT and input VAT are
therefore exactly the movement on the two accounts for the modules read from the ledger, plus the
contributors' own figures.

**The range** opens on the last closed accounting period, else this month so far, and may be any days
(a VAT quarter need not match the periods). Days are the theatre's own (`rangeOf`). A range of whole
periods reads the ledger by the period each posting was filed in (`ledgerRangeOf`), so a posting dated
into a period already closed counts once, in the return for the period it was filed in. Invoices'
own figures follow the same rule (cross-module ruling R1): over whole periods an invoice or credit note
counts in the period its tax point was filed in when it was issued, and a payment in the period its
received date was filed in when it was recorded (`filedWithinSql`, which repeats the posting's choice
with the closes of that moment); so one backdated into a closed period counts in the next open one, and
a filed return never changes. Any other range (a VAT quarter out of step with the periods, say, when
the year starts mid-month) counts a posting by the later of its date and when it was recorded, and Invoices'
own figures by the later of the tax point and when the invoice was issued or the payment recorded (week
review ruling 10, FIN-W1): a posting backdated past the end of a range is left to the next, which takes
it, so here too nothing counts twice or is missed. A range whose
last day is before its first is refused (`finance.vat.backwards`).

## What Invoices keeps

Invoices' own screen is now "Bad debt relief" (S15, `/console/invoicing/vat`): the written-off VAT
invoices whose relief may be claimed (rule I-45), with a link to the VAT return. "Record the claim"
sends the relief it shows and posts it (debit `finance.vat-input`, credit `invoicing.bad-debts`, the
VAT share of what was written off), marking the invoice in the same unit so it is listed once. Finance
has no journal screen, so the claim is posted here rather than typed as a journal. Its endpoint `GET /api/invoicing/vat` still answers the whole report with the relief beside
it, built on Finance's. The CSV is Finance's alone.

## Tests

`layers/finance/tests/integration/vat-report.test.ts` (ledger figures, a refund, uncoded VAT, cash
accounting, a sale on a liability and a purchase on an asset, a code not on the return, a backwards
range, the CSV and who may see it) and Invoices' `credits.test.ts` (Finance's
return says the same as Invoices' figures, with Invoices giving its own).
