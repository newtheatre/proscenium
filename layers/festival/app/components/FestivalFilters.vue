<!-- The timetable's filters (TT-6): a search box, and a Filters button that opens a sheet of every
     kind, each offering only the choices the day has. The page keeps them in the address. -->
<script setup lang="ts">
import { parseTime } from '@internationalized/date'
import { clockOf, minutesOf } from '../../shared/festival'
import { filterCount, LENGTHS, NO_FILTERS } from '../../shared/filters'
import type { TimetableFilters } from '../../shared/filters'
import { GET_IN } from '../../shared/timetable'
import type { TimetableColumn, TimetableEntry } from '../../shared/timetable'

const props = defineProps<{ entries: TimetableEntry[], columns: TimetableColumn[], shown: number }>()
const filters = defineModel<TimetableFilters>({ required: true })
const { t } = useT()
const open = ref(false)

const uniqueBy = <T extends { id: string }>(items: T[]) => [...new Map(items.map(i => [i.id, i])).values()]
const options = computed(() => ({
  category: [...new Set(props.entries.map(e => e.category).filter((c): c is string => !!c))].sort().map(c => ({ label: c, value: c })),
  collection: uniqueBy(props.entries.flatMap(e => e.collections ?? [])).map(c => ({ label: c.name, value: c.id })),
  column: props.columns.filter(c => props.entries.some(e => e.column === c.id)).map(c => ({ label: c.label || t('festival.public.other-venues'), value: c.id })),
  access: uniqueBy(props.entries.flatMap(e => e.access ?? [])).map(a => ({ label: a.label, value: a.id })),
  getIn: GET_IN.filter(g => props.entries.some(e => e.getIn === g)).map(g => ({ label: t(`festival.get-in.${g}`), value: g })),
  kind: (['timed', 'drop-in'] as const).filter(k => props.entries.some(e => e.dropIn === (k === 'drop-in'))).map(k => ({ label: t(`festival.filters.kinds.${k}`), value: k })),
  length: LENGTHS.map(l => ({ label: t(`festival.filters.lengths.${l}`), value: l })),
}))
const lists = ['category', 'collection', 'column', 'access'] as const
const checks = ['getIn', 'kind', 'length'] as const

const set = <K extends keyof TimetableFilters>(key: K, value: TimetableFilters[K]) => { filters.value = { ...filters.value, [key]: value } }
const asTime = (minutes: number | null) => minutes === null ? undefined : parseTime(clockOf(minutes))
const clock = (value: unknown) => value ? String(value).slice(0, 5) : '' // not-policy: HH:mm
function setFrom(value: unknown) {
  set('from', minutesOf(clock(value)))
}
function setUntil(value: unknown) {
  set('until', minutesOf(clock(value), filters.value.from))
}
const count = computed(() => filterCount({ ...filters.value, q: '' }))
</script>

<template>
  <div class="mb-4 flex flex-wrap items-center gap-2">
    <UInput
      :model-value="filters.q"
      icon="i-lucide-search"
      :placeholder="t('festival.filters.search')"
      :aria-label="t('festival.filters.search')"
      class="sm:w-64"
      @update:model-value="v => set('q', String(v ?? ''))"
      @keydown.esc="set('q', '')"
    >
      <template
        v-if="filters.q"
        #trailing
      >
        <IconButton
          icon="i-lucide-x"
          size="sm"
          variant="link"
          :label="t('festival.filters.clear-search')"
          @click="set('q', '')"
        />
      </template>
    </UInput>
    <USlideover
      v-model:open="open"
      :title="t('festival.filters.title')"
    >
      <UButton
        icon="i-lucide-sliders-horizontal"
        color="neutral"
        variant="outline"
        :label="t('festival.filters.button')"
      >
        <template
          v-if="count"
          #trailing
        >
          <UBadge
            :label="String(count)"
            size="sm"
          />
        </template>
      </UButton>
      <template #body>
        <div class="space-y-5">
          <template
            v-for="key in lists"
            :key="key"
          >
            <UFormField
              v-if="options[key].length"
              :label="t(`festival.filters.${key}`)"
            >
              <USelectMenu
                :model-value="filters[key]"
                :items="options[key]"
                value-key="value"
                multiple
                @update:model-value="v => set(key, v)"
              />
            </UFormField>
          </template>
          <template
            v-for="key in checks"
            :key="key"
          >
            <UCheckboxGroup
              v-if="options[key].length > 1"
              :legend="t(`festival.filters.${key}`)"
              :model-value="filters[key]"
              :items="options[key]"
              @update:model-value="v => set(key, v as never)"
            />
          </template>
          <FieldGroup :title="t('festival.filters.time')">
            <UFormField :label="t('festival.filters.from')">
              <UInputTime
                :model-value="asTime(filters.from)"
                :hour-cycle="24"
                @update:model-value="setFrom"
              />
            </UFormField>
            <UFormField :label="t('festival.filters.until')">
              <UInputTime
                :model-value="asTime(filters.until)"
                :hour-cycle="24"
                @update:model-value="setUntil"
              />
            </UFormField>
          </FieldGroup>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-between gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            :label="t('festival.filters.clear')"
            @click="filters = { ...NO_FILTERS }"
          />
          <UButton
            :label="t('festival.filters.show', { count: shown })"
            @click="open = false"
          />
        </div>
      </template>
    </USlideover>
    <UButton
      v-if="filterCount(filters) && shown"
      color="neutral"
      variant="link"
      :label="t('festival.filters.clear')"
      @click="filters = { ...NO_FILTERS }"
    />
  </div>
</template>
