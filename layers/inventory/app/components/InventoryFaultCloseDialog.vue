<!-- Closing a fault (F2, F3): what was done and, for a repair, the item's condition now; writing off
     proposes the item's disposal for someone else to approve. -->
<script setup lang="ts">
import { CONDITIONS, type Condition } from '../../shared/states'
import type { Closing } from '../composables/useFaultPage'

defineProps<{ busy?: boolean, refusal?: Refusal | null }>()
const outcome = defineModel<Closing['outcome'] | null>('outcome', { required: true })
const emit = defineEmits<{ save: [closing: Closing] }>()
const { t } = useT()
const open = computed({ get: () => outcome.value !== null, set: (v) => { if (!v) outcome.value = null } })
const state = reactive({ resolution: '', condition: 'good' as Condition })
watch(outcome, () => Object.assign(state, { resolution: '', condition: 'good' as Condition }))
const conditions = computed(() => CONDITIONS.map(c => ({ value: c, label: t(`inventory.conditions.${c}`) })))

const validate = () => state.resolution.trim() ? [] : [{ name: 'resolution', message: t('inventory.fault.resolution-needed') }]
const submit = () => emit('save', outcome.value === 'repaired'
  ? { outcome: 'repaired', resolution: state.resolution, condition: state.condition }
  : { outcome: 'written-off', resolution: state.resolution })
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(outcome === 'written-off' ? 'inventory.fault.write-off-title' : 'inventory.fault.repair-title')"
    :description="outcome === 'written-off' ? t('inventory.fault.write-off-help') : undefined"
  >
    <template #body>
      <UForm
        id="inventory-fault-close"
        class="space-y-4"
        :state="state"
        :validate="validate"
        novalidate
        @submit="submit"
      >
        <RefusalNotice :refusal="refusal ?? null" />
        <UFormField
          name="resolution"
          :label="t(outcome === 'written-off' ? 'inventory.fault.why-written-off' : 'inventory.fault.what-was-done')"
          :help="t('inventory.fault.description-help')"
          required
        >
          <UTextarea
            v-model="state.resolution"
            maxlength="1000"
          />
        </UFormField>
        <UFormField
          v-if="outcome === 'repaired'"
          name="condition"
          :label="t('inventory.item.condition')"
        >
          <USelect
            v-model="state.condition"
            :items="conditions"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="inventory-fault-close"
        :loading="busy"
        :label="t(outcome === 'written-off' ? 'inventory.fault.write-off' : 'inventory.fault.repair')"
      />
    </template>
  </UModal>
</template>
