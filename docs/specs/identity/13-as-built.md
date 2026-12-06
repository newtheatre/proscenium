# 13. As built

Where the build departs from parts 1 to 12. Written in the documentation correctness pass of 1 December 2026; the build is the reference from here on.

## Names that differ

- **The access scheme's companions** are the requirement reference `core.access-scheme:companions` (a colon, as every requirement reference has), beside `core.access-scheme:wheelchair` and `core.access-scheme:seat`. The setting `core.access-scheme.companions-need-verified` keeps its dots.
- **Asking about somebody else's access scheme** needs `core.access-profile.read`, identity's own reading ability, as the source's `checkAbility`. Box office has not declared a purpose ability such as `box-office.order.view-access-note`; when it does, that takes the place.
- **The event for an undone merge** is `core.account.merge-undone`, not `core.account.unmerged`.
- **Warnings before a grant lapses** are sent by the hourly `core.sweep-identity` (ID-24), not a daily `core.warn-grants`, and as two notifications: `core.grant-expiring` to each holder and `core.grants-expiring` to whoever can renew. There is no `core.grant.expiring` event.

## Not built

- **The unclaimed and dormant sweeps** (`core.sweep-accounts`) and their notice `core.dormant-warning`: story ID-36, which is later. Their settings (`core.retention.unclaimed-after`, `core.retention.dormant-after`, `core.retention.armed`) are declared, and the first two may be quoted on content pages, but no sweep reads them yet, so no account is anonymised for being unclaimed or dormant. Because the privacy page tells people such accounts are removed once `core.retention.armed` is on, the setting rule `retention-sweeps-later` refuses switching it on until the sweep exists; the release that ships ID-36 drops the rule.
- **`core.named-by-other`**, the notice to a person whose details somebody else gave.
- **The event `core.account-email.removed`.** Removing an address is audited and announces nothing.
- **The point `core.sign-in-method`.** The sign-in methods (passkey, email link, Google, Microsoft, OIDC) are built into core; a module cannot add one.

## Review corrections (1 December 2026)

- **A code is matched to its own browser first.** A sign-in code was checked against the newest unused token for the address, so a link asked for from another browser (by anyone who knows the address) made the person's own code fail and spent their tries. The code now picks the token this browser asked for, and falls back to the newest only when the browser asked for none; a code from the wrong browser still fails and still counts as a try.
- **Arming the sweeps is refused** while ID-36 is not built (above, under "Not built").

## Cross-module review corrections (5 December 2026)

- **A merge waits for an erasure.** A merge is refused while either account has an erasure asked for, confirmed, held or running (`core.merge.erasure-asked`, ruling R9), so the person who asked for one account to go is never silently widened to two.
- **Erasure runs on the whole person.** A stage resolves the request's account to its survivor, so a request made before the account was merged away (from before R9) locks the account the person now signs in with, ends its sessions, and reaches every verified address across the account scope.
- **Erasure handlers see the merged-away account.** During a merge's undo window the merged-away account keeps its own name and files: the mentions handler now redacts every name in the scope from other people's messages, and the files handler discards every `core.account` file in the scope.
- **An email waiting for no account.** A notification sent to one of the person's addresses with no account (`notifyAddress`) loses its address and words at erasure, and its deliveries still to go are skipped with the reason `erased`, so a retry never sends to the erased person.
- **The erasure scan** records the name of every account in the scope, so it checks the merged-away account's name too.
- **A read for a purpose names what it is about in two fields.** `accessNeedsFor` audits the record it was read for as `aboutType` and `aboutId`. It was one `type:id` text, which the audit check refuses, so every read for Needs tonight failed and front of house left box office's needs off the board.
