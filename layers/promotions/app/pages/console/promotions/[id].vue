<!-- One promotion, new or being changed (the unified promotions design), as a page in three parts:
     what it does, who gets it and when, and its limits. What it can apply to comes from the selling
     modules switched on, each with its own pickers. Saving returns to the list, where Undo is offered. -->
<script setup lang="ts">
import { PROMOTION_LIMITS, promotionFormSchema } from '../../../../shared/promotion-checks'

interface Listing { rows: Promotion[], kinds: PromotionKind[], requirementChoices: { options: { value: string, label: string }[], labels: Record<string, string> } }

const { t } = useT()
const route = useRoute()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const { offer } = useUndo()
const { requirementItems } = useRequirementChoices()
const { data, status, error, refresh } = await useAPI<Listing>('/api/promotions', { key: 'promotions:list' })

const LIST = '/console/promotions'
// The address of a new promotion ends in `new`; any other is a promotion's id.
const id = computed(() => String(route.params.id))
const existing = computed(() => (id.value === 'new' ? undefined : data.value?.rows.find(p => p.id === id.value)))
const missing = computed(() => !!data.value && id.value !== 'new' && !existing.value)
const title = computed(() => existing.value?.name ?? t(missing.value ? 'promotions.missing.title' : 'promotions.new'))
const trail = computed(() => [{ label: t('promotions.navigation.promotions.label'), to: LIST }])
const triggerItems = computed(() => (['code', 'automatic', 'staff'] as const).map(value => ({ value, label: t(`promotions.trigger.${value}`) })))
const channelItems = computed(() => (['all', 'online', 'till'] as const).map(value => ({ value, label: t(`promotions.channel.${value}`) })))

const form = ref<PromotionForm>(blankPromotion(data.value?.kinds[0]?.kind ?? ''))
const promotionForm = useFormRef('promotionForm')
const formRefusal = ref<ReturnType<typeof toRefusal> | null>(null)
const url = (id: string) => `/api/promotions/${encodeURIComponent(id)}`
// The route's own bounds and words; a batch with codes left is enough without a typed code.
const schema = computed(() => promotionFormSchema({ batched: !!existing.value?.batches.some(b => b.left > 0), say: t }))

