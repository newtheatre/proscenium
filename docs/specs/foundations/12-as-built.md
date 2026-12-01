# 12. As built

Where the build departs from, or is narrower than, parts 1 to 11. The build is the reference from here on. This note lists the names the specification uses that the build does not have. The text above is left as written where the thing is still to come.

## Names the build does not have (1 December 2026)

Renamed in the text above, so that the specification and the build agree: `core.setting.change` is `core.settings.manage`; `core.module.view` and `core.module.switch` are one ability, `core.modules.manage`; `core.audit.retention` is `core.retention.audit`; `core.jobs.retention` is `core.jobs.keep-for`; `core.jobs.max-attempts` is `core.jobs.attempts`; `core.delete-guard` is `core.change-guard`.

- **Updates and maintenance (F-28).** `core.updates.channel`, `core.updates.apply-migrations`, `core.update.apply` and `core.maintenance.message` were not built: there is no Updates screen, Apply button or maintenance page yet. Until F-28, pending migrations are applied automatically only where `PROSCENIUM_AUTO_MIGRATE` is `1` (dev, preview and tests). Rule G1 in part 5 describes the intended behaviour.
- **Health notifications.** `core.health.notify` and `core.health.notify-after` were not built. The Health screen and the Admin overview show failing checks (`core.health.view`); no setting controls telling the Owner about one.
- **Setting and job abilities.** `core.setting.view`, `core.setting.import` and `core.job.view` were not built. `core.settings.manage` acts on the site, not on a `core.setting` record, so it cannot be granted for one module's settings alone; a module's own settings name a narrower ability of that module in `change`. `core.job.manage` exists, without `core.job.view` beneath it.
- **Credentials.** `core.credential.view` and `core.credential.change` were not built. Each credential a module declares names its own `manage` ability (for example `core.sender.manage` for `CORE_CLOUDFLARE_TOKEN`), and the route that saves a key asks for that ability.
- **Refusal for a missing secret.** `core.not-configured` was not built as one shared code. A feature that needs a `when-used` secret that is not set refuses with a code of its own.
- **Points and facts indexed in part 6.** Not built: `core.sign-in-method` (sign-in methods are the `core.sign-in.*` settings), `core.holiday-feed` (see the core domain's note), `core.notification-channel` (email and inbox are core's own; there is no point for another channel), `core.help-page` and `core.on-shift-bar` (see the interface's note), `forms.bindable`, and the forms facts `forms.submitter`, `forms.co-author` and `forms.reviewer` (see the form builder's note). `membership.verifier` is not a point: Membership ships three fixed verifiers (see Membership's note).
- **Box office consent point.** `box-office.checkout-consent` was not built; Box office declares `box-office.door-code` and `box-office.ticket-type` and no consent point.
