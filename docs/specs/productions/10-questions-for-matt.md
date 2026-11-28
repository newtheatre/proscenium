# 9. Questions for Matt

Eight questions, all answered by Matt on 24 November through question cards. Six went as recommended. Two did not: question 6 (billing wording reaches the public page through a core slot in the first release, C-75) and question 7 (a position can require training from the first release, PD-42). The doc has been rewritten to match; the reasoning below is kept as the record.

| # | Question | Answer, 24 November |
| --- | --- | --- |
| 1 | Does the backstage board (FH-36) move from Front of house to Productions? | As recommended: yes, as the later show call |
| 2 | Who owns auditions and casting? | As recommended: Productions, as a later slice |
| 3 | Is the contact sheet opt-in per person? | As recommended: yes, off until each person shares |
| 4 | Does the whole team read show reports? | As recommended: yes by default, a setting for leads only |
| 5 | Which box office figure do royalties use by default? | As recommended: net of VAT, chosen per licence |
| 6 | How does billing wording reach the public page? | A core slot in the first release (option B, not the recommendation) |
| 7 | Can a position require training in the first release? | Yes, first release (option B, not the recommendation) |
| 8 | Does an own production need secured rights to be published? | As recommended: warn by default; refuse is a setting |

## 1. Does the backstage board move to Productions?

Front of house parked FH-36 (the half, the quarter, the five, beginners, and clearance) as later, saying it is "a second live screen with its own users". Those users are the stage manager and the company, who are Productions' people, and the times it records are the show report's.

| Option | What happens |
| --- | --- |
| A. Move it to Productions as the show call (recommended) | Stage management run it under `productions.stage-management`; the calls become show report timings; Front of house adds one "clear to start" tap, announced on its existing timing event |
| B. Keep it in Front of house | Front of house holds a stage management screen and its timings; the show report reads them by event, as it does now for curtain up |
| C. Drop it | Stage managers keep calling the half by voice and clock |

**Recommendation: A**, later (PD-36, PD-37). The Festival-ready changes thread has noted it as yours to decide, not written it in.

## 2. Who owns auditions and casting?

The catalogue listed auditions under production management, and no third-round spec took them.

| Option | What happens |
| --- | --- |
| A. Productions, later slice (recommended) | Four tables already named in part 2; an accepted offer makes a team member and credit, so casting lands where the team lives |
| B. Rehearsals | Slots sit beside calls, but casting would then write another module's team |
| C. The form builder alone | A sign-up form with review; no slots, no offers, nothing joins the team |

**Recommendation: A.** NNT runs auditions with sign-up sheets and an email, so this can wait until the rest is in use.

## 3. Is the contact sheet opt-in per person?

| Option | What happens |
| --- | --- |
| A. Opt-in per person, per production (recommended) | Names and positions always show; email and phone only once each person shares |
| B. Shown by default, opt-out | Quicker to use, but a cast member's phone number reaches thirty people unasked |
| C. No contact sheet | People swap numbers elsewhere, as now |

**Recommendation: A**, with the setting `productions.team.contact-sheet` to turn the sheet off altogether.

## 4. Does the whole team read show reports?

| Option | What happens |
| --- | --- |
| A. The whole team by default, a setting for leads and stage management only (recommended) | Matches common practice: show reports go to the company |
| B. Leads and stage management only, always | Cast never see notes about the show |

**Recommendation: A** (`productions.reports.visible-to-team`, default all-team).

## 5. Which box office figure do royalties use?

Licences usually charge a share of box office receipts after VAT, sometimes also after booking fees. Reports offers three figures through `core.measure`.

| Option | What happens |
| --- | --- |
| A. Net of VAT by default, chosen per licence (recommended) | The licence form starts at `box-office.net-of-vat`; the producer changes it to what the contract says |
| B. Gross by default | Overpays where the contract is net of VAT |
| C. Always typed by hand | Nothing to get wrong in the system, everything to get wrong by hand |

**Recommendation: A.** The figure used is shown on every return. box-office.net-of-vat comes from Box office's measures story BO-76 (Integration ruling R3-19). Integration's R3-05 records the show call and auditions and casting as later Productions slices, confirmed by Matt on 24 November.

## 6. How does billing wording reach the public page?

| Option | What happens |
| --- | --- |
| A. "Add to the description" now, a core point later (recommended) | Works with core as built; the later point (PD-43) places the wording itself |
| B. A core point in the first release | Core's production page gains a slot for module-supplied lines now; one more change for Festival-ready changes to carry |

**Recommendation: A.**

## 7. Can a position require training in the first release?

A lighting operator needs the lighting desk competency. Productions could host `core.requirement` on positions, as Front of house does on duties.

| Option | What happens |
| --- | --- |
| A. Later (recommended) | PD-42; Spaces' and Front of house's own gates already cover the rooms and shifts where training matters most |
| B. First release | Adding someone who is not trained warns, with Training's answer |

**Recommendation: A.**

## 8. Does an own production need secured rights to be published?

| Option | What happens |
| --- | --- |
| A. Warn by default, refuse as a setting (recommended) | A needed readiness line says "Rights not secured"; a theatre that wants a hard stop turns it on |
| B. Refuse by default | Safer, but stops a season launch when a licence is late and the theatre has the holder's email saying yes |

**Recommendation: A.** Visiting and hire productions are never stopped: their rights are the company's.
