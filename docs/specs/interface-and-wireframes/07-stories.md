# 7. Stories

The interface backlog is 41 stories: 27 in the first release (roadmap phases 1 to 3), 13 later, and one (UI-36) whose release follows the bar's. Each has criteria a test can check. Story ids start `UI-`; the phase is the roadmap phase the story is needed by.

## First release

### Shells

| Id | Story | Acceptance criteria | Phase |
| --- | --- | --- | --- |
| UI-01 | As a visitor I see the public shell with the theatre's header and footer | Header shows logo, name, What's on and the theatre's own links; footer is identical signed in or out; the page is rendered on the server; replacing the layout file in the site folder changes it with no other edit | 1 |
| UI-02 | As anyone signed in I move between shells from one account menu | The menu is the same component in every shell; it lists only shells I am entitled to; the current one is marked; an audience account sees no members' or console entry anywhere in the page source | 1 |
| UI-03 | As a member I use the members' area on a phone | Top bar on a laptop; bottom bar of four sections plus More at phone width (below 640 pixels); sections come only from modules that are on; with the setting off, every `/members` address answers not found | 2 |
| UI-04 | As an officer I use the console | Sidebar groups in the fixed order; each group split into everyday and set-up; groups with nothing I may open are absent; the sidebar collapses and becomes a drawer on a phone | 1 |
| UI-05 | As someone on shift I am offered Tonight wherever I look | Account menu's first entry, a bar on public and members' pages, and the sign-in landing all appear together and disappear together when the shift window closes | 3 |
| UI-06 | As a door volunteer I work in live mode | No sidebar or bottom bar; status strip shows screen, performance, connection in words, and waiting count; every control is at least 48 by 48 pixels; dark by default | 3 |
| UI-07 | As anyone refused I am told why | A refused address shows the reason and what would let me through; no screen ever renders an empty shell; a signed-out visitor is returned to their address after sign-in | 1 |

### Navigation

| Id | Story | Acceptance criteria | Phase |
| --- | --- | --- | --- |
| UI-08 | As a module author I add a screen with one declaration | Adding a navigation contribution makes the entry appear and guards the address; a page under a shell prefix with no entry fails the build; switching the module off removes the entry and the address | 1 |
| UI-09 | As an officer I find anything from the command palette | Ctrl or Cmd K opens it; it lists only screens I may open; it finds records through each module's search source; results look the same for every record type; it works by keyboard alone | 2 |
| UI-10 | As an officer I see what is waiting on a menu entry | A count loads after the page; a failed count shows nothing rather than zero; the count is part of the link's accessible name | 3 |

### Page types

| Id | Story | Acceptance criteria | Phase |
| --- | --- | --- | --- |
| UI-11 | As a module author I build a list from the list component | The list is declared once with `defineList` and the page, data route and export read that declaration. Search, filters, view, sort and page are in the address; Back restores them. Search is always present and matches every text field the list can show, hidden columns included, and says where a hidden match was. The toolbar is search, Filters, Sort, Columns; filters open in one panel (a drawer below 640 pixels) and show as chips; the six filter kinds work and an unknown key or value is refused. A heading sorts, and the Sort control offers every declared sort, shown or not. Table at laptop width (1024 pixels and above) and cards below it; export respects filters and the row ceiling; empty list and empty filter show different messages | 1 |
| UI-12 | As a module author I build a record page | Title, status badge with a word, one primary action, summary strip, tabs; another module's tab appears through the record-tab point and vanishes when that module is off; a history panel lists audit entries, a run of the system's changes folded into one line that opens; an optional side panel sits beside the tabs at laptop width and folds to one line above them below it | 2 |
| UI-13 | As a module author I build a form from a schema | Browser and server show the same message for the same invalid value; the button names the act and cannot be pressed twice; leaving with changes asks once; a stale save shows a conflict, never overwrites | 1 |
| UI-14 | As an officer I change a setting on a generated page | A declared settings page is drawn with no page code, one section for each group placed on it, and a setting with a screen of its own is on no generated page; a section whose settings share an ability says once who may change it; a "Changed" filter leaves only settings that differ from their default; "Reset section" goes through the ordinary save; a period is entered as a number and a unit; each setting shows value, default, reset, limits, who may change it, when and by whom it was last changed, and a tag when quoted publicly; a read-only viewer sees who can change it | 1 |
| UI-15 | As a site owner I find a setting by searching | Search sits at the top of every settings page and in the command palette, matches label, help text and key across both shells and all modules that are on, and shows only settings on pages the viewer may open; a result opens the setting scrolled into view and highlighted | 2 |
| UI-16 | As an officer I land on a home page that is a queue | Cards come from modules, sorted overdue, today, information; a card with a zero count is absent; with nothing waiting the page says so and offers common starting points | 2 |
| UI-17 | As a site owner I am guided through setup in steps | Steps can be revisited without losing entries; setup can be left and resumed from a card on console home; the last step summarises what will happen | 1 |

