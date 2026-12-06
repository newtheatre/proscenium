<!-- A venue's spaces on its page in Admin: each row opens the space's window, and its menu archives,
     restores or deletes it. `v-model:editing` tells the page the window is open, so a refusal is shown there. -->
<script setup lang="ts">
import type { FormSubmitEvent } from '@nuxt/ui'
import type { z } from 'zod'
import { spaceInput } from '../../server/places/input'
import type { RefusalView } from '../utils/refusal'
import type { Venue, VenueCalls, VenueOption, VenueSpace } from '../utils/venue'

const props = defineProps<{
  venue: Venue
  kinds: VenueOption[]
  presets: { id: string, name: string }[]
  /** The theatre's usual run preset, which a space with none starts from. */
  usualPreset: string | null
  doorsBeforeMinutes: number
  calls: VenueCalls
  refusal: RefusalView | null
}>()
const editing = defineModel<boolean>('editing', { required: true })
const { t } = useT()
const { $api } = useNuxtApp()
const { confirm } = useConfirm()
const spaceForm = useFormRef('spaceForm')

const liveKinds = computed(() => props.kinds.filter(k => !k.retired).map(k => ({ value: k.id, label: k.label })))
const kindLabel = (id: string) => props.kinds.find(k => k.id === id)?.label ?? ''
// A space with no usual run preset starts from the theatre's, shown first as what "none" means.
const theatrePresetName = computed(() => props.presets.find(p => p.id === props.usualPreset)?.name)
const USUAL = '__usual'
const presetItems = computed(() => [{ value: USUAL, label: theatrePresetName.value ? t('core.venue.usual-preset', { name: theatrePresetName.value }) : t('core.venue.no-preset') }, ...props.presets.map(p => ({ value: p.id, label: p.name }))])

