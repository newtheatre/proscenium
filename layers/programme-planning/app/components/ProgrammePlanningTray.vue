<!-- The board's tray (W9): entries still to decide or to place, each with its menu, and a handle on
     those that can be dragged onto a space. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { TrayEntry } from '../../shared/board'

defineProps<{
  entries: TrayEntry[]
  describe: (entry: TrayEntry) => string
  actions: (entry: TrayEntry) => DropdownMenuItem[]
  draggable: (entry: TrayEntry) => boolean
}>()
const { t } = useT()
</script>

<template>
  <PageSection
    :title="t('programme-planning.tray.title')"
    :description="t('programme-planning.tray.description')"
    class="self-start"
  >
    <p
      v-if="!entries.length"
      class="text-sm text-muted"
    >
      {{ t('programme-planning.tray.empty.title') }}
    </p>
    <RecordList
      v-else
      :label="t('programme-planning.tray.title')"
      flush
    >
      <ProgrammePlanningTrayEntry
        v-for="e in entries"
        :id="e.id"
        :key="e.id"
        :name="e.title"
        :description="describe(e)"
        :accepted="e.state === 'accepted'"
        :draggable="draggable(e)"
      >
        <RowActions
          v-if="actions(e).length"
          :items="actions(e)"
          :label="t('programme-planning.tray.actions', { title: e.title })"
        />
      </ProgrammePlanningTrayEntry>
    </RecordList>
  </PageSection>
</template>
