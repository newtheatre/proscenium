<!-- A collection's details (C-60): name, address, colour, season and its words, saved together with
     Undo. Bound to a season, the collection takes only that season's productions (CL1). -->
<script setup lang="ts">
interface Details { id: string, slug: string, name: string, summary: string | null, description: string | null, colour: string, seasonId: string | null }

const props = defineProps<{ collection: Details, seasons: { id: string, name: string, state: string }[] }>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const { offer } = useUndo()
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const ANY = 'any' // the season select's value for a collection open to any season

const details = reactive({ name: '', slug: '', colour: '', seasonId: ANY, summary: '', description: '' })
watch(() => props.collection, (c) => {
  Object.assign(details, { name: c.name, slug: c.slug, colour: c.colour, seasonId: c.seasonId ?? ANY, summary: c.summary ?? '', description: c.description ?? '' })
}, { immediate: true })
const seasonItems = computed(() => [
  { value: ANY, label: t('core.collections.any-season') },
  ...props.seasons.filter(s => s.state !== 'archived' || s.id === props.collection.seasonId).map(s => ({ value: s.id, label: s.name })),
])
const detailsForm = useFormRef('detailsForm')
const patch = (body: object) => $api(`/api/core/collections/${props.collection.id}` as string, { method: 'PATCH', body })

async function save() {
  const before = props.collection
  const back = { name: before.name, colour: before.colour, seasonId: before.seasonId, summary: before.summary ?? '', description: before.description ?? '' }
  refusal.value = null
  try {
    await patch({ name: details.name, slug: details.slug, colour: details.colour, seasonId: details.seasonId === ANY ? null : details.seasonId, summary: details.summary, description: details.description })
    emit('changed')
    offer(t('core.collections.saved'), async () => {
      await patch(back)
      emit('changed')
    })
  }
  catch (e) {
    refusal.value = toRefusal(e)
    detailsForm.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <PageSection :title="t('core.collections.details')">
    <UForm
      id="collection-details"
      ref="detailsForm"
      :state="details"
      :validate="() => needs({ name: details.name, slug: details.slug, colour: details.colour })"
      class="space-y-4"
      novalidate
      @submit="save"
    >
      <RefusalNotice :refusal="refusal" />
      <UFormField
        name="name"
        :label="t('core.collections.name')"
        required
      >
        <UInput
          v-model="details.name"
          maxlength="80"
        />
      </UFormField>
      <UFormField
        name="slug"
        :label="t('core.collections.address')"
        :help="t('core.collections.address-help')"
        required
      >
        <UInput
          v-model="details.slug"
          maxlength="60"
        >
          <template #leading>
            <span class="text-sm text-muted">/collections/</span>
          </template>
        </UInput>
      </UFormField>
      <UFormField
        name="colour"
        :label="t('core.collections.colour')"
        :help="t('core.collections.colour-help')"
        required
      >
        <div class="flex flex-wrap items-center gap-3">
          <FieldColour v-model="details.colour" />
          <CollectionChip
            v-if="/^#[0-9a-f]{6}$/i.test(details.colour)"
            :name="details.name || t('core.collections.preview')"
            :colour="details.colour"
          />
        </div>
      </UFormField>
      <UFormField
        name="seasonId"
        :label="t('core.collections.season')"
        :help="t('core.collections.season-help')"
      >
        <USelectMenu
          v-model="details.seasonId"
          value-key="value"
          :items="seasonItems"
        />
      </UFormField>
      <UFormField
        name="summary"
        :label="t('core.collections.summary')"
        :help="t('core.collections.summary-help')"
      >
        <UTextarea
          v-model="details.summary"
          :rows="2"
          maxlength="300"
        />
      </UFormField>
      <UFormField
        name="description"
        :label="t('core.collections.page')"
        :help="t('core.collections.page-help')"
      >
        <UTextarea
          v-model="details.description"
          :rows="8"
          maxlength="5000"
        />
      </UFormField>
    </UForm>
    <template #footer>
      <UButton
        type="submit"
        form="collection-details"
        :loading="detailsForm?.loading"
        :label="t('core.collections.save')"
      />
    </template>
  </PageSection>
</template>
