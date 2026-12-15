# 13. Complimentary tickets for press and partners

A newspaper, magazine, review site, sponsor or partner is a company with a **complimentary tickets
arrangement**. Its live contacts ask for tickets for their reviewers or guests from My account, and
the tickets go straight to the person named. Agreed with Matt on 5 December 2026 (design round
"Press and partner comps on Companies").

Companies owns the arrangement and who may ask. Box office owns the request, the allowance check
and the tickets: every ask is an ordinary complimentary ticket request (Box office part 4, "Complimentary tickets"), so it
shows on the Complimentary tickets page, counts against `box-office.comps.per-performance` and is
reported like any other.

## Data

| Prefix | Table | Holds |
| --- | --- | --- |
| `cpt` | `companies_comp_arrangements` | One company's arrangement: at most one row per company |

| Column | Kind | Notes |
| --- | --- | --- |
| `company_id` | ref, unique | The company. |
| `reason_term_id` | internal | A term of Box office's `box-office.comp-reason` vocabulary (Press, Reviewer, Sponsor and so on), given to every ask. |
| `places_per_production` | internal | The allowance: tickets per production, 0 to 50. |
| `needs_approval` | internal | Every ask waits for an approver, even within the allowance. |
| `ends_on` | internal | A theatre-local date (YYYY-MM-DD), or null for no end. Asking stops after it. |
| `note` | internal | Up to 600 characters shown to the company's contacts. |
| `created_by` | account (actor) | Who set it up. |
| `ended_at` | timestamp | Ended by staff; a later set-up clears it and keeps the row. |

Box office's `box_office_comp_requests` gains `company_ref` and `company_name`, so usage
counts per company and a renamed or merged company still reads right in history.

## Rules

| Id | Rule |
| --- | --- |
| CT1 | An arrangement is **live** while it is not ended and its end date (if any) is today or later, in the theatre's time zone. |
| CT2 | Only `companies.comps.manage` sets up, changes or ends an arrangement. An archived company cannot get one. |
| CT3 | A new arrangement's allowance defaults to `companies.comps.default-places` and its end date to the next organisation year end (`core.organisation.year-end`); with no year end set it has no end date. An end date before today is refused. |
| CT4 | The right to ask is the fact `companies.comps-contact`: a live contact (G4) of a company with a live arrangement. Its default ability is `companies.comps.ask`. Nobody holds it as a role. Ending the contact or the arrangement ends it at once. |
| CT5 | Within the allowance an ask is issued at once; beyond it, or for a company that needs approval, it waits for `box-office.comp.approve`. The theatre-wide `box-office.comps.needs-approval` does not apply: the arrangement decides. |
| CT6 | The allowance counts a company's requests for one production that are waiting, approved or issued. Issued asks whose booking has been cancelled do not count. The count and the insert are one statement, so two asks at once cannot both take the last ticket: the one that misses is refused, saying that asking again will wait for the box office. |
| CT7 | `box-office.comps.per-performance` and `box-office.comps.per-request` still apply. An ask within the allowance that would pass the per-performance limit waits rather than failing. |
| CT8 | Any performance on sale that has not started may be asked for. On sale means Box office's sale for it is on sale now, whatever its online on-sale time, since staff issue these; a draft, paused or closed sale is not offered, and an ask for one is refused (`box-office.comp.not-on-sale`). |
| CT9 | A contact may withdraw a waiting ask, or cancel issued tickets, until the performance starts. Cancelled tickets go back on sale and the person named is told. |
| CT10 | Staff with `companies.comps.manage` see a console home card for arrangements ending within `companies.comps.remind-before`. Tickets already issued stand when an arrangement ends. |

## Interface

- **Fact** `companies.comps-contact` on `companies.company` (CT4), defaults `companies.comps.ask`.
- **Point** `companies.comp-issuer`, declared by Companies and contributed by Box office:
  `offers(companyRef)`, `request(unit, ...)`, `cancel(unit, ...)` and `list(companyRef)`. Companies
  never imports Box office; with Box office off, the tab says so and nothing can be asked for. A
  contact cancelling for the company may withdraw an ask another contact made.
