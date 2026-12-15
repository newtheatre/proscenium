<!-- The Pinned block at the top of the console sidebar (UI-49): the person's pinned rows, each drawn
     as its group draws it, and the way to arrange them. Nothing is drawn while nothing is pinned. -->
<script setup lang="ts">
defineProps<{ collapsed?: boolean }>()
const emit = defineEmits<{ select: [] }>()
const { t } = useT()
const route = useRoute()
const { pins, groups } = useConsolePins()
const items = computed(() => pinnedItems(groups.value, pins.value, { t, path: route.path, onSelect: () => emit('select') }))
const arranging = ref(false)
</script>

<template>
  <div
    v-if="items.length"
    class="rounded-md border border-default bg-elevated/50 p-1"
  >
    <div
      v-if="!collapsed"
      class="flex items-center justify-between gap-1 ps-1.5"
    >
      <span
        class="flex items-center gap-1 text-xs font-medium uppercase text-muted"
        aria-hidden="true"
      >
        <UIcon
          name="i-lucide-pin"
          class="size-3"
        />
        {{ t('core.console.pins.label') }}
      </span>
      <IconButton
        icon="i-lucide-arrow-down-up"
        size="xs"
        :label="t('core.console.pins.arrange')"
        @click="arranging = true"
      />
    </div>
    <UNavigationMenu
      :items="items"
      orientation="vertical"
      :collapsed="collapsed"
      tooltip
      popover
      :aria-label="t('core.console.pins.label')"
    />
  </div>
  <ConsolePinsDialog v-model:open="arranging" />
</template>
