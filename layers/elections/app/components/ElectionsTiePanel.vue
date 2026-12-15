<!-- A tie the count could not break (C5, EL-10): the returning officer draws lots in the app, or
     records the lot drawn in the room by naming the option it favoured. -->
<script setup lang="ts">
import type { TieNeeded } from '../../shared/views'

const props = defineProps<{ tie: TieNeeded, names: Record<string, string> }>()
const emit = defineEmits<{ resolve: [how: 'app' | 'room', chosen?: string] }>()

const { t } = useT()
const { confirm } = useConfirm()
const room = ref(false)
const state = reactive<{ chosen: string | undefined }>({ chosen: undefined })
const nameOf = (id: string) => id === 'ron' ? t('elections.ballot.ron') : props.names[id] ?? id
const options = computed(() => props.tie.among.map(id => ({ value: id, label: nameOf(id) })))
const said = computed(() => props.tie.among.length === 2 ? t('elections.tie.two') : t('elections.tie.many', { count: props.tie.among.length }))

async function draw() {
  if (await confirm({ verb: t('elections.tie.draw'), thing: props.tie.among.map(nameOf).join(', '), consequence: t('elections.tie.draw-consequence'), tone: 'primary' })) emit('resolve', 'app')
}
</script>

<template>
  <UAlert
    color="warning"
    variant="subtle"
    icon="i-lucide-scale"
    :title="said"
    :description="t(`elections.tie.purpose.${tie.purpose}`, { stage: tie.stage, names: tie.among.map(nameOf).join(', ') })"
  >
    <template #actions>
      <div class="space-y-3">
        <div
          v-if="!room"
          class="flex flex-wrap gap-2"
        >
          <UButton
            icon="i-lucide-dices"
            :label="t('elections.tie.draw')"
            @click="draw"
          />
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-hand"
            :label="t('elections.tie.room')"
            @click="room = true"
          />
        </div>
        <UForm
          v-else
          :state="state"
          :validate="() => needs({ chosen: state.chosen })"
          class="space-y-3"
          novalidate
          @submit="emit('resolve', 'room', state.chosen)"
        >
          <UFormField
            name="chosen"
            :label="t(`elections.tie.chosen.${tie.purpose}`)"
            required
          >
            <URadioGroup
              v-model="state.chosen"
              :items="options"
            />
          </UFormField>
          <div class="flex gap-2">
            <UButton
              type="submit"
              :label="t('elections.tie.record')"
            />
            <UButton
              color="neutral"
              variant="ghost"
              :label="t('elections.tie.back')"
              @click="room = false"
            />
          </div>
        </UForm>
      </div>
    </template>
  </UAlert>
</template>
