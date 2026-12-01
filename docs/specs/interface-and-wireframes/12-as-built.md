# 12. As built

Where the build departs from, or is narrower than, parts 1 to 11. The build is the reference from here on. This note lists the names the specification uses that the build does not have. The text above is left as written where the thing is still to come.

## Names the build does not have (1 December 2026)

Renamed in the text above: `core.setting.change` is `core.settings.manage`; the point `core.tonight-tile` is `core.tonight-figure`, which puts a figure beside each of tonight's performances on the Tonight hub (the console home's grid has its own point, `core.home-figure`).

- **Points.** `core.help-page` was not built: there is no documentation page per screen, and the sidebar footer carries no help link of its own. `core.on-shift-bar` was not built: Front of house declares the fact `front-of-house.on-shift` and its Tonight board, and no bar shows a viewer on shift on every page.
- **Settings.** The build declares only `core.appearance.*` and `core.lists.page-size` of this part's fifteen. Not built: `core.shells.members-landing`, `core.shells.on-shift-bar`, `core.lists.export-max-rows`, `core.lists.shared-views`, `core.live.keep-data-for`, `core.live.queue-ceiling`, `core.live.stuck-after`, `core.live.keep-screen-awake`, `core.language.offered` and `core.help.in-app`.
- **Abilities.** `core.navigation.arrange` and `core.saved-view.share` were not built, so menus are not rearranged by a theatre and a saved view is not shared. `core.practice.use` is built as described, with `core.practice.manage` beside it.
- **Tables.** `core_preferences`, `core_saved_views` and `core_navigation_overrides` were not built.
- **Box office's side of the door.** `box-office.scanning.result-sound`, `box-office.scanning.names-on-device` and the ability `box-office.order.view-access-note` were not built; Box office has `box-office.order.view` and no door settings of those names. Until the ability is declared, the access scheme's requirement is read with `core.access-profile.read`.
