---
title: Making a booking
order: 40
revised: 2026-11-30
---

While you choose, we hold your tickets in your basket for :setting{name="box-office.baskets.hold-for"}. After that they go back on sale.

::when{setting="box-office.baskets.extend-by" above="0"}
If you need longer, you can add :setting{name="box-office.baskets.extend-by"} once, in the basket's last minute.
::

You can book up to :setting{name="box-office.orders.seat-cap"} tickets in one order. For a larger group, contact the box office.

::when{setting="box-office.sales.close-before" above="0"}
Online booking closes :setting{name="box-office.sales.close-before"} before each performance starts. After that, any remaining tickets are sold at the venue.
::

::when{setting="box-office.waiting-list.enabled" is="true"}
When a performance is sold out you can join its waiting list. If seats come back we offer them to the people waiting, in the order they joined, by email, and hold them for you for :setting{name="box-office.waiting-list.offer-for"}. If you do not book them in that time, they go to the next person waiting.
::
