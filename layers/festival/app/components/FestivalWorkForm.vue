<!-- Adding or editing a work (C3, FE-10): its details, sale and price, and its image, which shows
     publicly only when the artist agreed (WK-6). A new image needs a description before it is used. -->
<script setup lang="ts">
import { z } from 'zod'
import { LIMITS } from '../../shared/festival'
import { SALE_STATES, type Work, type WorkFields } from '../../shared/works'

const props = defineProps<{ work: Work | null, productionId: string, currency: string, save: (fields: WorkFields, key: string) => Promise<unknown>, image: (w: Work, file: File, altText: string) => Promise<boolean> }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()

type Texts = 'medium' | 'dimensions' | 'description' | 'location' | 'imageCredit'
const TEXTS: Texts[] = ['medium', 'dimensions', 'description', 'location', 'imageCredit']
type WorkForm = Omit<WorkFields, Texts> & Record<Texts, string> & { file: File | null, altText: string }
const blank = (): WorkForm => ({ title: '', artistName: '', artistAccountId: null, medium: '', dimensions: '', year: null, description: '', location: '', sale: 'not-for-sale', price: null, imageShown: false, imageCredit: '', file: null, altText: '' })
const form = reactive(blank())
const linkedLabel = ref<string | null>(null)
const formEl = useFormRef('formEl')
const { refusal, attempt } = useRecordDialog(open, formEl, () => {
  Object.assign(form, blank())
  const w = props.work
  linkedLabel.value = w?.artistLabel ?? null
  if (!w) return
  Object.assign(form, { title: w.title, artistName: w.artistName, artistAccountId: w.artistAccountId, year: w.year, sale: w.sale, price: w.price, imageShown: w.imageShown })
  for (const k of TEXTS) form[k] = w[k] ?? ''
})
const schema = z.object({
  title: z.string().trim().min(1, t('festival.works.form.title-needed')).max(LIMITS.workTitle),
  artistName: z.string().trim().min(1, t('festival.works.form.artist-needed')).max(LIMITS.workTitle),
  altText: z.string(),
}).refine(f => !form.file || f.altText.trim(), { message: t('festival.works.form.describe'), path: ['altText'] })
const saleItems = computed(() => SALE_STATES.map(value => ({ value, label: t(`festival.works.sale.${value}`) })))
const ACCEPT = 'image/png,image/jpeg,image/webp'

async function submit() {
  const { file, altText, ...rest } = form
  const fields: WorkFields = { ...rest, title: rest.title.trim(), artistName: rest.artistName.trim(), ...Object.fromEntries(TEXTS.map(k => [k, rest[k].trim() || null])) }
  const done = await attempt(key => props.save(fields, key))
  if (done && file && props.work) await props.image(props.work, file, altText.trim())
  if (done) emit('saved')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="work ? t('festival.works.form.edit', { title: work.title }) : t('festival.works.add')"
  >
    <template #body>
      <UForm
        id="festival-work-form"
        ref="formEl"
        :schema="schema"
        :state="form"
        class="space-y-4"
        novalidate
        @submit="submit"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="title"
          :label="t('festival.works.form.title')"
          required
        >
          <UInput
            v-model="form.title"
            :maxlength="LIMITS.workTitle"
          />
        </UFormField>
        <UFormField
          name="artistName"
          :label="t('festival.works.form.artist')"
          :help="t('festival.works.form.artist-help')"
          required
        >
          <UInput
            v-model="form.artistName"
            :maxlength="LIMITS.workTitle"
          />
        </UFormField>
        <UFormField
          name="artistAccountId"
          :label="t('festival.works.form.artist-account')"
          :help="t('festival.works.form.artist-account-help')"
        >
          <div class="flex items-center gap-2">
            <span
              v-if="form.artistAccountId && linkedLabel"
              class="text-sm"
            >{{ linkedLabel }}</span>
            <PersonPicker
              v-else
              :model-value="form.artistAccountId ?? undefined"
              :endpoint="`/api/festival/productions/${encodeURIComponent(productionId)}/people`"
              @update:model-value="form.artistAccountId = $event ?? null"
              @picked="p => linkedLabel = p?.label ?? null"
            />
            <IconButton
              v-if="form.artistAccountId"
              icon="i-lucide-x"
              :label="t('festival.works.form.unlink')"
              @click="form.artistAccountId = null; linkedLabel = null"
            />
          </div>
        </UFormField>
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            name="medium"
            :label="t('festival.works.form.medium')"
          >
            <UInput
              v-model="form.medium"
              :maxlength="LIMITS.workMedium"
              :placeholder="t('festival.works.form.medium-example')"
            />
          </UFormField>
          <UFormField
            name="dimensions"
            :label="t('festival.works.form.dimensions')"
          >
            <UInput
              v-model="form.dimensions"
              :maxlength="LIMITS.workDimensions"
            />
          </UFormField>
          <UFormField
            name="year"
            :label="t('festival.works.form.year')"
          >
            <FieldNumber
              v-model="form.year"
              :min="LIMITS.yearFrom"
              :max="LIMITS.yearTo"
            />
          </UFormField>
          <UFormField
            name="location"
            :label="t('festival.works.form.location')"
            :help="t('festival.works.form.location-help')"
          >
            <UInput
              v-model="form.location"
              :maxlength="LIMITS.workLocation"
            />
          </UFormField>
        </div>
        <UFormField
          name="description"
          :label="t('festival.works.form.description')"
        >
          <UTextarea
            v-model="form.description"
            :maxlength="LIMITS.workDescription"
            :rows="3"
          />
        </UFormField>
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            name="sale"
            :label="t('festival.works.form.sale')"
          >
            <USelect
              v-model="form.sale"
              :items="saleItems"
            />
          </UFormField>
          <UFormField
            v-if="form.sale === 'for-sale'"
            name="price"
            :label="t('festival.works.form.price')"
            :help="t('festival.works.form.price-help')"
          >
            <FieldMoney
              v-model="form.price"
              :currency="currency"
            />
          </UFormField>
        </div>
        <UFormField
          name="imageShown"
          :help="t('festival.works.form.image-shown-help')"
        >
          <UCheckbox
            v-model="form.imageShown"
            :label="t('festival.works.form.image-shown')"
          />
        </UFormField>
        <UFormField
          name="imageCredit"
          :label="t('festival.works.form.image-credit')"
          :help="t('festival.works.form.image-credit-help')"
        >
          <UInput
            v-model="form.imageCredit"
            :maxlength="LIMITS.workMedium"
          />
        </UFormField>
        <template v-if="work">
          <UFormField
            name="file"
            :label="work.image ? t('festival.works.form.replace-image') : t('festival.works.form.image')"
          >
            <UFileUpload
              v-model="form.file"
              :accept="ACCEPT"
              :label="t('festival.works.form.choose-image')"
            />
          </UFormField>
          <UFormField
            v-if="form.file"
            name="altText"
            :label="t('festival.works.form.alt')"
            :help="t('festival.works.form.alt-help')"
            required
          >
            <UInput
              v-model="form.altText"
              :maxlength="LIMITS.workDescription"
            />
          </UFormField>
        </template>
        <p
          v-else
          class="text-sm text-muted"
        >
          {{ t('festival.works.form.image-after') }}
        </p>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="festival-work-form"
        :label="work ? t('festival.works.form.save') : t('festival.works.add')"
      />
    </template>
  </UModal>
</template>
