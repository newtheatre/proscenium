# The interface

What the core layer gives every module's screens: three shells, five page types, a way to say what
belongs in the navigation, and the rules that keep them honest. Components are Nuxt UI v4; nothing
here is stable before 1.0.

## Shells and the guard

| Shell | Address prefix | For |
| --- | --- | --- |
| Public | anything else | the theatre's own pages (Nuxt Content) and sign-in |
| Account | `/account` | any signed-in person |
| Members' area | `/members` | people for whom the fact `core.member` is true (false until Identity declares it) |
| Console | `/console` | people holding any entry ability of a console entry |
| Admin | `/admin` | people holding the ability of at least one admin entry; it has no ability of its own, and is not found for anyone else (R-33) |
| Live mode | `/live` | people holding the ability of at least one live entry (a tile on the Tonight hub); not found for anyone else. A layout, not a shell: see "Live mode" below |

Every shell and live mode wear the brand (C-35): `app.vue` puts the brand's stylesheet (primary,
greys, radius, already shaded to reach 4.5 to 1 in light and dark) in the head of every page, so a layout
never loads it itself, and each header draws the theatre's logo, or its name when there is none, with
`BrandMark`. The heading font (`core.brand.display-font`) and the body font (`core.brand.body-font`) are
the public shell's alone: `layouts/default.vue` sets `public-shell` on `body`, `main.css` gives its `h1`
to `h3` and the header's name `--brand-display-font`, and the brand's stylesheet sets the body font on
`body.public-shell` unless it is the device's own; the other shells keep the system font.

Both choose from `shared/brand-fonts.ts`: three stacks the device already has, and fonts the site serves
itself from `layers/core/public/fonts`, each a variable font's latin and latin-ext files from Fontsource
with its SIL Open Font License beside it. `themeCss` writes the `@font-face` rules for the chosen fonts
only, so a font nobody chose is never downloaded, and no page asks another site for a font. To offer
another font, add its two files and `OFL.txt` under `public/fonts/<id>/`, an entry in `BRAND_FONTS` and
its two option labels; only fonts whose licence allows self-hosting (OFL or similar) belong there.
A browser keeps the files for a week (the `/fonts/**` route rule in `layers/core/nuxt.config.ts`), so
replace a font under a new file name rather than changing a file in place.

`/account /members /console /admin /live /book /sign-in /setup /api /files` are reserved. A page under a
shell prefix is checked before it renders by `middleware/access.global.ts`, which asks
`GET /api/core/access?path=...`. The order never varies:

1. Signed out: sent to `/sign-in?next=<address>`.
2. Signed in but not entitled to the shell, or no entry covers the address: exactly "page not found".
3. Entitled but lacking the entry's ability: a refusal that says why and what would let them through.

Hiding a link is tidiness; the guard is the enforcement, and the server's own route checks still apply.

## Saying what belongs in the navigation

A module contributes entries to the point `core.navigation` and, if it needs its own console group,
to `core.navigation-group`:

```ts
contributes: {
  'core.navigation-group': [{ id: 'gallery', icon: 'i-lucide-layout-grid', after: 'box-office' }],
  'core.navigation': [
    { id: 'gallery.list', menu: 'console', group: 'gallery', section: 'everyday',
      to: '/console/gallery/list', icon: 'i-lucide-list', ability: 'gallery.sample.view', order: 10 },
  ],
}
```

- The console's platform groups (Tonight to System) are declared by core, in a fixed order, in
  four sections: Shows, People, Building and Office (`CONSOLE_SECTIONS` in
  `shared/navigation-sections.ts`). A theatre's own group says `before` or `after` one of them and
  is then in that group's section; a group placed neither way is in Office, at the end. The sidebar
  heads the sections only when the viewer's groups fall in two or more of them.
- Admin is grouped like the console. Its six groups are declared by core with
  `menu: 'admin'` on `core.navigation-group`, in a fixed order: theatre, modules, access, email,
  connections, upkeep. Every admin entry names one of them; only the shell's Overview, `/admin`
  itself, has none.
- `section` is `everyday` or `setup`; everyday entries come first in a group.
- **Areas.** A sidebar entry is a place to work, not a table. When a module has more than five
  everyday entries in a group, or several modules' entries are one job (the books, fundraising),
  declare an area and make the entries its tabs:

  ```ts
  'core.navigation-area': [{ id: 'gallery.forms', group: 'gallery', icon: 'i-lucide-square-pen' }],
  'core.navigation': [
    { id: 'gallery.form', menu: 'console', group: 'gallery', area: 'gallery.forms', to: '/console/gallery/form', ... },
    { id: 'gallery.hand-form', menu: 'console', group: 'gallery', area: 'gallery.forms', to: '/console/gallery/hand-form', ... },
  ]
  ```

  The sidebar draws the area once, at its `order` (its first tab's without one), leading to the
  first tab the viewer may open, with its tabs' counts added up. `PageFrame` draws the tabs
  (`AreaTabs`) under the navbar at each tab's own address; a page below a tab (a record)
  draws none, and neither does an area with one tab for this viewer. Another module
  adds a tab by naming the area and its group on its own entry. Pages, addresses and abilities
  stay as they are. The area's label is `<module>.navigation.areas.<name>.label`. `areaTabs` and
  `areasOf` in `shared/navigation.ts` are the two rules; `bun run check:conformance` reports a
  module over five entries, a set-up screen in the console sidebar and a label used twice.
- **Pins (UI-49).** A person may pin any row of their console sidebar: an entry, or an area by the
  area's id. The rows are `sidebarRows` in `shared/navigation-pins.ts`, which the sidebar draws from
  too, so whatever a module declares can be pinned with nothing more. Pins are stored per account in
  `core_navigation_pins` and come with the console's menu as `pins` (the ids, filtered to rows the
  viewer may open now, in their order, at most `core.navigation.pin-limit`) and `pinLimit`.
  `PUT /api/core/navigation/pins` with `{ pins: [...] }` replaces the ordered list; it refuses an id
  that is no row of the viewer's sidebar (`core.navigation.unknown-pin`) and a list over the limit
  (`core.navigation.too-many-pins`), and leaves alone a pin the viewer cannot open now, so it returns
  with the ability or the module. `useConsolePins()` reads and changes them (`here` is the row the
  page sits under, for the header's Pin button).
- An entry shows only to someone holding one of its abilities (or any signed-in person, for an
  account entry with none). `match` widens the addresses an entry covers; a `match` ending in a slash covers only the pages beneath it, so an `unlisted` entry can give a record's own pages wider abilities than its list.
- Every page of settings gets an entry without declaring one (see "Pages of settings" in the kit
  README). A module's own page of settings is the Settings tab of its page in Admin
  (`/admin/modules/<module>`), so a module that is off takes its settings with it. No page of settings
  is made in the console: staff there open the tab from the cog. A declared page's entry sits in
  the group its `settingPages` entry names. The entry is open to anyone who may change one of its
  settings.
- **A module's page in Admin.** A module's page and its card in the catalogue may go by what an
  administrator looks for there: `core.modules.page.<module>.name` and `.description`
  (`pageNameOf` in `useModuleWords`); Core's is "Programme and people", and About names the module
  itself. Any admin entry at or below `/admin/modules/<module>` is a tab of
  that module's page (`moduleTabOf` in `shared/navigation.ts`), never a sidebar entry: its pages of
  settings, set-up screens a module puts there, Lists (generated for a module that ships a
  vocabulary, open to `core.vocabulary.manage`) and About (generated for every module, open to
  `core.modules.manage` and `core.health.view`). The tabs do not entitle anyone to Admin, so console
  staff stay out of it. `GET /api/core/modules/:id/tabs` lists the tabs the viewer may open.
  `ModuleFrame` draws the page: the list of modules on the left at 1024 pixels and wider, the
  module's toggle, and the tabs, which scroll sideways on a phone. What the module does is said on
  About, on a module that is off and on one with no other tab, not above every tab. For a week
  after a module is switched on its first tab and About carry a "Set up" card: each step names
  the job ("Check the settings", "Set up Price lists"), a screen is ticked once it has been opened
  on this device, and on a phone the card starts folded to its count ("1 of 3 done").
- **Set-up screens** (things done once or rarely) are tabs too: a module declares the entry with
  `menu: 'admin', group: 'modules', to: '/admin/modules/<module>/<screen>'` and puts the page (and
  its record pages) under `pages/admin/modules/<module>/`. The admin layout draws `ModuleFrame`
  round any page under `/admin/modules/<module>`, and `PageFrame` inside it draws an embedded
  screen (`EMBEDDED_FRAME`): a heading row with the way back, status and primary action, no panel.
  Someone who may open the tab but not Admin is sent by the guard to the console's settings window
  for that address (`decision: 'redirect'`). Redirect a moved screen's old console address in the
  layer's `nuxt.config.ts` `routeRules`.
- **The console's cog.** The cog on a console page opens the settings window for that page: the
  tabs from modules' pages in Admin (pages of settings and set-up screens, less About) that belong
  there, as far as the viewer may open them. `ShellTools` shows the cog when there are any, adding
  `?settings=<entry id>`; `GET /api/core/settings-window?for=<entry id>` lists the tabs and the
  window's name. Which tabs belong where is one rule, `settingsIn`:
  - A tab that names nowhere belongs on every console page of its own module, so a module whose
    console pages sit in one group needs nothing.
  - `settingsIn: [...]` lists console entry ids (`core.productions`) or console group ids
    (`membership`) instead. Declare it on the tab's navigation entry, on a declared page of
    settings (`settingPages.<page>.settingsIn`), or once for a whole module in its manifest (a
    module with no console pages of its own, such as membership fees, names the group it serves).
    The entry wins over the page, and the page over the module.
  - The window is named after the module when it holds only the page's module's tabs and that
    module's console pages sit in one group (Payments settings); otherwise after the page's group
    (Programme settings, Membership settings). Another module's own Settings tab is named after
    that module.
  `?settings=<module>` (an Admin address opened from the console, or settings search) is every tab of
  that module. `ModuleSettingsWindow` (in the console layout) draws the tabs in a window as wide as
  the settings cards: `?screen=<address in Admin>` names the open one, and `NuxtPage` draws that
  address's page with `EmbeddedScreens window` round it. While the window is open, the console
  layout keeps a link to a module's address in Admin, or a screen changing its own query, inside
  the window. Settings search sends console staff to `/console?settings=<module>` and
  administrators to the page in Admin.
- `GET /api/core/settings?page=<id>` gives one page's settings and `?screen=<address>` the ones a
  bespoke screen manages; each item names its `page` or `screen`. The older `?module=x` and
  `?scope=site` answer for one release, `scope` now meaning where the setting's page is.
- Labels are translated: `<module>.navigation.<name>.label` for an entry,
  `<module>.navigation.groups.<id>.label` for a group, `<module>.settings-sections.<group>` for a
  heading on the settings page. `bun run check:conformance` fails for a missing key, an unused one,
  and for any page under a shell prefix that no entry covers.

## Page types

- **PageList**: filters, sort and page live in the address; table on a laptop, cards on a phone;
  export of what is filtered; bulk actions once rows are selected. Export is a button that fetches
  the file through `$api` (`useDownload`), so a route that asks for a fresh sign-in confirms over the
  list and then saves the file under the name its Content-Disposition gives. With `export-queued`, Export sends
  the list's query to the export route by POST and says the file will follow, for an export made by a
  job and delivered through Files (the members list does this).
- **PageForm**: validates with the schema the server validates with; a panel up to six fields, a
  page beyond; a stale save shows both versions and asks which to keep; leaving with changes asks once.
  A panel closes clean (Cancel puts back what it opened with, a save keeps what was saved) and asks
  again about whatever is typed into it the next time it is open. `saved-action`, given what was saved,
  names the next step the saved toast offers (`{ label, to, icon }`): "Print 3 labels" after adding kit.
  It is three parts: `FormFrame` (the page or panel, the refusal or summary, the save bar and the leave guard), `PageFormField` (one field's
  control by its kind) and PageForm itself (the values, the draft, the conflict and the save).
- **FormFrame** on its own, for a form PageForm cannot lay out (a table of inputs, a field that needs a
  picker of its own): put your `UForm` in its slot with `:id="formId"` and `@error="onError"` from the
  slot's props, and pass `submit-label`, `dirty`, `:submitting="form?.loading"` (`useFormRef`) and the
  save's `refusal`. It draws the "Please check" summary on a page (client and server problems, linked to
  each field by its label), the Cancel and Save bar in view at the foot, and asks once before leaving.
