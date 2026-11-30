<!-- Screen 6: an entry's details. Once accepted, its title and running time are its production's and
     are changed there. -->
<script setup lang="ts">
import type { EntryDetail } from '../../shared/entry'
import { ENTRY_KINDS, ENTRY_LIMITS, ENTRY_SHAPES, RIGHTS } from '../../shared/plans'

const { t } = useT()
const props = defineProps<{ entry: EntryDetail['entry'] }>()
const emit = defineEmits<{ changed: [] }>()
const open = defineModel<boolean>('open', { required: true })
const { formEl, refusal, submit } = usePlanDialog(open, () => emit('changed'))
const { $api } = useNuxtApp()

const fromEntry = (e: EntryDetail['entry']) => ({ title: e.title, kind: e.kind, shape: e.shape, minutes: e.minutes, getInMinutes: e.getInMinutes, getOutMinutes: e.getOutMinutes, performancesWanted: e.performancesWanted, rightsStatus: e.rightsStatus, staffNote: e.staffNote ?? '' })
const form = ref(fromEntry(props.entry))
watch(open, (v) => {
  if (v) {
    form.value = fromEntry(props.entry)
    refusal.value = null
  }
})
const owned = computed(() => !!props.entry.productionId)
const kinds = computed(() => ENTRY_KINDS.map(value => ({ value, label: t(`programme-planning.entry.kind.${value}`) })))
const shapes = computed(() => ENTRY_SHAPES.map(value => ({ value, label: t(`programme-planning.entry.shape.${value}`) })))
const rights = computed(() => RIGHTS.map(value => ({ value, label: t(`programme-planning.entry-page.rights.${value}`) })))

function save() {
  const { title, minutes, staffNote, ...rest } = form.value
  const body = owned.value ? { ...rest, staffNote: staffNote.trim() || null } : { ...rest, title: title.trim(), minutes, staffNote: staffNote.trim() || null }
  return submit(() => $api(`/api/programme-planning/entries/${props.entry.id}` as string, { method: 'PATCH', body }), t('programme-planning.entry-page.saved'))
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('programme-planning.entry-page.edit')"
    :description="owned ? t('programme-planning.entry-page.owned-help') : undefined"
  >
    <template #body>
      <UForm
        id="programme-planning-entry-details"
        ref="formEl"
        :state="form"
        :validate="() => owned ? [] : needs({ title: form.title.trim() })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          v-if="!owned"
          name="title"
          :label="t('programme-planning.entry.title')"
        >
          <UInput
            v-model="form.title"
            :maxlength="ENTRY_LIMITS.title"
          />
        </UFormField>
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            name="kind"
            :label="t('programme-planning.entry.kind.label')"
          >
            <USelect
              v-model="form.kind"
              :items="kinds"
            />
          </UFormField>
          <UFormField
            name="rightsStatus"
            :label="t('programme-planning.entry-page.rights.label')"
          >
            <USelect
              v-model="form.rightsStatus"
              :items="rights"
            />
          </UFormField>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            name="shape"
            :label="t('programme-planning.entry.shape.label')"
            :help="form.shape === 'drop-in' ? t('programme-planning.entry.shape.drop-in-help') : undefined"
          >
            <USelect
              v-model="form.shape"
              :items="shapes"
            />
          </UFormField>
          <UFormField
            v-if="!owned && form.shape === 'timed'"
            name="minutes"
            :label="t('programme-planning.entry.minutes')"
          >
            <MinutesInput
              v-model="form.minutes"
              :min="1"
              :max="ENTRY_LIMITS.minutes"
            />
          </UFormField>
        </div>
        <div class="grid gap-4 sm:grid-cols-3">
          <UFormField
            name="getInMinutes"
            :label="t('programme-planning.entry.get-in')"
          >
            <MinutesInput
              v-model="form.getInMinutes"
              :max="ENTRY_LIMITS.getInOut"
            />
          </UFormField>
          <UFormField
            name="getOutMinutes"
            :label="t('programme-planning.entry.get-out')"
          >
            <MinutesInput
              v-model="form.getOutMinutes"
              :max="ENTRY_LIMITS.getInOut"
            />
          </UFormField>
          <UFormField
            name="performancesWanted"
            :label="t('programme-planning.entry.wanted')"
          >
            <FieldNumber
              v-model="form.performancesWanted"
              :min="1"
              :max="ENTRY_LIMITS.wanted"
            />
          </UFormField>
        </div>
        <UFormField
          name="staffNote"
          :label="t('programme-planning.entry-page.note')"
          :help="t('programme-planning.entry-page.note-help')"
        >
          <UTextarea
            v-model="form.staffNote"
            :maxlength="ENTRY_LIMITS.note"
            autoresize
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="programme-planning-entry-details"
        class="ms-auto"
        :loading="formEl?.loading"
        :label="t('programme-planning.entry-page.save')"
      />
    </template>
  </UModal>
</template>
