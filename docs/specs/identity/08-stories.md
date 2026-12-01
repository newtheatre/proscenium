# 7. Stories

Forty-six stories, each with criteria a test can check. Thirty-nine are in the first release: nine needed at the gate before anything else can be built, and thirty others. Seven wait. A story is "first release" when box office or front of house cannot open safely without it.

| Group | First release | Later |
| --- | --- | --- |
| Getting in | ID-01 to ID-10 |  |
| My account | ID-11 to ID-17; the access scheme, ID-38 to ID-44 | ID-45 |
| Audience and members | ID-18 to ID-21 |  |
| Roles and permissions | ID-22 to ID-24, ID-28, ID-29 | ID-25, ID-26, ID-27 |
| People in the console | ID-30 to ID-32, ID-35, ID-37, ID-46 | ID-33, ID-34, ID-36 |

## Getting in

### ID-01 Sign in or sign up by email (first release)

As anybody, I type my address and get a link and a code, so that I need no password.

- The screen after submitting is identical whether or not an account exists for the address.
- The link works once and only within `core.sign-in.link-lifetime`; a second use shows "this link has been used" and signs nobody in.
- The code works only in the browser that asked for it, and dies after `core.sign-in.code-attempts` wrong tries.
- No account row exists until the link or code is used; an abandoned sign-up leaves only an expired token.
- With `core.sign-in.open-sign-up` off, an unknown address gets the same screen and no email.

### ID-02 Sign in with a passkey (first release)

As a returning person, I sign in with my device, so that it takes one tap.

- No address needs typing; the browser offers the passkeys it holds for the site.
- The session it creates is marked strong.
- A passkey removed from the account cannot sign in, even if the device still holds it.

### ID-03 Be offered a passkey after first signing in (first release)

- Somebody holding a privileged ability meets the offer as a screen after an email sign-in on an account with no passkey, and can skip it. Everybody else goes straight to where they were heading and finds the offer as a notice on My account's overview, there until they add a passkey or press "Not now" (Matt, 21 November 2026).
- Adding the first passkey offers recovery codes. Anyone may skip them except an Owner, who must download or copy them and tick that they are saved before the page can be left.
- Staff holding a privileged ability are told the console needs a passkey, and what to do, before they hit a refusal.

### ID-04 Sign in with Google (first release)

- The button appears only when `core.sign-in.google` is on.
- A Google account whose email Google has not verified links to nothing and signs nobody in.
- With accepted domains set, an account outside them is refused with a message naming the domains.
- An address in a managed domain cannot ask for an emailed link; the screen sends the person to the provider.

### ID-05 Buy without signing in (first release)

As an audience member, I check out as a guest, so that I am not made to register.

- Checkout finds or creates the account for the address, unclaimed, and creates no session.
- A second guest order with the same address attaches to the same account.
- Signing in later with that address claims the account, and the earlier orders are there.
- An unclaimed account can never be the actor of a request.

### ID-06 Be invited (first release)

As staff, I add a person by name and address and give them a role before they have ever signed in.

- The grant shows as "waiting for first sign-in" until they do, and counts for nothing until then.
- The invitation link works within `core.sign-in.invite-lifetime`; after that an ordinary sign-in with the same address still claims the account and the role.
- Adding an address that already has an account offers that account instead of creating a second.

### ID-07 Land where I was going (first release)

- After signing in by any method, the person arrives at the page they first asked for.
- A return address that is not a path on this site is ignored.
- A fresh re-assertion completes the action that asked for it, without the form being filled in again.

### ID-08 Recover a lost passkey (first release)

- A recovery code works once and gives a session that can do one thing: enrol a new passkey.
- A staff-issued enrolment link does the same, works once, and lapses after `core.recovery.enrolment-link-lifetime`.
- Every recovery, and every new passkey, sends a notice to all the account's verified addresses.
- Staff cannot issue an enrolment link for themselves.

### ID-09 Owner break-glass (first release)

As the person who runs the deployment, I can get an Owner back in when every Owner is locked out.

