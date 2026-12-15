<!-- One promotion in the list: its name and what it does, its live codes as badges, its uses at the
     row's end and its actions beside the link to its page. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

defineProps<{
  id: string
  name: string
  description: string
  uses: string
  codes: { id: string, code: string, maxUses: number | null, used: number }[]
  actions: DropdownMenuItem[][]
  muted?: boolean
}>()
const { t } = useT()
</script>

<template>
  <RecordListItem
    :to="`/console/promotions/${id}`"
    :name="name"
    :description="description"
    :muted="muted"
  >
    <template
      v-if="codes.length"
      #below
    >
      <ul
        class="flex flex-wrap gap-1.5"
        :aria-label="t('promotions.field.codes')"
      >
        <li
          v-for="c in codes"
          :key="c.id"
        >
          <UBadge
            :label="c.maxUses !== null ? t('promotions.words.code-uses', { code: c.code, used: c.used, max: c.maxUses }) : c.code"
            color="neutral"
            variant="subtle"
            class="font-mono"
          />
        </li>
      </ul>
    </template>
    <span class="text-sm text-muted tabular-nums">{{ uses }}</span>
    <template #trailing>
      <RowActions
        :items="actions"
        :label="t('promotions.actions', { name })"
      />
    </template>
  </RecordListItem>
</template>
