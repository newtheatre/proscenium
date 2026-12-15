// Fundraising (third round, spec 10): gifts of money and the records a charity needs to claim tax
// back on them: funds, giving online, at checkout and at the till, campaigns, donations, Gift Aid,
// sponsorships, collections, small donations and grant applications.
import { z } from 'zod'
import { ability, defineAbilities, defineModule, defineRecords, defineSettingRules, defineSettings, event, setting, task } from '#kit'
import { CHANNELS, tables } from './server/db/schema'

const change = 'fundraising.settings.manage'

export default defineModule({
  id: 'fundraising',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  switchable: true,
  requires: ['payments', 'finance'],
  // A sponsorship is invoiced through Invoices when it is on (FR-32); without it its payment is banked.
  uses: ['invoicing', 'public-site', 'companies', 'communications'],

  settings: defineSettings('fundraising', {
    // The amount buttons on the Give page, in minor units.
    'giving.presets': setting.custom({ schema: z.array(z.number().int().min(1)).min(1).max(6), default: [500, 1000, 2500, 5000], change, audience: 'public' }),
    // D1: the smallest and largest gift taken online; above it, the donor is asked to contact the theatre.
    'giving.min': setting.money({ default: 100, min: 100, max: 10000, change, audience: 'public', quotable: true }),
    'giving.max': setting.money({ default: 500000, min: 1000, max: 10000000, change, audience: 'public', quotable: true }),
    // FR-14: a gift offered in other modules' online payments, with its smaller buttons and round up (D2).
    'checkout.enabled': setting.boolean({ default: false, change, audience: 'public', onChange: 'confirm' }),
    'checkout.presets': setting.custom({ schema: z.array(z.number().int().min(1)).min(1).max(4), default: [200, 500, 1000], change, audience: 'public' }),
    'checkout.round-up': setting.choice({ default: 'pound', options: ['off', 'pound', 'five-pounds'], change, audience: 'public' }),
    'checkout.campaign': setting.reference({ record: 'fundraising.campaign', change, audience: 'public', screen: '/console/fundraising/campaigns' }),
    // How long a gift's payment stays open.
    'giving.pay-within': setting.duration({ default: '30m', min: '10m', max: '2h', change, audience: 'staff' }),
    // FR-15: the Donation panel in the till.
    'desk.enabled': setting.boolean({ default: true, change, audience: 'staff' }),
    // A donor's details on gifts with no Gift Aid hold.
    // Defaults for a new campaign: whether its page shows raised and target, and whether Gift Aid counts (K1).
    'campaigns.show-total': setting.boolean({ default: true, change, audience: 'staff' }),
    'campaigns.count-gift-aid': setting.boolean({ default: false, change, audience: 'staff' }),
    // K3: band edges for campaigns that show bands beside names, in minor units.
    'acknowledgement.bands': setting.custom({ schema: z.array(z.number().int().min(1)).min(2).max(8), default: [1000, 5000, 10000, 50000], change, audience: 'public' }),
    'retention.donations': setting.duration({ default: '2555d', min: '2190d', max: '3650d', change, audience: 'public', quotable: true, onChange: 'confirm' }),
    // G11: Gift Aid needs the charity's name, as every declaration names it, and its HMRC reference.
    'gift-aid.enabled': setting.boolean({ default: false, change, audience: 'public', onChange: 'confirm' }),
    'gift-aid.charity-name': setting.text({ unset: true, minLength: 1, maxLength: 120, change, audience: 'public', quotable: true, onChange: 'confirm' }),
    'gift-aid.hmrc-reference': setting.custom({ schema: z.string().regex(/^[A-Z]{1,2}\d{1,6}$/), unset: true, change, audience: 'staff', onChange: 'confirm' }),
    // C4: Gift Aid as a share of the gift, 25 at a basic rate of 20%.
    'gift-aid.rate-percent': setting.integer({ default: 25, min: 1, max: 100, unit: 'fundraising.units.percent', change, audience: 'public', quotable: true, onChange: 'reason' }),
    // C2: gifts of £20 or less share schedule rows of up to £1,000.
    'gift-aid.aggregate': setting.boolean({ default: true, change, audience: 'staff' }),
    // C6: how long before a gift's claim deadline to warn.
    'gift-aid.deadline-warning': setting.duration({ default: '90d', min: '7d', max: '365d', units: ['week', 'day'], change, audience: 'staff' }),
    // E2: how long a declaration is kept; HMRC's minimum is six years.
    'retention.gift-aid': setting.duration({ default: '2190d', min: '2190d', max: '3650d', change, audience: 'public', quotable: true, onChange: 'confirm' }),
    // S2: how long before a term ends the person who looks after it is reminded to renew.
    'sponsorship.renewal-notice': setting.duration({ default: '60d', min: '7d', max: '365d', units: ['week', 'day'], change, audience: 'staff' }),
    // An ended sponsorship with no renewal agreed lapses this long after its term.
    'sponsorship.lapse-after': setting.duration({ default: '90d', min: '0d', max: '365d', units: ['week', 'day'], change, audience: 'staff' }),
    // Contact details on a finished sponsorship, counted from the end of its term.
    'retention.sponsorships': setting.duration({ default: '2555d', min: '1095d', max: '3650d', change, audience: 'staff', onChange: 'confirm' }),
    // SD1, SD2, SD5: the Small Donations Scheme, only with Gift Aid on; HMRC's per-gift limit and yearly cap.
    'small-donations.enabled': setting.boolean({ default: false, change, audience: 'staff', onChange: 'confirm' }),
    'small-donations.limit': setting.money({ default: 3000, min: 100, max: 10000, change, audience: 'public', quotable: true, onChange: 'confirm' }),
    'small-donations.annual-cap': setting.money({ default: 800000, min: 0, max: 800000, change, audience: 'staff', onChange: 'confirm' }),
    // SD5: each space here has a limit of its own, as big as the annual cap, for gifts collected in it.
    'small-donations.community-buildings': setting.list({ default: [], of: 'text', maxLength: 40, choices: '/api/fundraising/spaces/choices', change, audience: 'staff' }),
    // SD8: cash collected for another charity, recorded and handed over; works with Gift Aid off.
    'collections.enabled': setting.boolean({ default: false, change, audience: 'staff' }),
    'collections.hand-over-notice': setting.duration({ default: '30d', min: '1d', max: '365d', units: ['week', 'day'], change, audience: 'staff' }),
    // GR1, GR6: how long before a funder's deadline, and before a report is due, the lead is reminded.
    'grants.deadline-notice': setting.duration({ default: '14d', min: '1d', max: '90d', units: ['week', 'day'], change, audience: 'staff' }),
    'grants.report-notice': setting.duration({ default: '14d', min: '1d', max: '90d', units: ['week', 'day'], change, audience: 'staff' }),
    // A finished application's contact details, counted from when it ended.
    'retention.grants': setting.duration({ default: '2555d', min: '2190d', max: '3650d', change, audience: 'public', quotable: true, onChange: 'confirm' }),
  }),
  settingGroups: {
    retention: { advanced: true },
  },
  settingRules: defineSettingRules('fundraising', [
    { id: 'min-below-max', check: s => (s['giving.min'] as number) < (s['giving.max'] as number) },
    { id: 'bands-rising', check: s => (s['acknowledgement.bands'] as number[]).every((edge, i, all) => i === 0 || edge > all[i - 1]!) },
    { id: 'presets-within', check: s => (s['giving.presets'] as number[]).every(p => p >= (s['giving.min'] as number) && p <= (s['giving.max'] as number)) },
    { id: 'checkout-presets-within', check: s => (s['checkout.presets'] as number[]).every(p => p >= (s['giving.min'] as number) && p <= (s['giving.max'] as number)) },
    { id: 'small-donations-need-gift-aid', check: s => !s['small-donations.enabled'] || !!s['gift-aid.enabled'] },
    { id: 'gift-aid-needs-charity', check: s => !s['gift-aid.enabled'] || (!!s['gift-aid.charity-name'] && !!s['gift-aid.hmrc-reference']) },
  ]),

  records: defineRecords('fundraising', {
    fund: { table: 'fundraising_funds' },
    campaign: { table: 'fundraising_campaigns', parent: 'core.production' },
    donation: { table: 'fundraising_donations', owner: 'account_id' },
    declaration: { table: 'fundraising_declarations', owner: 'account_id' },
    claim: { table: 'fundraising_claims' },
    sponsorship: { table: 'fundraising_sponsorships' },
    collection: { table: 'fundraising_collections' },
    grant: { table: 'fundraising_grant_applications' },
  }),
  abilities: defineAbilities('fundraising', {
    // Gifts and their donors' names; every read is audited.
    'donation.view': ability({ on: 'fundraising.donation', fresh: false, audit: 'read', implies: ['core.account.find'] }),
    // D6, D7: never on one's own gift.
    'donation.refund': ability({ on: 'fundraising.donation', risk: 'privileged', owner: 'refuses', implies: ['donation.view'] }),
    'donation.correct': ability({ on: 'fundraising.donation', risk: 'privileged', owner: 'refuses', implies: ['donation.view'] }),
    // FR-16: a cheque, a transfer or a gift made elsewhere, received at once.
    'donation.record': ability({ risk: 'privileged', implies: ['donation.view'] }),
    // C2's export: every gift the list shows, with donors' names, as a file.
    'donation.export': ability({ risk: 'privileged', fresh: false, audit: 'read', implies: ['donation.view'] }),
    // FR-15: a gift taken in the till's Donation panel, alone or beside other items.
    'donation.take': ability(),
    'declaration.view': ability({ on: 'fundraising.declaration', risk: 'privileged', fresh: false, audit: 'read', implies: ['core.account.find'] }),
    'declaration.manage': ability({ on: 'fundraising.declaration', risk: 'privileged', owner: 'refuses', implies: ['declaration.view'] }),
    // C5: making claims and downloading the schedule; every read is audited.
    'claim.prepare': ability({ on: 'fundraising.claim', risk: 'privileged', audit: 'read', implies: ['declaration.view'] }),
    // Recording submission and payment posts to the ledger; never by the person who made it ready.
    'claim.submit': ability({ on: 'fundraising.claim', risk: 'privileged', implies: ['claim.prepare'] }),
    'fund.manage': ability({ risk: 'privileged' }),
    'campaign.manage': ability({ on: 'fundraising.campaign' }),
    'sponsorship.view': ability({ on: 'fundraising.sponsorship', fresh: false }),
    // Includes finding the person who looks after a sponsorship.
    'sponsorship.manage': ability({ on: 'fundraising.sponsorship', implies: ['sponsorship.view', 'core.account.find'] }),
    // Counting and checking collections; the second counter needs it too (SD3).
    'collection.record': ability({ on: 'fundraising.collection' }),
    // SD8: a handed-over collection is fixed; only this puts a mistake right.
    'collection.correct': ability({ on: 'fundraising.collection', risk: 'privileged', implies: ['collection.record'] }),
    'grant.view': ability({ on: 'fundraising.grant', fresh: false }),
    // Includes finding the person who leads an application.
    'grant.manage': ability({ on: 'fundraising.grant', implies: ['grant.view', 'core.account.find'] }),
    'settings.manage': ability({ risk: 'privileged' }),
  }),

  tables,

  events: {
    announces: {
      'fundraising.donation.received': event({
        version: 1,
        payload: z.object({ donationId: z.string(), fundId: z.string(), campaignId: z.string().nullable(), productionId: z.string().nullable(), amountMinor: z.number().int(), channel: z.enum(CHANNELS) }),
        internal: false,
      }),
      'fundraising.donation.refunded': event({ version: 1, payload: z.object({ donationId: z.string(), refundedMinor: z.number().int() }), internal: false }),
      'fundraising.campaign.opened': event({ version: 1, payload: z.object({ campaignId: z.string() }), internal: false }),
      'fundraising.campaign.closed': event({ version: 1, payload: z.object({ campaignId: z.string() }), internal: false }),
      'fundraising.campaign.target-reached': event({ version: 1, payload: z.object({ campaignId: z.string() }), internal: false }),
      // S3: Invoices hears an agreed sponsorship and drafts its invoice (FR-32).
      'fundraising.sponsorship.agreed': event({ version: 1, payload: z.object({ sponsorshipId: z.string(), companyId: z.string().nullable() }), internal: false }),
      'fundraising.sponsorship.ended': event({ version: 1, payload: z.object({ sponsorshipId: z.string(), companyId: z.string().nullable() }), internal: false }),
      // Budgets shows committed grant income on a production; received income comes from the ledger (M7).
      'fundraising.grant.awarded': event({ version: 1, payload: z.object({ applicationId: z.string(), fundId: z.string(), productionId: z.string().nullable(), awardedMinor: z.number().int() }), internal: false }),
      'fundraising.grant.closed': event({ version: 1, payload: z.object({ applicationId: z.string(), receivedMinor: z.number().int() }), internal: false }),
    },
    listens: {
      'core.module.enabled': 'default-fund', 'fundraising.donation.received': 'campaign-target', 'core.production.cancelled': 'production-cancelled', 'companies.company.merged': 'company-merged',
      'invoicing.invoice.issued': 'sponsorship-invoice', 'invoicing.invoice.paid': 'sponsorship-invoice', 'invoicing.invoice.credited': 'sponsorship-invoice',
    },
  },

  tasks: {
    // Opens published campaigns and closes open ones at their times.
    'fundraising.open-close-campaigns': task({ every: '15m' }),
    // C6: once a week, gifts close to their claim deadline.
    'fundraising.claim-deadline': task({ weeklyOn: { day: 'monday', at: '09:00' } }),
    // E2: anonymises kept Gift Aid declarations once their retention has passed.
    'fundraising.sweep-retention': task({ dailyAt: '04:00' }),
    // Part 3 and S2: sponsorships start, end and lapse on their dates; renewal reminders.
    'fundraising.sponsorship-terms': task({ dailyAt: '04:00' }),
    // GR1, GR6: deadline and report reminders to the lead, once each.
    'fundraising.grant-reminders': task({ dailyAt: '09:00' }),
  },

  contributes: {
    // M1: each fund's gifts are income in an account of its own, made with the fund.
    // M2, M3: Gift Aid is income of each fund, owed by HMRC from submission until it pays.
    'finance.system-account': [
      { id: 'donations', name: 'Donations', kind: 'income', scoped: true },
      { id: 'gift-aid', name: 'Gift Aid', kind: 'income', scoped: true },
      { id: 'gift-aid-receivable', name: 'Gift Aid owed by HMRC', kind: 'asset' },
      // M8: the Small Donations Scheme top-up, income of each fund by its share of the small gifts.
      { id: 'small-donations', name: 'Small donations top-up', kind: 'income', scoped: true },
      // M7: what funders pay against awards, credited to the award's fund.
      { id: 'grant-income', name: 'Grant income', kind: 'income', scoped: true },
      // S3: what sponsors pay, by invoice or into the bank, with the production it covers.
      { id: 'sponsorship-income', name: 'Sponsorship income', kind: 'income' },
    ],
    // FR-32, IE-26: an agreed sponsorship drafted as an invoice, made out to the sponsor.
    'invoicing.line-owner': [{ id: 'fundraising' }],
    'invoicing.counterparty': [{ id: 'fundraising' }],
    // FR-02: a gift is its own part of a payment.
    'payments.settlement': [{ id: 'fundraising' }],
    'payments.disbursement': [{ id: 'fundraising' }],
    'payments.checkout-extra': [{ id: 'fundraising' }],
    // The command palette's searches (spec 05).
    'core.search-source': [
      { id: 'fundraising.donations', record: 'fundraising.donation', ability: 'fundraising.donation.view', route: '/api/fundraising/search/donations', shells: ['console'] },
      { id: 'fundraising.campaigns', record: 'fundraising.campaign', ability: 'fundraising.campaign.manage', route: '/api/fundraising/search/campaigns', shells: ['console'] },
      { id: 'fundraising.sponsorships', record: 'fundraising.sponsorship', ability: 'fundraising.sponsorship.view', route: '/api/fundraising/search/sponsorships', shells: ['console'] },
      { id: 'fundraising.grants', record: 'fundraising.grant', ability: 'fundraising.grant.view', route: '/api/fundraising/search/grants', shells: ['console'] },
    ],
    'core.record-resolver': [{ id: 'fundraising.fund', file: 'fund' }, { id: 'fundraising.campaign', file: 'campaign' }, { id: 'fundraising.donation', file: 'donation' }, { id: 'fundraising.claim', file: 'claim' }, { id: 'fundraising.sponsorship', file: 'sponsorship' }, { id: 'fundraising.collection', file: 'collection' }, { id: 'fundraising.grant', file: 'grant' }],
    'core.vocabulary': [{
      id: 'fundraising.sponsor-level',
      label: 'Sponsor levels',
      terms: [
        { slug: 'headline', label: 'Headline' },
        { slug: 'production', label: 'Production' },
        { slug: 'supporting', label: 'Supporting' },
      ],
    }, {
      id: 'fundraising.benefit-kind',
      label: 'What sponsors receive',
      terms: [
        { slug: 'programme-credit', label: 'Programme credit' },
        { slug: 'website-logo', label: 'Logo on the website' },
        { slug: 'foyer-logo', label: 'Logo in the foyer' },
        { slug: 'tickets', label: 'Tickets' },
        { slug: 'event-invitation', label: 'Event invitation' },
        { slug: 'named-seat', label: 'Named seat' },
        { slug: 'other', label: 'Other' },
      ],
    }],
    'core.notification-type': [{
      // GR1: once, to the lead, while the application is planned or being written.
      id: 'fundraising.grant-deadline',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      variables: { title: 'text' as const, funder: 'text' as const, date: 'text' as const },
      wording: {
        'en-GB': {
          subject: '{{ funder }} closes on {{ date }}',
          body: 'The application to **{{ funder }}** for {{ title }} is due on {{ date }}. Finish it and record it as submitted from Grants in the console.',
        },
      },
    }, {
      // GR6: once per report, to the lead.
      id: 'fundraising.grant-report-due',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      variables: { title: 'text' as const, funder: 'text' as const, date: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'A report to {{ funder }} is due on {{ date }}',
          body: '**{{ funder }}** is owed a report on {{ title }} by {{ date }}. Send it, then mark it sent on the grant application in the console.',
        },
      },
    }, {
      // S2: once per term, to whoever looks after the sponsorship, or else its managers.
      id: 'fundraising.sponsorship-renewal-due',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      variables: { sponsor: 'text' as const, date: 'text' as const },
      wording: {
        'en-GB': {
          subject: "{{ sponsor }}'s sponsorship ends on {{ date }}",
          body: "**{{ sponsor }}**'s sponsorship ends on {{ date }} and has not been renewed. Get in touch with them about the next term, then renew it from Sponsorships in the console.",
        },
      },
    }, {
      // D8: once, on receipt. Never names the donor's card or anything they did not give us.
      id: 'fundraising.donation-thanks',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const],
      variables: { amount: 'text' as const, fund: 'text' as const, date: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Thank you for your gift to {{ theatre }}',
          body: 'Thank you for giving **{{ amount }}** to {{ theatre }} on {{ date }}. It goes to our **{{ fund }}**.\n\nYour support makes our work possible.',
        },
      },
    }, {
      // D8 with Gift Aid: the gift is covered, so the thanks says what it adds.
      id: 'fundraising.donation-thanks-gift-aid',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const],
      variables: { amount: 'text' as const, fund: 'text' as const, date: 'text' as const, worth: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Thank you for your gift to {{ theatre }}',
          body: 'Thank you for giving **{{ amount }}** to {{ theatre }} on {{ date }}. It goes to our **{{ fund }}**, and with Gift Aid we can claim another {{ worth }} on it.\n\nYour support makes our work possible.',
        },
      },
    }, {
      // G6: a gift Gift Aid could cover; the link adds a declaration once.
      id: 'fundraising.donation-thanks-add-gift-aid',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const],
      variables: { amount: 'text' as const, fund: 'text' as const, date: 'text' as const, worth: 'text' as const, link: 'sealed' as const },
      wording: {
        'en-GB': {
          subject: 'Thank you for your gift to {{ theatre }}',
          body: 'Thank you for giving **{{ amount }}** to {{ theatre }} on {{ date }}. It goes to our **{{ fund }}**.\n\nIf you are a UK taxpayer, Gift Aid lets us claim another {{ worth }} on your gift at no cost to you.\n\n[Add Gift Aid]({{ link }})\n\nYour support makes our work possible.',
        },
      },
    }, {
      // G9: what the donor declared, and how to change it. One wording for each kind of declaration.
      id: 'fundraising.declaration-confirmed',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const],
      variables: { charity: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your Gift Aid declaration',
          body: 'Thank you for adding Gift Aid. You have declared that {{ charity }} may claim Gift Aid on your gift, on your gifts of the past four years and on those you make from now on, until you tell us to stop.\n\nPlease tell us if you change your name or home address, or no longer pay enough Income Tax or Capital Gains Tax. Our [Gift Aid declaration](/policies/gift-aid) says more.',
        },
      },
    }, {
      id: 'fundraising.declaration-confirmed-single',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const],
      variables: { charity: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your Gift Aid declaration',
          body: 'Thank you for adding Gift Aid. You have declared that {{ charity }} may claim Gift Aid on this gift.\n\nOur [Gift Aid declaration](/policies/gift-aid) says more.',
        },
      },
    }, {
      // G8: an enduring declaration ended, by the donor or by staff for them.
      id: 'fundraising.declaration-ended',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const],
      variables: { charity: 'text' as const, date: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your Gift Aid declaration has ended',
          body: 'Your Gift Aid declaration to {{ charity }} ends on {{ date }}. Gifts you made before then are still covered by it.\n\nIf this is a mistake, you can make a new declaration the next time you give.',
        },
      },
    }, {
      // C6: weekly, while gifts that can be claimed are close to HMRC's deadline.
      id: 'fundraising.claim-deadline-near',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      variables: { count: 'text' as const, date: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Gift Aid to claim by {{ date }}',
          body: '{{ count }} gifts with Gift Aid must be claimed by **{{ date }}**, or HMRC will not pay the Gift Aid on them. Start a claim from Gift Aid claims in the console and submit it to Charities Online.',
        },
      },
    }, {
      // K2: once, when a campaign first reaches its target.
      id: 'fundraising.campaign-target-reached',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      variables: { campaign: 'text' as const, target: 'text' as const },
      wording: {
        'en-GB': {
          subject: '{{ campaign }} has reached its target',
          body: 'The campaign **{{ campaign }}** has reached its target of {{ target }}.',
        },
      },
    }, {
      // Part 5: a cancelled show's open campaigns close.
      id: 'fundraising.campaign-closed-cancelled',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      variables: { campaign: 'text' as const },
      wording: {
        'en-GB': {
          subject: '{{ campaign }} has closed',
          body: 'The show the campaign **{{ campaign }}** was for has been cancelled, so the campaign has closed and takes no more gifts. Its page stays up, pointing donors to its fund.',
        },
      },
    }],
    // G9: the declaration every Gift Aid box shows in full. Its text is content/policies/gift-aid/*.md.
    'core.policy': [
      { id: 'gift-aid', title: 'Gift Aid declaration', summary: 'What you declare when you add Gift Aid to a gift, and how to change or cancel it.', order: 60, kind: 'statement' },
    ],
    'core.record-tab': [
      { id: 'fundraising.production', record: 'core.production', ability: 'fundraising.campaign.manage', component: 'FundraisingProductionTab', order: 60, within: 'money' },
      { id: 'fundraising.production-grants', record: 'core.production', ability: 'fundraising.grant.view', component: 'FundraisingProductionGrants', order: 61, within: 'money' },
      { id: 'fundraising.company-sponsorships', record: 'companies.company', ability: 'fundraising.sponsorship.view', component: 'FundraisingCompanySponsorships', order: 50 },
      { id: 'fundraising.company-grants', record: 'companies.company', ability: 'fundraising.grant.view', component: 'FundraisingCompanyGrants', order: 51 },
      { id: 'fundraising.account-giving', record: 'core.account', ability: 'fundraising.donation.view', component: 'FundraisingAccountGiving', order: 45 },
    ],
    // S4: a sponsor's logo, shown on the supporters page and the production it covers (FR-33).
    'core.file-slot': [
      { id: 'fundraising.sponsor-logo', owner: 'fundraising.sponsorship', ability: 'fundraising.sponsorship.manage', accepts: ['png' as const, 'jpeg' as const, 'webp' as const], limit: 'core.files.image-limit', access: 'public' as const, textClass: 'public' as const, clean: true },
      { id: 'fundraising.campaign-image', owner: 'fundraising.campaign', ability: 'fundraising.campaign.manage', accepts: ['png' as const, 'jpeg' as const, 'webp' as const], limit: 'core.files.image-limit', access: 'public' as const, textClass: 'public' as const, clean: true },
      // FR-24: the scanned paper form, kept with its declaration for HMRC.
      { id: 'fundraising.declaration-scan', owner: 'fundraising.declaration', ability: 'fundraising.declaration.manage', accepts: ['png' as const, 'jpeg' as const, 'webp' as const, 'pdf' as const], limit: 'core.files.document-limit', access: 'record' as const, textClass: 'personal' as const, clean: true },
      // FR-49: the funder's guidance, the bid sent and the award letter, kept with the application.
      { id: 'fundraising.grant-file', owner: 'fundraising.grant', ability: 'fundraising.grant.manage', many: true, accepts: ['png' as const, 'jpeg' as const, 'webp' as const, 'pdf' as const], limit: 'core.files.document-limit', access: 'record' as const, textClass: 'personal' as const, clean: true },
    ],
    'core.file-access': [{ id: 'fundraising.declaration', file: 'declaration' }, { id: 'fundraising.grant', file: 'grant' }],
    'public-site.production-section': [{ id: 'fundraising.campaigns', file: 'campaigns' }, { id: 'fundraising.sponsors', file: 'sponsors' }],
    'payments.desk-basket': [{ id: 'fundraising' }],
    // FR-52: grant figures for Reports; aggregates only.
    'core.measure': ['donations-count', 'donations-total', 'gift-aid-claimable', 'gift-aid-claimed', 'campaign-raised', 'campaign-target', 'campaign-progress', 'sponsorship-income', 'donors', 'grants-asked', 'grants-awarded', 'grants-received', 'grants-won', 'grants-decided', 'grant-success-rate'].map(file => ({ id: `fundraising.${file}`, file })),
    // My account shows Your giving only to somebody who has given or declared.
    'core.account-section': [
      { id: 'fundraising.mine', target: 'account' as const, side: 'audience' as const, ability: 'signed-in', component: 'FundraisingMine', order: 40, to: '/account/giving', icon: 'i-lucide-hand-heart', count: 'fundraising.mine', hideEmpty: true },
    ],
    'core.count': [{ id: 'fundraising.mine', file: 'mine' }, { id: 'fundraising.collections-to-check', file: 'collections-to-check' }, { id: 'fundraising.claims-open', file: 'claims-open' }, { id: 'fundraising.grant-reports-due', file: 'grant-reports-due' }],
    // The console home's queue: a count, a card for the person who can act on it, gone once it is done.
    'core.home-card': [
      { id: 'fundraising.collections', home: 'console' as const, ability: 'fundraising.collection.record', component: 'FundraisingCollectionsCard', urgency: 'today' as const, count: 'fundraising.collections-to-check' },
      { id: 'fundraising.claims', home: 'console' as const, ability: 'fundraising.claim.prepare', component: 'FundraisingClaimsCard', urgency: 'info' as const, count: 'fundraising.claims-open' },
      { id: 'fundraising.grant-reports', home: 'console' as const, ability: 'fundraising.grant.manage', component: 'FundraisingGrantReportsCard', urgency: 'today' as const, count: 'fundraising.grant-reports-due' },
    ],
    // FR-35: past donors, for an appeal; nothing until Communications is on.
    'communications.audience-source': [{ id: 'fundraising.donors', file: 'donors' }],
    'core.health-check': [{ id: 'fundraising.claim-deadline', file: 'claim-deadline' }, { id: 'fundraising.collections-held', file: 'collections-held' }, { id: 'fundraising.grant-reports', file: 'grant-reports' }, { id: 'fundraising.ledger-agrees', file: 'ledger-agrees' }],
    'core.setup-step': [{ id: 'fundraising.gift-aid', file: 'gift-aid' }],
    // E2: declarations HMRC may check are kept past erasure; the rest are anonymised in it.
    'core.erasure-handler': [{ id: 'fundraising.gift-aid', file: 'gift-aid' }],
    'core.navigation-area': [{ id: 'fundraising.fundraising', group: 'money', icon: 'i-lucide-hand-heart', order: 70 }],
    'core.navigation': [
      { id: 'fundraising.mine', menu: 'account', group: 'theatre', to: '/account/giving', icon: 'i-lucide-hand-heart', ability: 'signed-in', order: 40, count: 'fundraising.mine', hideEmpty: true },
      { id: 'fundraising.donations', menu: 'console', group: 'money', section: 'everyday', area: 'fundraising.fundraising', to: '/console/fundraising/donations', icon: 'i-lucide-hand-heart', ability: 'fundraising.donation.view', order: 92 },
      { id: 'fundraising.gift-aid', menu: 'console', group: 'money', section: 'everyday', area: 'fundraising.fundraising', to: '/console/fundraising/gift-aid/declarations', icon: 'i-lucide-receipt-pound-sterling', ability: 'fundraising.declaration.view', order: 94 },
      { id: 'fundraising.claims', menu: 'console', group: 'money', section: 'everyday', area: 'fundraising.fundraising', to: '/console/fundraising/gift-aid/claims', icon: 'i-lucide-landmark', ability: 'fundraising.claim.prepare', order: 95 },
      { id: 'fundraising.collections', menu: 'console', group: 'money', section: 'everyday', area: 'fundraising.fundraising', to: '/console/fundraising/collections', icon: 'i-lucide-coins', ability: 'fundraising.collection.record', order: 97 },
      { id: 'fundraising.grants', menu: 'console', group: 'money', section: 'everyday', area: 'fundraising.fundraising', to: '/console/fundraising/grants', icon: 'i-lucide-scroll-text', ability: 'fundraising.grant.view', order: 98 },
      { id: 'fundraising.sponsorships', menu: 'console', group: 'money', section: 'everyday', area: 'fundraising.fundraising', to: '/console/fundraising/sponsorships', icon: 'i-lucide-handshake', ability: 'fundraising.sponsorship.view', order: 96 },
      { id: 'fundraising.campaigns', menu: 'console', group: 'money', section: 'everyday', area: 'fundraising.fundraising', to: '/console/fundraising/campaigns', icon: 'i-lucide-megaphone', ability: 'fundraising.campaign.manage', order: 93 },
      { id: 'fundraising.funds', menu: 'admin', group: 'modules', to: '/admin/modules/fundraising/funds', icon: 'i-lucide-piggy-bank', ability: 'fundraising.fund.manage', order: 33 },
    ],
  },
})