- The route answers only while the `CORE_OWNER_RECOVERY` secret is set, and only to its value.
- Using it enrols a passkey on an existing Owner account; it cannot create an Owner.
- A health check stays red while the secret is set, and the use is audited.

### ID-10 Sign-in is hard to abuse (first release)

- Requests for links are limited per address and per network address; over the limit shows the ordinary "check your email" screen and sends nothing.
- The routes that send email declare core's bot challenge; the server refuses a missing or failed one, and refuses outright, with a red health check, if the challenge secret is not set.
- Tokens are stored as hashes; a copy of the database signs nobody in.

## My account

### ID-11 Edit my details (first release)

- A person can change their name and pronouns. There is no "known as" name (Matt, 19 November 2026): it is not asked for or shown, and one already held is kept but never used as a label; it may return later with crediting.
- A change shows at once everywhere the account's label is used.

### ID-12 Manage my email addresses (first release)

- An added address does nothing until verified, and is removed after `core.sign-in.unverified-address-lifetime`.
- An address verified on another account cannot be added; the message offers the merge route and reveals nothing about the other account.
- The last verified address cannot be removed.
- Changing the audience address or the members' address sends a notice to the old one.

### ID-13 See and end my sessions (first release)

- The list shows each session's device, when it started, when it was last used, and which one is this one.
- Ending a session takes effect on its next request.
- "Sign out everywhere else" leaves only the current session.

### ID-14 Manage passkeys and recovery codes (first release)

- Adding or removing a passkey needs a fresh re-assertion.
- The only way in cannot be removed: the last passkey stays unless the account has a verified address that may receive links, or a provider link.
- Making new recovery codes ends the old set.

### ID-15 Download my data (first release)

- The download holds what every module's export contributor returns for the account, in open formats, with a readable index.
- It is ready as a link in the account, announced by email, and gone after `core.privacy.export-lifetime`.
- Asking needs a fresh re-assertion.

### ID-16 Erase my account (first release)

- The request must be confirmed from an emailed link, then waits `core.privacy.cooling-off`, during which the person can cancel.
- A module's hold (an unsettled order, an open incident) pauses it and the person is told why in plain words.
- When it runs, every personal column on every table that references the account is cleared in one batch, sessions end, and the address can be used for a new account.
- Running it twice changes nothing the second time.

### ID-17 Emergency contacts, for members (first release)

As a member, I record who to ring for me, so that the theatre can reach them if something happens.

- A person with a standing can record up to three contacts in "Member details"; a person without one finds no such screen and the server refuses the write.
- Only somebody holding `core.emergency-contact.read` over the account can read them, one person at a time, after choosing a reason; an Owner without that ability cannot.
- Every read is audited and is listed to the person with when, in what capacity and why.
- Contacts appear in no search result, list or export other than the person's own download.
- When the last standing ends, reads stop at once and the rows are deleted after `core.emergency-contacts.keep-after-standing`.

### ID-38 Apply to the access scheme (first release)

As somebody who faces barriers at the theatre, I apply once and say what would help, so that I am not asked every time I book.

- The "Apply" button on the public page `/access` opens the application form, and My account's Access scheme page is that form until the person has applied. A signed-out person signs in or signs up first and lands on the form, not on the home page.
- The form asks "What would help you?" and offers the access-needs list as square tick boxes under its headings, each naming the help with a plain description and an optional note; asks "I use a wheelchair" separately and, once ticked, whether the person would rather stay in it or move to a seat; asks "I come with an assistance dog"; asks how many companions are needed (none, one or two); and asks for no diagnosis and no upload.
- Before sending, the form says who will read the application and that the box office will use it for the person's bookings.
- Sending makes the application Submitted, emails the person a confirmation, and puts it in the reviewers' queue. A second application cannot be started while one is open.
- My account shows the application's state in plain words at every stage.
- With `core.access-scheme.enabled` off, neither button appears and the form answers as a missing page.

### ID-39 A module reads access needs for its purpose (first release)

As a module that seats, hosts or teaches people, I declare why I need access needs and read them through one service.

