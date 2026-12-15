<!-- Report a fault (S8, INV-36): by scan, tag or the item page's link; a show report's link names the
     production. "Unsafe to use" takes the item out of service in the same save (F1). -->
<script setup lang="ts">
import { PHOTO_LIMIT } from '../../../../composables/useFaultReport'

const { t } = useT()
const { state, found, refusal, productionId, find, validate, submit } = useFaultReport()
</script>

<template>
  <PageFrame
    width="reading"
    :title="t('inventory.fault.report-title')"
    :description="t(productionId ? 'inventory.fault.report-from-show' : 'inventory.fault.report-description')"
  >
    <div class="space-y-4">
      <RefusalNotice :refusal="refusal" />
      <UForm
        id="inventory-fault"
        class="space-y-4"
        :state="state"
        :validate="validate"
        novalidate
        @submit="submit"
      >
        <UFormField
          name="code"
          :label="t('inventory.fault.item')"
          :help="found ? `${found.tag} · ${found.name} · ${found.department}` : t('inventory.fault.item-help')"
          required
        >
          <UFieldGroup>
            <UInput
              v-model="state.code"
              autocomplete="off"
              class="min-w-0 flex-1"
              @keydown.enter.prevent="find()"
              @change="find()"
            />
            <UButton
              color="neutral"
              variant="outline"
              :label="t('inventory.fault.find')"
              @click="find()"
            />
            <CodeScanButton
              icon-only
              :label="t('inventory.items.scan')"
              @scanned="find"
            />
          </UFieldGroup>
        </UFormField>
        <UFormField
          name="description"
          :label="t('inventory.fault.description')"
          :help="t('inventory.fault.description-help')"
          required
        >
          <UTextarea
            v-model="state.description"
            maxlength="2000"
            :rows="4"
          />
        </UFormField>
        <UFormField name="unsafe">
          <UCheckbox
            v-model="state.unsafe"
            :label="t('inventory.fault.unsafe')"
            :description="t('inventory.fault.unsafe-help')"
          />
        </UFormField>
        <UFormField
          name="photos"
          :label="t('inventory.fault.photos')"
          :help="t('inventory.fault.photos-help', { count: PHOTO_LIMIT })"
        >
          <UFileUpload
            v-model="state.photos"
            multiple
            accept="image/png,image/jpeg,image/webp"
            :label="t('inventory.fault.photos-drop')"
            layout="list"
          />
        </UFormField>
        <UButton
          type="submit"
          loading-auto
          :label="t('inventory.fault.report')"
        />
      </UForm>
    </div>
  </PageFrame>
</template>
