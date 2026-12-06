<!-- Give (P3, FR-07, FR-20): an amount, a fund where the theatre offers a choice (or the page's
     campaign), who is giving, Gift Aid while it is on, then the card. Nothing is chosen for the donor. -->
<script setup lang="ts">
definePageMeta({ key: 'fundraising-give' })
const { t } = useT()
const { money } = useMoneyText()
useSeoMeta({ title: () => t('fundraising.give.title') })
const { options, campaign, mayShowAmount, thanksInPublic, giftAidCovered, fund, purpose, form, declaration, challenge, refusal, card, token, choose, validate, give, signedIn } = await useGive()
const { data, status, error, refresh } = options
const formEl = useFormRef('formEl')
const fundItems = computed(() => (data.value?.funds ?? []).map(f => ({ value: f.id, label: f.name })))
const total = computed(() => form.amountMinor && data.value ? money(form.amountMinor, data.value.currency) : '')
const returnUrl = ref('')
watch(token, (link) => {
  if (link) returnUrl.value = `${window.location.origin}/support/thanks/${link}`
})
</script>

<template>
  <PageFrame
    :title="campaign ? t('fundraising.give.title-campaign', { campaign: campaign.title }) : t('fundraising.give.title')"
    :description="t('fundraising.give.help')"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: loaded }">
        <EmptyState
          v-if="!loaded.online"
          icon="i-lucide-hand-heart"
          :title="t('fundraising.give.no-online')"
          :description="t('fundraising.give.no-online-help')"
        />
        <UAlert
          v-else-if="campaign && !campaign.open"
          color="info"
          variant="subtle"
          :title="t('fundraising.support.closed')"
          :actions="[{ label: t('fundraising.support.give-to', { fund: campaign.fund.name }), to: `/support/give?fund=${campaign.fund.id}` }]"
        />
        <div
          v-else-if="card"
          class="space-y-4"
        >
          <p>{{ t('fundraising.give.paying', { amount: total, fund: fund?.name ?? '' }) }}</p>
          <RefusalNotice :refusal="refusal" />
          <PaymentsCardForm
            :next="card"
            :label="t('fundraising.give.button', { amount: total })"
            :return-url="returnUrl"
            @submitted="navigateTo(`/support/thanks/${token}`)"
          />
        </div>
        <UForm
          v-else
          ref="formEl"
          :state="form"
          :validate="validate"
          class="space-y-6"
          novalidate
          @submit="give(errors => formEl?.setErrors(errors))"
        >
          <RefusalNotice :refusal="refusal" />
          <FundraisingAmountChoice
            v-model="form.amountMinor"
            v-model:other="form.other"
            :options="loaded"
            @choose="choose"
          />
          <UFormField
            v-if="!campaign && fundItems.length > 1"
            name="fundId"
            :label="t('fundraising.give.fund')"
            :help="purpose ?? undefined"
          >
            <USelect
              v-model="form.fundId"
              :items="fundItems"
              :placeholder="fund?.name"
            />
          </UFormField>
          <FundraisingDonorFields
            v-model:name="form.name"
            v-model:email="form.email"
            v-model:acknowledge-as="form.acknowledgeAs"
            v-model:message="form.message"
            :signed-in="signedIn"
            :thanks-in-public="thanksInPublic"
          />
          <UAlert
            v-if="loaded.giftAid && giftAidCovered"
            icon="i-lucide-circle-check"
            color="success"
            variant="subtle"
            :title="t('fundraising.give.gift-aid-covered')"
            :actions="[{ label: t('fundraising.give.gift-aid-covered-link'), to: '/account/giving', color: 'neutral', variant: 'link' }]"
          />
          <FundraisingGiftAidFields
            v-else-if="loaded.giftAid"
            v-model:declaration="declaration"
            :offer="loaded.giftAid"
            :amount-minor="form.amountMinor"
            :currency="loaded.currency"
            optional
          />
          <UFormField
            v-if="mayShowAmount"
            name="showAmount"
            :help="t('fundraising.give.show-amount-help')"
          >
            <UCheckbox
              v-model="form.showAmount"
              :label="t('fundraising.give.show-amount')"
            />
          </UFormField>
          <TurnstileCheck
            quiet
            @token="challenge = $event"
          />
          <UButton
            type="submit"
            size="lg"
            block
            :loading="formEl?.loading"
            :label="total ? t('fundraising.give.button', { amount: total }) : t('fundraising.give.button-empty')"
          />
        </UForm>
      </template>
    </DataBoundary>
  </PageFrame>
</template>