- A purpose is declared through `core.access-purpose` with its side, explanation, ability and the entries it uses; an undeclared purpose reads nothing.
- `accessNeedsFor` answers only when the person's application is accepted, the purpose is on for them and the actor holds the purpose's ability, and returns only the entries the purpose uses.
- A refusal looks the same whether the person never applied, is waiting, was rejected, has not shared, or the actor lacks the ability.
- Every read by staff writes an audit entry with the purpose and the record.
- With the purpose's module switched off, its reads answer nothing and the person's choice is kept.

### ID-40 Review an application (first release)

As the person who runs the access scheme, I read each application and accept it, reject it or ask for more, so that people get an answer.

- The queue lists open applications oldest first, with the person's name and how long each has waited, to a holder of `core.access-scheme.read` and nobody else; deciding needs `core.access-scheme.review`. It shows no needs until an application is opened.
- An opened application starts with where it stands and what the reviewer should do next, in plain words, then what the person is asking for (or the change they are asking for) beside what is accepted now.
- Accepting may grant fewer companions than were asked for, with a message saying why.
- Rejecting needs a message to the person. Asking for more needs a question; the person's answer returns the application to the queue.
- Each decision emails the person and shows in My account. The email names no need and says only that there is news about their application.
- A reviewer cannot open or decide their own application.
- An application waiting longer than `core.access-scheme.reply-within` is flagged in the queue and to the reviewers.
- Opening an application and each decision are audited.

### ID-41 Verify an accepted application in person (first release)

As a reviewer, I mark an application verified when I have seen evidence, so that the theatre can rely on it for free companion tickets.

- Only an accepted application can be verified. The reviewer chooses what they saw: an Access Card, another document, or that the person is known to the theatre.
- Seeing an Access Card, the reviewer compares the name and the symbols on the card with the application by eye. No card number, photograph or copy is stored.
- Verifying, and removing the mark, are audited and the person is told.
- With `core.access-scheme.companions-need-verified` on, companion tickets are offered only once verified; with it off, accepted is enough. Either way an accepted person can book with their other arrangements.
- A change the person makes to the number of companions clears the mark for the new number until it is seen again.

### ID-42 Invite somebody to apply, or apply for them (first release)

As a reviewer answering an email or a phone call, I get the person to the form or fill it in with them.

- "Invite to apply" takes a name and an address, finds or makes the account, and emails a single-use link that signs the person in and opens the form. The link lapses after `core.sign-in.invite-lifetime`; after that, signing in and pressing "Apply" does the same.
- "Apply for someone" on the queue takes a name and an address, finds or makes the account without emailing anybody, and opens the form to fill in with them; if they have applied already it opens their application instead. On an application, filling the form in for them is offered only when nothing is waiting for a decision (to answer a question, change accepted details or apply again), never while their own application is waiting.
- Filling the form in for them The application is marked as made by staff with the reviewer's name, and the person is emailed that it was made and how to correct it.
- An application made by staff is still decided by a reviewer, and not by the one who entered it when another reviewer exists.

### ID-43 Book as somebody on the scheme (first release)

As a person on the scheme, I book and my arrangements are simply there.

- Identity declares the fact `core.access-scheme`, true while the person's application is accepted, and the value `core.access-scheme:companions`, the number of companions accepted (nought while verification is required and missing). Box office names them in a ticket type's requirements through `core.requirement`.
- At checkout the person's own session reads their own entitlement, so companion tickets are offered up to their number with no staff read and no audit entry.
- At the desk, staff see the entitlement only through the box office purpose and its ability, audited.
- A person not on the scheme is not offered a ticket type that requires it, and is shown how to apply.
- Losing the scheme (rejected on review, withdrawn) does not cancel tickets already bought.

### ID-44 Change, confirm or leave (first release)

As a person on the scheme, I keep my details right and can leave.

