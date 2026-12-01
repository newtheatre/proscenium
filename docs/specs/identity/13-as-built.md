# 13. As built

Where the build departs from parts 1 to 12. Written in the documentation correctness pass of 1 December 2026; the build is the reference from here on.

## Names that differ

- **The access scheme's companions** are the requirement reference `core.access-scheme:companions` (a colon, as every requirement reference has), beside `core.access-scheme:wheelchair` and `core.access-scheme:seat`. The setting `core.access-scheme.companions-need-verified` keeps its dots.
- **Asking about somebody else's access scheme** needs `core.access-profile.read`, identity's own reading ability, as the source's `checkAbility`. Box office has not declared a purpose ability such as `box-office.order.view-access-note`; when it does, that takes the place.
- **The event for an undone merge** is `core.account.merge-undone`, not `core.account.unmerged`.
- **Warnings before a grant lapses** are sent by the hourly `core.sweep-identity` (ID-24), not a daily `core.warn-grants`, and as two notifications: `core.grant-expiring` to each holder and `core.grants-expiring` to whoever can renew. There is no `core.grant.expiring` event.

## Not built

- **The unclaimed and dormant sweeps** (`core.sweep-accounts`) and their notice `core.dormant-warning`: story ID-36, which is later. Their settings (`core.retention.unclaimed-after`, `core.retention.dormant-after`, `core.retention.armed`) are declared, and the first two may be quoted on content pages, but no sweep reads them yet, so no account is anonymised for being unclaimed or dormant.
- **`core.named-by-other`**, the notice to a person whose details somebody else gave.
- **The event `core.account-email.removed`.** Removing an address is audited and announces nothing.
- **The point `core.sign-in-method`.** The sign-in methods (passkey, email link, Google, Microsoft, OIDC) are built into core; a module cannot add one.
