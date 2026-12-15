<!-- One item of a production template (PD-11): a task or milestone, dated a number of days before or
     after its anchor, owned by a position, and optionally closing itself. -->
<script setup lang="ts">
import type { TemplateItemRow } from '../../shared/productions'

interface Named { id: string, name: string }
const props = defineProps<{ templateId: string, item: TemplateItemRow | null, positions: Named[] }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const form = reactive({ kind: 'task' as 'task' | 'milestone', title: '', detail: '', ownerPositionId: undefined as string | undefined, anchor: 'first-performance' as TemplateItemRow['anchor'], days: 0, when: 'before' as 'before' | 'after', closesWhen: undefined as string | undefined })
const kinds = computed(() => [{ value: 'task', label: t('productions.tasks.kind-task') }, { value: 'milestone', label: t('productions.tasks.kind-milestone') }])
const anchors = computed(() => (['first-performance', 'last-performance', 'created'] as const).map(value => ({ value, label: t(`productions.templates.anchors.${value}`) })))
const sides = computed(() => [{ value: 'before', label: t('productions.templates.before') }, { value: 'after', label: t('productions.templates.after') }])
const owners = computed(() => props.positions.map(p => ({ value: p.id, label: p.name })))
const rules = computed(() => ruleChoices(props.positions, t))
const { formEl, refusal, submit } = useDialogSave(open, () => Object.assign(form, props.item ? fromItem(props.item) : { kind: 'task', title: '', detail: '', ownerPositionId: undefined, anchor: 'first-performance', days: 0, when: 'before', closesWhen: undefined }))

function fromItem(i: TemplateItemRow) {
  const when = i.offsetDays < 0 ? 'before' : 'after'
  return { kind: i.kind, title: i.title, detail: i.detail ?? '', ownerPositionId: i.ownerPositionId ?? undefined, anchor: i.anchor, days: Math.abs(i.offsetDays), when, closesWhen: i.closesWhen ?? undefined }
}

const save = () => submit(async (key) => {
  const body = { kind: form.kind, title: form.title.trim(), detail: form.detail.trim() || null, ownerPositionId: form.ownerPositionId ?? null, anchor: form.anchor, offsetDays: form.when === 'before' ? -form.days : form.days, closesWhen: form.closesWhen ?? null }
  const base = `/api/productions/templates/${encodeURIComponent(props.templateId)}/items`
  if (props.item) await $api(`${base}/${props.item.id}` as string, { method: 'PATCH', body })
  else await $api(base as string, { method: 'POST', headers: { 'idempotency-key': key }, body })
  emit('saved')
})
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="item ? t('productions.templates.edit-item', { title: item.title }) : t('productions.templates.new-item')"
  >
    <template #body>
      <UForm
        id="productions-template-item"
        ref="formEl"
        :state="form"
        :validate="() => needs({ title: form.title })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="kind"
          :label="t('productions.tasks.kind')"
        >
          <USelect
            v-model="form.kind"
            :items="kinds"
          />
        </UFormField>
        <UFormField
          name="title"
          :label="t('productions.tasks.title-field')"
          required
        >
          <UInput
            v-model="form.title"
            maxlength="120"
          />
        </UFormField>
        <UFormField
          name="offsetDays"
          :label="t('productions.templates.due')"
        >
          <div class="flex flex-wrap gap-2">
            <FieldNumber
              v-model="form.days"
              :min="0"
              :max="365"
              class="w-24"
              :aria-label="t('productions.templates.days')"
            />
            <USelect
              v-model="form.when"
              :items="sides"
              class="w-32"
            />
            <USelect
              v-model="form.anchor"
              :items="anchors"
              class="min-w-48 flex-1"
            />
          </div>
        </UFormField>
        <UFormField
          name="ownerPositionId"
          :label="t('productions.tasks.owner')"
        >
          <USelectMenu
            v-model="form.ownerPositionId"
            :items="owners"
            value-key="value"
            clear
          />
        </UFormField>
        <UFormField
          name="closesWhen"
          :label="t('productions.tasks.closes-when')"
          :help="t('productions.tasks.closes-when-help')"
        >
          <USelectMenu
            v-model="form.closesWhen"
            :items="rules"
            value-key="value"
            clear
          />
        </UFormField>
        <UFormField
          name="detail"
          :label="t('productions.tasks.detail')"
          :help="t('productions.templates.detail-help')"
        >
          <UTextarea
            v-model="form.detail"
            maxlength="1000"
            autoresize
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="productions-template-item"
        :label="t('productions.tasks.save')"
        :loading="formEl?.loading"
      />
    </template>
  </USlideover>
</template>
