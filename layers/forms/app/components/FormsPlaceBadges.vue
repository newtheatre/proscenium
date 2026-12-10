<!-- What a form is used for: one quiet badge for each place it holds on another module's record, by
     the slot's name and the record's (part 17). Nothing is drawn for a form that holds none. -->
<script setup lang="ts">
import { formsPlaceName, type FormsPlace } from '../utils/forms-terms'

defineProps<{ places: FormsPlace[] }>()
const { t } = useT()
</script>

<template>
  <span
    v-if="places.length"
    class="flex flex-wrap items-center gap-1.5"
  >
    <UBadge
      v-for="p in places"
      :key="`${p.slot}:${p.subject}`"
      color="neutral"
      variant="subtle"
      icon="i-lucide-pin"
      class="min-w-0"
    >
      <span class="truncate"><span class="sr-only">{{ `${t('forms.screens.places.used-for')} ` }}</span>{{ formsPlaceName(p, t) }}</span>
    </UBadge>
  </span>
</template>