### States and feedback

| Id | Story | Acceptance criteria | Phase |
| --- | --- | --- | --- |
| UI-18 | As anyone I never see a half-loaded page | A failed first load shows only the reason and Retry; a failed refresh keeps the data and marks it with its time | 1 |
| UI-19 | As anyone I confirm only what cannot be undone | The dialog names the thing and the consequence and its button repeats the verb; no browser prompt exists in the codebase; reversible acts offer Undo instead | 1 |
| UI-20 | As staff taking money I see the total the system expects | Every money action shows its expected total; a mismatch from the server is refused with both figures | 3 |
| UI-21 | As staff acting for someone I can always see whose account I am in | A banner names the person on every screen until I stop; it cannot be dismissed | 3 |

### Live mode and offline

| Id | Story | Acceptance criteria | Phase |
| --- | --- | --- | --- |
| UI-22 | As a door volunteer I keep working without signal | A live screen opened online keeps working with the network off; acts queue and send in order on reconnect; a replayed act is applied once | 3 |
| UI-23 | As a door volunteer I can see what has not been sent | The strip shows the waiting count; the sync status screen lists each act in words with its state; a refused act says why; signing out with unsent acts asks first | 3 |

### Accessibility and language

| Id | Story | Acceptance criteria | Phase |
| --- | --- | --- | --- |
| UI-24 | As anyone I can use every screen by keyboard and screen reader | Automated accessibility checks pass on every page type in each shell, light and dark; skip link, landmarks and one heading per page; focus visible and returned after dialogs; no state shown by colour alone; every string from a catalogue | 1 |

## Later

| Id | Story | Acceptance criteria |
| --- | --- | --- |
| UI-25 | As an officer I save and share a view of a list | A view stores filters, sort and columns; saved views sit beside a list's built-in views and use the same `view=` key; a shared view is offered to everyone who may open the list; a view with a removed filter opens with a notice |
| UI-26 | As a site owner I rearrange and rename members' sections | Order, label and hidden state are settings; nothing can be shown to someone without the ability |
| UI-27 | As a member I see my own history across modules | Shifts, training and credits from whichever modules are on, in one place |
| UI-28 | As a new member I am welcomed once | A one-time introduction after becoming entitled; never shown again once dismissed |
| UI-29 | As a trainee I practise live screens safely | Practice mode uses sample data, is marked on every screen, and writes nothing real. Owned here with Foundations, not by Training, because it needs none of Training's tables; it covers the desk and the door |
| UI-30 | As anyone I open help for the screen I am on | The help panel shows that screen's documentation without leaving it |
| UI-31 | As a reader of another language I choose it | Offered languages are a setting; choice is a preference; dates, numbers and money follow it |
| UI-32 | As someone using the installed app I get a useful offline page | A page never loaded shows what is available offline instead of a browser error |
| UI-33 | As a site owner I preview my branding across all shells | One screen shows public, members', console and live in light and dark with contrast figures |
| UI-34 | As anyone I undo a mistaken bulk action | A bulk action states how many it affects and offers Undo where the module supports it |

**UI-35, added 16 November 2026 at the request of Spaces.** As a module author I show bookings, a rota or sessions with the shared calendar. Criteria: day and week views with several columns; every block shows its state as a word and a border as well as a colour; a List view holds the same items, filters and actions and is fully usable by keyboard and screen reader; colours come only from the eight named calendar colours, which pass contrast in light and dark under any brand. Needed by roadmap phase 4, when Spaces and the Front of house rota arrive, so it is not in the first release.

