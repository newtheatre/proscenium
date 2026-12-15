<!-- The board's days (PP-03): Earlier and Later move to the next stretch read, the tabs pick a day within it. -->
<script setup lang="ts">
defineProps<{ day: string, tabs: { value: string, label: string }[], before: string | null, after: string | null }>()
const emit = defineEmits<{ go: [day: string] }>()
const { t } = useT()
const go = (to: string | null) => { if (to) emit('go', to) }
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <UButton
      :label="t('programme-planning.board.earlier')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="outline"
      size="sm"
      :disabled="!before"
      @click="go(before)"
    />
    <TabStrip class="min-w-0 flex-1">
      <UTabs
        :model-value="day"
        :items="tabs"
        :content="false"
        variant="link"
        :ui="{ list: 'overflow-x-auto overflow-y-hidden [scrollbar-width:none]', trigger: 'shrink-0', label: 'whitespace-nowrap overflow-visible' }"
        :aria-label="t('programme-planning.board.days')"
        @update:model-value="v => go(String(v))"
      />
    </TabStrip>
    <UButton
      :label="t('programme-planning.board.later')"
      trailing-icon="i-lucide-chevron-right"
      color="neutral"
      variant="outline"
      size="sm"
      :disabled="!after"
      @click="go(after)"
    />
  </div>
</template>
