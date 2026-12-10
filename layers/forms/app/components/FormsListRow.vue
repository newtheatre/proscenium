<!-- One form in the Forms list: its name, address or kind, responses and state, and under it what it
     is for (part 17), each place linking to the host's page where the slot gives one. A place in
     another area than the one the row is listed under says which. -->
<script setup lang="ts">
import { ULink } from '#components'
import { formsPlaceName } from '../utils/forms-terms'
import type { FormsUse } from '../utils/forms-areas'

export interface FormsListed { canEdit?: boolean, canRead?: boolean, id: string, slug: string, title: string, status: 'draft' | 'live' | 'paused' | 'closed' | 'archived', published: boolean, mode: 'submission' | 'record', responses: number | null, uses: FormsUse[] }

const props = defineProps<{ form: FormsListed, /** The area the row is listed under. */ area: string, muted?: boolean }>()
const { t } = useT()
const { nameOf } = useModuleWords()
const f = computed(() => props.form)
// A form that has been published opens on its responses, which is what people come back for; a draft opens to be built.
const where = computed(() => f.value.canRead && (!f.value.canEdit || (f.value.mode !== 'record' && f.value.published)) ? `/console/forms/${f.value.id}/responses` : `/console/forms/${f.value.id}`)
// A set of custom fields is filled in on its record: it has no address, and nobody is sent it.
const about = computed(() => [
  f.value.mode === 'record' ? t('forms.screens.list.fields') : `/${f.value.slug}`,
  f.value.mode !== 'record' && f.value.responses !== null && f.value.published ? t('forms.screens.responses.count', { count: f.value.responses }) : '',
].filter(Boolean).join(' · '))
const badge = computed(() => f.value.mode === 'record' && f.value.status === 'live' ? t('forms.screens.list.in-use') : f.value.status === 'draft' || f.value.status === 'archived' ? t(`core.states.${f.value.status}`) : t(`forms.screens.status.${f.value.status}`))
const TONE = { draft: 'neutral', live: 'success', paused: 'neutral', closed: 'neutral', archived: 'neutral' } as const
const placeText = (u: FormsUse) => u.module === props.area ? formsPlaceName(u, t) : t('forms.screens.list.use-elsewhere', { place: formsPlaceName(u, t), area: nameOf(u.module) })
</script>

<template>
  <RecordListItem
    :to="where"
    :icon="f.mode === 'record' ? 'i-lucide-list-plus' : 'i-lucide-file-text'"
    :name="f.title"
    :description="about"
    :muted="muted"
  >
    <StatusBadge
      v-if="!muted"
      :tone="TONE[f.status]"
      :label="badge"
    />
    <template
      v-if="f.uses.length"
      #below
    >
      <ul
        class="-mt-2 flex flex-wrap gap-x-4 ps-10 text-xs"
        :aria-label="t('forms.screens.list.uses', { name: f.title })"
      >
        <li
          v-for="u in f.uses"
          :key="`${u.slot}:${u.subject}`"
          class="flex min-h-6 min-w-0 items-center"
        >
          <component
            :is="u.to ? ULink : 'span'"
            v-bind="u.to ? { to: u.to, raw: true } : {}"
            class="inline-flex min-h-6 min-w-0 gap-1.5 py-1"
            :class="u.to ? 'text-primary hover:underline' : 'text-muted'"
          >
            <UIcon
              name="i-lucide-pin"
              class="mt-px size-3.5 shrink-0"
            />
            <span class="min-w-0"><span class="sr-only">{{ `${t('forms.screens.places.used-for')} ` }}</span>{{ placeText(u) }}</span>
          </component>
        </li>
      </ul>
    </template>
  </RecordListItem>
</template>