- A change goes to the reviewers; what was accepted stays in force until it is decided.
- After `core.access-scheme.review-after` the person is asked to confirm their details are still right. Confirming resets the date; no answer after two reminders puts the application in the reviewers' queue, and it stays in force meanwhile.
- Leaving deletes the application and the sharing choices at once, after a confirmation that says bookings already made keep what they were given.
- The person can see every read of their application by staff, with when, in what capacity and for which purpose.
- An entry added to the list after the person last sent their details is pointed out once on their Access scheme page, until they choose it, send a change or say none of the new entries helps.

### ID-45 Check an Access Card with Nimbus online (later)

As a person with a Nimbus Access Card, I give my card number and name when I apply, so that the theatre need not see the card in person.

- The check goes to Nimbus's service by card number and name. It needs an agreement and a key from Nimbus and works in the United Kingdom only, so it is off until a theatre sets it up.
- A successful check marks the application verified with the method `access-card`, and can fill the ticks from the card's symbols for the person to confirm. The card number is a presented value and is not stored.
- It never replaces a reviewer's decision to accept, and people without a card apply exactly as before.

## Audience and members

### ID-18 An audience member sees nothing of the members' side (first release)

This is the eight separation rules in part 3, as one story.

- No page, menu, search result, email or error shown to a person without a standing names a members' feature.
- A members' address opened without a standing gives the same "not found" as an address that does not exist.
- The public shell's code bundle contains no members' or console screens.

### ID-19 A member has one account for everything (first release)

- The account that buys tickets is the account that holds the standing; nothing asks the person to register again.
- The members' area opens on the first request after a standing begins, with no sign-out needed.
- A member's tickets, orders and details sit in the same My account an audience member has.

### ID-20 One header that adapts (first release)

- Signed out: Sign in. Audience: My account. Member: My account and the members' area, under the name in `core.members-area.name`. Staff: those and the console.
- With `core.members-area.enabled` off, no member entry appears for anyone.

### ID-21 Losing a standing is quiet (first release)

- When the last standing ends, the members' area closes on the next request.
- Orders, tickets and account details are untouched, and the person is never signed out.

## Roles and permissions

### ID-22 Create and edit roles (first release)

- A role is a name, a set of abilities, an expiry rule and whether it opens the members' area.
- Ticking an ability ticks what it implies, and the implied ones are shown locked.
- A person can put into a role only abilities they hold themselves.
- The Owner role cannot be edited or archived.

### ID-23 Give somebody a role (first release)

- A grant names a person, a role, a scope and an end date, and records who made it.
- Nobody can grant a role to themselves, or a role holding an ability they lack at that scope.
- Changing a grant ends it and writes a new one; the history shows both.
- An ended grant stops counting on the holder's next request.

### ID-24 Roles expire (first release)

- A role with the year-end rule gives every new grant the next year end as its end date, read from core.organisation.year-end; while that is unset the rule cannot be chosen.
- An end date given for such a role is refused past the next year end, or, from `core.grants.handover-before` ahead of it, past the following one.
- The holder and the granters are told `core.grants.expiry-warning` ahead.
- Renewal is one action over a list, and each renewal is a new grant.

### ID-25 Delegate on one production (later)

- A person holding `core.grant.manage` on a production can grant there and nowhere else.
- The screen is reached from the production, not from the console's people section.

### ID-26 Map abilities to facts (later)

- Staff choose which abilities a fact carries, exactly as for a role.
- A privileged ability needs an explicit confirmation naming the fact and the ability.
- The authority ends when the fact does, with nothing to revoke.

### ID-27 See why somebody can do something (later)

- For a person and an ability, the screen names the grant, fact or ownership that allows it, or says nothing does.

### ID-28 Sensitive actions ask again (first release)

- A privileged ability is refused on a basic session with a message that says how to get a strong one.
- A privileged change outside `core.access.fresh-within` opens the re-assertion dialogue in place and then completes.
- A basic session cannot be upgraded by an emailed link.

### ID-29 The theatre always has an Owner (first release)

- Ending, disabling, merging or erasing is refused when it would leave no Owner who can sign in strongly.
- Only an Owner can grant or end Owner.
- The check is part of the write, so two Owners removing each other at once cannot both succeed.

## People in the console

### ID-30 Find and view a person (first release)

