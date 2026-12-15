# 2. Data model

Twelve tables in the first release and four in the later auditions slice, all prefixed `productions_`, in Foundations' column layout. Every account column is `col.account` with `onMerge: 'alias'` (the R-34 rule core follows), so a merge rewrites nothing and lists read through the kit's account scope. Money is integer minor units with a currency. Dates a person acts on are local dates in the theatre's time zone. Nothing here is special category, and no free text is written about a person.

## Id prefixes

Checked against Foundations' index (part 4 of Foundations, "Index of id prefixes") and the prefixes declared in `layers/` on 23 November 2026. None clashes.

| Table | Prefix | Release |
| --- | --- | --- |
| positions | `ppos` | First |
| team_members | `ptm` | First |
| templates | `ptpl` | First |
| template_items | `ptpi` | First |
| tasks | `ptsk` | First |
| rights_holders | `prh` | First |
| licences | `plic` | First |
| licence_fees | `plfe` | First |
| licence_materials | `plmt` | First |
| show_reports | `pshr` | First |
| report_timings | `prtm` | First |
| report_notes | `prno` | First |
| auditions | `paud` | Later |
| audition_slots | `pasl` | Later |
| audition_signups | `pasu` | Later |
| casting_offers | `pcof` | Later |

## Team

**`productions_positions`**: realm operational; subject none.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep |  |
| `name` | text | not null, 1 to 60, unique among unarchived | public | keep | "Deputy stage manager" |
| `department_term_id` | ref `core_terms` | not null; a term of kind production (R3-07) of `core.department` | internal | keep | `col.ref`, so the vocabulary screen refuses to delete a department in use |
| `lead` | boolean | not null, default false | internal | keep | Holding it makes `productions.team-lead` hold |
| `credit_role` | text | null, 1 to 120 | public | keep | The words offered on the credit; null offers `name` |
| `credit_section_term_id` | ref `core_terms` | null; a term of core's credit section vocabulary | internal | keep | Where the offered credit sits (Cast, Creative, Crew) |
| `per_character` | boolean | not null, default false | internal | keep | True for Cast member: each team member names a character |
| `requirements` | json | not null, default [], at most 5 refs | internal | keep | core.requirement refs a holder should meet, such as training:<competency id> for the lighting desk (TR-23), stored on the position as Front of house does on duties. Matt's ruling of 24 November puts this in the first release |
| `sort` | integer | not null, default 0 | internal | keep | Order within the department |
| `archived_at` | timestamp | null | internal | keep | Archived positions stay on past teams and are not offered |

Seeded by the module's defaults, all editable: Producer (production, lead), Director (creative, lead), Assistant director, Production manager (production, lead), Stage manager (stage management, lead), Deputy stage manager, Assistant stage manager, Lighting designer, Sound designer, Set designer, Costume designer, Musical director (music), Choreographer, Technician (lighting), Cast member (cast, per character).

**`productions_team_members`**: realm members; subject `account_id`; not append-only.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep |  |
| `production_id` | ref `core_productions` | not null, on delete restrict | internal | keep |  |
| `account_id` | account, role subject, on merge alias | not null | internal | keep | Identity anonymises the account itself |
| `position_id` | ref `productions_positions` | not null, on delete restrict | internal | keep |  |
| `character_name` | text | null, 1 to 120; required when the position is per character | public | keep | "Lady Macbeth". A part, not a person's detail |
| `joined_on` | local date | not null | internal | keep |  |
| `left_on` | local date | null, not before `joined_on` | internal | keep | Leaving keeps the row: the team's history stays |
| `credit_id` | text, the id of a `core_production_credits` row (not a foreign key) | null | internal | keep | The credit Productions keeps for every current member: public when credited, hidden otherwise, so core.production-team holds. Null only until the daily job re-creates one removed in core |
| `share_contact` | boolean | not null, default false | internal | keep (a switch, never words about the person) | The person's own choice to show email and phone on the contact sheet. Only they change it |
| `added_by` | account, role actor, on merge alias | null | internal | keep | Null when added by a listener (an accepted entry, a casting offer) |
| `created_at` | timestamp | not null | internal | keep |  |

Unique on (`production_id`, `account_id`, `position_id`) where `left_on` is null: a person holds a position once at a time, and may hold two positions. Index on (`account_id`, `left_on`) for My productions and the facts.

## Tasks and milestones

**`productions_templates`**: realm operational; subject none.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep |  |
| `name` | text | not null, 1 to 80 | internal | keep | "Main house play", "Studio show", "Visiting company" |
| `description` | text | null, at most 500 | internal | keep |  |
| `default_for_kind` | text | null; one of own, visiting, hire, event; unique where not null and not archived | internal | keep | Applied automatically when a production of that kind is created or accepted |
| `archived_at` | timestamp | null | internal | keep |  |
| `created_by` | account, role actor, on merge alias | null | internal | keep |  |

