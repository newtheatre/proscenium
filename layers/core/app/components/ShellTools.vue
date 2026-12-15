<!-- What every console page's navbar ends with: the buttons modules add (core.shell-tool), Pin for
     the sidebar row the page sits under (UI-49), the cog for the module's settings, when there are
     any the viewer may change, then the search button, which opens the command palette the layout
     holds. The account menu is at the foot of the sidebar. On a phone the navbar has room only for
     the title, the page's own action and these icons, so search moves to the drawer. -->
<script setup lang="ts">
import { shellOf } from '../../shared/navigation'

const { t } = useT()
const route = useRoute()
// In the console, a cog opens the settings that belong to the page, for whoever may change them.
const settings = inject(CONSOLE_SETTINGS, undefined)
const shell = computed(() => shellOf(route.path))
// The sidebar row this page sits under, which the person may pin to the top of the sidebar (UI-49).
const { here: pinHere, toggle: togglePin } = useConsolePins()
</script>

<template>
  <div class="flex items-center gap-1.5">
    <ShellToolButtons
      v-if="shell"
      :shell="shell"
    />
    <IconButton
      v-if="shell === 'console' && pinHere"
      :icon="pinHere.pinned ? 'i-lucide-pin-off' : 'i-lucide-pin'"
      :label="t(pinHere.pinned ? 'core.console.pins.unpin' : 'core.console.pins.pin', { entry: pinHere.label })"
      loading-auto
      @click="togglePin(pinHere.id)"
    />
    <IconButton
      v-if="settings"
      icon="i-lucide-settings"
      :label="t('core.modules.window.title', { module: t(settings.name) })"
      :to="{ query: { ...route.query, settings: settings.scope } }"
    />
    <UDashboardSearchButton
      :label="t('core.palette.open')"
      color="neutral"
      variant="outline"
      class="max-sm:hidden"
    />
  </div>
</template>
