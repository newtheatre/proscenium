<!-- What this reader may do to an open disposal: approve or decline it as a second person (D2), or
     mark it done once it has gone (D3). -->
<script setup lang="ts">
import type { ItemDisposal } from '../../shared/disposals'

defineProps<{ disposal: ItemDisposal, busy?: boolean }>()
const emit = defineEmits<{ decide: [decision: 'approved' | 'declined'], finish: [] }>()
const { t } = useT()
</script>

<template>
  <div class="flex flex-wrap gap-2">
    <template v-if="disposal.canDecide">
      <UButton
        :label="t('inventory.disposal.approve')"
        :loading="busy"
        @click="emit('decide', 'approved')"
      />
      <UButton
        color="neutral"
        variant="outline"
        :label="t('inventory.disposal.decline')"
        :disabled="busy"
        @click="emit('decide', 'declined')"
      />
    </template>
    <UButton
      v-if="disposal.canFinish"
      color="neutral"
      variant="outline"
      icon="i-lucide-check"
      :label="t('inventory.disposal.mark-done')"
      :loading="busy"
      @click="emit('finish')"
    />
  </div>
</template>
