<!-- A venue's access features on its page in Admin: ticked, each with a short note, for the whole venue
     or for one of its spaces. A retired feature shows only while it is ticked. -->
<script setup lang="ts">
import type { Venue, VenueCalls, VenueOption } from '../utils/venue'

const props = defineProps<{ venue: Venue, features: VenueOption[], calls: VenueCalls }>()
const { t } = useT()
const accessForm = useFormRef('accessForm')

const WHOLE = 'venue'
const scope = ref(WHOLE)
const scopes = computed(() => [{ value: WHOLE, label: t('core.venue.whole-venue') }, ...props.venue.spaces.map(s => ({ value: s.id, label: s.name }))])
const chosen = reactive<Record<string, { on: boolean, note: string }>>({})
function load() {
  const spaceId = scope.value === WHOLE ? null : scope.value
  for (const f of props.features) {
    const row = props.venue.access.find(a => a.termId === f.id && a.spaceId === spaceId)
    chosen[f.id] = { on: !!row, note: row?.note ?? '' }
  }
}
watch([() => props.venue, scope], load, { immediate: true })
const shown = computed(() => props.features.filter(f => !f.retired || chosen[f.id]?.on))
const save = () => props.calls.run(() => props.calls.api('/access', 'PUT', {
  spaceId: scope.value === WHOLE ? null : scope.value,
  features: shown.value.filter(f => chosen[f.id]?.on).map(f => ({ termId: f.id, note: chosen[f.id]!.note.trim() || null })),
}), t('core.venue.access-saved'))
</script>

<template>
  <PageSection
    :title="t('core.venue.access-features')"
    :description="t('core.venue.description-tick-what-the')"
  >
    <UForm
      id="venue-access"
      ref="accessForm"
      :state="chosen"
      class="space-y-3"
      novalidate
      @submit="save"
    >
      <UFormField
        v-if="venue.spaces.length > 1"
        :label="t('core.venue.features-of')"
      >
        <USelectMenu
          v-model="scope"
          value-key="value"
          :items="scopes"
        />
      </UFormField>
      <div
        v-for="f in shown"
        :key="f.id"
        class="flex flex-wrap items-center gap-x-3 gap-y-1"
      >
        <UCheckbox
          v-model="chosen[f.id]!.on"
          :label="f.label"
          class="max-sm:basis-full sm:w-56"
        />
        <UInput
          v-if="chosen[f.id]!.on"
          v-model="chosen[f.id]!.note"
          :placeholder="t('core.venue.placeholder-note-such-as')"
          :aria-label="t('core.venue.note-on', { feature: f.label })"
          maxlength="200"
          size="sm"
          class="flex-1 max-sm:ms-6"
        />
      </div>
    </UForm>
    <template #footer>
      <UButton
        type="submit"
        form="venue-access"
        :loading="accessForm?.loading"
        :label="t('core.venue.save-access-features')"
      />
    </template>
  </PageSection>
</template>
