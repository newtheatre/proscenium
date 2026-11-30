---
title: If you cannot come
order: 80
revised: 2026-11-30
---

::when{setting="box-office.cancellations.by-buyer" is="true"}
**Cancelling.** You can cancel paid tickets up to :setting{name="box-office.cancellations.until-before"} before the performance starts, using the link in your confirmation email. We refund the price to the card you paid with.

#otherwise
**Cancelling.** Once you have paid, we cannot normally refund tickets, because we may not be able to sell them again. If something serious stops you coming, contact the box office as early as you can. We will help if we are able to, though we cannot promise.
::

::when{setting="box-office.cancellations.fee" above="0"}
Where we refund a cancelled ticket, we keep :setting{name="box-office.cancellations.fee"} for each ticket to cover our costs.
::

::when{setting="box-office.exchanges.offered" is="true"}
**Swapping.** The box office can swap your tickets to another performance of the same show, if there is room. Ask up to :setting{name="box-office.exchanges.until-before"} before your original performance starts. If the new tickets cost more, you pay the difference. If they cost less, we refund it.
::

::when{setting="box-office.exchanges.by-buyer" is="true"}
**Swapping online.** You can swap a reservation, or tickets you paid for online, to another performance of the same show yourself, using the link in your booking email, up to :setting{name="box-office.exchanges.until-before"} before your original performance starts. Each ticket stays the same kind of ticket, in the same part of the house. If the new tickets cost more, you pay the difference online. If they cost less, we refund the difference to the card you paid with.

:::when{setting="box-office.exchanges.fee" above="0"}
For each paid ticket you swap this way, we charge :setting{name="box-office.exchanges.fee"}. A reservation you have not paid for yet is swapped free.
:::
::
