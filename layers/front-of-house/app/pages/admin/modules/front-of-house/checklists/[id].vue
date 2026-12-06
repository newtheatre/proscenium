<!-- One checklist, items and all, on a page of its own (Front of house specification, part 5); `new`
     adds one. An item can ask for a reading. A run keeps the items it started with, so saving is safe. -->
<script setup lang="ts">
import type { Checklist } from '../../../../../composables/useChecklistForm'

const { t } = useT()
const write = useAct()
const { toRefusal } = useRefusal()
const toast = useToast()
const route = useRoute()
const id = computed(() => String(route.params.id))
const adding = computed(() => id.value === 'new')
const { data, status, error, refresh } = await useAPI<{ checklists: Checklist[], archived?: Checklist[] }>('/api/front-of-house/checklists', { key: 'front-of-house:checklists' })
const { data: choices } = await useAPI<{ venues: { id: string, name: string }[], duties: { id: string, name: string }[] }>('/api/front-of-house/choices', { key: 'front-of-house:choices' })
const list = computed(() => adding.value ? undefined : data.value?.checklists.find(c => c.id === id.value))

const ANY = ANY_CHECKLIST_PLACE
const moments = computed(() => (['pre-show', 'post-show', 'other'] as const).map(value => ({ value, label: t(`front-of-house.checklists.moment.${value}`) })))
const venueItems = computed(() => [{ value: ANY, label: t('front-of-house.any-venue') }, ...(choices.value?.venues ?? []).map(v => ({ value: v.id, label: v.name }))])
const dutyItems = computed(() => [{ value: ANY, label: t('front-of-house.checklists.any-duty') }, ...(choices.value?.duties ?? []).map(d => ({ value: d.id, label: d.name }))])

const form = ref(checklistForm(list.value))
const opened = ref(list.value)
// The list arrives or changes underneath: the form follows it unless something has been typed.
watch(list, (now) => {
  if (checklistChanged(form.value, opened.value)) return
  form.value = checklistForm(now)
  opened.value = now
})
const saved = ref(false)
useLeaveGuard(() => !saved.value && checklistChanged(form.value, opened.value))

const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
async function save() {
  refusal.value = null
  const body = checklistBody(form.value)
  try {
    if (list.value) await write(`/api/front-of-house/checklists/${encodeURIComponent(list.value.id)}`, { method: 'PUT', body })
    else await write('/api/front-of-house/checklists', { method: 'POST', body })
    toast.add({ title: t(list.value ? 'front-of-house.checklists.saved' : 'front-of-house.checklists.added', { name: body.name }), color: 'success' })
    saved.value = true
    await refresh()
    await navigateTo(CHECKLISTS_ADDRESS)
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const title = computed(() => list.value ? t('front-of-house.checklists.edit-title', { name: list.value.name }) : t('front-of-house.checklists.add-title'))
const trail = computed(() => [{ label: t('front-of-house.navigation.checklists.label'), to: CHECKLISTS_ADDRESS }])
const fhChecklistForm = useFormRef('fhChecklistForm')
</script>

<template>
  <PageFrame
    :title="title"
    :trail="trail"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!adding && !list"
        :title="t('front-of-house.checklists.not-found.title')"
        :description="t('front-of-house.checklists.not-found.description')"
        icon="i-lucide-list-checks"
        :action="{ label: t('front-of-house.checklists.back'), icon: 'i-lucide-arrow-left', to: CHECKLISTS_ADDRESS }"
      />
      <UForm
        v-else
        id="fh-checklist"
        ref="fhChecklistForm"
        class="space-y-4"
        :state="form"
        :validate="() => needs({ name: form.name })"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="name"
          :label="t('front-of-house.checklists.name')"
          required
        >
          <UInput
            v-model="form.name"
            maxlength="80"
          />
        </UFormField>
        <div class="grid gap-4 sm:grid-cols-3">
          <UFormField
            name="moment"
            :label="t('front-of-house.checklists.when')"
          >
            <USelect
              v-model="form.moment"
              :items="moments"
              value-key="value"
            />
          </UFormField>
          <UFormField
            name="venueId"
            :label="t('front-of-house.venue')"
          >
            <USelectMenu
              v-model="form.venueId"
              :items="venueItems"
              value-key="value"
            />
          </UFormField>
          <UFormField
            name="dutyId"
            :label="t('front-of-house.checklists.duty')"
          >
            <USelectMenu
              v-model="form.dutyId"
              :items="dutyItems"
              value-key="value"
            />
          </UFormField>
        </div>
        <FrontOfHouseChecklistItems v-model:items="form.items" />
      </UForm>
    </DataBoundary>

    <template
      v-if="adding || list"
      #footer
    >
      <UButton
        type="submit"
        form="fh-checklist"
        :loading="fhChecklistForm?.loading"
        :label="list ? t('front-of-house.save') : t('front-of-house.checklists.add-button')"
      />
    </template>
  </PageFrame>
</template>