**UI-36, added 16 November 2026 at the request of Bar.** As a volunteer on a till I type an amount on a keypad made for a touch screen. Criteria: keys are at least 56 by 56 pixels; money mode holds pence and shows pounds and pence; the figure is announced as it changes; a physical keyboard works too; nothing is confirmed until the screen's primary action is pressed. Needed with the bar's first stories: phase 3 if Matt accepts the bar there, otherwise with the bar.

**UI-37, added 16 November 2026 with the list design.** As an officer I open a row to see what is under it, choose my columns and start from a built-in view. Criteria: a list may declare sub-rows or a detail panel; the chevron is its own named button and the rest of the row still opens the record; at most 20 children show for a parent, then a link to them all; sort, paging and bulk selection are of parents; a filter or search about children keeps a parent when any child matches and says how many match; built-in views are tabs above the toolbar; the Columns choice survives a reload on the same device, is cleared on sign-out and never appears in the address. Phase 2, with the productions list.

**UI-38, added 16 November 2026 with the list design.** As a module author I add a column to another module's list. Criteria: a `core.list-column` contribution appears after the owner's columns for a viewer who holds its ability and is absent otherwise and when its module is off; it makes one request for a page of rows, however many rows there are. Later than the first release unless box office's Sales column is wanted in phase 3.

**UI-39, added 16 November 2026 with core domain's content warnings (a later slice Matt accepted).** As an audience member I read a production's content warnings in layers. Criteria: warnings are grouped under headings; each carries its level (mentioned, discussed or depicted) as a word, never as colour alone; the advisories component has a compact form for cards and listings that opens to the full one; both forms are usable by keyboard and screen reader. Agreed with core domain: everything drawn comes from its one read, `guidanceFor`; levels are shown in the order mentioned, discussed, depicted; staging effects are a separate list with no level; age guidance says whether it is a rule at the door or advice; "no strobe, haze or loud noises" (confirmed none) is kept apart from nothing recorded; a level carried across ungraded is marked "assumed" on staff screens only; core's setting decides whether the public block opens folded; the compact form need not serve email. Later, with core domain's slice (C-53 to C-58).

**UI-40, added 16 November 2026 with the list design.** As anyone below a list I can see where I am and get back. Criteria: a console or site administration page that gives a trail shows a breadcrumb from 640 pixels up and one back button, named with its destination, below that; a members' or My account page shows a worded back link; a crumb to a list reopens it with the view, filters, search, sort and page it was left with; the page title stays the only top heading. Phase 2.

**UI-41, added 16 November 2026 with the settings redesign (R-37).** As a site owner I see who changed a setting and put it back. Criteria: a changed setting shows who changed it and when, opening its history; `/admin/settings-history` lists every change, newest first, filtered by module, page and person, to a holder of `core.audit.view`; Revert sets the old value through the ordinary save and leaves its own row with the reason "Reverted"; a sensitive setting shows no values and has no Revert; `/admin/advanced` holds every advanced group under a warning; a setting declared to confirm asks again and asks for a fresh sign-in, and no other setting prompts. Phase 1, with UI-14.

**UI-42, added 10 December 2026 with the console simplification plan (Matt, the same day).** As someone with a broad role I see a sidebar of places to work, not one entry per table. Criteria: a module declares an area on `core.navigation-area` (id, console group, icon, optional order) and any module's everyday console entry names it with `area`; the sidebar draws the area once at its order (its first tab's when it has none), named by `<module>.navigation.areas.<name>.label`, leading to the first tab the viewer may open, with the tabs' counts added up, and marks it current on any of its pages; the area's own pages draw its tabs as links in a bar under the page header, the open one marked, each with its count, scrolling sideways on a phone; one tab alone draws no bar; a page below a tab (a record) draws no bar; a group whose only row is an area is a plain link named for the area; addresses, abilities and the guard are unchanged. The conformance check refuses an area nobody declares or one in another group than its entry, and, since every group was regrouped, refuses a module with more than five everyday entries in a group, a set-up screen in the console sidebar, and two sidebar rows with the same label.

**UI-43, added 10 December 2026 with the console simplification plan.** As an officer I see everything waiting for me in one list on the console home. Criteria: the console home draws modules' home cards as rows of one list headed "Waiting for you", with the sum of their counts; rows are ordered overdue, needs doing, good to know; an overdue row and a row to know about carry that word; a row links to the page where the work is done; a card with a zero count is absent, and with nothing waiting the list is not drawn. The other homes keep their bands.

