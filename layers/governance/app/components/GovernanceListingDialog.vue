<!-- How the holder is named on the public committee page (GV-06.2): shown or not, the name written,
     and a short line about them. Withdrawing shows on the page's next render. -->
<script setup lang="ts">
import { LIMITS } from '../../shared/governance'
import type { MyTerm } from '../../shared/governance'

const props = defineProps<{ term: MyTerm | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()
const form = reactive({ showName: false, displayName: '', bio: '' })
const { t, act, refusal, busy, formEl, finish } = useGovernanceDialog(open, () =>
  Object.assign(form, { showName: props.term?.showName ?? false, displayName: props.term?.displayName ?? '', bio: props.term?.bio ?? '' }))

async function save() {
  if (!props.term) return
  const body = { showName: form.showName, displayName: form.displayName.trim(), bio: form.bio.trim() }
  if (!await act(`/api/governance/terms/${encodeURIComponent(props.term.id)}/listing`, { method: 'PUT', body }, formEl.value)) return
  finish(t('governance.listing-form.saved'))
  emit('saved')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('governance.listing-form.title', { post: term?.postName ?? '' })"
  >
    <template #body>
      <UForm
        id="governance-listing-form"
        ref="formEl"
        class="space-y-4"
        :state="form"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UCheckbox
          v-model="form.showName"
          :label="t('governance.listing-form.show-name')"
          :description="t('governance.listing-form.show-name-help')"
        />
        <template v-if="form.showName">
          <UFormField
            name="displayName"
            :label="t('governance.listing-form.display-name')"
            :help="t('governance.listing-form.display-name-help')"
          >
            <UInput
              v-model="form.displayName"
              :maxlength="LIMITS.displayName"
            />
          </UFormField>
          <UFormField
            name="bio"
            :label="t('governance.listing-form.bio')"
            :help="t('governance.listing-form.bio-help')"
          >
            <UTextarea
              v-model="form.bio"
              :rows="3"
              :maxlength="LIMITS.bio"
            />
          </UFormField>
        </template>
      </UForm>
    </template>
    <template #footer>
      <GovernanceDialogFooter
        form="governance-listing-form"
        :busy="busy"
        @cancel="open = false"
      />
    </template>
  </UModal>
</template>
