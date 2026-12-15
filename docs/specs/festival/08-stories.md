# 7. Stories

Thirty-four stories: 12 for the gate, 17 for the first release (four of them the festival site, question 1 option D) and 5 later. The gate is the map's stage 3 gate, **StuFF runs on it**: a festival season with a public timetable, now and next, and My plan. StuFF runs over two days in mid-June in one space (question 9), so the gate must be live by early June 2027. The first release adds what running the days needs (sheets, control, attendance) and exhibitions, which WSAF's pilot needs. Ids keep the map's FE-01 to FE-04, FE-09 and FE-10; FE-05 to FE-07 moved to Programme planning and FE-08 to Companies, and those numbers are not reused.

## Gate

| Id | Story | Acceptance criteria | Depends on |
| --- | --- | --- | --- |
| FE-01 | As a programmer, I mark a season as a festival with its days and wording | A season becomes a festival from its Festival tab; a second festival for one season is refused; a day outside the season's dates is refused; wording left blank shows the settings' words |  |
| FE-11 | As a visitor, I open a festival's home page | `/festival/<slug>` shows the name, dates, days, information and map once announced; before then it answers not found to the public and shows a "Not public yet" banner to holders of `festival.timetable.preview`; `/seasons/<slug>` redirects to it | FE-13 |
| FE-12 | As a programmer, I choose and order the timetable's columns | Dragging orders the grid left to right; short label and colour show in the header; a hidden column's events, and events in a space with no column, appear under "Other venues" |  |
| FE-13 | As a programmer, I decide when the timetable goes public | By hand, when the programme is published (`programme-planning.plan.published`), or at a set time (within 5 minutes of it); withdrawing is refused once the first day has begun | Programme planning |
| FE-02 | As a visitor, I browse the timetable by day, as a grid or a list | A list on a phone and a grid on a wide screen, switchable; day tabs open on today during the festival; a 00:30 event sits under the evening before and reads 00:30; drafts never appear; cancelled ones are marked while the public site's setting keeps them |  |
| FE-16 | As a visitor, I see drop-in events as opening hours | A drop-in performance is a band across its opening hours on the grid and in an "Open all day" group on the list, and never counted as clashing | C-62 |
| FE-03 | As a visitor, I see what is on now and next in each venue | Each column shows what is on now (doors to end, or open hours) and what starts within the next window; the festival home opens on it while the festival is running |  |
| FE-14 | As a visitor, I filter the timetable | By category, collection, column, access features, how to get in, timed or drop-in, length, a time range and a search of titles and line-ups; any choice within a kind, every kind across kinds; the address carries the filters and reproduces the view | C-60 |
| FE-04 | As a visitor, I star events into my plan and see clashes | Starring works signed out (device) and in (account); overlapping timed events, or events in different venues closer than the travel time, are both marked as clashing; two spaces in one venue need no travel time; the 201st star is refused with the limit named |  |
| FE-15 | As a visitor, I read the festival's own words | Public pages and public notices for the season say the festival's words in place of production and season; staff screens do not change | C-67 |
| FE-17 | As a visitor, I subscribe to the whole festival in my calendar | `/festival/<slug>.ics` lists every scheduled performance with the right local time across a clock change, cancelled ones as cancelled |  |
| FE-18 | As a visitor, I subscribe to my plan | My starred performances appear in my personal calendar feed from core (C-70), across every festival, cancelled ones marked cancelled, with public titles only | FE-04 |

## First release

