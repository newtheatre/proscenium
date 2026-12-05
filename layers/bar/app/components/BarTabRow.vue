<!-- One bar tab in the till's tabs sheet: its name and what it owes, with "Add 10.20" while the sale has
     drinks (for someone who may add to tabs) or "Settle 18.40" while it has none; a floating tab that
     owes nothing is closed instead (ruling 16). -->
<script setup lang="ts">
export interface TillTab { id: string, kind: 'staff' | 'floating', name: string | null, state: string, totalMinor: number, limitMinor: number | null, sales: number }

const props = defineProps<{ tab: TillTab, totalMinor: number, adding: boolean, mayAdd: boolean, busy: boolean, large?: boolean }>()
const emit = defineEmits<{ add: [tab: TillTab], settle: [tab: TillTab], close: [tab: TillTab] }>()

const { t } = useT()
const { money } = await useMoney()
const owes = computed(() => props.tab.limitMinor ? t('bar.tabs.owes', { total: money(props.tab.totalMinor), limit: money(props.tab.limitMinor) }) : money(props.tab.totalMinor))
const full = computed(() => props.tab.state !== 'open' || (props.tab.limitMinor !== null && props.tab.totalMinor + props.totalMinor > props.tab.limitMinor))
</script>

<template>
  <li class="flex items-center gap-3 py-2">
    <div class="min-w-0 flex-1">
      <p class="truncate font-medium">
        {{ tab.name ?? t('bar.screens.tabs.no-name') }}
      </p>
      <p class="text-sm text-muted tabular-nums">
        {{ owes }}
      </p>
    </div>
    <UButton
      v-if="adding && mayAdd"
      :label="t('bar.tabs.add-to', { total: money(totalMinor) })"
      :size="large ? 'xl' : 'md'"
      :disabled="busy || full"
      @click="emit('add', tab)"
    />
    <UButton
      v-else-if="!adding && tab.kind === 'floating' && tab.state === 'open' && tab.totalMinor === 0"
      color="neutral"
      variant="outline"
      :label="t('bar.tabs.close')"
      :size="large ? 'xl' : 'md'"
      :disabled="busy"
      @click="emit('close', tab)"
    />
    <UButton
      v-else-if="!adding"
      color="neutral"
      variant="outline"
      :label="tab.state === 'open' ? t('bar.tabs.settle', { total: money(tab.totalMinor) }) : t('bar.tabs.being-paid')"
      :size="large ? 'xl' : 'md'"
      :disabled="tab.state !== 'open' || tab.totalMinor === 0"
      @click="emit('settle', tab)"
    />
  </li>
</template>
