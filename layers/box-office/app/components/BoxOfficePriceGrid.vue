<!-- The boxes for a run's or a night's prices: one money box for each ticket type in each section,
     a section's name heading its boxes only where there is more than one. Shared by the production's
     Tickets tab and a performance's set-up, which adds a line of help and a way back to the run. -->
<script setup lang="ts">
const props = defineProps<{
  sections: { id: string, name: string }[]
  types: { id: string, name: string }[]
  /** More than one section, or the house being split: each section is named. */
  sectioned: boolean
  /** The line under a box, such as what the run charges. */
  help?: (bandId: string, typeId: string) => string
}>()
/** One amount for each section and ticket type, keyed `${bandId} ${typeId}`; null is not sold. */
const prices = defineModel<Record<string, number | null>>({ required: true })
/** A box was typed in. */
const emit = defineEmits<{ typed: [bandId: string, typeId: string] }>()
defineSlots<{ after?: (scope: { bandId: string, typeId: string }) => unknown }>()
const { t } = useT()
const cell = (bandId: string, typeId: string) => `${bandId} ${typeId}`
function set(bandId: string, typeId: string, value: number | null | undefined) {
  prices.value[cell(bandId, typeId)] = value ?? null
  emit('typed', bandId, typeId)
}
const helpOf = (bandId: string, typeId: string) => props.help?.(bandId, typeId)
</script>

<template>
  <fieldset
    v-for="s in sections"
    :key="s.id"
    class="grid grid-cols-2 items-start gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
  >
    <legend
      v-if="sectioned"
      class="mb-3 font-medium"
    >
      {{ s.name }}
    </legend>
    <UFormField
      v-for="type in types"
      :key="type.id"
      :help="helpOf(s.id, type.id)"
    >
      <!-- Each box is named for its section too, so a screen reader does not hear "Member" twice. -->
      <template #label>
        <span
          v-if="sectioned"
          class="sr-only"
        >{{ s.name }}, </span>{{ type.name }}<span class="sr-only"> {{ t('box-office.setup.prices.price') }}</span>
      </template>
      <div class="flex flex-wrap items-center gap-2">
        <FieldMoney
          :model-value="prices[cell(s.id, type.id)] ?? null"
          @update:model-value="set(s.id, type.id, $event)"
        />
        <slot
          name="after"
          :band-id="s.id"
          :type-id="type.id"
        />
      </div>
    </UFormField>
  </fieldset>
</template>