- **PageSettings**: the generated page for a module's settings, one section at a time with a stated
  summary, a Reset to default, who may change each (said only to someone who may not), and a tag where a content page quotes it.
- **KeysCard**: the keys a page manages, by name, as one section: where each comes from now
  (saved here, saved for the whole site, or not set); a set key's field shows dots between its prefix and last
  four characters (`sk_live_••••4242`) until Replace opens it; Remove; and Save
  keys, which asks the person to confirm it is them. **PageSettings** draws its default slot beneath
  the settings, so a settings page puts its KeysCard there. See the kit's "Secrets and keys".
- **PageSteps**: a guided flow with Back, a summary that names the act, and progress kept on the device.
- **PageFrame**, **DataBoundary**, **EmptyState**, **PageFailed**, **RefusalPanel**, **StatusBadge**:
  one title per page, load and fail states, refusals shown from the standard body.

Every page type sits in **PageFrame**, and a page that fits none of them uses it directly. In the
console it is the page's own dashboard panel: the title in the top bar, with the search button and
account menu (**ShellTools**) beside it; elsewhere it is a page header in a container. Its slots are
the same in both: `status` beside the title, `primary` for the page's main action, `toolbar` for
filters under the top bar, the default slot for the body and `footer` for the buttons that act on
the whole page, which stay in view while the body scrolls. In the console the body is a region named
for the page that takes keyboard focus, so a page with no control in it still scrolls from the
keyboard (axe's `scrollable-region-focusable`); a page needs to add nothing for it. `width` is
`reading`, `standard` or `full`.
On a phone a page below another shows its parent's name above its own title (the last entry of `trail`),
so "Responses" says whose. The console body scrolls inside its own padding: something that sticks to
the top of it uses `top-0`, not `top-4`.

Inside a page, **PageSection** is a titled card (`title`, `description`, and `actions` and `footer`
slots; `bare` draws the heading over content that brings its own cards, with no card around it) and **RecordList** with **RecordListItem** (`to`, `icon`, `name`, `description`, `muted`) is a
bordered list of records. Use these two for headings and lists; do not hand-build either. A row's `below` slot
holds what belongs under it (a short form, a detail). A row that is a link takes a second link or a
button in its `trailing` slot, which is drawn beside the link and never inside it; `label` gives the
link a fuller accessible name than its visible words; `align="start"` keeps what the row ends with level
with the name when the description runs to several lines. On a narrow screen what the row ends with
(a badge, a count) wraps under the name, but a `RowActions` in it stays on the first line, at the end. A row with `@select` and no `to` is a
button, for a list of choices on one screen (who holds a pass, which of several matches): it takes
nothing interactive in its default slot, as a link does not. A RecordList (or SortableList) that is
all of a PageSection is flush without saying so: the card is its frame, and it meets the card's edges.
A list with words, an alert or a divider beside it in the card takes `flush` itself: it reaches the
card's sides, and its top or bottom only where it is the first or last thing in the card, so a line or
an alert above it keeps its gap; current rows, then a `CollapsibleDivider` with the retired ones as a second flush list,
sit in one card. Rows in headed groups inside one card (a team by department, warnings by kind) are
one **RecordListGroup** (`title`) each: a small heading, then a flush list it names, with no wrapper
between them and the card. **FactStrip** (`facts: { label, value, to?, tone? }[]`) is the
row of figures on a record's summary and on a screen's totals; its columns follow the width of what
holds it, and a long value takes two columns. A fact with `tone` (`warning` or `error`) is one that
needs someone: its value is coloured, marked with a shape and read out as needing attention. **FieldGroup** (`title`, `description`, `first`) is a
titled group of fields inside one form or card: a real heading, with a rule above every group but the
first, and an `actions` slot beside the heading. **FilterPanel** (`count`, `v-model:open`, `clear`) is the Filters button for a screen that is not
a PageList: a popover on a laptop, a drawer on a phone, ending in "Clear all" and "Done", with the
screen's own fields in its slot. **TabStrip** wraps a row of tabs that scrolls sideways and fades the
edge that has more. **EmptyState** takes one `action` (`label`, `to` or `onClick`, `icon`) for the usual
single button, or the `actions` slot for more. While something is being made to fill it (an export,
a first sync) it takes `working`: the icon spins and the state is announced. The action is solid primary unless it says otherwise:
`color: 'neutral', variant: 'outline'` for a quieter one (where the page's primary action already sits
in its header), `external` for an address outside the app's pages (sign-in, a file), and an `onClick`
that returns a promise keeps the button spinning.

A first load that fails shows the reason and "Try again"; when the answer is one a retry cannot change
(not found, not allowed, gone) it shows the way back instead: the page's parent, or the address one step up.
A page whose only content is one record does the same: it wraps the record in `DataBoundary` (or
shows `PageFailed` from the load's `error`) rather than throwing `createError` from a failed load,
which turns a dropped connection into a full-page "not found".

A list the user puts in order is a **SortableList** of **SortableRow** (`id`, `index`, and RecordListItem's props), built on
`@dnd-kit/vue`. A row's handle is the element with `data-drag-handle` in its `leading` slot; the list emits
`reorder({ id, from, to })` and the page reorders its own array. It is flush when it is all of a PageSection, and takes `flush` beside other content, as RecordList does. Every slot of the item passes through, so a row
can hold an inline rename in `name` or a short form in `below`: only the handle drags. Dragging has its own keyboard (Space, arrows, Space), and
Up and Down on a handle step its row one place through the same `reorder` (awaited, so a move that saves
keeps the handle focused until it is saved); a page writes no key handler of its own for this. A handler a
page already has, which calls `preventDefault`, is left to do it. Give Move up and Move down in the row's menu too.

`bun run check:conformance` holds screens to this ("Screens are built from the kit"): no raw `<form>`
(use `UForm` or `PageForm`), no `w-full` on a form control (controls already fill their field), no
hand-built bordered list, no native date or time input, no date formatted by hand, no form without
`novalidate`, and no native `required` on a control. It also refuses:

- `loading-auto` on a button outside its form (`form="…"`), which never spins: use `useFormRef`;
- a `UInputNumber` outside the kit's fields: use `FieldNumber` (or `FieldMoney`, `DurationInput`);
- `'en-GB'` named in an `Intl` call, a `toLocale…String` call or `locale="en-GB"` anywhere in an
  app outside `useDates` and `useMoneyText`: use those, which follow `core.locale.language`;
- `new Date().toISOString().slice(0, 10)`, which is yesterday in the small hours of a British summer:
  use `useDates().today()`, the theatre's day;
- `uqr` imported outside `QrCode`;
- a coloured accent bar down the side of a card (a thick `border-s-*` or `border-l-*` in a colour): draw a
  plain bordered card and say what matters in words or a badge;
- `useSeoMeta` with a title in English rather than through `t()`;
- an `EmptyState` whose `actions` slot is one plain button (label, icon, `to`, a click): pass `action`;
- a `USeparator` followed by a heading: use `FieldGroup`;
- a hand-written `sticky` with a `top-` offset in a console or Admin page: use `sticky-panel` or `sticky-bar`.
- a `UTable` or `TableOrList` on a page of `width="reading"`, too narrow for its columns;
- a control (`UButton`, `RowActions`, `UCheckbox`, a link and the like) inside a `RecordListItem` or
  `SortableRow` that is itself a link or a button (`to` or `@select`), in its default, `leading`, `name`
  or `description` slot: put it in `#trailing`, which sits beside the row's link, or make the row plain;
- `flush` on a `RecordList` or `SortableList` that is a `PageSection`'s only content (it is flush already);
- a `USkeleton` with no `aria-hidden` on it or on what holds it: a screen reader would read out shapes.

The last three read the template as a tree of tags (`scripts/checks/template.ts`).

The Translations check also refuses a key written out in `t('…')` that no catalogue holds (or holds
only as `.one` and `.other`), which a screen would show raw.

A page carries only the words it shows. The server notes the module of every key it renders (the
part before the first dot, which is always the module whose catalogue holds it) and lists them in
the payload; the browser fetches those catalogues before it hydrates and every other one once the
page is up, and a move to another page waits for them. Words a screen shows only after that, such
as a dialog's, need nothing extra.

## Checking a form

A form is checked by its schema, never by the browser, so every problem shows beside its field in the
app's words, and says what the server would say for the same value.

- **Every `UForm` carries `novalidate`.** Keep `type="email"` and `type="url"` on inputs for the
  keyboard they bring up; `novalidate` stops the browser's own bubble. `required` goes on the
  `UFormField` (it draws the mark), never on the control.
- **Pass the route's schema** (`:schema`), imported from the module's `server/input.ts` or a
  `shared/` file, which must not import server code. A form that holds `''` for an empty field where
  the route takes `null` wraps it: `blankAsNull(productionPatch)` (`shared/validation.ts`).
- **Name each `UFormField`** with the body's key (`name="externalBookingUrl"`), so the schema's
  message, and the server's, land on it.
- **Show what the server refuses beside the field.** On a failed save,
  `form.value?.setErrors(fieldErrors(refusal))` (`useRefusal()`); `RefusalNotice` keeps the summary.
  `PageForm` and `FormFrame` do this summary themselves. A field's problem is a catalogue key or a sentence; anything
  else (a bare code such as `invalid`, or a key with no message) shows the refusal's reason instead.
- **An error goes as the field is put right.** `app.vue` wraps every page in a `UTheme` that turns on
  `eagerValidation` for every `UFormField`, so a field is checked again as it is typed in, not only
  once it loses focus. Otherwise the first press of the submit button blurs the field, its error line
  goes, the button moves from under the pointer and that press does nothing. A form that sets its own
  `validate-on` keeps `'input'` in it (`PageForm` does).
- **Field errors always; a summary only on a long form.** Every problem shows beside its field. A
  form long enough to be a page adds a "Please check" summary at the top that links to each; a short
  form in a panel or a dialogue shows the field errors alone.
- **Submit verbs.** A record with a page of its own is made with "Create <thing>" (Create production,
  Create venue, Create role); something added to a list is "Add <thing>" (Add season, Add space, Add
  closure). Its toast says "<Thing> added", with Undo where the act can be reversed.
- **A Save outside its form.** A dialogue's footer button submits with `form="<id>"`, beyond the
  form's reach, so `loading-auto` cannot see the submit. Give the form a ref with `useFormRef`
  (`const venueForm = useFormRef('venueForm')`, `ref="venueForm"` on the `UForm`) and pass
  `:loading="venueForm?.loading"`: it is true while the form validates and its `@submit` runs, so the
  handler must return its promise. The same ref's `setErrors` puts the server's refusals on the fields.
- **Do not disable the save button until the form is valid.** Let it be pressed and say what is
  missing. A form with no schema of its own names what it needs with `needs()`:
  `:validate="() => needs({ name: form.name, note: paid ? form.note : true })"`, each key the
  `name` of its `UFormField`; `true` stands for a field not needed just now. Disable a button only
  for something no field can fix (a lookup still loading, a till locked).
- **Messages** come from `core.form.invalid.*` (`i18n/en-GB/validation.json`), installed for every
  schema on both the app and the server, so zod's own wording ("Too small: expected string to have
  >=1 characters") never reaches a person. A message a schema writes itself still wins.

`useConfirm` asks once, naming the act and what it costs; `useUndo` is preferred wherever an act
can be reversed. `useUndo().offer(message, undo)` is the success toast with an Undo button for ten
seconds: `undo` does the reverse act (move a record back to the state it was in, patch the old
values back, delete what was just added, add again what was just deleted), then the toast says
Undone, or why it could not be. Use it in place of a plain success toast wherever the reverse act
exists; Seasons is the worked example. `useUndo().act({ run, done, undo?, refresh?, refused? })`
is the whole of it: it runs the act, refreshes, says done with Undo (Undo refreshes too), and puts a
refusal in `refused` for the screen's `RefusalNotice`, or in a toast without one; it never throws. Browser `alert`, `confirm` and `prompt` are a lint error.

**A sign-in that is not strong enough.** An ability that needs a strong sign-in refuses a basic one
with one of two codes, both 403: `core.access.needs-strong-sign-in` when the account has a passkey
(or an accepted authenticator app) that was not used, and `core.access.two-step-not-set-up` when it
has neither. `$api` confirms the first in place and sends the request again. The second cannot be
confirmed: an act opens a dialogue that says "This needs two-step sign-in" with "Set it up", and
`RefusalNotice`, `RefusalPanel` and `DataBoundary` show the same link (`refusalAction(refusal)`, to
Sign-in in My account), so a screen needs nothing of its own. A route that makes its own check with
`can()` and refuses `core.access.denied` is answered with the sign-in refusal when that was what
stood in the way, so do not word "no permission" yourself for it. In the console and Admin
`StrongerSignInNotice` (drawn by PageFrame) tells someone in this position before they try, from the
viewer's `strongerSignIn` (`set-up` or `confirm`); `/api/core/me` carries the same field.

A short list that needs a search only now and then takes `SearchToggle` beside its primary action:
an icon that opens into a search box. Bind its `v-model:open` and, while it is open, give the
primary button `:ui="{ label: open ? 'max-sm:sr-only' : '' }"`, so on a phone the button drops to
its icon and both stay on one row. Archived or finished records go below the others under a
`CollapsibleDivider` (label and count, closed until opened), so the list shows what is current.
Keep the words in the address with `useSearchInAddress()` (`search` for the box's `v-model`,
`searching` for its `open`, and `clearSearch`), and when nothing matches show `NoMatches` with the
module's own sentence ("No company matches “Arden”.") and `@clear="clearSearch"`; it offers "Clear
the search", or "Clear the filters" with `filtered`. A filter, tab or view a page keeps in the
address itself is `useQueryParam(key, { fallback, allowed })`: the fallback leaves the key out of
the address and a value not in `allowed` reads as the fallback. Its type is the union `allowed`
names, or any string without it (a fallback of `''` does not narrow it). A list built with `PageList` already
keeps all of these.

## Calling the API, layouts and moving between pages

- **Requests** go through the app's own fetch, never the global `$fetch`: `useAPI(path, options)` for
  data a screen loads (it is `useFetch` with the same options) and `useNuxtApp().$api(path, options)`
  for an act. A request the server refuses with "confirm it is you" opens the dialogue in place and is
  sent again once the person confirms, so a screen writes nothing for that.
- **Uploads** to a module's own file route go through `useFileUploads(url, notAdded)`: `upload(event)`
  sends each file chosen in a file input as the body, with its name in the query, keeps going past a
  refusal and holds the last one, worded by `notAdded`, in `problem`. Budgets' receipts and a grant's
  files use it.
- **Layouts** follow the address: a page under `/console` or `/members` gets that shell's layout with
  no `definePageMeta`. A page that names a layout itself keeps it.
- **Focus** moves to `main#main` after a navigation to another page, and stays where it is when only
  the query changes. Every layout keeps `<main id="main" tabindex="-1">` for this and for the skip link.
- **Titles**: a page sets its own title (PageFrame does it from `title`); the theatre's name is added
  to every one in `app.vue`. A change that is not a navigation, such as a list's new count after a
  filter, is announced with `useAnnouncer()`.
- **Plain functions** live in `app/utils/` (`translate`, `toRefusal`, `callIdentity`, `isCurrent`) and
  are auto-imported; `app/composables/` holds only `use…` composables.
- **A value kept on the device** goes through `deviceKept<T>(key, { tab?, text? })`
  (`app/utils/device-kept.ts`), which answers `read()`, `look()` and `keep(value | null)`. A browser
  that refuses storage, or holds something unreadable, never throws: the value is simply not kept, and
  `look()` says `undefined` for a caller that must not take that as nothing. `tab` keeps it for the tab
  only. The till's place, kept sale, link and outlet, and the bar's basket, use it; reach for it
  before `localStorage` in a new screen.

## Finding things: the command palette and settings search

Ctrl or Cmd K (or the Search button in the console's top bar) opens the command palette. It works by
keyboard alone and offers only what the viewer may reach: the screens in their navigation, the quick
actions and record types they hold the ability for, and the settings on pages they may open. It asks
the server for actions and sources when it is first opened, not on every page.

- `core.quick-action` (data point): `{ id, to, icon, ability, keywords? }`. The label is
  `<module>.quick-actions.<name>.label`; `keywords` is a translation key of extra search words.
- `core.search-source` (data point): `{ id, record, ability, route, shells }`. `route` is an `/api/`
  route taking `?q=` and returning `{ ids: string[] }`; the palette resolves the ids to titles and
  addresses through that type's `core.record-resolver`, so every kind of record looks the same. The
  type's name is `<module>.records.<name>`, singular ("Gift"). A module may name any record kind it
  declares the same way, which the audit log and Fact pins use too.
- Settings search (UI-15) sits above every generated settings page and in the palette. Every word
  typed must appear in a setting's label or help text; label matches come first; a result opens the
  page with the setting highlighted (`?setting=<key>`). Settings on pages the viewer may not open,
  sensitive settings and settings of modules that are off are never listed.

## Members' area, My account and counts

- **Members' area** (`/members`, layout `members.vue`): a top bar of sections on a laptop; below 640
  pixels a bottom bar of the first four plus More. Its entries are `core.navigation` entries with
  `menu: 'members'`. With `core.members-area.enabled` off, or for anyone for whom the fact
  `core.member` is not true, every `/members` address answers "not found". The name shown is
  `core.members-area.name`. The home shows only the cards modules put on it; the bar is the way to
  each section, so the home repeats none of them. It is a `PageHome`: the cards in bands by urgency,
  and with no card it says nothing needs the person and offers up to three of their quick actions.
- **My account** (`/account`): the same pages for everyone signed in. On a laptop every account page
  sits beside the account's menu (`AccountNavigation`, drawn by `PageFrame` for any address under
  `/account`): an Overview, then the `core.navigation` entries with `menu: 'account'` in two groups,
  `group: 'theatre'` (the person's life at the theatre, and the default) and `group: 'account'` (the
  account's upkeep), in that order (`ACCOUNT_GROUP_ORDER`). An entry may name an `attention` count:
  above zero the entry carries a warning badge on every account page. A page's trail back to My
  account shows only on a phone, where the menu is folded away.
- **The overview** greets the person, then shows what needs them, then their life at the theatre
  as cards. What needs them comes from `core.account-notice` (a code point; each source's
  `notices(actor)` returns notices with a tone, an icon, title and description by translation key
  with `params`, and an optional `to` with an `action` label; a source that fails is left out).
  The cards are `core.account-section` contributions (`target`, `side`, `ability`, `component`,
  `order`, optional `to`, `icon`, `count`, `hideEmpty`): the `component` is the file name of a
  component in the module's `app/account-sections/` folder; it receives `headingId` and draws itself
  with the kit's `AccountCard` (title, a one-line description of how it stands, an optional status
  word, the way in). Below the cards the overview lists, by group, every account entry no card
  already leads to, on a laptop as on a phone (where it stands in for the folded-away menu). A
  module that is off leaves nothing behind.
- **Counts**: a module registers one through `core.count` (a code point; the contribution's `value(actor)`
  returns a number; a count that fails reads as zero). An entry or section names it with `count`, and
  with `hideEmpty` it is left out while the count is zero. The address of a hidden entry still opens.
  Passes (no pass held) and Notifications (no kind of message to choose) are hidden this way.
- **Colour mode**: `core.appearance.default` is what a first-time visitor sees; a person's own choice
  from the menu is kept; `let-people-choose` off removes the choice; `public-dark` off keeps the public
  pages light. The mode is kept in a cookie and decided on the server before the page renders
  (`server/middleware/appearance.ts`, `middleware/appearance.global.ts`), so no page is drawn in one
  mode and corrected to another. A navigation that is stopped (Go back on a leave question, a page
  fenced off in practice) keeps the mode of the page the person stays on (`plugins/appearance-kept.client.ts`).

## Record pages and home pages

- **`PageRecord`** (UI-12): `title`, `status` (always a word; its `state` key picks the colour), an optional `secondary` badge beside it
  for a lesser state (where a proposal is in its form's stages), one `primary` action (with
  `loading` while its press is worked on), an `actions` menu (destructive last), a `summary` strip of four to six facts
  (a fact that needs someone takes FactStrip's `tone`), the record's `record-type`
  and `record-id`, and the owner's own `tabs` with their contents in the slots `tab-<id>`. Other modules'
  tabs come from `core.record-tab` (`{ id, record, ability, component, order, count?, within?, replaces? }`): a component in
  the module's `app/record-tabs/` folder that receives `recordId` and nothing else, labelled by
  `<module>.record-tabs.<name>.label`. A tab the viewer may not open, or of a module that is off, is
  absent. A contribution with `within: '<owner tab id>'` is not a tab of its own but a section of that
  tab (UI-46): a `PageSection bare` headed by its label, beneath the owner's slot, in `order`. An owner
  tab may take `sectionsOnly` (it holds nothing of its own and is absent when no section in it is open
  to the viewer) and `labelWithSections` (its label while it holds one, "Dates and tickets"). A
  `within` naming a tab the page lacks leaves the contribution a tab, and `?tab=` naming a contribution
  now drawn as a section opens the tab holding it. A contribution with `replaces: '<owner tab id>'` is
  drawn in that tab's place under its own id and label, and the owner's slot for it is not drawn (UI-47):
  Productions' People tab stands in for a production's Credits this way, so the owner's tab is back
  whenever the contribution is absent. Only the first contribution to name a tab takes it, sections
  `within` the tab are drawn beneath the one that replaced it, and `?tab=` naming the replaced tab opens
  the contribution. The rule is `arrangeRecordTabs` and `tabHolding` in
  `layers/core/shared/record-tabs.ts`. Productions' members workspace takes tabs the same way from `productions.workspace-tab`,
  with the component in the module's `app/workspace-tabs/` folder receiving `productionId`. The history panel reads the record's audit entries through `GET /api/core/history`, which
  needs the ability `core.history.view`; while it loads the panel shows the timeline's shape, and a
  failed load says so with Try again (a refusal says the history is not available to you). Two or more
  changes by the system in a row fold into one line, "The system made 8 changes", which opens to list
  them, so a person's change is not buried among the follow-on work (`RecordHistory`). The
  `notice` slot sits under the summary and above the tabs, whichever is open: the place for what the
  whole record must hear, such as a `RefusalNotice` for its primary action. While the record is still
  being read, `loading` keeps the frame, title and trail (pass what the page already knows, such as
  the name from the list it came from) with a skeleton for the strip and the tabs, so the page does
  not go blank inside a `DataBoundary`; a failed first load is still the page's `PageFailed`.
  The history panel is the record's one history. A module that keeps a history of its own that is not
  the audit trail (stock movements, a document's versions) gives it a tab named for what it lists
  ("Movements", "Versions"), never "History", so a record does not offer two things called History. A notice
  whose content renders nothing leaves no gap, so the slot can hold a notice behind a `v-if`.
- **Tabs, one style per level.** Tabs that divide a page (a record's tabs, a module's page in Admin,
  the settings window, a list's views) are `UTabs` with `variant="link"`: underlined, each label in
  full, scrolling sideways when they do not fit rather than truncating. Filled pills are for a control
  inside a part of a page (a till's panels), never for a page's own tabs. On a phone a record's name
  takes a line of its own under the console's bar (`PageFrame`'s `longTitle`).
- **Width and hydration.** The server cannot know the width, so markup chosen by width is drawn both
  ways and picked with CSS (`lg:hidden`, `max-lg:hidden`). Where it cannot be, `useScreenQuery` answers
  false until the page has hydrated, so the browser's first render matches the server's.
- **`PageHome`** (UI-16): a queue. Cards come from `core.home-card` (`{ id, home, ability, component,
  urgency, count? }`), components in the module's `app/home-cards/` folder that receive `count`. They
  sort overdue, today, information; a card whose count is zero is absent. A card is `HomeCardLink`
  (its sentence, an optional `description` and `icon`, and the button to its page), with
  `HomeCardList` in its slot when it names a few records (the three soonest, each a link). With nothing waiting the page
  says so and offers up to three of the viewer's quick actions. The members', Tonight and Admin homes
  use it. A home that could not be read shows the reason and Try again (`PageFailed`), never "nothing
  is waiting"; `ConsoleHome` does the same.
- **Shell tools.** A button a module puts in a shell's top bar beside the others (the console's
  bar, the members' bar, a Live page's strip) is a `core.shell-tool` contribution (`{ id, component,
  shells, ability?, shellsSetting? }`): a component in the module's `app/shell-tools/` folder that
  receives `shell`. `navigationFor` returns the tools for the shell asked about, and `ShellToolButtons`
  draws them. `shellsSetting` names a list setting that narrows `shells` on a site. Governance's Send
  feedback is one. `useRecentFailures()` keeps the last ten requests `$api` saw fail (method, path
  without its query, status, time) in the page's state, for a tool such as feedback to send on.
- **`ConsoleHome`** (UI-16): the console's home. Top to bottom: the queue (`HomeCards` with `list`: one list headed
  "Waiting for you" whose rows are the cards, only when something is waiting, with no empty panel otherwise); up to six of the viewer's quick actions
  (`core.quick-action`, by `order`); then a grid of headline figures from `core.home-figure`. A figure
  is code (`server/points/home-figure.ts`): a `label`, an `ability` held anywhere on the site, an
  `order`, a `size` (`small` one cell, `wide` two side by side, `tall` two stacked) and a `read(actor)`
  that answers `{ value, unit?, detail?, chart? }`. A `unit` that is a currency code makes the value
  money in minor units; `percent` a whole percentage. A chart is `bar`, `line` or `area` over rows
  named by `date`, `month`, `at` or `label`, drawn by `ChartFigure` (quiet: the tile's words name it),
  or `meters`, a list of rows each a share of its own `max`. A figure that takes longer than two
  seconds or throws is left out, and a module that is off adds none, so an install without the bar
  shows no bar tile. A chart whose every value is nought is not drawn: the figure already says so. The empty state shows only when there is nothing at all to put on the page.

## Dates, times and money

One language and one time zone, set once: `UApp` takes its `locale` from `core.locale.language`
(`useUiLocale()`), so Nuxt UI's date and time controls read day first on a 24-hour clock for `en-GB`.
British English is built in; Nuxt UI's other languages are fetched only when the theatre's language
is another one, so they stay out of every page's JavaScript. Import `en_gb` from its own file, never
from the `@nuxt/ui/locale` barrel, which would put all 66 languages back in.

- **Text**: `useDates()` gives `day`, `dayLong`, `dayNamed`, `dateTime`, `time` and `range`. An instant
  (milliseconds) is shown in the theatre's time zone, whatever the viewer's; a calendar date
  (`2027-09-01`) is never shifted. `today()` is the theatre's day now. A local date and time stored with no zone (`2027-07-01T19:30`)
  goes through `dateTimeLocal`, which shows it as written. `timeSpan(from, to)` names the hours of one
  sitting ("19:30 to 22:00"). A week starts on the theatre's first day (`core.organisation.week-start`):
  `weekStart` is that day counted from Sunday as 0, and `weekOf(date)` is the first day of the week that
  holds a calendar date. `addDays(date, days)` counts calendar days on (or back), across months and
  years, so a default window is `today()` to `addDays(today(), n)`. Do not call `Intl.DateTimeFormat`
  in a screen, or count back to a Monday or on by days by hand.
- **Now**: a countdown or a "starts in" line reads `useClock(every)`, which is null on the server and
  until the screen is mounted, then the time in milliseconds, refreshed every `every` (a minute by
  default). Reading `Date.now()` in setup draws one time on the server and another in the browser.
- **Fields**: `FieldDate` (takes and gives `2027-09-01`), `FieldDateRange` (`{ start, end }`),
  `FieldDateTime` (an instant in milliseconds, entered in the theatre's time zone, which the field
  names when the viewer is somewhere else) and `FieldMoney` (the currency's minor unit, typed in its
  major unit). The date fields take `min`, `max` and `unavailable`, a function given a day. Do not use
  `type="date"` or `type="datetime-local"`: a native picker ignores the locale and works in the
  viewer's zone.
- `PageForm` has the kinds `date`, `daterange`, `datetime` and `money` for them.
- **Money as text**: `useMoneyText()` gives `money(minor, currency, options?)` in the theatre's
  language and `isCurrency(unit)` for a figure whose unit may be a currency. Finance's `useMoney`
  adds the site's own currency on top.

### Small parts

- `IconButton`: a button that is only an icon. Its one `label` is the accessible name and a tooltip,
  so a person with a pointer is told what the arrow or the bin does. `bun run check:conformance`
  refuses an icon-only `UButton`.
- `CopyField`: something to copy, such as an invitation link or the redirect address another service
  asks for: the `value` in a read-only box that selects itself when focused, and Copy, which says
  Copied for a moment (and tells a screen reader) or, where the browser refuses, says to copy it by
  hand. Inside a `UFormField` the box takes the field's label; otherwise `label` names it. `mono`
  sets a code or an address in a fixed-width face; `copy-label` words the button ("Copy link").
  Do not write `navigator.clipboard` and a "Copied" flag by hand for this.
- `RowActions`: the ellipsis menu a row or a record ends with. It takes `items` and a `label`
  ("Actions for Hamlet") and draws nothing when there are no items. An item that cannot be chosen
  now stays in the menu with a `reason` ("It is taken, so it cannot be deleted."): it is disabled and
  the reason is drawn under its label, so the person is told why rather than finding it missing.
- **A link to a page the person may not open.** Offer it only where it will open:
  `useViewer().opens('/admin/vocabularies/…')` answers from the navigation entries the server gave the
  person (an entry's own page and those below it; a shell's home covers only itself). No component tests
  a role or an ability in the browser.
- **Right-click menus.** A row's right-click menu is its ellipsis menu, never a second list: a
  `RowActions` inside a `RecordListItem` (or a `SortableRow`) tells the row its items, and the row
  offers the same ones on a right click, followed by "Open in a new tab" where the row is a link.
  `PageList` does the same for its table rows from `row-actions` and `row-to`. A row with no actions
  has no menu of ours, so the browser's own shows; so do a table's headings, and a touch screen,
  where a long press stays the browser's. The ellipsis button stays: the right click is an extra
  path, not the only one. The menu is not modal (`:modal="false"`): a modal Reka menu marks the rest
  of the page `aria-hidden` while its links and buttons can still take focus, which axe rightly
  refuses, and a right-click menu should close on a press elsewhere anyway. `rowMenu()` (`app/utils/row-menu.ts`) builds the items for a screen that
  draws its own rows. Nothing is declared twice and no page writes a `UContextMenu` for a row.
- A group of buttons of which one is pressed (the appearance choice, a date filter's presets) is a
  `UToggleGroup`, not buttons with `aria-pressed` set by hand. A fixed choice in a form is still a
  dropdown.
- `SidePanel`: a small titled card for a record page's `aside` (the poster, "Published"), with the
  same frame and heading as the checklist beside it. A screen does not write its own bordered
  `section` there.
- `PageActions`: a page's actions for PageFrame's `primary` slot when there are more than one. It
  takes `actions` (`label`, `icon`, `to` or `onSelect`, `loading`, `disabled`, `lesser`); every one is
  a worded button from 640 pixels, and on a phone the first stays a button while the rest fold into
  one "More actions" menu (`more-label` names it), so the bar never overflows. Use it in place of
  hiding buttons by hand with `max-sm:hidden` and a second menu. `menu` takes lesser items that
  always sit behind an ellipsis; on a phone they share the one menu with the folded buttons, so a
  page never shows two. An `onSelect` that returns a promise keeps its button spinning. An action
  that opens a window (an export, a licence form) sets a ref the page owns, `onSelect: () => {
  exportOpen.value = true }`, and the window's component sits in the page with
  `v-model:open="exportOpen"`, so a window that used to bring its own button can still sit among
  the page's actions and fold into the phone's menu.
- `TableOrList`: rows as a `UTable` from 640 pixels and a `RecordList` on a phone, chosen after
  hydration so only one is drawn. It takes `rows`, `columns`, a `label` (the caption and the list's
  name) and `to` (where a row leads, in both forms); the table's cells are UTable's slots
  (`#when-cell`) and the phone's row is the `item` slot, a `RecordListItem`. `row-key` keys the
  phone's rows, `flush` drops the list's frame inside a PageSection and `ui` goes to the table.
  `row-actions` (with `row-label` for the menu's name) ends each table row with its `RowActions` and
  offers the same items on a right click, as PageList does; the `item` slot receives them as
  `actions`, for a `RowActions` in the phone's row. A page does not call `useScreenQuery` and draw
  both itself.
- `FieldNumber`: a count or whole number. It is `UInputNumber` at a width for a few digits (`w-32`),
  where the theme's own default fills the row; `class="w-24"` or `class="w-full"` gives another.
- `FieldRequirements`: the requirements a person must meet (rule P13 and its kin), a multiple choice
  over `choices`, which the page's own route answers from the kit's `requirements.choices(stored,
  offer)` with the labels of those already stored. Labels may be i18n keys; it translates them.
- `MarkdownText`: text in the small Markdown of `shared/markdown.ts` (paragraphs, headings, lists,
  bold, italic, links, code spans), drawn from a parsed tree and never as HTML, so nothing typed
  becomes markup. `inline` runs it into a line of other text (a field's `#help` slot, a row's
  description); `link-phones` makes telephone numbers tel: links. A link to another site opens in a
  new tab. It draws public text fields and, for help text and descriptions only, catalogue strings
  written in Markdown: `<MarkdownText :text="t('…')" />`. The conformance check refuses a Markdown
  catalogue string drawn through plain `t()` (UI-44). Show syntax a person types in backticks.
- `ImageLineDialog`: "Add an image" for a Markdown body that takes image lines (`::image <file id>`).
  It uploads the picture to `file-slot` for `owner` with its description (`useDescribedUpload`), posts
  `{ fileId }` to the module's own `endpoint`, which attaches it and answers `{ line }`, and emits
  `added` with the line and `{ fileId, alt }`. The caller gives `help` and `alt-help`, since who sees the
  picture differs (an email, a lesson). Communications' notices and Training's lessons use it.
- `DefaultedNumber` and `DefaultedMinutes`: a count, or a length in minutes, that takes the
  theatre's value until it is given its own. Left alone it shows that value with a "Theatre default"
  badge and Change; changed, it is an ordinary box with "Use theatre default".
- `sticky-panel` and `sticky-bar` (utilities in `main.css`): a panel that stays beside the content
  as the page scrolls, and a bar of actions that stays at the foot. Inside a dashboard page `top` is
  measured within the body's padding, so the panel uses `top: 0`; writing `sticky top-4` by hand sits
  16 pixels low. With a breakpoint: `lg:sticky-panel`.
- `AbilityPicker` folds each module to its count ("3 of 14 ticked") with Tick all on the module's
  row; Core and any module with a tick start open.
- A status is named by the catalogue (`core.states.draft`), never by capitalising its key, and a
  count comes from the catalogue's plural (`core.counts.records` with `count`). Its colour comes from
  the state too: `StatusBadge`'s `state` (or `stateTone(state)` where only a tone is wanted) gives one
  state one tone in every module (draft, cancelled and withdrawn neutral; scheduled and submitted info;
  requested and pending warning; declined and failed danger). Pass `tone` only where no state says it.
- A select whose list grows with the theatre's data (accounts, periods, spaces, seasons) is a
  `USelectMenu` with `value-key="value"`, which can be searched. A short fixed list stays a `USelect`.
  Items in headed groups are an array of arrays, typed `SelectMenuItem[][]` (from `@nuxt/ui`); a flat
  `SelectMenuItem[]` type on grouped items makes the groups' labels type errors in the template.
- A button whose click handler is `async` takes `loading-auto` in place of a flag of its own.
- History is a `UTimeline`.

### Charts

`ChartFigure` wraps Nuxt UI's `UChart` (TanStack Charts, drawn as SVG on the server, so there is no
client-only wrapper). It takes a `title`, which is the caption and the chart's accessible name, and a
`summary`, one sentence that says what the chart shows and is read out in place of it. Both are
required. Then `data`, `index`, `categories`, and a `format` for values, such as `money` from
`useMoney`.

Two rules:

- **A chart never replaces a figure.** The numbers stay in text beside it, in a `FactStrip`, a table
  or a list, because a chart cannot be read by a screen reader or copied into an email.
- **Status colours stay status colours.** A chart uses the chart colours `ChartFigure` sets. Sold and
  free are not green and red unless something is wrong.

A chart with one bar says nothing a figure does not, so show one only when there are at least two
things to compare. Rows that share a name along the bottom are drawn as one: give each its own.

### The calendar

`CalendarBoard` is the shared calendar (UI-35). Every module that shows time draws it, never its own:
the programme calendar (C-13) first, then Spaces' bookings, the front of house rota and training
sessions. It takes:

- `view`: `month`, `week`, `day` or `list`.
- `days`: the operating days drawn, in order (42 for a month, 7 for a week, 1 for a day). The page
  works them out from the theatre's first day of the week (`core.organisation.week-start`).
- `items`: `CalendarItem`s. Each names the operating day it belongs to (`day`, and `lastDay` for one
  over several days), its times or none for all day, the day view's `column`, a colour from 1 to 8,
  its state as `{ label, edge }`, where acting on it goes (`to`), and `movable` for one the viewer
  may drag to another day in the week view.
- `columns`: the day view's columns, such as spaces. An item with no column spans them all.

It emits `day` when a day is chosen, to open the day view, and `move` (`{ id, day }`) when a movable
item is dropped on another day of the week; the page does the moving and must offer an equal way that
is not dragging, such as the record's own day field. Dragging is by pointer or finger only. Its `day-note` slot (given `{ day }`) puts a
line under each day's heading in the week and list views, such as the Rehearsals planner's strip of
who is away. Its `column-note` slot (given `{ column, day }`) puts something under each column's
heading in the day view, such as Room bookings' link to book that room on that day. `legend` (a
list of `{ colour, label }`) draws a one-line key to the colours above the calendar wherever a colour
means something on its own, such as Rehearsals' red for a room still to settle. Its own words ("Free"
in an empty column, "All day", "3 more", the day view's column menu, and "Nothing in this period."
when no `empty` is given) come from `core.calendar.*`.

Four rules:

- **Place by operating day.** Give each item the operating day the server worked out, so a show at
  00:30 sits with the evening before and is drawn once.
- **State three ways.** Each block shows its state as a word, an edge (solid, dashed, dotted or
  double) and a colour, so nothing rests on colour alone. The state most blocks are in is marked
  `usual` (a scheduled performance): its word is still read out but is not drawn, so a Draft or a
  Cancelled block stands out (Matt, 21 November 2026).
- **Name a calendar colour, never a value.** `calendar-1` to `calendar-8` are set in `main.css`,
  apart from the brand and the status colours, with a fill, text and edge for light and dark.
- **The list is the equal route.** The List view holds the same items. It is the one shown at phone
  width for the month and week, and the day view shows one column at a time there, chosen from a
  menu. It shows the window the calendar is showing, not a paged list: a module that needs filters,
  sort or export over a longer period adds a `PageList` of its own.

### One Save bar on a page of settings

`SettingsSections` takes `one-save`: the sections then carry no Save of their own (only "Reset
section" where there is something to reset) and one bar at the foot of the page, kept in view as it
scrolls, says how many changes there are and saves them all ("Save changes"). `PageSettings` and a
module's generated tab use it. A bespoke screen that draws one section among its own content (Email
sending, Branding) keeps that section's own Save. Reset is not offered on words that may not be
empty and default to nothing, such as the theatre's name, and "Find a setting" is a link that opens
the search box, so a page of settings starts with its settings.

### Controls for the setting kinds

The generated settings page gives each kind of setting its own control, and the same fields are there
for any other screen:

- `integer`: a number box with steppers, kept inside the setting's `min` and `max`.
- `money`: `FieldMoney`.
- `date`: `FieldDate`, kept inside the setting's `min` and `max` (written like `2027-09-01`).
- `duration`, and the period of a `rate`: the kit's `DurationInput`, a number and a unit from seconds
  to years. It takes and gives whole seconds and offers only the units the setting's limits allow, so
  nobody types `30m` by hand.
- `colour`: `FieldColour`, a swatch that opens a picker beside the hex value.
- `reference`: `FieldRecord`, which searches the record type's `core.search-source` and keeps the
  record's id. Its list says what to do before two letters are typed, when nothing matches and when
  the search failed. A record type nothing searches falls back to the id as text.
- `list` of text: tags (`UInputTags`), a value kept when it is typed and left or pasted. A list that
  names a `choices` route (a GET answering `{ items: { value, label }[] }`) is `FieldListChoices`
  instead, a multiple `UInputMenu` of those values, such as the policies a site has.
- `list` of choices: square ticks, or a searchable multiple `USelectMenu` once the list is long.
- `custom`: a component in the module's `app/setting-editors` folder named for the key, so
  `finance.year.starts` is `SettingFinanceYearStarts.vue`. It takes `modelValue` and `disabled` and
  emits `update:modelValue` with a value the setting's schema accepts. Without one the value is typed
  as text.
- A date control is typed part by part, so a browser test focuses its first part and types the digits
  (`tests/e2e/date-fields.spec.ts` covers the kit fields; a module need not test them again).

## Choice fields in forms

PageForm's `radio` takes `options: [{ value, label }]` (values may be numbers) and shows one group
with the field's label as its legend. `ticks` takes `options` and, if short notes are allowed,
`notes: { max, label }`; its value is an array of `{ value, note? }` for the ticked options, in the
order of the options, and a note box opens under a tick only when `notes` is given.
`requirements` takes `options` as the requirement references on offer (a source's labels may be
translation keys) and draws `FieldRequirements`, a searchable multiple choice; its value is the array
of chosen references. Inventory's item form passes `requirementItems(choices, stored)`, so a stored
reference no source offers now is kept.
`files` draws a file picker (`UFileUpload`, several at once) taking the media types in `accept`; its
value is the chosen `File` objects, which the form's `submit` sends once the record exists, as
Inventory's add item form does with photos.

A `checkbox` shows its `help` under its own label. A field with `showIf` is a follow-up and is set in
under the question it follows. A long form can be divided into parts: `heading: true` on a `radio` or
`ticks` field draws its question at heading size (an `h2` in its legend), as the head of the first
part, and `section: '<heading>'` on a field draws a divider and that heading (an `h2`) above it. The
access scheme's application form does both.

## Admin (R-33)

The fourth shell, at `/admin` (menu value `admin`). It holds install-level screens; the console keeps
day-to-day work and each module's own settings. Someone enters it by holding the ability of at least
one admin entry (the viewer then has the side `admin` and the account menu shows "Admin");
anyone else finds `/admin` is not there. The layout is `layouts/admin.vue`: the console's frame with an
"Admin" mark at the start of every page's navbar that says where you are at every width (PageFrame
draws it when the layout provides `ADMIN_SHELL`; there is no second bar, and below 1024 pixels the
navbar's own menu button opens the drawer), a "Back to console" row at the foot of the sidebar for someone with a console,
the same primary colour as the console (the brand's, as in every shell, C-35), so a control looks the same in either shell and in the
console's settings window (the `admin-shell` class on `body` is kept as a hook), and a browser title
that starts "Admin". A page uses it with `definePageMeta({ layout: 'admin' })`.

- **Overview** at `/admin`: `PageHome` with `home="admin"`, cards from `core.home-card` with `home: 'admin'`.
- **Pages of settings**: Theatre, Branding, Sign-in, Privacy and Advanced, each `PageSettings
  page="core.<page>"`. There is no catch-all page; `/admin/settings` redirects to Theatre. Settings
  search and the palette link to each setting's own page or screen.
- The palette offers both shells' screens to someone entitled to both, each named with its shell.
- Moving a screen from the console's System group: give it an admin entry (`menu: 'admin'`, a group
  from `ADMIN_GROUP_ORDER`), move its page under `pages/admin/`, and add a redirect from its old address
  in `layers/core/nuxt.config.ts` `routeRules`.

## Printing

Every Print button prints a branded sheet, and a "Save as PDF" in the browser's dialog gives the
same page as a file. A page that prints wraps what it prints in `PrintSheet` and prints through
`usePrint(title)`; the conformance check refuses `window.print()` anywhere else.

```vue
<script setup lang="ts">
const { printedAt, print } = usePrint(() => t('rehearsals.print.title', { number }))
</script>

<template>
  <PrintSheet :title="t('rehearsals.print.title', { number })" :subtitle="range" :printed-at="printedAt">
    <template #head><p>{{ message }}</p></template>
    ...what prints...
  </PrintSheet>
</template>
```

- **The head** (paper only): the theatre's logo in its light version (`BrandMark paper`), or its
  name; when it was printed; the title in the brand's heading font with an optional subtitle and a
  `#head` slot; and a rule in the brand's colour. The page's own on-screen heading and buttons take
  `print:hidden`, so the title appears once. Everything outside the sheet (the shell's header and
  navigation, banners, toasts, the page's own controls) stays off the paper, by one rule in `main.css`;
  the wrappers around the sheet give up their padding, so the page's margins are its only margins.
- **The foot**, on every page: the theatre and when it was printed on the left, "Page 1 of 3" on
  the right. Both are `@page` margin boxes (`app/utils/print.ts`), which replace the browser's own
  address and date.
- **Paper is light.** Under `@media print` the colour tokens are reset to near-black text, firmer
  greys and `--brand-ink` (the brand's light-mode primary, written by `themeCss` for both modes), so
  a page printed from live mode's dark screens is not a dark page.
- **Page shape.** A4 portrait by default, with 14 mm margins. `orientation="landscape"`,
  `margins="narrow"` (8 mm, keeping the head and foot, for a dense chart such as the bar's allergen
  chart) and `variant="labels"` (8 mm margins, no head or foot) use named pages, so one page's shape
  never leaks into another's printout. A label sheet brands each label itself, since labels are cut apart; printed tickets do
  the same.
- **`usePrint`** sets `printedAt` once mounted (so the server and the browser draw the same page),
  titles the document "title - theatre" for the PDF's file name, waits for the logo, then prints.
  It also answers `download`, `downloading`, `canDownload` and `actions` (Print, then Download PDF
  where the site can make one) for a page's `PageActions`.
- **Download PDF.** Where the Worker has a Browser Run binding named `BROWSER` (declared in
  `nuxt.config.ts`; `GET /api/core/print` says whether it is there), every print page offers
  Download PDF beside Print. `POST /api/core/print/pdf` with the page's path and title asks Browser
  Run to open that page on this site, as the person asking (their session cookie goes with it and
  nothing else), wait for `.print-sheet`, and print it at the sheet's own page size, so the file is
  the same branded sheet as the paper. It refuses an API address or another site
  (`core.print.not-a-page`), says so without the binding (`core.print.pdf-unavailable`, 404) and
  when Browser Run fails (`core.print.pdf-failed`, 502). It is rate limited as an export. Under
  `nuxt dev` there is no binding, so pages offer Print alone; `bun run preview` and the browser
  tests run a local Chrome for it.

## Live mode

Live mode is for one job done standing up: the door, the till, the tonight board, a checklist. It is
a layout, not a shell, and it has no navigation of its own.

- **Entering it.** A module adds a tile to the Tonight hub (`/live`) with a `core.navigation` entry
  whose `menu` is `live`, and the entry's `ability` decides who sees the tile and who may open the
  screens under its address, exactly as in the other shells. An ability held through a fact (such as
  being on shift) counts. Whoever holds the ability of at least one live entry gets the `live` side in
  the viewer and "Tonight" first in the account menu; for anyone else `/live` does not exist.
- **The Tonight hub** (`/live`) lists the performances of the theatre's operating day (so a show
  that runs past midnight stays until `core.locale.day-start`), each a `PageSection` headed by its
  name, with its venue, its start time, when latecomers are let in, and in a `FactStrip` the
  figures modules give for it through `core.tonight-figure` (`label`, `ability`, `order`,
  `read(performanceId)` → `{ value, state, unit?, to? }`, or null to say nothing for that
  performance; a currency `unit` makes the value money in minor units): Box office gives sold, not
  yet paid, in, inside (drop-in only), still to come and seats left, Payments
  what the tills have taken. The hub reads them again every 30 seconds while open. On a day with
  no performance the route also answers `next` (the first scheduled performance after today) and the
  hub says "Next: The Lighthouse Keeper, Sun 22 Nov, 19:30, Main house". The screens' tiles follow. Someone whose only work is in live mode who opens the console is sent here.
- **The layout** (`layouts/live.vue`, applied to everything under `/live`): full screen, dark unless
  the person picked a mode themselves, and every button at least `--proscenium-target-live` (48
  pixels) square.
- **PageLive** is the page type: `title` and `context` (both already translated, for example the
  screen and the performance), an optional `back` address, the task in the default slot and a sticky
  `footer` slot. Its status strip is as tall as the console's navbar and lines up with the page below it. It
  shows the title, the context, whether the device is online and the way out: an arrow back to the
  Tonight hub at the start from a screen, and on the hub a worded ghost "Leave" button (named "Leave
  live mode") at the end, after the connection state, back to the console, members' area or My account.
- **Practice** (Practice mode, PM-S3). Every live page is also served under `/practice/live/...`,
  the same page in a frame that `app.vue` draws round every `/practice` page: a banner, "Practice ·
  not real", that cannot be dismissed or scrolled away, a 4-pixel border in the warning colour round
  the whole viewport, a title starting "Practice ·", and "Practice: not valid" on printed pages. A
  sticky strip sits under the banner through `--practice-banner`. On a practice page `$api` sends the
  practice mark (`PRACTICE_HEADER` in `shared/practice.ts`), on the server render too, so a live page
  needs nothing of its own; its links to `/live/...` open in the frame, and a page outside the
  scenario's `routes` is not opened (PM-S5). `useLiveData`, `useLiveQueue` and `useRealtime` keep a
  practice tab's copies, waiting writes and rooms apart from the real ones. A live screen a scenario
  covers offers "Practise this screen" in its strip, and the Tonight hub a "Practise" button, to
  someone a course opens it to.
- **The till** (`/live/till`, Payments) is the combined till for show nights: every
  `payments.desk-basket` panel the seller may use, as tabs over one basket and one payment.
  `?only=box-office` (a comma list of modules) narrows it to those panels, which is how the
  console's Sell screens open it on a phone. A till with one panel draws no heading over it. A panel
  may give a short `tab` label, an `icon` and a larger `livePanel` component for it. The sale is
  one receipt beside the panels, grouped by panel, with the ways to pay on it: one press makes the
  sale and starts that way of paying, and Split takes it in parts. On a narrow screen the receipt is
  a sheet, opened from a bar at the foot that also takes payment; the bar appears once the sale has
  a line. Clear empties the sale and toasts with Undo. "Still to pay" shows only once part is paid,
  and a payment in progress has one way out, Cancel sale. The sheet swipes down to close; its
  body scrolls only when the sale is too long to fit (a scrolling box takes a swipe as a scroll).
  Codes and discounts go in one box on the receipt, not a window: typing offers "Use code", the
  box's list holds the discounts the seller may give, and one that asks for a reason shows a Reason
  field under it. A removed code or discount toasts with Undo. A panel is shown on the receipt by
  the lines of its `summarise`; one that wants steppers on its lines, or them shown before the
  server has answered, emits `receipt` with `{ lines, note?, added? }`: each line is
  `{ key, label, detail?, quantity, amountMinor, more?, fewer? }`, `note` is a line that stays under
  them with an optional action (the bar's age-check answer and "Change"), and `added` is
  `{ label, undo }` for the foot bar's "Added: … Undo". The total is always the server's. The console
  keeps narrowed tills: `<PaymentsTill :modules="['box-office']" />` on Box office's Sell, and the
  "Your session" card on Money › Sessions has an "Open the till" button rather than a menu entry.
  The first sale at a till opens the seller's till session, so coming to a till by mistake leaves no
  session behind. It opens at the place the device used last (else
  `payments.sessions.default-space`, else unknown), which the strip above the till can change before
  or after; the seller's own session is the "Your session" card at the top of Money › Sessions, not a
  page of its own.
- **Offline.** A live screen that must keep working without a connection reads through
  `useLiveData(key, url, { every? })`: online it fetches and keeps a copy in browser storage, offline it
  answers from that copy (with `at`, when it was made), and `update()` changes the copy for what was
  done offline. Copies older than a day are dropped. Writes go through `useLiveQueue(key, send)`:
  `add(item)` keeps the item on the device and `send(items)` is called with everything waiting when
  online, oldest first; a batch whose answer was lost is sent again unchanged, so give each item an
  id the server recognises (the door's scans carry ids made on the device). A batch the server
  refuses for good (a 4xx other than 408 and 429) leaves the queue with its reason and stands under
  the strip with a Dismiss (`useLiveRefused`), so later writes still go; a failure to reach the site
  is tried again every 30 seconds. A write older than `core.idempotency.keep-for` is never sent and is
  shown as refused (part 2). The strip shows how many writes are waiting on every queue. The door (`useOfflineDoor`) is the first user: it checks signed
  door codes against the public keys on the device. A screen without them still cannot send changes
  offline and should disable its writes rather than lose them. Pages are not cached for offline
  loading, so a screen must be open before the connection goes.

## The public show page and what's on

A show's page opens with the same dark band as the spotlight at the top of what's on (concept A,
"Spotlight", chosen by Matt on 19 November 2026): the poster, the title, four facts (dates, running
time, tickets, guidance) shown only when known, the venue, and the next few dates as buttons
(`PublicSiteDateButtons`), each opening the booking drawer when the booking answer names one. On a
phone the poster sits small beside the title, so the title, the facts and Book are on the first screen.

A theatre restyles the band with CSS rather than copying the component. The hooks are
`public-show-top` (the band), `public-show-poster`, `public-show-title`, `public-show-actions` and
`public-show-book` on the show's page, and `public-spotlight`, `public-spotlight-poster`,
`public-spotlight-title` and `public-spotlight-book` on what's on.

## The public header's extra items

A module may put something of its own in the public header beside the account menu, such as box
office's "Tickets held 8:41" while a basket is held. It names a global component from a plugin:
`usePublicHeaderItems().value = [...usePublicHeaderItems().value, 'BoxOfficeHeldTickets']`.
`layouts/default.vue` draws each name it can resolve and leaves out the rest. The component draws
nothing when it has nothing to say. On a phone, while such an item shows a link, it takes the place of
the signed-out Sign in icon, which the menu repeats.

## What other modules add to the public site

Public-site declares five points for a module that adds to, or reshapes, the public site (spec 15,
C-69 to C-73), and core declares one for billing lines (C-75). Each is a code contribution, a file
under the module's `server/contributions/<point>/`, typed by the contract in the owner's
`server/points/`. A contributor that throws counts as not applying, so the theatre's own site always shows, and the failure is logged with the contributor's id.

| Point | Contract | What it does |
| --- | --- | --- |
| `public-site.production-section` | `{ component, order?, appliesTo(productionId) }` | A block after the credits on a show's page. |
| `public-site.venue-section` | `{ component, order?, appliesTo(venueId) }` | A block at the end of a venue's page. |
| `public-site.venue-mark` | `{ marks(venueIds) }`, answering `{ [venueId]: { key, params? } }` | A short badge on venues in the venues index, such as being in the current festival. |
| `public-site.front-page` | `{ component, appliesWhen() }` | Draws `/` in place of the theatre's `index.md`. The first applying contributor wins. |
| `public-site.menu` | `{ order?, entries(), footer(), appliesWhen() }` | Menu and footer entries `{ labelKey, to, order? }`, placed before the theatre's own. |
| `public-site.production-address` | `{ base, appliesWhen() }` | Show pages live at `/<base>/<slug>`; `/whats-on` and `/shows` redirect there (302). |
| `core.public-lines` | `{ read(productionId) }` returning `{ text, placement, order? }[]` | Plain billing lines under the title, in the credits or at the foot of a show's page, cut to 200 characters. |
| `core.field-note` | `{ record, field, note(id) }` returning `{ key, params? }` or null | A note under a field on one of core's record pages, shown as the field's help; the production GET gives them as `fieldNotes`. Companies uses it for a linked production's company name. |

A section's component lives in the module's `app/public-sections/` folder, which is registered
globally; it receives `productionId` or `venueId` and fetches its own public data. The front page's
component is any global component. A module that moves show pages owns the page at its base, which
renders `<PublicSiteProduction :slug prefix="<base>" />`; the canonical link and the sitemap follow
the base, while emails and other links rely on the redirect. More than one applying contributor for
the front page or the address gives a health warning; the first in manifest order is used.

The public-site plugin reads `/api/public-site/shape` once, before the first page with the default
layout, into core's `usePublicShape()`, which `layouts/default.vue` and the catch-all page read.

## A season's own public words

A module may give a season its own public words (C-67), such as a festival calling its productions
"events". It contributes to `core.public-wording` (`{ appliesTo(seasonId), terms }`, the contract in
`layers/core/server/points/public-wording.ts`), where `terms` maps any of production, productions,
performance, performances, season, seasons, company and companies to a translation key holding the
word in lower case, or to the word itself where no catalogue has that key. `terms` may instead be
`terms(seasonId)`, for words kept per season (a festival keeps its own on its row). `publicWordingFor(seasonId)`
from `#modules/core` answers the first applying contributor's terms, or null; a contributor whose
`appliesTo` or `terms` fails counts as not applying. The public production and season answers carry it as `wording`.

On a public page, `usePublicWords(() => answer.wording)` gives `word(term)` and `Word(term)` (to open
a sentence); a string that names one of these words takes it as a parameter, such as
`"About the {production}"`. Staff screens never use them. Two contributors applying to one season
give a health warning, and the first in manifest order is used.

## Seams for Identity

Until Identity lands, `layers/core/server/interface/viewer.ts` describes the viewer from the
actor: `{ signedIn, name?, sides, navigation }`. Components only read that, never a role or an
ability. Sign-out posts `{}` to `/api/core/sign-out`; the sign-in page is read with `?next=`.

## Testing it

`bun run test:browser` builds with `PROSCENIUM_GALLERY=1`, which adds the gallery fixture module
(sample list, form, steps, feedback and denied screens, plus a header-based test sign-in), and runs
Playwright with axe in light, dark and phone widths. Contrast, hydration and rate limits are
all exercised there; the tests use one worker because they share a local database.

### The console's and Admin's sidebars

One menu: each navigation group of two or more entries is a collapsible section (open when it holds
the current page), a group of one entry is a plain link, and there are no "Everyday" and "Set up"
headings (everyday entries come first). The sidebar is resizable as well as collapsible (Nuxt UI's
dashboard sidebar; the width is kept in a cookie). The foot holds View site (the public site's home, in the same tab),
a Documentation link (a placeholder pointing at the repository's docs until screens have help pages),
an Admin link for anyone who holds an admin entry, and the account menu. In Admin the theatre's mark
sits where it does in the console and "Back to console" sits at the foot instead of the Admin link,
for someone with a console; anyone else has View site. The navbar keeps only search.

The console's sidebar starts with the person's pins (UI-49), drawn by `ConsolePinned` above the
groups: a block headed "Pinned" holding each pinned row as its group draws it (`pinnedItems` in
`utils/sidebar.ts`: the row's icon, label, address, count and current mark), absent while nothing
is pinned. Its "Arrange pinned entries" button opens `ConsolePinsDialog`, a `SortableList` whose rows
move by their handle or by Move up and Move down in their menu, and are unpinned there. `ShellTools`
puts "Pin <row>" (or "Unpin <row>") in the navbar of every console page under a row, at every width,
so a phone pins the same way. A change shows at once and saves after; a failed save says so and
reloads the menu.
## Lists: defineList, filters, sort and columns

A list is declared once and read by the page, the data route and the export. The declaration is
pure data in `layers/core/shared/list.ts` (the kit's `readList` and `defineListSource` import it and add
the SQL side). `defineList(id, { filters, sorts, columns, search, views, defaultView, defaultSort, subRows })`
keeps filter and sort keys literal and refuses a reserved key (`q`, `sort`, `order`, `page`, `size`,
`view`), an undeclared sort or a view naming something undeclared.

`PageList` takes `:list` (a declaration) and, for a choice filter whose options are the theatre's own
(seasons), `:filter-options="{ seasonId: [...] }"`. A page that still passes `columns` and `filters`
gets the same declaration made for it: each filter is a `choice`, each `sortable` column a text sort
(`sortType` words it as numbers or dates). `description` is one line under the title saying what the list
holds. The `before` slot is drawn above the view tabs, so what the page shows first is not parted from
its title by them. An empty list says so once: its primary action stays in the title bar and is not
repeated in the empty state.

- **Toolbar:** search (always first, across every field), **Filters** with a count, **Sort**, **Columns**.
  Filters opens a popover on a laptop and a drawer on a phone, one labelled field for each filter, in six
  kinds: `choice`, `choices`, `grouped`, `lookup`, `dates` (relative presets or two days; days are the
  device's until the theatre's day is passed in) and `yes-no`. Changes made in one visit to the panel make
  one history entry. A chip for each filter that is on opens the panel; its cross is named "Remove the
  filter State: Draft". A view's own preset filters fill the panel's fields but are not chips and are not
  counted on the button: the open tab already says them. Only what the person adds is.
- **Sort** says how the list is sorted ("Sort: Seats, Lowest first") and lists every declared sort, shown or not.
  A heading sorts in its natural direction, again reverses, a third press returns to the default.
- **Columns** ticks optional columns; the choice is kept on the device for each list
  (`core:list-columns:<id>`), is not in the address, and is cleared on sign-out. Below 1024 pixels the
  rows are cards, so the control is not drawn.
- **Figures:** a column of amounts, counts or levels is marked `figure` (in `defineList` or a `ListColumn`)
  and sits on the right edge in figures of one width. A `UTable` or `TableOrList` column takes the same
  with `meta: figureColumn` (an auto-imported kit util); do not write the classes by hand.
- **Cards** (below 1024 pixels) show the row's label as the title, then up to four columns marked
  `card`. A column whose text the title already says (a name, a reference) is left out, so the next
  one takes its place.
- **Paging:** a list that fits on one page says "7 in all" and draws no pager; a longer one says
  "Page 1 of 3, 60 in all".
- **Address:** one key for each filter (`state=draft,published`, `when=7d`, `action=orders.refund`),
  `view`, `sort`, `order`, `page`, `size` (25, 50 or 100), left out when default (for `size`, the site's `core.lists.page-size`).
- **Server:** `decodeList(query, list, { can, today })` (alias `parse`) validates strictly and answers a typed
  `ListQuery` (folded search words, validated filters, dropped filters, view, sort, page, size) or a
  `ListRefusal` naming the key. Routes call the kit's `readList`, not this.

### The server part: defineListSource and readList

The route's side of a list is a source in the module's `server/lists/<name>.ts`, the default export of
`defineListSource(list, { table, filters, sorts, search })`. It binds every key of the declaration, and a
missing or extra binding does not compile:

- **filters:** `{ column: 'key' }` compares the filter's value with a column (a `choices` value with
  `IN`, a `dates` value as a range in the theatre's days, a timestamp column by the instants that
  bound them), or `{ where: value => sql`...` }` writes the condition, a subquery for a child filter.
  A `grouped` filter always writes its own.
- **sorts:** `{ columns: [...], index: 'name' }` names an index on the table that begins with those
  columns, or `{ columns, bounded: n }` says the list's own filters hold the scan to n rows.
- **search:** every column of the list and every extra in the declaration's `search`, bound to a
  text column, to `{ column, ability }` when only some viewers may see it, or to `false` for a field
  that is not text. An encrypted, special or erase-`clear` column is refused. The searched columns
  make the table's search index: `bun run db:generate` writes it into the next migration and the
  check compares.

A data route reads its address with `readList(event, source)` (or `readListQuery(query, source)` in
an export job). It refuses an unknown key with `core.list.unknown` and a page past 10,000 rows with
`core.list.too-deep`, and answers the validated filters, `dropped`, the search `words`,
`ignoredWords` and `searchTooShort` (words under three letters are not searched), the sort, view,
page, `limit` and `offset`, and:

```ts
const read = await readList(event, source)
const rows = await useDb().select(...).from(table).where(read.where()).orderBy(...read.orderBy()).limit(read.limit).offset(read.offset)
const [{ n }] = await useDb().select({ n: count() }).from(table).where(read.where())
return read.answer(rows, n)
```

`orderBy()` ends with the id. `read.answer(rows, total)` adds `dropped`, `ignoredWords`,
`searchTooShort` and, when there was a search, `matched`: for each row whose words were found only in a
field not shown by default, its id mapped to that field ("Matches Note: …"). It reads rows that carry
`id` and their values under the list's field keys; `read.matched(rows)` gives the same by position.

### Adding to another module's list or record page (R-35)

A module adds to another module's list or record page only through four points:
`core.record-tab`, `core.record-fact`, `core.record-check` and `core.list-column`. There are no slots
and no overrides. All are read-only, gated by `ability`, and absent when the module is off.

| Point | A contribution adds | Built as |
| --- | --- | --- |
| `core.record-fact` | One fact in the summary strip, after the owner's | `{ id, record, ability, component, order }`; the component (in `app/record-facts/`) renders a `<div><dt/><dd/></div>` and gets `recordId` |
| `core.record-check` | One line of the record's checklist | Code point. The file under `server/contributions/core.record-check/` exports `{ record, ability, order, check(recordId) }` answering `{ done, sentence, link }`. It reports only |
| `core.list-column` | A column after the owner's | `{ id, list, ability, component, order }`; the component (in `app/list-columns/`) gets `listId`, `query` and `rowId` and fetches once for the page (one fetch key for the query). Label `<module>.list-columns.<name>.label`. Not yet sortable |

`PageRecord` shows the checklist and an `aside` slot beside the tabs on a laptop; on a phone the
checklist folds to one line above the tabs ("Checklist: 3 of 5"). `aside-below` puts a side panel
that is reference and not the work (a poster) after the tabs on a phone. The summary strip shares one
row evenly on a laptop however many facts it holds (`FactStrip`'s `row`).

### The trail and the way back

`trail: { label, to }[]` (parents only, nearest last) on `PageFrame`, `PageRecord`, `PageList` and
`PageSettings`; `PageFrame` alone draws it and never fetches a label. In the console and Site
administration a `UBreadcrumb` of the parents sits in the navbar after the sidebar toggle from 640
pixels up, and below that an icon-only back button ("Back to Productions") takes its place. Outside
the console a worded back link sits above the title. A link to a list returns the list as it was left
(`useListMemory`, kept for the tab's session). A page passes its own parent once its record has arrived.
On a phone a page with a trail shows its title on a line of its own under the bar, as a record does,
so the back button and the page's actions never squeeze it. `PageForm` takes `trail` too, for a form
that is a page. In a sidebar only one entry is current: the one whose address covers the page most
closely (`resolveEntry`), so Who holds what is not Accounts as well. An entry marked `unlisted` keeps
its address and its ability but is not drawn in the menu: its page is reached from another page (Merges,
from Accounts) and by search, and the menu shows the listed entry above it as current. An entry
with `unlistedFor: '<entry id>'` is unlisted only for a viewer who may open that other entry, which leads to
the same work (Ticket set-up, for someone who may open Productions).

`PageList` reads four optional fields of the data route's answer: `dropped` (its chips go), `ignoredWords` and
`searchTooShort` ("Words under three letters are not searched"; "Nothing was searched"), and `matched`
(row id to the hidden column that matched, shown under the row's first cell as "Matches Venue: Studio").

A page can say one more line about the answer through the `#note="{ result }"` slot, drawn above the rows with
`role="status"`. `result` is the whole answer, so any extra field the route sends beside the rows is there: Accounts
sends `hidden: { unclaimed, anonymised }` and says "4 not yet signed in and 2 erased are not shown".