- Search by name or address returns a name and enough to tell two people apart, never contact details, to anyone with `core.account.search`.
- The account page shows identity's own facts; each module's section appears only to somebody with that module's ability.
- Opening an account page is audited.

### ID-31 Disable an account (first release)

- Disabling ends every session at once and stops new ones; nothing is deleted.
- The person sees "this account is disabled, contact the theatre" only after proving they own it.
- Staff cannot disable themselves.

### ID-32 Merge two accounts (first release)

- The screen shows both accounts side by side with what will move, and asks which one survives.
- After the merge, every reference to the old account resolves to the survivor, and a test that walks the registry proves none was missed.
- Addresses, passkeys and grants move; sessions on the old account end.
- The merge is one batch: it happens entirely or not at all.

### ID-46 Edit somebody's account (first release)

Matt, 19 November 2026: staff could merge accounts but not correct them.

- Staff with `core.account.update` change a person's name and pronouns on the person's page, with the limits of ID-11. Undo puts the previous values back. The name can be corrected but never emptied.
- Staff add an email address for a person. It is sent its link and does nothing until the link is used, as in ID-12; every verified address on the account is told that a new address was added by the theatre's staff.
- An address held by another account is refused with that account's id, and the page offers to merge the two. Staff already see both accounts, so nothing is revealed.
- Staff choose which verified address the theatre writes to (the old one is told, and Undo switches back) and remove an address, under ID-12's rules: never the one written to, never the last verified one.
- An erased or merged-away account cannot be edited. Each change is audited with the fields or the address id it touched, never the words (0011).

### ID-49 Suggest merges to staff (first release)

Matt, 26 November 2026: an account merge suggestion tool that is never automatic but suggests from the factors available.

- Staff with `core.account.merge` see pairs of living accounts that may be one person, most likely first, at most one screen of them, with how many there are in all.
- The reasons are said in words and never show the matching value: the same phone number however written (UK `+44` read as `0`); the same inbox written differently (a `+tag`, or Gmail's dots and `googlemail.com`); the same name in any order, case or accent, counting the name a person goes by; a similar name (one letter different, or the same surname and first initial); an email address that spells the other's name; the same email name at another provider. Two different phone numbers count against.
- A name alone is only "possible"; a phone number or one inbox written two ways is "very likely". A key that more than a dozen accounts share (a common name, the box office's own number) suggests nothing.
- Review opens Merge accounts with both chosen, keeping the account somebody signs in to, else the older one. Nothing is merged without that screen.
- "Not the same person" hides the pair for good, with Undo; it is audited with both ids and nothing else (0011). A merged-away or erased account is never suggested.
- A person's page shows the suggestions that include them, to the same staff, only when there are some.

### ID-33 Undo a merge (later)

- Within `core.merge.undo-window`, the moved rows listed in the merge's manifest go back, and rows made since stay with the survivor.
- After the window the old account's remaining personal data is cleared and undo is no longer offered.

### ID-34 Merge my own two accounts (later)

- A person signed in to one account proves the other by signing in to it, strongly on both if either holds a role.
- Nothing about the other account is shown before that proof.

### ID-35 Handle data requests (first release)

- Staff see every request with its state, its deadline from `core.privacy.respond-within`, and any hold with its reason.
- Staff can start a request for somebody who asked by other means, recording how identity was checked.
- A held erasure can be released only by the module that holds it clearing its own condition. Tables that may hold rows linked to no account are listed as a checklist for staff to search by hand, and a request cannot be marked complete until every line is ticked.

### ID-36 Retention sweeps (later)

- Until `core.retention.armed` is on, a sweep only reports what it would do.
- Armed, a run anonymises at most `core.retention.run-cap` accounts and never one with a hold, a role or a future ticket.
- A dormant account is warned by email twice before it is touched.

### ID-37 First-run setup makes the first Owner (first release)

- On an empty database, inside the first-run sequence that foundations owns and behind its setup code, identity's step creates one Owner, and requires a passkey and saved recovery codes before it finishes.
- Once an Owner exists the step cannot run again.
