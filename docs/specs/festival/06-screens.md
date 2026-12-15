# 5. Screens

Twenty-two screens: twelve public (five of them only on a festival site), two in My account, six in the console and two in Live mode. The public timetable is designed phone first, because most visitors read it on site between events; the console screens laptop first. Every screen follows Interface's shells and Matt's standing rulings: Nuxt UI components, fixed choices as dropdowns, durations as number and unit, drag and drop with `@dnd-kit/vue`, inline validation, toasts with Undo, primary buttons in the default colour, and no curved coloured accent bars (a column's colour is a small square marker, never a rounded stripe).

## Inventory

| # | Screen | Address | Who sees it | Release |
| --- | --- | --- | --- | --- |
| P1 | Festival home | `/festival/<slug>` | Everyone, once announced (TT-1) | Gate |
| P2 | Day timetable, grid or list | `/festival/<slug>/<date>` | Everyone | Gate |
| P3 | Now and next | `/festival/<slug>/now` | Everyone | Gate |
| P4 | Event panel | A drawer over P2 and P3, with its own address `?event=<performance>` | Everyone | Gate |
| P5 | My plan | `/festival/<slug>/plan` | Everyone; kept on the device until sign-in | Gate |
| P6 | Works on an exhibition's page | A section of the production page (`/shows/<slug>`) | Everyone, per WK-6 | First |
| P7 | A work | A drawer from P6, `?work=<id>` | Everyone | First |
| A1 | My plan, all festivals | `/account/plan` | Signed in | Gate |
| A2 | My works | `/account/works` | An artist with a linked work | First |
| C1 | Festivals | `/console/festival` | `festival.festival.manage`, `festival.sheet.view` | Gate |
| C2 | Festival tab of a season | `/console/seasons/<id>/festival` | `festival.festival.manage` (read: `festival.timetable.preview`) | Gate |
| C3 | Works tab of a production | `/console/productions/<id>/works`, with label sheet and price list to print | `festival.work.manage` on the production | First |
| C4 | Venue-day sheets | `/console/festival/<id>/sheets` | `festival.sheet.view` | First |
| C5 | A venue-day sheet, and its print | `/console/festival/<id>/sheets/<space>/<date>` | `festival.sheet.view` | First |
| C6 | Attendance | `/console/festival/<id>/attendance` | `festival.attendance.view` | First |
| L1 | Festival control | `/live/festival` | `festival.control.view` | First |
| L2 | Today's sheet for one space | `/live/festival/<space>` | `festival.sheet.view` | First |

The season's own public page `/seasons/<slug>` redirects to P1 while the season has an announced or archived festival (question 1). The scheduling board is Programme planning's (`/console/programme/<season>`); C2 links to it and never embeds it.

## The festival site (option D)

With `festival.site.shape` set to `festival` (TT-10 to TT-13), five more public screens appear. They reuse P1 to P5 rather than copy them: P8 is P1 for the current festival, P9 is P2 with all days.

| # | Screen | Address | Who sees it | Release |
| --- | --- | --- | --- | --- |
| P8 | Site front page: the current festival's home | `/` | Everyone | First |
| P9 | Events: the current festival's timetable, List or Timeline, every filter | `/events` | Everyone | First |
| P10 | An event: the production page, with its performances in this festival and the star | `/events/<slug>` | Everyone | First |
| P11 | Venues: the public site's venue list, with Festival's section marking which venues are in the current festival | `/venues` | Everyone | First |
| P12 | A venue: the public site's venue page, with Festival's section of its events in the current festival by day | `/venues/<slug>` | Everyone | First |

The menu reads Events, Venues, then the theatre's own pages (TT-12). The footer's "Past festivals" list links each edition's `/festival/<slug>`, so last summer's timetable is one click away and never on a separate site.

_Diagram in the [planning doc](https://claude.ai/artifact/1uokAvLAVL6rF1umi1GMBm): P8, the festival site's front page, wireframe, sample festival._

## P2, the day timetable on a phone

A list by start time, because a grid of ten venues cannot be read at 390 pixels. A visitor may choose List or Grid whatever the width; the choice is in the address and is kept for the next day and visit in the cookie `proscenium-timetable-view` (a year), until they press the chosen one again to go back to the width's own. Day tabs stick to the top; the filter button opens a sheet; drop-in events sit in a collapsible "Open all day" group above the list so they do not repeat at every hour.

_Diagram in the [planning doc](https://claude.ai/artifact/1uokAvLAVL6rF1umi1GMBm): P2 on a phone, wireframe, sample events._

The star is a 44-pixel target with the label "Add to my plan" for screen readers. Starring while signed out shows a toast once: "Saved on this device. Sign in to keep it everywhere."

## P2, the day timetable on a wide screen

Columns are the festival's columns in their order; time runs down at a fixed scale (one pixel a minute by default). The header row and the time column stay in view while scrolling. A drop-in band is a tinted area behind the column's timed blocks, labelled once at the top.

_Diagram in the [planning doc](https://claude.ai/artifact/1uokAvLAVL6rF1umi1GMBm): P2 on a desktop, wireframe, sample events._

The grid is a scrollable region with a keyboard path: Tab moves between events in time order, and a "List view" link above the grid gives the same content to screen-reader users.

## P5, My plan

The starred events of one festival, by day, with clash warnings inline and a summary line at the top ("9 events, 2 clashes"). Signed out, a banner offers sign-in to keep the plan. Signed in, "Add to calendar" links to the personal calendar feed in My account, which core owns (C-70). A cancelled event is struck through with "Cancelled" and a remove button.

## C2, the Festival tab of a season

One page, sections in order, each saved on its own with inline validation. Each section's Save is an outline button, so Announce (the page's primary) is the one solid button:

1. **Festival.** A switch "This season is a festival" (creating the row), state and the Announce or Withdraw announcement button with a confirm modal naming what the public will see.
2. **Days.** The season's dates as a list of checkboxes (square, per Matt), each with label, grid from and until, and one-line note.
3. **Timetable columns.** Spaces with performances in the season are listed first; drag to order; short label, colour picker with a contrast warning, shown switch.
4. **Opening.** Dropdown: by hand, when the programme is published, at a set time (with date and time fields).
5. **Wording.** Three text fields with the defaults as placeholders and a live preview line: "12 events across 4 days of the festival".
6. **Visitors.** Information (Markdown editor) and the map image upload.
7. **Links.** To the scheduling board, the venue-day sheets, attendance and the public timetable (or its preview).

## C5, a venue-day sheet

Headed with the space, the day and the venue manager on shift if Front of house says so. Then the running order as a table (time, event, length, line-up, how to get in, notes), the contributed sections in their order (crew on shift, door counts, get-ins and calls), and the day notes with a box to add one. A Print button lays it out for A4 per VD-4. L2 is the same sheet in Live mode: dark, large type, the current item highlighted and the next start counted down.

## L1, festival control

A tile per shown column, in column order, two across on a phone and five across on a laptop. Each tile: the column's name and square colour marker, what is on now and inside of capacity ("Studio 2 · Murder on the Terrace · 64 of 80"), what starts next and when, and a link to its sheet. Amber at `festival.control.warn-at`, red at capacity (AT-1). The figures' age shows in the status strip.

## C3 and P6, works

C3 lists works with a drag handle, image thumbnail, title, artist, sale state and state, and an "Add a work" drawer. Prints: a label sheet (title, artist, medium, year, price or "Not for sale", location) at eight labels to an A4 page, and a price list by location. P6 is a grid of image tiles (a plain tile with the title when the image is not shown), each opening P7 with the full image, details, price or "Sold", and "Ask about this work" when enquiries are on. A work's page carries the image credit and "© the artist".

## Words on screen

Public screens use the festival's wording (TT-9). Console and Live screens use the platform's: production, performance, season, festival, column only in the C2 setup ("Timetable columns"), and "venue-day sheet" only in this document; on screen it is "Sheet" under the space's name.
