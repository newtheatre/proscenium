<!-- Where an automatic list or a notice takes its people from (part 4): a source, on the list's side
     or any that allows notices, then the parameters it asks for: a record, a number or a plain value. -->
<script setup lang="ts">
import type { Side } from '../../shared/codes'
import type { SourceOption } from '../../shared/views'

const props = defineProps<{ side?: Side, notices?: boolean }>()
const sourceKey = defineModel<string | null>('sourceKey', { required: true })
const params = defineModel<Record<string, string | number>>('params', { required: true })
const { t, te } = useT()

const { data } = await useAPI<{ sources: SourceOption[] }>(props.notices ? '/api/communications/notice-sources' : '/api/communications/sources', { query: computed(() => (props.side ? { side: props.side } : {})), key: computed(() => `communications:sources:${props.notices ? 'notices' : props.side}`), default: () => ({ sources: [] }) })
// A source whose side is its record's (a list's subscribers) cannot fill a list of its own.
const sources = computed(() => (data.value?.sources ?? []).filter(s => props.notices || s.side === props.side))
const items = computed(() => sources.value.map(s => ({ value: s.key, label: t(s.label) })))
const chosen = computed(() => sources.value.find(s => s.key === sourceKey.value))
// The menu speaks undefined for nothing chosen; the form keeps null. Choosing another source clears
// the parameters; a key set from outside, with its parameters, keeps them.
const picked = computed({
  get: () => sourceKey.value ?? undefined,
  set: (v: string | undefined) => {
    if ((v ?? null) !== sourceKey.value) params.value = {}
    sourceKey.value = v ?? null
  },
})
const setParam = (name: string, value: string | number | null | undefined) => { params.value = { ...params.value, [name]: value ?? '' } }
// A parameter is named by the module that declares it, else by Communications' own words for its name.
const label = (name: string, p: { label?: string }) => p.label && te(p.label) ? t(p.label) : te(`communications.sources.parameters.${name}`) ? t(`communications.sources.parameters.${name}`) : name
</script>

<template>
  <UFormField
    name="sourceKey"
    :label="t(notices ? 'communications.notices.source' : 'communications.lists.source')"
    :help="t(notices ? 'communications.notices.source-help' : 'communications.lists.source-help')"
    required
  >
    <USelectMenu
      v-model="picked"
      :items="items"
      value-key="value"
      :placeholder="t('communications.lists.source-choose')"
    />
  </UFormField>
  <template v-if="chosen">
    <UFormField
      v-for="(p, name) in chosen.parameters"
      :key="name"
      :name="`sourceParams.${name}`"
      :label="label(String(name), p)"
      :required="!p.optional"
    >
      <FieldRecord
        v-if="p.kind === 'record'"
        :model-value="(params[name] as string | undefined) ?? null"
        :record="p.type"
        @update:model-value="(v: string | number | null | undefined) => setParam(String(name), v)"
      />
      <FieldNumber
        v-else-if="p.kind === 'number'"
        :model-value="(params[name] as number | undefined) ?? null"
        :min="p.min"
        :max="p.max"
        @update:model-value="(v: string | number | null | undefined) => setParam(String(name), v)"
      />
      <CommunicationsAbilityField
        v-else-if="p.kind === 'ability'"
        :model-value="(params[name] as string | undefined) ?? null"
        @update:model-value="(v: string | null) => setParam(String(name), v)"
      />
      <UInput
        v-else
        :model-value="(params[name] as string | undefined) ?? ''"
        class="font-mono"
        @update:model-value="(v: string | number) => setParam(String(name), String(v))"
      />
    </UFormField>
  </template>
</template>
