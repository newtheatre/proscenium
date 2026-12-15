# 8. Test plan

Forty-three named cases that must never regress, filed by the tier that runs them (Foundations, CI and test harness). Each names the rule it guards. Integration cases run against D1 in the Workers pool; end-to-end cases run in Playwright at phone and laptop widths. All run on CI only.

## Unit

| Case | Guards |
| --- | --- |
| `clash: overlapping timed events clash` | PL-3 |
| `clash: back to back in one venue does not clash` | PL-3 |
| `clash: gap shorter than travel time between venues clashes` | PL-3 |
| `clash: drop-in never clashes` | PL-3, TT-3 |
| `now-next: doors to end counts as now; next window edge is inclusive` | TT-5 |
| `now-next: 00:30 belongs to the evening before` | TT-4 |
| `grid: drop-in band sits behind timed blocks; two in one non-exclusive space sit side by side` | TT-3 |
| `filters: OR within a kind, AND across kinds; address round-trips` | TT-6 |
| `wording: festival row wins over settings; staff keys never change` | TT-9 |
| `ics: local times right across both clock changes; cancelled has STATUS:CANCELLED` | PL-7, PL-9 |

## Integration

| Case | Guards |
| --- | --- |
| `festival: one per season; second insert refused by the unique index` | FS-1 |
| `festival: day outside the season's dates refused` | FS-6 |
| `festival: health check names a day left outside after the season's dates change` | FS-6 |
| `announce: refused for an unpublished season or a festival with no days` | FS-2 |
| `announce: plan.published announces a with-plan festival exactly once` | FS-2 |
| `announce: open-timetables task announces at-time festivals and is idempotent per due time` | FS-2 |
| `withdraw: refused once the first day has begun` | FS-3 |
| `archive: season archived archives its festival; starring then refused` | FS-4, PL-1 |
| `public: timetable answers not found before announcement; preview needs the ability` | TT-1 |
| `public: drafts never appear; unpublished productions never appear` | TT-2 |
| `plan: star is idempotent; limit enforced by the conditional insert under two concurrent stars` | PL-4 |
| `plan: keep-device merges as a union with no duplicates, and the call is idempotent` | PL-2 |
| `plan: account merge moves entries and drops duplicates` | Data model, merge handler |
| `plan: erasure deletes entries` | Data model |
| `tell-planners: skips accounts told elsewhere; chunks at 90; none for an ended performance` | PL-5 |
| `tell-planners: topic turned off sends nothing` | PL-5 |
| `calendar-feed: contribution returns starred performances only, cancelled as cancelled, drop-in transparent, public titles` | PL-7 |
| `retention: prune-plans deletes only past keep-for; prune-notes likewise` | PL-8, VD-5 |
| `works: image hidden unless agreed and ready; drafts and withdrawn never public; reveal time respected` | WK-6 |
| `works: for-sale without a price refused; show_prices off hides every price` | WK-2, WK-7 |
| `works: artist takedown hides at once and notifies staff; erasure clears the link and keeps the name` | WK-8, WK-9 |
| `sheet: a section the viewer lacks the ability for leaves no trace; a slow section is cut at two seconds` | VD-3 |
| `notes: append-only trigger refuses an edit; erasure anonymises the author name` | VD-5 |
| `control: no headcount contributor gives "no counts", never zero` | AT-3 |

**The festival site** (integration):

| Case | Guards |
| --- | --- |
| `site: / picks running, else soonest announced, else latest over; none falls back to the site's home` | TT-10 |
| `site: /events, /venues answer only with shape festival; /shows/<slug> redirects to /events/<slug> only then` | TT-11 |
| `site: back to theatre, /events and /events/<slug> redirect and nothing answers not found` | TT-13 |
| `filters: length, time range and search combine with the other kinds and round-trip in the address` | TT-6 |

## End to end

| Case | Guards |
| --- | --- |
| `phone: star signed out, sign in, keep, see the plan on another device` | FE-04, FE-20 |
| `laptop: grid scrolls with header and times in view; keyboard reaches every event in time order` | FE-02 |
| `print: venue-day sheet fits one A4 page with the printed time` | VD-4 |
| `module off: festival pages answer not found; the season page is the ordinary one again` | FS-7 |

| Case | Guards |
| --- | --- |
| `festival site, phone: open /, browse /events, open an event, star it, open its venue, then reach last year's festival from the footer` | FE-35 to FE-38 |

Cases kept out on purpose: Box office's own headcount arithmetic (BO-73) and Companies' sections are tested in those modules; here only the contract (a fake contributor) is exercised.
