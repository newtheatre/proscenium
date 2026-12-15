<!-- What a form is used for: one quiet badge for each place it holds on another module's record, by
     the slot's name and the record's (part 17). Nothing is drawn for a form that holds none. With
     `linked` (the builder's own page) a badge goes to the host's page where the slot gives one; in the
     layer the person is on that page already. -->
<script setup lang="ts">
import { ULink } from '#components'
import { formsPlaceName, type FormsPlace } from '../utils/forms-terms'

const props = defineProps<{ places: (FormsPlace & { to?: string | null })[], linked?: boolean }>()
const { t } = useT()
const toOf = (p: { to?: string | null }) => props.linked && p.to ? p.to : null
</script>

<template>
  <span
    v-if="places.length"
    class="flex flex-wrap items-center gap-1.5"
  >
    <component
      :is="toOf(p) ? ULink : 'span'"
      v-for="p in places"
      :key="`${p.slot}:${p.subject}`"
      v-bind="toOf(p) ? { to: toOf(p), raw: true, class: 'group/place flex min-w-0 rounded-md' } : { class: 'flex min-w-0' }"
    >
      <UBadge
        color="neutral"
        variant="subtle"
        icon="i-lucide-pin"
        :trailing-icon="toOf(p) ? 'i-lucide-chevron-right' : undefined"
        class="min-w-0"
        :class="toOf(p) && 'group-hover/place:bg-accented'"
      >
        <span class="truncate"><span class="sr-only">{{ `${t('forms.screens.places.used-for')} ` }}</span>{{ formsPlaceName(p, t) }}</span>
      </UBadge>
    </component>
  </span>
</template>
