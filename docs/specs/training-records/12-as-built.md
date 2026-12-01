# 12. As built

Where the build departs from parts 1 to 10 of this folder. The build is the reference from here on. This is the second-round specification of the `training` module; the third round, [`docs/specs/training/`](../training/), amends it, and the build follows the third round where the two differ. The build as a whole, slice by slice, is described in Training's own [as-built note](../training/12-as-built.md). This note says which parts of this folder still describe the module and which do not, so a reader can trust what they read here. Checked against `layers/training` on 1 December 2026.

## What still holds

Read against the code, these parts describe the build as written, with the third round's additions on top:

- **Courses and versions (V1 to V8).** One version in preparation, copied steps carrying from the step they copy, `records-stand` or retraining required on publishing, the old expiry kept in `natural_expires_at` with `training.versions.retrain-grace`, sessions not yet started moving to the new version, and a retired course taking nothing new.
- **Sign-offs (S1 to S6).** `times_required`, `training.progress.complete-within`, never signing yourself off or verifying your own evidence, voiding with a reason, and one attendance mark signing off every session step of the version.
- **Awarding (A1 to A6).** The award in the same unit as the last sign-off, the steps needed by `needed_for` with `training.records.renew-grace`, renewing early from the old expiry within `training.records.renew-window`, the expiry brought forward to the earliest evidence expiry, supersession in the same batch, and a direct award never to oneself.
- **The life of a training record (L1 to L4).** Only `awarded`, `superseded` and `revoked` are written; lapsed is read from the date, and `training.sweep-records` only warns and announces.
- **Evidence (E1 to E4)**, **sessions and places (P1 to P7, P9 to P11)** and **time and switching off (T1 to T4)**, including the last place taken once, promotion from the waiting list in the same unit with `training.place-promoted`, a promoted person cancelling up to the start, and `training.session.space-taken` from `isSpaceFree`.

## Superseded by the third round

The third round's [scope](../training/02-scope.md) lists these; they are repeated here because this folder's text is left as written.

- **Competencies list routes, not courses.** `training_competency_courses` was never built. A competency has routes (`training_competency_routes`), any one of which holds it, and each route has items (`training_route_items`) that must all hold: a course, or a requirement recognised elsewhere. C1, C4 and C5 read "for every course it lists" as "for any one route, every item". The verdict still names the next session for a course not held.
- **Step and sign-off kinds.** The step kinds are `session`, `practical`, `activity`, `reading`, `lesson`, `quiz`, `certificate` and `declaration`. Reading with a knowledge check, its sign-off kind `form`, the outcome action `training.sign-off-step` and the form slot `training.knowledge-check` were withdrawn: the `quiz` step is marked by the server at once and signs off in Training's own unit. The sign-off kinds are `trainer`, `attendance`, `self`, `lesson`, `quiz`, `activity`, `evidence` and `void`; a voided sign-off is a new `void` row, so the table stays append-only.
- **Evidence kinds.** Evidence is a `certificate` or a `declaration` (experience gained elsewhere, approved by somebody else).
- **The course's delivery label** is derived from its step kinds, not set by hand.
- **Step sources (TR-28)** are first release, with Front of house's shadowed shift as the first source (TR-49).
- **Lesson video.** Lessons embed a video checked against core's `core.video.player-hosts`, or play one uploaded to Cloudflare Stream (TR-55 to TR-57); there is no `training.lessons.video-hosts`.
- **New tables** beyond part 2's twelve: `training_competency_routes`, `training_route_items`, `training_lesson_sections`, `training_lesson_progress`, `training_quiz_attempts` and `training_videos`.

## Narrower than this folder

- **P8.** A session left unmarked is the console count `training.sessions-unmarked` and the Sessions home card for its trainers and session managers. There is no notice `training.attendance-overdue`.
- **The weekly digest (TR-26, later).** `training.records.digest` is declared, but nothing reads it: there is no task `training.send-digest` and no notice `training.weekly-digest`.
- **Exports.** The job `training.build-export` was not built; the people and matrix exports are made in the request.
- **Questions at sign-up (TR-33, later).** The form slot `training.session-signup` is not built.
- **Course category and step material.** The columns `category_term_id` and `material_file_id` are stored as sent, but no screen offers the vocabulary `training.course-category` or the file slot `training.step-material`.
- **Spaces' delete guard.** No `core.delete-guard` stops a space with a published future session being deleted.

## Review corrections (1 December 2026)

Lane C's review of the module found three things in evidence, fixed and recorded in Training's as-built ("Review corrections"): an evidence file is uploaded through the kit's staged upload, so a failed send leaves no stored file behind, and a file is accepted only from the person who uploaded it (T2); one piece of evidence waiting for a step is guarded on the insert, so two sent at once leave one (T3); and the verification queue reads its rows set-wise (T4).
