<!-- Adding a resource, such as a piano or a van, or making a space the theatre does not run into an
     external room (SP-10, SP-11): both ask who to contact and what bookers are told. -->
<script setup lang="ts">
const props = defineProps<{ making: { id: string, name: string } | null, venues: { id: string, name: string }[] }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const resourceForm = useFormRef('resourceForm')

const blank = () => ({ name: '', homeVenueId: null as string | null, control: 'own' as 'own' | 'external', externalContact: '', approvalNote: '' })
const form = ref(blank())
// A select cannot hold null, so having none is an item of its own.
const NONE = 'none'
const venueItems = computed(() => [{ value: NONE, label: t('spaces.bookables.no-home-venue') }, ...props.venues.map(v => ({ value: v.id, label: v.name }))])
const controlItems = computed(() => [{ value: 'own', label: t('spaces.bookables.control.own') }, { value: 'external', label: t('spaces.bookables.control.external') }])
const external = computed(() => props.making ? true : form.value.control === 'external')
watch(open, (now) => {
  if (!now) return
  form.value = props.making ? { ...blank(), control: 'external' } : blank()
  refusal.value = null
}, { immediate: true })

async function save() {
  refusal.value = null
  const note = { externalContact: external.value ? form.value.externalContact.trim() || null : null, approvalNote: form.value.approvalNote.trim() || null }
  const body = props.making
    ? { spaceId: props.making.id, ...note }
    : { name: form.value.name.trim(), homeVenueId: form.value.homeVenueId, control: form.value.control, ...note }
  try {
    const made = await $api<{ bookableId: string }>('/api/spaces/bookables', { method: 'POST', body })
    open.value = false
    await navigateTo(`/admin/modules/spaces/bookables/${made.bookableId}`)
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="making ? t('spaces.bookables.make-external-title', { name: making.name }) : t('spaces.bookables.add-resource')"
  >
    <template #body>
      <UForm
        id="spaces-new-bookable"
        ref="resourceForm"
        class="space-y-4"
        :state="form"
        :validate="() => making ? [] : needs({ name: form.name })"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <template v-if="!making">
          <UFormField
            name="name"
            :label="t('spaces.bookables.name')"
            :help="t('spaces.bookables.name-help')"
            required
          >
            <UInput
              v-model="form.name"
              maxlength="80"
            />
          </UFormField>
          <UFormField
            :label="t('spaces.bookables.home-venue')"
            :help="t('spaces.bookables.home-venue-help')"
          >
            <USelect
              :model-value="form.homeVenueId ?? NONE"
              :items="venueItems"
              @update:model-value="form.homeVenueId = $event === NONE ? null : $event as string"
            />
          </UFormField>
          <UFormField :label="t('spaces.bookables.control.label')">
            <USelect
              v-model="form.control"
              :items="controlItems"
            />
          </UFormField>
        </template>
        <UFormField
          v-if="external"
          :label="t('spaces.bookables.contact')"
          :help="t('spaces.bookables.contact-help')"
        >
          <UInput
            v-model="form.externalContact"
            maxlength="200"
          />
        </UFormField>
        <UFormField
          :label="t('spaces.bookables.approval-note')"
          :help="t('spaces.bookables.approval-note-help')"
        >
          <UTextarea
            v-model="form.approvalNote"
            maxlength="500"
            :rows="2"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="spaces-new-bookable"
        :loading="resourceForm?.loading"
        :label="making ? t('spaces.bookables.make-external') : t('spaces.bookables.add-resource')"
      />
      <UButton
        color="neutral"
        variant="ghost"
        :label="t('spaces.book.cancel')"
        @click="open = false"
      />
    </template>
  </UModal>
</template>
