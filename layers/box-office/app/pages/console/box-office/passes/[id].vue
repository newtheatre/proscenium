<!-- One pass, new or being changed (BO-64), as a page rather than a window: its eighteen fields are past
     the six a panel holds (ui-review proposals, Matt, 6 December 2026). Saving returns to Passes. -->
<script setup lang="ts">
import type { FormErrorEvent } from '@nuxt/ui'

const { t } = useT()
const route = useRoute()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const { offer } = useUndo()
const { data, status, error, refresh } = await useAPI<PassTypeListing>('/api/box-office/pass-types', { key: 'box-office:pass-types' })

const LIST = '/console/box-office/passes'
// The address of a new pass ends in `new`; any other is a pass's id.
const id = computed(() => String(route.params.id))
const existing = computed(() => (id.value === 'new' ? undefined : data.value?.rows.find(p => p.id === id.value)))
const missing = computed(() => !!data.value && id.value !== 'new' && !existing.value)
const title = computed(() => existing.value?.name ?? t(missing.value ? 'box-office.passes.missing.title' : 'box-office.passes.new'))
const trail = computed(() => [{ label: t('box-office.navigation.passes.label'), to: LIST }])
const productionItems = computed(() => (data.value?.productions ?? []).map(p => ({ value: p.id, label: p.title })))
const seasonItems = computed(() => (data.value?.seasons ?? []).map(s => ({ value: s.id, label: s.name })))
const channelItems = computed(() => (['all', 'desk', 'online'] as const).map(value => ({ value, label: t(`box-office.passes.channel.${value}`) })))

const form = ref<PassTypeForm>(existing.value ? passTypeAsForm(existing.value) : blankPassType())
const saved = ref(JSON.stringify(form.value))
useLeaveGuard(() => JSON.stringify(form.value) !== saved.value)
const passForm = useFormRef('passForm')
const formRefusal = ref<ReturnType<typeof toRefusal> | null>(null)
const problems = ref<{ id?: string, name: string, message: string }[]>([])
function onError(event: FormErrorEvent) {
  problems.value = event.errors.map(e => ({ id: e.id, name: String(e.name), message: e.message }))
}

const url = (passId: string) => `/api/box-office/pass-types/${encodeURIComponent(passId)}`
async function save() {
  const body = passTypeBody(form.value)
  const before = existing.value
  formRefusal.value = null
  problems.value = []
  try {
    if (before) {
      await $api(url(before.id), { method: 'PUT', body })
      offer(t('box-office.passes.saved', { name: body.name }))
    }
    else {
      const made = await $api<{ id: string }>('/api/box-office/pass-types', { method: 'POST', body })
      offer(t('box-office.passes.added', { name: body.name }), async () => {
        await $api(`${url(made.id)}/state`, { method: 'POST', body: { active: false } })
        await refreshNuxtData('box-office:pass-types')
      })
    }
    saved.value = JSON.stringify(form.value)
    await refresh()
    await navigateTo(LIST)
  }
  catch (e) {
    formRefusal.value = toRefusal(e)
    passForm.value?.setErrors(fieldErrors(formRefusal.value))
  }
}
</script>

<template>
  <PageFrame
    :title="title"
    :trail="trail"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="missing"
        :title="t('box-office.passes.missing.title')"
        :description="t('box-office.passes.missing.description')"
        icon="i-lucide-id-card"
        :action="{ label: t('box-office.navigation.passes.label'), to: LIST, icon: 'i-lucide-arrow-left' }"
      />
      <UForm
        v-else
        id="pass-form"
        ref="passForm"
        :state="form"
        :validate="passTypeErrors"
        class="space-y-6"
        novalidate
        @submit="save"
        @error="onError"
      >
        <BoxOfficePassProblems :problems="problems" />
        <RefusalNotice :refusal="formRefusal" />
        <FieldGroup
          :title="t('box-office.passes.section.covers')"
          first
        >
          <BoxOfficePassWhat
            v-model="form"
            :productions="productionItems"
            :seasons="seasonItems"
          />
        </FieldGroup>
        <FieldGroup
          :title="t('box-office.passes.section.prices')"
          :description="t('box-office.passes.field.prices-help')"
        >
          <BoxOfficePassPrices
            v-model="form.prices"
            :who="data?.requirementOptions ?? []"
            :instead="data?.ticketTypes ?? []"
          />
        </FieldGroup>
        <FieldGroup :title="t('box-office.passes.section.rules')">
          <BoxOfficePassUse v-model="form" />
        </FieldGroup>
        <FieldGroup :title="t('box-office.passes.section.sale')">
          <UFormField name="onSale">
            <USwitch
              v-model="form.onSale"
              :label="t('box-office.passes.field.on-sale')"
            />
          </UFormField>
          <UFormField
            :label="t('box-office.passes.field.channel')"
            name="channel"
          >
            <USelect
              v-model="form.channel"
              :items="channelItems"
              class="w-72"
            />
          </UFormField>
          <div class="flex flex-wrap gap-4">
            <UFormField
              :label="t('box-office.passes.field.sale-from')"
              :help="t('box-office.passes.field.sale-help')"
              name="saleFrom"
            >
              <FieldDateTime v-model="form.saleFrom" />
            </UFormField>
            <UFormField
              :label="t('box-office.passes.field.sale-until')"
              name="saleUntil"
            >
              <FieldDateTime v-model="form.saleUntil" />
            </UFormField>
          </div>
        </FieldGroup>
      </UForm>
    </DataBoundary>
    <template
      v-if="!missing"
      #footer
    >
      <UButton
        type="submit"
        form="pass-form"
        :loading="passForm?.loading"
        :label="t(existing ? 'box-office.passes.save' : 'box-office.passes.create')"
      />
      <UButton
        :label="t('core.form.cancel')"
        :to="LIST"
        color="neutral"
        variant="outline"
      />
    </template>
  </PageFrame>
</template>