- **Routes** for staff: `GET`, `PUT /api/companies/:id/comps`, `POST /api/companies/:id/comps/end`,
  `GET /api/companies/comps/ending`. For contacts, under `companies.comps.ask`:
  `GET /api/companies/:id/comps/asks` (the arrangement, the productions on offer with `used` and `left`,
  and the asks), `POST /api/companies/:id/comps/asks` (performance, quantity, name, email) and
  `POST /api/companies/:id/comps/asks/:request/cancel`. `GET /api/companies/mine` gains `tickets`: the
  companies the person may ask for. It reads the date only when there is one, so a site with no time
  zone yet still opens My account.
- **Messages** (Box office): `box-office.company-comps-issued` and `box-office.company-comps-declined`
  tell the contact who asked once an approver decides (CO-49). Tickets issued at once need no message
  to the contact: the page says so when they ask.
- **Home card** `companies.comps-ending` with count `companies.comps-ending` (CT10).

## Screens

- **Company record, Complimentary tickets tab** (console). Off: an empty state with Set up. On: a
  fact strip (allowance, approval, end date) and the note, with Change and End. Set up and Change open
  one dialog: reason, tickets per production, needs approval, ends on, note. Below it, Asked for lists
  every ask its contacts made, newest first.
- **My account > Your companies.** Complimentary tickets lists each company the person may ask for,
  with its allowance and end date, above their engagements. A contact with no engagements sees it too.
- **A company's tickets** (`/account/companies/tickets/:company`). A fact strip (allowance, how tickets
  are sent, until when) and the theatre's note; On offer lists the productions with what is left of the
  allowance and Ask; Asked for lists every ask the company's contacts made, with Withdraw (waiting) or
  Cancel tickets (issued) until the performance starts, each confirmed. The ask dialog takes the
  performance, the person's name and email and how many, and says before sending whether the tickets
  go at once or wait for the box office.
- **Complimentary tickets page** (Box office). A company's ask reads "2 tickets for Sam Reid, for
  Midlands Courier"; a waiting one adds "Midlands Courier already has or has asked for 1 of its 2 for
  this production", leaving the request itself out of the count.

## Settings and abilities

| Key | Kind | Default | Bounds |
| --- | --- | --- | --- |
| `companies.comps.default-places` | integer | 2 | 0 to 50 |
| `companies.comps.remind-before` | duration | 30 days | 1 to 90 days |

| Ability | On | Notes |
| --- | --- | --- |
| `companies.comps.manage` | `companies.company` | Set up, change and end arrangements. Implies `companies.company.view`. |
| `companies.comps.ask` | `companies.company` | Held through the fact `companies.comps-contact` (CT4). |

## Stories

Built in two pull requests: slice 1 (CO-47, CO-48) added the arrangement, the point and the one migration; slice 2 (CO-49, CO-50) added the contact's page, the decision messages and the company on the Complimentary tickets page.

| Id | As | I want | So that | Rules | Slice |
| --- | --- | --- | --- | --- | --- |
| CO-47 | a press officer | to give a company an arrangement with an allowance and an end date | its contacts can ask without me | CT1 to CT3, CT10 | 1 |
| CO-48 | a contact | my ask within the allowance issued at once, and beyond it to wait | reviewers get tickets quickly and the theatre keeps control | CT5 to CT8 | 1 |
| CO-49 | a contact | to ask, follow, withdraw and cancel from My account | I need no one at the theatre to do it | CT4, CT8, CT9 | 2 |
| CO-50 | an approver | to see which company an ask is for and what it has had | I decide with the allowance in view | CT5 | 2 |

## Left out

Applying for an arrangement (a Forms outcome later), press nights, review links and coverage,
shared logins, and allowances per season or year.