**`productions_template_items`**: realm operational; subject none.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep |  |
| `template_id` | ref `productions_templates` | not null, on delete cascade | internal | keep |  |
| `kind` | text | not null; task or milestone | internal | keep |  |
| `title` | text | not null, 1 to 120 | internal | keep |  |
| `detail` | text | null, at most 1,000 | internal | keep | Guidance copied to each task made from it |
| `department_term_id` | ref `core_terms` | null | internal | keep |  |
| `owner_position_id` | ref `productions_positions` | null, on delete set null | internal | keep | Owned by whoever holds it on the production |
| `anchor` | text | not null; one of created, first-performance, last-performance | internal | keep | What the due date counts from |
| `offset_days` | integer | not null, -365 to 365 | internal | keep | Negative is before the anchor |
| `closes_when` | text | null; one reference from the list in part 3 | internal | keep | Validated against the references live when saved |
| `sort` | integer | not null, default 0 | internal | keep |  |

**`productions_tasks`**: realm operational; subject none.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep |  |
| `production_id` | ref `core_productions` | not null, on delete restrict | internal | keep |  |
| `template_item_id` | ref `productions_template_items` | null, on delete set null | internal | keep | Re-applying a template skips items already made |
| `kind` | text | not null; task or milestone | internal | keep |  |
| `title` | text | not null, 1 to 120 | internal | keep |  |
| `detail` | text | null, at most 2,000 | free text | redact | Written by people, so it may mention one |
| `department_term_id` | ref `core_terms` | null | internal | keep |  |
| `owner_position_id` | ref `productions_positions` | null | internal | keep | Owned by every current holder of the position |
| `owner_account_id` | account, role actor, on merge alias | null | internal | keep | A named owner instead of a position |
| `due_on` | local date | null | internal | keep | Recomputed from the anchor when a performance moves, unless `due_pinned` |
| `due_pinned` | boolean | not null, default false | internal | keep | Set when someone types a date; cleared when they clear it |
| `state` | text | not null, default open; one of open, done, not-needed | internal | keep |  |
| `closes_when` | text | null | internal | keep | Copied from the template item; editable |
| `closed_by_rule` | boolean | not null, default false | internal | keep | Done because another module reported it |
| `rule_source_id` | text | null | internal | keep | The call, document or licence id that closed it, so a cancelled call reopens the right milestone |
| `done_at` | timestamp | null | internal | keep |  |
| `done_by` | account, role actor, on merge alias | null | internal | keep | Null when closed by a rule |
| `not_needed_reason` | text | null, 1 to 200 | free text | redact |  |
| `from_note_id` | ref `productions_report_notes` | null | internal | keep | An action raised in a show report |
| `sort` | integer | not null, default 0 | internal | keep |  |
| `created_by` | account, role actor, on merge alias | null | internal | keep |  |
| `created_at` | timestamp | not null | internal | keep |  |

Checks: state done if and only if `done_at` is set; state not-needed if and only if `not_needed_reason` is set; at most one of `owner_position_id` and `owner_account_id`. Index on (`production_id`, `state`, `due_on`) and on (`owner_account_id`, `state`).

## Rights and licences

**`productions_rights_holders`**: realm operational; subject the licensing address (`{ email: 'licensing_email' }`).

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep |  |
| `name` | text | not null, 1 to 120 | public | keep | "Concord Theatricals", "Nick Hern Books" |
| `website` | text | null, https only | internal | keep |  |
| `licensing_email` | text | null, an email | personal | clear | Usually a shared licensing address, but may be a person's, so it is treated as one. Staff find it for a data request by searching the address |
| `note` | text | null, at most 1,000 | free text | redact |  |
| `archived_at` | timestamp | null | internal | keep |  |

