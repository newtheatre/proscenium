<!-- One field of a PageForm (UI-13): the control for its kind, bound to its value. A choice of many is
     square ticks; a tick that opens a note, or ticks in groups, is a list of single checkboxes. -->
<script setup lang="ts">
import type { FormField, FormValues } from './PageForm.vue'

type Tick = { value: string | number, note?: string }
const props = defineProps<{ field: FormField }>()
const value = defineModel<FormValues[string]>()
// A question that heads its part of the form, and a part's own heading, are one size.
const headingClass = 'text-lg font-semibold text-highlighted'

// A tick list holds { value, note? } for each ticked option, in the order of the options.
const ticks = () => (value.value as Tick[] | undefined) ?? []
const tickOf = (option: string | number) => ticks().find(x => x.value === option)
const inOrder = (kept: Tick[]) => (props.field.options ?? []).flatMap(o => kept.filter(x => x.value === o.value))
function setTick(option: string | number, on: boolean | 'indeterminate') {
  const kept = ticks().filter(x => x.value !== option)
  value.value = inOrder(on === true ? [...kept, tickOf(option) ?? { value: option }] : kept)
}
function setTicks(values: string[]) {
  value.value = (props.field.options ?? []).filter(o => values.includes(String(o.value))).map(o => tickOf(o.value) ?? { value: o.value })
}
function setNote(option: string | number, note: string) {
  value.value = ticks().map(x => x.value === option ? (note ? { value: option, note } : { value: option }) : x)
}
// Ticks whose options name groups are drawn as one small fieldset per group, in the options' order.
const grouped = computed(() => props.field.kind === 'ticks' && (props.field.options ?? []).some(o => o.group))
function groupsOf() {
  const out: { label: string | null, options: NonNullable<FormField['options']> }[] = []
  for (const o of props.field.options ?? []) {
    const label = o.group ?? null
    const last = out.find(x => x.label === label)
    if (last) last.options.push(o)
    else out.push({ label, options: [o] })
  }
  return out
}
</script>

<template>
  <UTextarea
    v-if="field.kind === 'textarea'"
    v-model="value"
    :placeholder="field.placeholder"
  />
  <URadioGroup
    v-else-if="field.kind === 'radio'"
    v-model="value"
    :items="(field.options ?? []).map(o => ({ value: o.value, label: o.label, description: o.description }))"
    value-key="value"
    :legend="field.label"
    :orientation="(field.options ?? []).some(o => o.description) ? 'vertical' : 'horizontal'"
    :ui="field.heading ? { legend: 'mb-4' } : undefined"
  >
    <template
      v-if="field.heading"
      #legend
    >
      <h2 :class="headingClass">
        {{ field.label }}
      </h2>
    </template>
  </URadioGroup>
  <!-- A choice of many is square ticks (UCheckboxGroup), never a radio-like control.
     Only when each tick opens its own note is it a list of single checkboxes. -->
  <UCheckboxGroup
    v-else-if="field.kind === 'ticks' && !field.notes && !grouped"
    :model-value="((value ?? []) as { value: string | number }[]).map(x => String(x.value))"
    :items="(field.options ?? []).map(o => ({ value: String(o.value), label: o.label, description: o.description }))"
    value-key="value"
    :legend="field.label"
    :ui="field.heading ? { legend: 'mb-4' } : undefined"
    @update:model-value="(v: unknown) => setTicks(v as string[])"
  >
    <template
      v-if="field.heading"
      #legend
    >
      <h2 :class="headingClass">
        {{ field.label }}
      </h2>
      <span
        v-if="field.help"
        class="mt-1 block text-sm font-normal text-muted"
      >{{ field.help }}</span>
    </template>
  </UCheckboxGroup>
  <fieldset
    v-else-if="field.kind === 'ticks'"
    class="space-y-3"
  >
    <legend
      v-if="field.heading"
      class="mb-4"
    >
      <h2 :class="headingClass">
        {{ field.label }}
      </h2>
      <span
        v-if="field.help"
        class="mt-1 block text-sm font-normal text-muted"
      >{{ field.help }}</span>
    </legend>
    <legend
      v-else
      class="sr-only"
    >
      {{ field.label }}
    </legend>
    <component
      :is="part.label ? 'fieldset' : 'div'"
      v-for="part in groupsOf()"
      :key="part.label ?? ''"
      class="space-y-3"
      :class="part.label && 'pt-2'"
    >
      <legend
        v-if="part.label"
        class="mb-3 text-xs font-semibold text-muted"
      >
        {{ part.label }}
      </legend>
      <div
        v-for="o in part.options"
        :key="String(o.value)"
        class="space-y-2"
      >
        <UCheckbox
          :id="`${field.name}-${o.value}`"
          :model-value="!!tickOf(o.value)"
          :label="o.label"
          :description="o.description"
          @update:model-value="setTick(o.value, $event)"
        />
        <UFormField
          v-if="field.notes && tickOf(o.value)"
          :label="field.notes.label"
          :hint="`${(tickOf(o.value)?.note ?? '').length}/${field.notes.max}`"
          class="ms-7"
        >
          <UInput
            :model-value="tickOf(o.value)?.note ?? ''"
            :maxlength="field.notes.max"
            @update:model-value="setNote(o.value, String($event))"
          />
        </UFormField>
      </div>
    </component>
  </fieldset>
  <USelect
    v-else-if="field.kind === 'select'"
    v-model="value"
    :items="field.options ?? []"
    value-key="value"
  />
  <FieldRequirements
    v-else-if="field.kind === 'requirements'"
    v-model="value"
    :choices="(field.options ?? []).map(o => ({ value: String(o.value), label: o.label }))"
  />
  <UFileUpload
    v-else-if="field.kind === 'files'"
    v-model="value"
    multiple
    :accept="field.accept"
    :label="field.placeholder"
    layout="list"
  />
  <UCheckbox
    v-else-if="field.kind === 'checkbox'"
    v-model="value"
    :label="field.label"
    :description="field.help"
  />
  <UInputNumber
    v-else-if="field.kind === 'number'"
    v-model="value"
  />
  <FieldMoney
    v-else-if="field.kind === 'money'"
    v-model="value"
  />
  <FieldDate
    v-else-if="field.kind === 'date'"
    v-model="value"
  />
  <FieldDateRange
    v-else-if="field.kind === 'daterange'"
    v-model="value"
  />
  <FieldDateTime
    v-else-if="field.kind === 'datetime'"
    v-model="value"
  />
  <UInput
    v-else
    v-model="value"
    :type="field.kind"
    :placeholder="field.placeholder"
  />
</template>
