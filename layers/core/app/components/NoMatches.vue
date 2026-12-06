<!-- What a search or a filter that matches nothing shows: the module's own sentence ("No company
     matches “Arden”.") and one way back to everything. -->
<script setup lang="ts">
defineProps<{
  title: string
  description?: string
  /** Filters, rather than search words, left nothing. */
  filtered?: boolean
}>()
const emit = defineEmits<{ clear: [] }>()
const { t } = useT()
</script>

<template>
  <EmptyState
    icon="i-lucide-search-x"
    :title="title"
    :description="description"
    :action="{ label: t(filtered ? 'core.no-matches.clear-filters' : 'core.no-matches.clear-search'), icon: 'i-lucide-x', color: 'neutral', variant: 'outline', onClick: () => emit('clear') }"
  />
</template>
