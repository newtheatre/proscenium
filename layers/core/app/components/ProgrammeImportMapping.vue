<!-- What a programme import's names stand for here (C-63): each room a space or Skip, each category
     a production category and each track a collection. A name left unmatched in rooms is refused
     on the preview until it is chosen. -->
<script setup lang="ts">
import type { ImportMapping, ImportView } from '../../shared/programme-import'

const props = defineProps<{ of: ImportView }>()
const emit = defineEmits<{ save: [mapping: ImportMapping] }>()
const { t } = useT()
const NONE = 'none' // a category or track left as no category or collection
const SKIP = 'skip'

const rooms = reactive<Record<string, string | undefined>>({})
const categories = reactive<Record<string, string>>({})
const tracks = reactive<Record<string, string>>({})
watch(() => props.of, (now) => {
  for (const r of now.summary.rooms) rooms[r] = now.mapping.rooms[r]
  for (const c of now.summary.categories) categories[c] = now.mapping.categories[c] ?? NONE
  for (const c of now.summary.tracks) tracks[c] = now.mapping.tracks[c] ?? NONE
}, { immediate: true })

const spaceItems = computed(() => [{ value: SKIP, label: t('core.imports.skip') }, ...props.of.options.spaces])
const categoryItems = computed(() => [{ value: NONE, label: t('core.imports.no-category') }, ...props.of.options.categories])
const trackItems = computed(() => [{ value: NONE, label: t('core.imports.no-collection') }, ...props.of.options.collections])
const chosen = (from: Record<string, string | undefined>) => Object.fromEntries(Object.entries(from).filter((e): e is [string, string] => !!e[1] && e[1] !== NONE))
const save = () => emit('save', { rooms: chosen(rooms), categories: chosen(categories), tracks: chosen(tracks) })
</script>

<template>
  <UForm
    :state="rooms"
    class="space-y-6"
    novalidate
    @submit="save"
  >
    <FieldGroup
      :title="t('core.imports.rooms')"
      first
      :description="t('core.imports.rooms-help')"
    >
      <UFormField
        v-for="room in of.summary.rooms"
        :key="room"
        :name="room"
        :label="room"
      >
        <USelectMenu
          v-model="rooms[room]"
          value-key="value"
          :items="spaceItems"
          :placeholder="t('core.imports.choose-space')"
          class="sm:w-80"
        />
      </UFormField>
    </FieldGroup>
    <FieldGroup
      v-if="of.summary.categories.length"
      :title="t('core.imports.categories')"
      :description="t('core.imports.categories-help')"
    >
      <UFormField
        v-for="name in of.summary.categories"
        :key="name"
        :label="name"
      >
        <USelect
          v-model="categories[name]"
          :items="categoryItems"
          class="sm:w-80"
        />
      </UFormField>
    </FieldGroup>
    <FieldGroup
      v-if="of.summary.tracks.length"
      :title="t('core.imports.tracks')"
      :description="t('core.imports.tracks-help')"
    >
      <UFormField
        v-for="name in of.summary.tracks"
        :key="name"
        :label="name"
      >
        <USelect
          v-model="tracks[name]"
          :items="trackItems"
          class="sm:w-80"
        />
      </UFormField>
    </FieldGroup>
    <UButton
      type="submit"
      color="neutral"
      variant="outline"
      icon="i-lucide-refresh-cw"
      loading-auto
      :label="t('core.imports.save-mapping')"
    />
  </UForm>
</template>
