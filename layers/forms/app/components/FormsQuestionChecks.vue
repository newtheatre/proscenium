<!-- The checks on a question's answer: each with its value and its own message, and Add check. -->
<script setup lang="ts">
import { PATTERNS, RULES_FOR, type Question, type Rule, type RuleName } from '../../shared/engine'

const props = defineProps<{ question: Question }>()
const { t } = useT()
const { edit, setQ } = useFormsDetails()
const RULES_OFFERED: RuleName[] = ['minLength', 'maxLength', 'min', 'max', 'whole', 'minDate', 'maxDate', 'minChosen', 'maxChosen', 'pattern', 'fileTypes', 'maxFileSize', 'maxFiles']
const rules = computed(() => props.question.validation ?? [])
const rulesLeft = computed(() => RULES_OFFERED.filter(r => RULES_FOR[r].includes(props.question.type) && !rules.value.some(x => x.rule === r)).map(r => ({ label: t(`forms.rules.${r}`), onSelect: () => addRule(r) })))
// The kinds of file the platform can check: documents and images, each a rule value the engine reads.
const FILE_KINDS = computed(() => [{ value: '.pdf', label: t('forms.screens.details.file-pdf') }, { value: 'image/*', label: t('forms.screens.details.file-images') }])
function addRule(rule: RuleName) {
  const value = formsStartingRule(rule)
  setQ('validation', [...rules.value, value === undefined ? { rule } : { rule, value }])
}
const setRule = (i: number, patch: Partial<Rule>, typing?: string) => edit<Question>((q) => {
  q.validation = q.validation!.map((r, j) => j === i ? { ...r, ...patch } : r)
  if (patch.message === '') Reflect.deleteProperty(q.validation[i]!, 'message')
}, typing)
const dropRule = (i: number) => setQ('validation', rules.value.length > 1 ? rules.value.filter((_, j) => j !== i) : undefined)
const patterns = computed(() => Object.keys(PATTERNS).map(p => ({ value: p, label: t(`forms.patterns.${p}`) })))
</script>

<template>
  <FieldGroup :title="t('forms.screens.details.checks')">
    <div
      v-for="(rule, i) in rules"
      :key="rule.rule"
      class="space-y-2 rounded-md border border-default p-2"
    >
      <div class="flex items-center gap-2">
        <span class="min-w-0 flex-1 text-sm font-medium">{{ t(`forms.rules.${rule.rule}`) }}</span>
        <UCheckboxGroup
          v-if="rule.rule === 'fileTypes'"
          orientation="horizontal"
          size="sm"
          :model-value="Array.isArray(rule.value) ? rule.value as string[] : []"
          :items="FILE_KINDS"
          :aria-label="t('forms.rules.fileTypes')"
          @update:model-value="setRule(i, { value: $event as string[] })"
        />
        <UFieldGroup
          v-else-if="rule.rule === 'maxFileSize'"
          size="sm"
        >
          <FieldNumber
            class="w-24"
            :min="1"
            :model-value="Math.max(1, Math.round((rule.value as number) / FORMS_MEGABYTE))"
            :aria-label="t('forms.rules.maxFileSize')"
            @update:model-value="setRule(i, { value: ($event ?? 1) * FORMS_MEGABYTE }, `rule:${rule.rule}`)"
          />
          <UBadge
            color="neutral"
            variant="outline"
            :label="t('forms.screens.details.megabytes')"
          />
        </UFieldGroup>
        <FieldNumber
          v-else-if="typeof rule.value === 'number'"
          class="w-28"
          size="sm"
          :model-value="rule.value"
          :aria-label="t(`forms.rules.${rule.rule}`)"
          @update:model-value="setRule(i, { value: $event ?? 0 }, `rule:${rule.rule}`)"
        />
        <USelect
          v-else-if="rule.rule === 'pattern'"
          size="sm"
          :model-value="rule.value as string"
          :items="patterns"
          :aria-label="t(`forms.rules.${rule.rule}`)"
          @update:model-value="setRule(i, { value: $event as string })"
        />
        <template v-else-if="rule.rule === 'minDate' || rule.rule === 'maxDate'">
          <USelect
            size="sm"
            :model-value="typeof rule.value === 'string' ? 'date' : 'today'"
            :items="[{ value: 'today', label: t('forms.screens.details.days-from-today') }, { value: 'date', label: t('forms.screens.logic.a-date') }]"
            :aria-label="t('forms.screens.logic.compare-with')"
            @update:model-value="setRule(i, { value: $event === 'today' ? { today: 0 } : '' })"
          />
          <FieldDate
            v-if="typeof rule.value === 'string'"
            :model-value="rule.value"
            @update:model-value="setRule(i, { value: $event ?? '' })"
          />
          <FieldNumber
            v-else
            class="w-24"
            size="sm"
            :model-value="(rule.value as { today: number }).today"
            :aria-label="t('forms.screens.details.days-from-today')"
            @update:model-value="setRule(i, { value: { today: $event ?? 0 } }, `rule:${rule.rule}`)"
          />
        </template>
        <IconButton
          icon="i-lucide-x"
          size="sm"
          :label="t('forms.screens.details.remove-check')"
          @click="dropRule(i)"
        />
      </div>
      <UInput
        size="sm"
        :model-value="rule.message ?? ''"
        :placeholder="t('forms.screens.details.check-message')"
        :aria-label="t('forms.screens.details.check-message')"
        @update:model-value="setRule(i, { message: formsText($event) }, `rule-message:${rule.rule}`)"
      />
    </div>
    <UDropdownMenu
      v-if="rulesLeft.length"
      :items="rulesLeft"
    >
      <UButton
        :label="t('forms.screens.details.add-check')"
        icon="i-lucide-plus"
        size="sm"
        color="neutral"
        variant="soft"
      />
    </UDropdownMenu>
    <p
      v-else-if="!rules.length"
      class="text-sm text-muted"
    >
      {{ t('forms.screens.details.no-checks') }}
    </p>
  </FieldGroup>
</template>
