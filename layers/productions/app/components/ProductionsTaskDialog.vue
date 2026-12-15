<!-- A task added by hand or changed (PD-14): its title, an owner by position or by name, a date (typing
     one pins it), and what closes it by itself. -->
<script setup lang="ts">
import type { TaskPage, TaskRow } from '../../shared/productions'

const props = defineProps<{ productionId: string, task: TaskRow | null, page: TaskPage }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [message: string] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const form = reactive({ kind: 'task' as 'task' | 'milestone', title: '', detail: '', owner: undefined as string | undefined, dueOn: undefined as string | undefined, closesWhen: undefined as string | undefined })
const owners = computed(() => [
  ...props.page.positions.map(p => ({ value: `position:${p.id}`, label: p.name, description: t('productions.tasks.owner-position') })),
  ...props.page.team.map(m => ({ value: `person:${m.accountId}`, label: m.name, description: t('productions.tasks.owner-person') })),
])
const rules = computed(() => ruleChoices(props.page.positions, t))
const kinds = computed(() => [{ value: 'task', label: t('productions.tasks.kind-task') }, { value: 'milestone', label: t('productions.tasks.kind-milestone') }])
const { formEl, refusal, submit } = useDialogSave(open, () => Object.assign(form, props.task ? fromTask(props.task) : { kind: 'task', title: '', detail: '', owner: undefined, dueOn: undefined, closesWhen: undefined }))

function fromTask(x: TaskRow) {
  const owner = x.ownerPositionId ? `position:${x.ownerPositionId}` : x.ownerAccountId ? `person:${x.ownerAccountId}` : undefined
  return { kind: x.kind, title: x.title, detail: x.detail ?? '', owner, dueOn: x.dueOn ?? undefined, closesWhen: x.closesWhen ?? undefined }
}

function body() {
  const [type, id] = form.owner?.split(':') ?? []
  return {
    title: form.title.trim(),
    detail: form.detail.trim() || null,
    ownerPositionId: type === 'position' ? id : null,
    ownerAccountId: type === 'person' ? id : null,
    closesWhen: form.closesWhen ?? null,
    ...(form.dueOn !== (props.task?.dueOn ?? undefined) ? { dueOn: form.dueOn ?? null } : {}),
  }
}
const save = () => submit(async (key) => {
  const base = `/api/productions/${encodeURIComponent(props.productionId)}/tasks`
  if (props.task) await $api(`${base}/${props.task.id}` as string, { method: 'PATCH', body: body() })
  else await $api(base as string, { method: 'POST', headers: { 'idempotency-key': key }, body: { ...body(), kind: form.kind } })
  emit('saved', t(props.task ? 'productions.tasks.changed' : 'productions.tasks.added', { title: form.title.trim() }))
})
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="task ? t('productions.tasks.edit', { title: task.title }) : t('productions.tasks.new')"
  >
    <template #body>
      <UForm
        id="productions-task"
        ref="formEl"
        :state="form"
        :validate="() => needs({ title: form.title })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          v-if="!task"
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
          name="ownerPositionId"
          :label="t('productions.tasks.owner')"
          :help="t('productions.tasks.owner-help')"
        >
          <USelectMenu
            v-model="form.owner"
            :items="owners"
            value-key="value"
            clear
          />
        </UFormField>
        <UFormField
          name="dueOn"
          :label="t('productions.tasks.due')"
          :help="t('productions.tasks.due-help')"
        >
          <FieldDate v-model="form.dueOn" />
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
        >
          <UTextarea
            v-model="form.detail"
            maxlength="2000"
            autoresize
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="productions-task"
        :label="t('productions.tasks.save')"
        :loading="formEl?.loading"
      />
    </template>
  </USlideover>
</template>