async function save() {
  const body = promotionBody(form.value)
  const before = existing.value
  formRefusal.value = null
  try {
    if (before) {
      await $api(url(before.id), { method: 'PUT', body })
      offer(t('promotions.saved', { name: body.name }), async () => {
        await $api(url(before.id), { method: 'PUT', body: promotionBody(promotionAsForm(before)) })
        await refreshNuxtData('promotions:list')
      })
    }
    else {
      const made = await $api<{ id: string }>('/api/promotions', { method: 'POST', body })
      offer(t('promotions.added', { name: body.name }), async () => {
        await $api(`${url(made.id)}/active`, { method: 'POST', body: { active: false } })
        await refreshNuxtData('promotions:list')
      })
    }
    await refresh()
    await navigateTo(LIST)
  }
  catch (e) {
    formRefusal.value = toRefusal(e)
    promotionForm.value?.setErrors(fieldErrors(formRefusal.value))
  }
}
const perItem = computed(() => form.value.effect !== 'basket_amount_off')
if (existing.value) form.value = promotionAsForm(existing.value)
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
        :title="t('promotions.missing.title')"
        :description="t('promotions.missing.description')"
        icon="i-lucide-percent"
        :action="{ label: t('promotions.navigation.promotions.label'), to: LIST, icon: 'i-lucide-arrow-left' }"
      />
      <div v-else>
        <UForm
          id="promotion-form"
          ref="promotionForm"
          :state="form"
          :schema="schema"
          class="space-y-8"
          novalidate
          @submit="save"
        >
          <RefusalNotice :refusal="formRefusal" />
          <PageSection :title="t('promotions.section.what')">
            <div class="space-y-4">
              <UFormField
                :label="t('promotions.field.name')"
                :help="t('promotions.field.name-help')"
                name="name"
                required
              >
                <UInput
                  v-model="form.name"
                  :maxlength="PROMOTION_LIMITS.name"
                  class="w-80"
                />
              </UFormField>
              <UFormField
                :label="t('promotions.field.label')"
                :help="t('promotions.field.label-help')"
                name="label"
              >
                <UInput
                  v-model="form.label"
                  :placeholder="form.name"
                  :maxlength="PROMOTION_LIMITS.label"
                  class="w-80"
                />
              </UFormField>

              <PromotionsEffectFields v-model="form" />

              <UFormField
                :label="t(form.effect === 'basket_amount_off' ? 'promotions.field.targets-basket' : 'promotions.field.targets')"
                name="targets"
                required
              >
                <PromotionsTargetList
                  v-model="form.targets"
                  :kinds="data!.kinds"
                  role="applies"
                />
              </UFormField>
              <UFormField
                :label="t('promotions.field.requires')"
                :help="t('promotions.field.requires-help')"
                name="requires"
              >
                <PromotionsTargetList
                  v-model="form.requires"
                  :kinds="data!.kinds"
                  role="requires"
                />
              </UFormField>

              <UFormField
                v-if="perItem"
                name="notWithRequirements"
              >
                <UCheckbox
                  v-model="form.notWithRequirements"
                  :label="t('promotions.field.not-with-requirements')"
                  :description="t('promotions.field.not-with-requirements-help')"
                />
              </UFormField>
            </div>
          </PageSection>
          <PageSection :title="t('promotions.section.who')">
            <div class="space-y-4">
              <UFormField
                :label="t('promotions.field.trigger')"
                name="trigger"
              >
                <USelect
                  v-model="form.trigger"
                  :items="triggerItems"
                  class="w-64"
                />
              </UFormField>
              <UFormField
                v-if="form.trigger === 'staff'"
                name="needsReason"
              >
                <UCheckbox
                  v-model="form.needsReason"
                  :label="t('promotions.field.needs-reason')"
                  :description="t('promotions.field.needs-reason-help')"
                />
              </UFormField>
              <PromotionsCodeFields
                v-if="form.trigger === 'code'"
                v-model="form"
                :saved="existing"
                @changed="refresh()"
              />

              <UFormField
                v-if="form.trigger !== 'staff'"
                :label="t('promotions.field.requirements')"
                :help="t('promotions.field.requirements-help')"
                name="requirementRefs"
              >
                <FieldRequirements
                  v-model="form.requirementRefs"
                  :choices="requirementItems(data!.requirementChoices, form.requirementRefs)"
                  :placeholder="t('promotions.field.requirements-anyone')"
                  class="w-80"
                />
              </UFormField>
              <UFormField
                v-if="form.trigger !== 'staff'"
                :label="t('promotions.field.channel')"
                name="channel"
              >
                <USelect
                  v-model="form.channel"
                  :items="channelItems"
                  class="w-56"
                />
              </UFormField>
              <UFormField
                :label="t('promotions.field.from')"
                name="validFrom"
              >
                <FieldDateTime v-model="form.validFrom" />
              </UFormField>
              <UFormField
                :label="t('promotions.field.until')"
                name="validUntil"
              >
                <FieldDateTime v-model="form.validUntil" />
              </UFormField>
              <PromotionsScheduleFields v-model="form.schedule" />
            </div>
          </PageSection>
          <PageSection :title="t('promotions.section.limits')">
            <div class="space-y-4">
              <PromotionsLimitFields v-model="form" />
            </div>
          </PageSection>
        </UForm>
      </div>
    </DataBoundary>
    <template
      v-if="!missing"
      #footer
    >
      <UButton
        type="submit"
        form="promotion-form"
        :loading="promotionForm?.loading"
        :label="t(existing ? 'promotions.save' : 'promotions.create')"
      />
      <UButton
        :label="t('promotions.cancel')"
        :to="LIST"
        color="neutral"
        variant="outline"
      />
    </template>
  </PageFrame>
</template>