**`productions_licences`**: realm operational; subject none. A production may hold several (the play, its music, a song used in a scene).

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep |  |
| `production_id` | ref `core_productions` | not null, on delete restrict | internal | keep |  |
| `work_title` | text | not null, 1 to 200 | public | keep |  |
| `authors` | text | null, at most 200 | public | keep | As printed: "Words by ... music by ..." |
| `kind` | text | not null; one of performance, music, materials-only, other | internal | keep |  |
| `rights_holder_id` | ref `productions_rights_holders` | null | internal | keep |  |
| `state` | text | not null, default to-apply; one of to-apply, applied, granted, refused, withdrawn, not-needed, held-by-company | internal | keep | Life cycle in part 3 |
| `not_needed_reason` | text | null; one of public-domain, original-work, devised, other; required when not-needed | internal | keep |  |
| `applied_on` | local date | null; required from applied | internal | keep |  |
| `decided_on` | local date | null; required for granted and refused | internal | keep |  |
| `reference` | text | null, at most 60 | internal | keep | The holder's licence number |
| `performances_licensed` | integer | null, at least 1 | internal | keep | Checked against scheduled performances (part 3) |
| `licensed_from`, `licensed_to` | local date | null; to not before from | internal | keep | Checked against performance dates |
| `capacity_limit` | integer | null, at least 1 | internal | keep | Seats per performance the licence allows; checked against capacity |
| `restrictions` | text | null, at most 2,000 | internal | keep | Changes to the script, recording, cast size. About the work, never a person |
| `billing_wording` | text | null, at most 500 | public | keep | Placed on the public production page through core's point core.production.public-lines (C-75) while the licence is secured, and offered for the programme |
| `billing_note` | text | null, at most 500 | internal | keep | Rules about the wording: "author's name at 50% of the title's size" |
| `recording` | text | not null, default no; one of no, archive-only, allowed | internal | keep |  |
| `fee_basis` | text | not null, default none; one of none, flat, per-performance, royalty, royalty-with-minimum | internal | keep |  |
| `flat_minor` | integer | null, at least 0 | internal | keep | Flat fee, or the fee per performance |
| `royalty_bp` | integer | null, 1 to 5,000 | internal | keep | Basis points: 1,000 is 10% |
| `minimum_minor` | integer | null, at least 0 | internal | keep | Per performance, for royalty-with-minimum |
| `royalty_measure` | text | null; one of box-office.gross, box-office.net, box-office.net-of-vat | internal | keep | Which figure the royalty is a share of; default net-of-vat (question 5) |
| `currency` | text | not null, ISO 4217 | internal | keep | The theatre's currency unless the holder bills in another |
| `return_due_on` | local date | null | internal | keep | Last performance plus `productions.rights.return-due-after`, editable |
| `return_due_pinned` | boolean | not null, default false | internal | keep | Set when a date is typed, so moving performances leaves it |
| `return_sent_on` | local date | null | internal | keep |  |
| `return_snapshot` | text (JSON) | null | internal | keep | Performances, tickets, the figure and the royalty, fixed when the return is marked sent |
| `created_by` | account, role actor, on merge alias | null | internal | keep |  |
| `created_at`, `updated_at` | timestamp | not null | internal | keep |  |

Checks: the fee columns match the basis (flat and per-performance need `flat_minor`; royalty needs `royalty_bp` and `royalty_measure`; royalty-with-minimum also needs `minimum_minor`); `return_snapshot` is set if and only if `return_sent_on` is.

**`productions_licence_fees`**: realm operational; subject none.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep | Budgets keys its commitment on this id |
| `licence_id` | ref `productions_licences` | not null, on delete cascade | internal | keep |  |
| `kind` | text | not null; one of deposit, advance, flat, royalty, materials-hire, other | internal | keep |  |
| `amount_minor` | integer | not null, at least 0 | internal | keep |  |
| `estimated` | boolean | not null | internal | keep | A royalty is estimated until the return is sent |
| `due_on` | local date | not null | internal | keep |  |
| `settled_on` | local date | null | internal | keep | Typed by whoever pays it. Budgets owns the payment itself |
| `withdrawn_at` | timestamp | null | internal | keep | A fee no longer owed; announced so Budgets drops its commitment |

**`productions_licence_materials`**: realm operational; subject none.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep |  |
| `licence_id` | ref `productions_licences` | not null, on delete cascade | internal | keep |  |
| `description` | text | not null, 1 to 120 | internal | keep | "Rehearsal scripts", "Full score", "Band parts" |
| `quantity` | integer | not null, at least 1 | internal | keep |  |
| `received_on` | local date | null | internal | keep |  |
| `due_back_on` | local date | null | internal | keep | Contributed to the production schedule; a reminder before |
| `returned_on` | local date | null | internal | keep |  |
| `deposit_minor` | integer | null, at least 0 | internal | keep | Shown; any money is Budgets' |

## Show reports

