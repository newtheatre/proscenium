# Promotions as built

BO-17 grew into the unified promotions design, which Matt approved on 18 November 2026. It is
the `promotions` module (`layers/promotions`). This page says what a promotion can do now. The
code is the reference for anything it does not cover.

## What a promotion is

A promotion is a conditional reduction from a price. The price itself stays with the module that
sells the item: ticket types in Box office, price lists in Bar. A promotion says:

- **How it starts.** On its own (automatic), by a code the buyer types, or picked by staff at the
  till (staff).
- **What it takes off.** A percentage, an amount, a set price, a multi-buy, or an amount off the
  whole sale over a smallest spend.
- **What it applies to.** Its targets, each a kind of item that a selling module describes through
  `promotions.target`, narrowed by that module's own pickers. The kinds are tickets (by production,
  performance, section and ticket type), passes sold (by pass and price; a pass's entries are never
  discounted), bar items, and membership fees (by scheme, and joining or renewing; a code is typed
  on the join page).
- **What else the sale must have** ("Only with"). Optional targets of the same kind, each with a
  quantity, such as two tickets for a programme at a set price. The form shows these and keeps
  them when a promotion is changed.
- **When it runs.** Its dates, and optionally days and times of the week in the theatre's time
  zone.
- **Who may have it,** and its limits (below).

Selling modules price a sale through Payments' `priceSale`, and Promotions answers it. Each module
writes the saving on its own lines. A pass sold for less is held at what was paid for it, so what it
owes on a reservation, and what tickets it covers can credit, is the lower amount. The last use of a limited promotion or code is given once,
however many sales ask for it at the same moment.

## Batches of codes

A code promotion can have batches of single-use codes beside the codes typed on its form, such as
one code for each flyer. A batch is up to 1,000 codes, each eight letters and numbers that cannot be
misread (no 0, O, 1 or I), after an optional prefix such as `FLYER-`. Each works once. The form lists
each batch with how many of its codes are used and left; its codes download as a CSV file, an
export that is audited, and a batch can be retired, which stops its unused codes. Saving the form
never touches a batch, and a code promotion with a batch needs no typed code. A batch can be made
with a new promotion, or later from the promotion's page.

## Shown before checkout

On Choose tickets, an automatic offer the visitor may have shows on each price it brings down: the
new price, the list price struck through, and the offer's label underneath. Each ticket is priced as
if it were alone, so an offer on the whole sale (a multi-buy, an amount off over a smallest spend)
shows only once tickets are held. An offer that is used up, out of its hours or not for this visitor
is not shown. A typed code shows its prices the same way. The total on the button takes each saving
off the dearest tickets first, as far as its limit for one sale goes, as checkout will.

## Who may have it

| Setting | What it does |
| --- | --- |
| Requirements (`requirement_refs`) | Only people who meet one of these requirements may have it, judged by the requirement's source, such as a current membership. An automatic offer is left out for anyone else. A code is refused, and the refusal names the requirement. |
| Uses a person (`max_per_person`) | At most this many uses for one person, counted across all their sales (a use is a unit, or one per sale, as the promotion counts). Uses on a basket that lapsed are given back. A person's last use is given once, as a promotion's is. |

Both of these need to know who is buying. Online, the buyer is the signed-in person: a code with
either setting asks someone who is not signed in to sign in first. The till does not know who is
buying, so these codes are refused there, and staff promotions cannot have either setting. Each
saving records the buyer (`promotions_redemptions.account_id`) where the seller knew them.

## Limits

- **Uses in all.** A promotion's limit, and each code's own.
- **Items a sale.** Counted per item, or once per sale.
- **Combining.** By default the best promotion on an item wins. Promotions marked to combine stack.
- **Not on reduced prices.** A promotion can leave alone prices that are already reduced for who
  the buyer is, such as member and concession tickets.

## The promotion's form

The promotion's page checks its form with a schema, `promotionFormSchema` in
`layers/promotions/shared/promotion-checks.ts`, passed to the form as `:schema`. The route's input
takes its bounds from the same file (`PROMOTION_LIMITS`: the lengths of a name, label, code and note,
the size of a group, and the most uses for a promotion, for one sale and for one person), and both
check a code with `promotionCodeText`: letters, numbers, hyphens and underscores, at least three once
its spaces go (the route used to count the spaces, so "a b" passed it and was stored as a two-letter
code). The route sends a code's problem as a catalogue key, which the form shows in the same words
it uses itself. The checks across fields (a code or a batch for a code promotion, a value for each
kind of reduction, a group with fewer free than in it, an end after the start, a complete window of
the week) are the schema's too, worded from the module's catalogue, and every problem shows at once.
The list of promotions reads the same `Promotion` type as the page (Matt, 6 December 2026).

## In Reports

Promotions gives Reports two figures: **Promotion uses** and **Given away in promotions** (the money
taken off prices). Each counts a saving on the operating day it was given, by day, month or
promotion, and leaves out savings whose item was given back, such as tickets on a basket that
lapsed or were cancelled. A promotion knows no performance, so these figures cannot be narrowed to a
production or season. Reading them needs the ability to manage promotions.
