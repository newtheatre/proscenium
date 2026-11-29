<!-- An exhibition's settings (FE-10): when its works appear publicly, whether prices show, how a
     visitor asks about buying, and the order works are listed in. -->
<script setup lang="ts">
import { z } from 'zod'
import { ENQUIRIES, ORDER_BY, type ExhibitionSettings } from '../../shared/works'

const props = defineProps<{ settings: ExhibitionSettings | null, save: (s: ExhibitionSettings, key: string) => Promise<unknown> }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()

const blank = (): ExhibitionSettings => ({ worksFrom: null, showPrices: true, enquiries: 'none', enquiriesEmail: null, orderBy: 'manual' })
const form = reactive(blank())
const formEl = useFormRef('formEl')
const { refusal, attempt } = useRecordDialog(open, formEl, () => Object.assign(form, blank(), props.settings ?? {}))
const schema = z.object({ enquiriesEmail: z.string().nullable() })
  .refine(() => form.enquiries !== 'email' || z.email().safeParse(form.enquiriesEmail ?? '').success, { message: t('festival.works.exhibition.email-needed'), path: ['enquiriesEmail'] })
const enquiryItems = computed(() => ENQUIRIES.map(value => ({ value, label: t(`festival.works.exhibition.enquiries.${value}`) })))
const orderItems = computed(() => ORDER_BY.map(value => ({ value, label: t(`festival.works.exhibition.order.${value}`) })))

async function submit() {
  const done = await attempt(key => props.save({ ...form, enquiriesEmail: form.enquiries === 'email' ? form.enquiriesEmail?.trim() || null : null }, key))
  if (done) emit('saved')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('festival.works.exhibition.title')"
  >
    <template #body>
      <UForm
        id="festival-exhibition-form"
        ref="formEl"
        :schema="schema"
        :state="form"
        class="space-y-4"
        novalidate
        @submit="submit"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="worksFrom"
          :label="t('festival.works.exhibition.works-from')"
          :help="t('festival.works.exhibition.works-from-help')"
        >
          <FieldDateTime v-model="form.worksFrom" />
        </UFormField>
        <UFormField name="showPrices">
          <UCheckbox
            v-model="form.showPrices"
            :label="t('festival.works.exhibition.show-prices')"
          />
        </UFormField>
        <UFormField
          name="enquiries"
          :label="t('festival.works.exhibition.enquiries.label')"
        >
          <USelect
            v-model="form.enquiries"
            :items="enquiryItems"
          />
        </UFormField>
        <UFormField
          v-if="form.enquiries === 'email'"
          name="enquiriesEmail"
          :label="t('festival.works.exhibition.email')"
          :help="t('festival.works.exhibition.email-help')"
          required
        >
          <UInput
            :model-value="form.enquiriesEmail ?? ''"
            type="email"
            autocomplete="off"
            @update:model-value="form.enquiriesEmail = String($event)"
          />
        </UFormField>
        <UFormField
          name="orderBy"
          :label="t('festival.works.exhibition.order.label')"
        >
          <USelect
            v-model="form.orderBy"
            :items="orderItems"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="festival-exhibition-form"
        :label="t('festival.works.exhibition.save')"
      />
    </template>
  </UModal>
</template>