| Id | Story | Acceptance criteria | Depends on |
| --- | --- | --- | --- |
| FE-19 | As a visitor, I am told when an event in my plan changes | A rescheduled, moved or cancelled starred performance sends `festival.plan-changed` once to each planner, except those Box office already tells (`festival.told-elsewhere`); nothing is sent for a performance already ended; turning the topic off stops it | BO-74 |
| FE-20 | As a visitor, I keep the plan I made before signing in | Signing in with a non-empty device plan offers to keep it; keeping adds its events to the account's plan with no duplicates; either answer clears the device copy | FE-04 |
| FE-09 | As a venue manager, I run my venue's day from one live sheet | The sheet for a space and day shows the running order with line-ups and how to get in, and each contributed section the viewer may see; a failing section says "Not available just now" and the rest renders; printing gives one A4 page with the time printed | C-61, FH-52, BO-74, Companies |
| FE-21 | As a venue manager, I leave a note for the next shift | Notes are added, never edited, shown newest first to sheet viewers, and deleted after the retention setting | FE-09 |
| FE-22 | As a festival manager, I see every venue at once | Control shows a tile per shown column with what is on, inside of capacity, and next start; amber at the warning share, red at capacity; with no door counts it says so instead of showing zeros; it never shows a figure older than twice the refresh without its age | BO-73, BO-74 |
| FE-23 | As a festival organiser, I report attendance to our funder | The attendance page gives counts by day, column, collection and event from Box office's figures, with totals; the funder return is offered to Reports as a ready-made report; the download is audited | Reports, BO-73 |
| FE-10 | As an exhibition curator, I list the works in an exhibition with their images and artists | Works carry title, artist, medium, size, year, description, location, sale state and price; an image shows publicly only when the artist agreed and the file is ready; drafts never show; works stay hidden until the reveal time when one is set | C-62, C-69 |
| FE-24 | As an artist, I control my work's image | From My works a linked artist hides the image or withdraws the work at once; staff are told; on erasure the link is cleared and the credited name stays | FE-10 |
| FE-25 | As an exhibition curator, I print labels and a price list | Eight labels to an A4 page with title, artist, medium, year, price or "Not for sale" and location; a price list by location; withdrawn works are left out | FE-10 |
| FE-26 | As a festival act, I see the festival's information with my engagement | The Festival information panel appears on a festival act's engagement page in Companies, with the act's slots (the days since FE-39 are left to the timetable), the map and visitor information | Companies |
| FE-27 | As a programmer, I place acts on the board using the festival's days | Programme planning's day selector shows the festival's days and labels for a festival season, and the plan's own dates otherwise | Programme planning |
| FE-28 | As an administrator, I keep a past festival's timetable as its record | Archiving the season archives its festival; the timetable stays public read-only, starring is off, and the feeds drop it |  |
| FE-29 | As an administrator, I am warned when a festival day falls outside its season | The health check names the festival and the day; the timetable leaves the day out |  |

### First release: the festival site

| Id | Story | Acceptance criteria | Depends on |
| --- | --- | --- | --- |
| FE-35 | As a festival-only organisation, I run the whole site as the festival | With `festival.site.shape` set to `festival`, `/` shows the running festival, else the next announced, else the last one over (TT-10); the menu reads Events, Venues, then our own pages; setting it back restores the theatre's home and menu and every festival address still answers | C-71, C-72 |
| FE-36 | As a visitor, I browse every event of this festival at `/events` | `/events` shows the current festival's timetable as List or Timeline with every FE-14 filter; `/events/<slug>` is the event's page with its performances and the star; `/shows/<slug>` redirects there while the shape is `festival` | FE-35, FE-14, C-73 |
| FE-37 | As a visitor, I look up a venue | The public site's `/venues` marks the venues in the current festival, and `/venues/<slug>` shows that venue's events in the current festival by day, through Festival's section (C-69) | FE-35 |
| FE-38 | As a returning visitor, I find a past festival on the same site | Every festival keeps `/festival/<slug>` for good; two festivals in one year each have their own home and timetable; the footer lists past festivals, newest first | FE-35, FE-28 |

## Later

| Id | Story | Acceptance criteria |
| --- | --- | --- |
| FE-30 | As a visitor on a weak signal, I keep the timetable once opened | The day pages opened once still read with no connection, marked with the time they were fetched |
| FE-31 | As a visitor, I share my plan with a friend | A read-only link shows the plan's events and nothing else about the person; it can be turned off |
| FE-32 | As a visitor with a gap, I find something to fill it | Choosing a free time in My plan lists events that fit it, allowing for travel time |
| FE-33 | As a programmer, I set travel time between particular venues | A table of venue pairs overrides the festival's single travel time; the clash check uses the pair's figure |
| FE-34 | As a visitor, I find a work by its artist or title | Works are a search source with their exhibition named; withdrawn and draft works are not found |

## UI/UX pass 3 (6 December 2026)

| Id | Story | Acceptance criteria |
| --- | --- | --- |
| FE-39 | As an act's contact, the festival information on my engagement is about my act | The panel names the festival and lists the act's own slots, the visitor information and the map, with the public timetable linked once it is announced; it no longer lists every festival day, which the timetable has |