**`productions_show_reports`**: realm operational; subject none. One per performance.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep |  |
| `performance_id` | ref `core_performances` | not null, unique, on delete restrict | internal | keep |  |
| `production_id` | ref `core_productions` | not null | internal | keep | The performance's production, set by the service, for scoping |
| `state` | text | not null, default draft; draft or submitted | internal | keep |  |
| `summary` | text | null, at most 2,000 | internal | keep | How the show went. About the show, not a person |
| `show_stopped` | boolean | not null, default false | internal | keep | Set when a show-stop timing exists |
| `started_by` | account, role actor, on merge alias | null | internal | keep | Null when a Front of house timing started it |
| `submitted_at` | timestamp | null; set if and only if submitted | internal | keep |  |
| `submitted_by` | account, role actor, on merge alias | null | internal | keep |  |
| `snapshot` | text (JSON) | null; set at submit | internal | keep | House count and the act running times, as numbers, so the report never changes |
| `distributed_at` | timestamp | null | internal | keep |  |

Every write is claimed on the report still being a draft, so a submitted row changes only by setting `distributed_at` (as Front of house's night report; see the build notes).

**`productions_report_timings`**: realm operational; subject none.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep |  |
| `report_id` | ref `productions_show_reports` | not null, on delete restrict | internal | keep |  |
| `kind` | text | not null; one of half, quarter, five, beginners, clearance, act-up, act-down, hold-start, hold-end, show-stop, show-resume | internal | keep | The first five are written by the show call (later) |
| `act` | integer | null, 1 to 9; required for act-up and act-down | internal | keep |  |
| `at` | timestamp | not null | internal | keep |  |
| `source` | text | not null; one of typed, front-of-house, show-call | internal | keep |  |
| `front_of_house_timing_id` | text | null | internal | keep | Front of house's id, so its correction updates the prefill until someone types over it |
| `recorded_by` | account, role actor, on merge alias | null | internal | keep | Null for a prefill |

Unique on (`report_id`, `kind`, `act`) for every kind but the two hold kinds. Inserts, updates and deletes are claimed on the report still being a draft.

**`productions_report_notes`**: realm operational; subject none; append-only.

| Column | Type | Constraints | Class | On erasure | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | id | primary key | internal | keep |  |
| `report_id` | ref `productions_show_reports` | not null | internal | keep |  |
| `kind` | text | not null; note, addendum or correction | internal | keep | Before submit a note is replaced by a correction row pointing at it; after submit only addenda |
| `replaces_id` | ref `productions_report_notes` | null; required for a correction | internal | keep |  |
| `department_term_id` | ref `core_terms` | null | internal | keep | Null is a general note |
| `body` | text | not null, 1 to 2,000 | internal | keep | About the show. The screen points to "Report an incident" for anything about a person, as Front of house's night report does |
| `action` | boolean | not null, default false | internal | keep | Needs doing before the next performance; makes a task |
| `author_id` | account, role actor, on merge alias | not null | internal | keep |  |
| `created_at` | timestamp | not null | internal | keep |  |

## Later slice: auditions and casting

Specified so the names are held; built only if Matt says yes to question 2.

**`productions_auditions`** (`paud`): realm operational; subject none. `production_id`; `title` (internal, 1 to 120); `opens_at`, `closes_at`; `form_id` (ref `forms_forms`, null: the theatre's own sign-up questions through the forms slot `productions.audition-questions`); `state` one of draft, open, closed, cast; `visibility` one of members, public.

**`productions_audition_slots`** (`pasl`): realm operational; subject none. `audition_id`; `starts_at`, `ends_at`; `places` (at least 1); `space_id` (ref `core_spaces`, null; a room is booked through Spaces by the person running auditions, not by this module).

**`productions_audition_signups`** (`pasu`): realm members; subject `account_id`; retention `productions.retention.auditions`. `slot_id`; `account_id` (subject, alias); `response_id` (ref `forms_responses`, null); `state` one of booked, attended, no-show, withdrawn; `panel_note` (free text, at most 2,000, redact; seen only by holders of `productions.audition.manage` on the production).

**`productions_casting_offers`** (`pcof`): realm members; subject `account_id`. `production_id`; `account_id` (subject, alias); `position_id`; `character_name`; `state` one of offered, accepted, declined, withdrawn, lapsed; `respond_by` (timestamp); `responded_at`; `team_member_id` (ref `productions_team_members`, set on accept).

## What is deliberately not stored

- **The production's budget, spend and fee payments.** Budgets and claims. A fee's `settled_on` is a note for the producer, not a payment.
- **Documents.** The licence agreement and risk assessments are Governance's documents on the production record.
- **Box office figures.** Read through `readMeasure` when the return is drawn and copied into `return_snapshot` as numbers only when it is marked sent.
- **Contact details.** The contact sheet reads email and phone from Identity at the moment it is drawn, and only for those who share.
- **Front of house's timings.** Copied into the show report as a prefill, marked as such; Front of house's own record is untouched.
