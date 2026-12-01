# 12. As built

Where the build departs from, or is narrower than, parts 1 to 11. The build is the reference from here on. This note lists the names the specification uses that the build does not have. The text above is left as written where the thing is still to come.

## Names the build does not have (1 December 2026)

Renamed in the text above: the job `core.send-notification` is `core.send-notifications`; the task `core.sweep-deliveries` is `core.sweep-notifications`; `core.sweep-files` runs hourly.

- **Points.** `core.delete-guard` was not built: `core.change-guard` is the one guard, and it is asked of deletions as of any other change. `core.holiday-feed` was not built, so public holidays are not offered when closures are made. `communications.block` was not built: Communications declares only `communications.audience-source`, so Communications has no block for a production's age, effects and content warnings.
- **Jobs and tasks.** Not built: the job `core.purge-file` (the hourly `core.sweep-files` removes a deleted file's bytes and row once its restore period has passed), the weekly task `core.reconcile-files` (nothing looks for stored bytes without a row), the weekly task `core.import-holidays`, and the daily task `core.archive-seasons` (a season is archived by a person; `core.season.archived` is announced when that happens).
- **Abilities and screens.** `core.file.manage` and `core.delivery.read` were not built, nor the screens they guard: the Files library and the Delivery log and Delivery health screens of part 5. File limits are set with `core.file.configure`; delivery limits with `core.notification.configure`; the sending domain with `core.sender.manage`; webhooks, and their delivery log, with `core.webhook.manage`. The notification the text sends to holders of `core.delivery.read` has no such holders, so a permanent delivery failure is announced only as the internal event `core.delivery.failed`.
- **Settings.** Not built: `core.organisation.social-links`, `core.programme.listing-grace`, `core.programme.archive-seasons`, `core.programme.advisories-collapsed` (the Programme settings the build declares are `core.programme.doors-before`, `default-running-time`, `intervals`, `interval-length`, `turnaround`, `schedule-runs`, `run-preset`, `team-standing-after` and `credits-public`), `public-site.meta.title-pattern`, `public-site.feeds.calendar` and `public-site.data.open`. Public Site declares `archive.public`, `archive.from-year`, `listing.cancelled-visible` and `search.hidden`, with the abilities `site.configure` and `readiness.view`. The cancel reasons are the vocabulary `core.cancel-reason`, edited as a vocabulary, with no setting that names it.

## Free, just turn up (ruling R4, 1 December 2026)

- **The field.** `core_productions.free_turn_up` (migration `production-free-turn-up`), `freeTurnUp` on the production, set by "Free, just turn up" on the Details tab. A public field: changing it on a published production is announced like the others.
- **Publishing.** With no module selling tickets, the "booking" line is done by a booking link or by `freeTurnUp`, so a free festival with no Box office can publish. A published production may swap one for the other but is never left with neither (`core.production.booking-link-needed`).
- **The public page.** `PublicProduction.freeTurnUp`; where a date has no booking action, the date and the show's head say "Free, just turn up" instead of showing no button. Festival's timetable already reads a date with no answer as TT-7's "just turn up".
- **Tests.** `layers/core/tests/integration/programme.test.ts`, "takes "free, just turn up" in place of a booking link".