const spaceId = ref<string | null>(null)
// A new space has no kind until one is chosen or the name gives it away ("Studio").
const kindChosen = ref(false)
const space = reactive({ name: '', kindTermId: '', defaultCapacity: null as number | null, doorsBeforeMinutes: null as number | null, runPresetId: null as string | null, performable: true, exclusive: true, description: '', accessInfo: '', managed: true, findingIt: '' })
function open(s?: VenueSpace) {
  spaceId.value = s?.id ?? null
  Object.assign(space, s
    ? { name: s.name, kindTermId: s.kindTermId, defaultCapacity: s.defaultCapacity, doorsBeforeMinutes: s.doorsBeforeMinutes, runPresetId: s.runPresetId, performable: s.performable, exclusive: s.exclusive, description: s.description ?? '', accessInfo: s.accessInfo ?? '', managed: s.managed, findingIt: s.findingIt ?? '' }
    : { name: '', kindTermId: '', defaultCapacity: null, doorsBeforeMinutes: null, runPresetId: null, performable: true, exclusive: true, description: '', accessInfo: '', managed: true, findingIt: '' })
  kindChosen.value = !!s
  editing.value = true
}
watch(() => space.name, (name) => {
  if (spaceId.value || kindChosen.value) return
  const words = name.toLowerCase()
  space.kindTermId = (words && liveKinds.value.find(k => words.includes(k.label.toLowerCase()))?.value) || ''
})
async function save(event: FormSubmitEvent<z.output<typeof spaceInput>>) {
  const body = event.data
  const { api, run, base } = props.calls
  // Changing who runs a space shows what other modules say it touches before it is saved (R-36).
  const before = props.venue.spaces.find(s => s.id === spaceId.value)
  if (before && body.managed !== undefined && body.managed !== before.managed) {
    const { lines } = await $api<{ lines: string[] }>(`${base}/spaces/${before.id}/impact` as string, { query: { managed: String(body.managed) } })
    if (lines.length && !await confirm({ verb: t('core.venue.change'), thing: before.name, consequence: lines.join(' '), button: t('core.venue.save-space') })) return
  }
  const ok = spaceId.value
    ? await run(() => api(`/spaces/${spaceId.value}`, 'PATCH', body), t('core.venue.space-saved', { name: space.name }))
    : await run(() => $api<{ id: string }>(`${base}/spaces` as string, { method: 'POST', body }), t('core.venue.space-added'), ({ id }) => api(`/spaces/${id}`, 'DELETE'))
  if (ok) editing.value = false
}
async function remove(s: VenueSpace) {
  if (!await confirm({ verb: t('core.venue.delete'), thing: s.name, consequence: t('core.venue.delete-consequence'), button: t('core.venue.delete-space') })) return
  await props.calls.run(() => props.calls.api(`/spaces/${s.id}`, 'DELETE'), t('core.venue.space-deleted', { name: s.name }))
}
// The row itself opens the space's window, so its menu holds only what changes the space's standing.
function actions(s: VenueSpace) {
  const { api, run } = props.calls
  return [[
    s.archived
      ? { label: t('core.venue.restore'), icon: 'i-lucide-archive-restore', onSelect: () => run(() => api(`/spaces/${s.id}/restore`, 'POST'), t('core.venue.space-restored', { name: s.name }), () => api(`/spaces/${s.id}/archive`, 'POST')) }
      : { label: t('core.venue.archive'), icon: 'i-lucide-archive', onSelect: () => run(() => api(`/spaces/${s.id}/archive`, 'POST'), t('core.venue.space-archived', { name: s.name }), () => api(`/spaces/${s.id}/restore`, 'POST')) },
    ...(props.venue.spaces.length > 1 ? [{ label: t('core.venue.delete'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => remove(s) }] : []),
  ]]
}
</script>

<template>
  <PageSection :title="t('core.venue.spaces')">
    <template #actions>
      <UButton
        :label="t('core.venue.add-space')"
        icon="i-lucide-plus"
        color="neutral"
        variant="outline"
        size="sm"
        @click="open()"
      />
    </template>
    <RecordList :label="t('core.venue.spaces')">
      <RecordListItem
        v-for="s in venue.spaces"
        :key="s.id"
        :name="s.name"
        :description="`${kindLabel(s.kindTermId)} · ${s.defaultCapacity ? t('core.venue.seats', { count: s.defaultCapacity }) : t('core.venue.no-capacity')}`"
        :muted="s.archived"
        @select="open(s)"
      >
        <StatusBadge
          v-if="!s.managed"
          tone="neutral"
          :label="t('core.venue.not-run-by-the')"
        />
        <StatusBadge
          v-if="s.archived"
          tone="neutral"
          :label="t('core.states.archived')"
        />
        <template #trailing>
          <RowActions
            :items="actions(s)"
            :label="t('core.venue.actions-for', { name: s.name })"
          />
        </template>
      </RecordListItem>
    </RecordList>
  </PageSection>

  <UModal
    v-model:open="editing"
    :title="spaceId ? t('core.venue.edit-space') : t('core.venue.add-space')"
  >
    <template #body>
      <UForm
        id="space-form"
        ref="spaceForm"
        :schema="spaceInput"
        :state="space"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="name"
          :label="t('core.venue.name')"
          required
        >
          <UInput
            v-model="space.name"
            maxlength="120"
          />
        </UFormField>
        <UFormField
          name="kindTermId"
          :label="t('core.venue.kind')"
          required
        >
          <USelectMenu
            v-model="space.kindTermId"
            value-key="value"
            :items="liveKinds"
            :placeholder="t('core.venue.choose-a-kind')"
            @update:model-value="kindChosen = true"
          />
        </UFormField>
        <UFormField
          name="defaultCapacity"
          :label="t('core.venue.usual-capacity')"
          :hint="t('core.form.optional')"
          :help="t('core.venue.help-box-office-and')"
        >
          <FieldNumber
            v-model="space.defaultCapacity"
            :min="1"
            :increment="false"
            :decrement="false"
            :placeholder="t('core.venue.not-set')"
          />
        </UFormField>
        <UCheckbox
          v-model="space.performable"
          name="performable"
          :label="t('core.venue.performances-can-happen-here')"
        />
        <div
          v-if="space.performable"
          class="grid gap-4 sm:grid-cols-2"
        >
          <UFormField
            name="doorsBeforeMinutes"
            :label="t('core.venue.doors-open-before')"
          >
            <MinutesInput
              v-model="space.doorsBeforeMinutes"
              :placeholder="doorsBeforeMinutes"
              :max="180"
              :label="t('core.venue.doors-open-before')"
            />
          </UFormField>
          <UFormField
            name="runPresetId"
            :label="t('core.venue.usual-run-preset')"
            :help="t('core.venue.help-what-add-a')"
          >
            <USelectMenu
              :model-value="space.runPresetId ?? USUAL"
              value-key="value"
              :items="presetItems"
              @update:model-value="space.runPresetId = $event === USUAL ? null : String($event)"
            />
          </UFormField>
        </div>
        <UCheckbox
          v-model="space.exclusive"
          name="exclusive"
          :label="t('core.venue.one-thing-at-a')"
          :description="t('core.venue.description-untick-for-a')"
        />
        <UCheckbox
          v-model="space.managed"
          name="managed"
          :label="t('core.venue.the-theatre-runs-this')"
          :description="t('core.venue.description-untick-for-a-2')"
        />
        <UFormField
          name="findingIt"
          :label="t('core.venue.finding-it')"
          :hint="t('core.form.optional')"
          :help="t('core.venue.help-a-short-note')"
        >
          <UInput
            v-model="space.findingIt"
            maxlength="200"
          />
        </UFormField>
        <UFormField
          name="accessInfo"
          :label="t('core.venue.access')"
          :hint="t('core.form.optional')"
        >
          <UTextarea
            v-model="space.accessInfo"
            :rows="2"
            maxlength="4000"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="space-form"
        :loading="spaceForm?.loading"
        :label="spaceId ? t('core.venue.save-space') : t('core.venue.add-space')"
      />
    </template>
  </UModal>
</template>