**UI-44, added 10 December 2026 with the wording review (Matt, the same day).** As a person reading help on a screen I see it formatted where formatting helps: a list of choices as a list, a link to a guide as a link, and syntax I am to type set apart from the words about it. Criteria: help text, descriptions and empty-state explanations in a module's catalogue may be written in the small Markdown that public text fields take (paragraphs, lists, **bold**, *italic*, links) and drawn through `MarkdownText`; labels, buttons, titles, toasts, options and accessible names never carry Markdown; a code span (`` `{{ theatre }}` ``) shows its contents literally in a fixed-width face, so syntax a person types can be shown inside Markdown; a link to another site opens in a new tab and says so to a screen reader, so a half-written form is not lost; the conformance check refuses a catalogue string written in Markdown that a template draws as plain text.

**UI-45, added 10 December 2026 with the console simplification plan.** As someone who sets up a show from its own page I am not also shown a second list that leads to the same work. Criteria: a console entry may name another entry that stands in for it (`unlistedFor`); a viewer who may open that other entry is sent this one unlisted, so its address, its ability and search still work and the sidebar does not draw it; a viewer who cannot open the other entry sees it as before. First use: Box office's Ticket set-up, which a viewer who may open Productions reaches from a production's Tickets tab.

**UI-46, added 10 December 2026 with the console simplification plan (Matt approved the grouping and its mock-ups the same day).** As someone running a show I see a production's work in a handful of tabs, not one per module. Criteria: a `core.record-tab` contribution may name a tab of the record's owner with `within`, and is then drawn inside that tab as a section headed by its own label, in the contributions' order, beneath anything the owner draws there; a tab that holds only other modules' sections is absent when the viewer may open none of them; a contribution naming a tab the page does not have stays a tab of its own; a link that names a tab now drawn inside another (`?tab=box-office.production`) opens the tab that holds it. On a production, box office's Tickets is drawn under Dates, which is then labelled "Dates and tickets" (and "Dates" when Box office is off or not open to the viewer); Budget, Fundraising, Grants and Numbers are one tab, Money; Rights, Show reports and Documents are one tab, Paperwork. Kit, Team, Tasks, Credits, Media, Advisories, Messages and Works stay tabs. With every module on, an owner sees Overview, Details, Dates and tickets, Credits, Money, Paperwork, Media, Age, effects and warnings, Team, Tasks, Kit, Messages and Works.

**UI-48, added 10 December 2026 with the console simplification plan (Matt approved the performance hub and its mock-ups the same day).** As someone looking at one night of a show I find everything about that night on its performance page, not on seven pages in four modules. Criteria: the performance page has an owner's tab Reports that holds only other modules' sections and is absent when the viewer may open none of them; Productions' show report is drawn in it, followed by Front of house's night report for that performance (whether it is a draft or signed off and by whom, its timings, its counts of incidents, checklist problems and notes, and a link that opens the report, the main button while it waits to be signed off by someone who may); Box office adds Tickets (where the night's sales stand, sold of seats, when it goes on and off sale, what is still missing before it can go on sale, and a link to the night's set-up) and Door list (tickets admitted so far, with links to the door list and the door scanner); Front of house adds Rota (each shift with its call time, places filled of wanted and who is on it, the night's total filled and wanted, and a link to the full rota for that night, which is where people are added). Each is gated by the ability its own page needs, held on that performance: Tickets by `box-office.performance.manage`, Door list by `box-office.ticket.admit`, Rota by `front-of-house.shift.view`, the night report by `front-of-house.night-report.view` or `front-of-house.night-report.write`; a viewer who may open none of a module's parts sees no tab of it. The pages these lead to, and their sidebar entries, stay. The show report and the night report keep their own timings side by side for now. With every module on, an owner sees Overview, Line-up and credits, Reports, Tickets, Door list, Rota, Bar and Messages.

## Not stories here

- Branding controls, the content components and the public pages themselves: workstream 3.
- Sign-in, account linking and the entitlement facts: workstream 2.
- The form builder's editor: workstream 5, on these page types.
- Every box-office screen's behaviour: workstream 4. This backlog delivers the frames and components those screens are built from.
