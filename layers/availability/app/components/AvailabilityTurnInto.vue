<!-- Turn into… (S10, AV-17): offered only when the organiser may make at least one thing from these
     groups; each opens its owner's prefilled draft in a new tab. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { TurnBody } from '../composables/useTurnInto'

const props = defineProps<{ groupIds: string[], body: TurnBody }>()
const emit = defineEmits<{ turned: [targetId: string] }>()
const { t } = useT()
const { targets, turning, turn } = useTurnInto(() => props.groupIds)
const items = computed<DropdownMenuItem[]>(() => targets.value.map(target => ({
  label: target.label,
  icon: 'i-lucide-external-link',
  onSelect: async () => {
    if (await turn(target, props.body)) emit('turned', target.id)
  },
})))
</script>

<template>
  <UDropdownMenu
    v-if="items.length"
    :items="items"
  >
    <UButton
      :label="t('availability.target.turn-into')"
      icon="i-lucide-forward"
      trailing-icon="i-lucide-chevron-down"
      color="neutral"
      variant="outline"
      :loading="turning"
    />
  </UDropdownMenu>
</template>
