<!-- A code promotion's batches of single-use codes: how many each has used and left, its codes as a
     file to print or merge, and a way to retire it; and a dialog that makes another batch. -->
<script setup lang="ts">
const props = defineProps<{ promotionId: string, batches: PromotionCodeBatch[] }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const { day } = useDates()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const { confirm } = useConfirm()

const base = computed(() => `/api/promotions/${encodeURIComponent(props.promotionId)}/batches`)
const open = ref(false)
const making = ref<PromotionBatchForm>(blankBatch())
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const retireRefusal = ref<ReturnType<typeof toRefusal> | null>(null)
const batchForm = useFormRef('batchForm')

const nameOf = (b: PromotionCodeBatch) => b.prefix ? t('promotions.batch.named', { count: b.count, prefix: b.prefix }) : t('promotions.batch.plain', { count: b.count })
const factsOf = (b: PromotionCodeBatch) => t('promotions.batch.facts', { used: b.used, left: b.left, made: day(b.createdAt) })

function start() {
  making.value = blankBatch()
  refusal.value = null
  open.value = true
}
async function make() {
  refusal.value = null
  try {
    await $api(base.value, { method: 'POST', body: batchBody(making.value) })
    open.value = false
    emit('changed')
  }
  catch (e) {
    refusal.value = toRefusal(e)
    batchForm.value?.setErrors(fieldErrors(refusal.value))
  }
}
async function retire(b: PromotionCodeBatch) {
  const ok = await confirm({ verb: t('promotions.batch.retire'), thing: nameOf(b), consequence: t('promotions.batch.retire-consequence', { count: b.left }), button: t('promotions.batch.retire-button') })
  if (!ok) return
  retireRefusal.value = null
  try {
    await $api(`${base.value}/${encodeURIComponent(b.id)}/retire`, { method: 'POST', body: {} })
    emit('changed')
  }
  catch (e) {
    retireRefusal.value = toRefusal(e)
  }
}
</script>

<template>
  <div class="space-y-2">
    <RefusalNotice :refusal="retireRefusal" />
    <RecordList
      v-if="batches.length"
      :label="t('promotions.batch.list')"
    >
      <RecordListItem
        v-for="b in batches"
        :key="b.id"
        :name="nameOf(b)"
        :description="factsOf(b)"
        :muted="b.left === 0"
      >
        <template #trailing>
          <div class="flex items-center gap-1">
            <UButton
              :label="t('promotions.batch.download')"
              icon="i-lucide-download"
              color="neutral"
              variant="ghost"
              :to="`${base}/${encodeURIComponent(b.id)}/codes`"
              external
              download
            />
            <IconButton
              v-if="b.left > 0"
              icon="i-lucide-ban"
              :label="t('promotions.batch.retire-named', { name: nameOf(b) })"
              @click="retire(b)"
            />
          </div>
        </template>
      </RecordListItem>
    </RecordList>
    <UButton
      :label="t('promotions.batch.make')"
      icon="i-lucide-plus"
      color="neutral"
      variant="link"
      class="px-0"
      @click="start"
    />
    <UModal
      v-model:open="open"
      :title="t('promotions.batch.make')"
      :description="t('promotions.batch.make-help')"
    >
      <template #body>
        <UForm
          id="promotion-batch"
          ref="batchForm"
          :state="making"
          class="space-y-4"
          novalidate
          @submit="make"
        >
          <RefusalNotice :refusal="refusal" />
          <PromotionsBatchFields v-model="making" />
        </UForm>
      </template>
      <template #footer>
        <UButton
          :label="t('promotions.batch.make-button')"
          type="submit"
          form="promotion-batch"
          :loading="batchForm?.loading"
        />
      </template>
    </UModal>
  </div>
</template>
