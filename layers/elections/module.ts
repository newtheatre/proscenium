// Elections (third round, spec 7; docs/specs/elections): members elect people and decide motions by
// secret ballot. The gate (EL-01 to EL-11) runs one online committee election end to end; the
// first release adds what a general meeting needs.
import { z } from 'zod'
import { ability, defineAbilities, defineFacts, defineModule, defineRecords, defineSettings, event, factDecl, job, point, setting, task } from '#kit'
import { tables } from './server/db/schema'
import { BULK_NOTICES } from './server/notice-kinds'
import { noticeTypes } from './server/notice-types'
import { AUDIENCES, LIMITS, SEAT_METHODS } from './shared/elections'

const change = 'elections.settings.manage'
const refs = { of: 'text', maxLength: LIMITS.ref, change, audience: 'staff' } as const
const election = z.object({ electionId: z.string() })

export default defineModule({
  id: 'elections',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  switchable: true,
  uses: ['membership', 'governance', 'awards', 'communications', 'public-site', 'reports'],

  // Part 6. An election copies what it needs when it is scheduled, so a change never moves one running.
  settings: defineSettings('elections', {
    'defaults.electorate': setting.list({ ...refs, default: ['fact:membership.voter'] }),
    'defaults.candidates': setting.list({ ...refs, default: ['fact:membership.holder'] }),
    'notice.least': setting.duration({ default: '7d', min: '0d', max: '60d', units: ['day', 'week'], change, audience: 'public' }),
    'voting.shortest': setting.duration({ default: '24h', min: '1h', max: '14d', units: ['hour', 'day'], change, audience: 'public' }),
    'reminders.before-close': setting.duration({ default: '24h', min: '0h', max: '7d', units: ['hour', 'day'], change, audience: 'staff' }),
    'ballots.receipts': setting.boolean({ default: true, change, audience: 'public' }),
    'ballots.shuffle-candidates': setting.boolean({ default: true, change, audience: 'public' }),
    'ballots.ron': setting.boolean({ default: true, change, audience: 'public' }),
    'counting.default-method': setting.choice({ default: 'stv', options: [...SEAT_METHODS], change, audience: 'staff' }),
    'nominations.manifesto-length': setting.integer({ default: 3000, min: 0, max: 10000, change, audience: 'public' }),
    'nominations.one-contest': setting.boolean({ default: false, change, audience: 'public' }),
    'nominations.supports-per-person': setting.integer({ default: 0, min: 0, max: 20, change, audience: 'public' }),
    'results.audience': setting.choice({ default: 'members', options: [...AUDIENCES], change, audience: 'staff' }),
    'results.challenge-for': setting.duration({ default: '48h', min: '0h', max: '14d', units: ['hour', 'day'], change, audience: 'public' }),
    'secrecy.minimum-group': setting.integer({ default: 5, min: 3, max: 50, change, audience: 'staff', onChange: 'confirm' }),
    'retention.register': setting.duration({ default: '1y', min: '1mo', max: '7y', units: ['month', 'year'], change, audience: 'public', quotable: true, onChange: 'confirm' }),
    'retention.ballots': setting.duration({ default: '1y', min: '1mo', max: '7y', units: ['month', 'year'], change, audience: 'public', quotable: true, onChange: 'confirm' }),
    'retention.manifestos': setting.duration({ default: '1y', min: '1mo', max: '7y', units: ['month', 'year'], change, audience: 'public', quotable: true, onChange: 'confirm' }),
  }),

  records: defineRecords('elections', {
    election: { table: 'elections_elections' },
    contest: { table: 'elections_contests', parent: 'elections.election' },
    nomination: { table: 'elections_nominations', parent: 'elections.contest', owner: 'account_id' },
    result: { table: 'elections_results', parent: 'elections.contest' },
  }),

  // Part 6. No ability reads how anyone voted (B9). Voting and standing are live checks, not abilities.
  // run is normal risk so the returning officer's fact carries it by default; the exports and the
  // nomination abilities land with their stories.
  abilities: defineAbilities('elections', {
    'election.view': ability({ audit: false }),
    'election.manage': ability({ grantAt: ['site'], risk: 'privileged', implies: ['election.view', 'core.account.find'] }),
    'election.run': ability({ on: 'elections.election', implies: ['election.view', 'count.view', 'register.check-in'] }),
    'register.check-in': ability({ on: 'elections.election', implies: ['core.account.find'] }),
    'count.view': ability({ on: 'elections.election', audit: false }),
    'settings.manage': ability({ risk: 'privileged' }),
  }),

  // Read from the officials and nominations at each request, never stored as grants (0009).
  facts: defineFacts('elections', {
    'returning-officer': factDecl({ on: 'elections.election', defaults: ['elections.election.run'] }),
    'official': factDecl({ on: 'elections.election', defaults: ['elections.election.view', 'elections.count.view'] }),
    'teller': factDecl({ on: 'elections.election', defaults: ['elections.register.check-in'] }),
    'candidate': factDecl({ on: 'elections.election' }),
  }),

  points: {
    // Part 4: a counting method; a theatre's own module may add one under x-.
    'elections.method': point({ kind: 'code', contract: 'method' }),
    // Part 4, D6: what a seat contest fills, such as Governance's committee posts.
    'elections.subject': point({ kind: 'code', contract: 'subject' }),
  },

  tables,

  // Payloads carry ids, counts and enums; none is announced when a ballot is cast (B3).
  events: {
    announces: {
      'elections.election.scheduled': event({ version: 1, payload: election, internal: false }),
      'elections.election.voting-opened': event({ version: 1, payload: election.extend({ entitledNow: z.number().int() }), internal: false }),
      'elections.election.voting-closed': event({ version: 1, payload: election.extend({ turnout: z.number().int() }), internal: false }),
      'elections.election.cancelled': event({ version: 1, payload: election, internal: false }),
      'elections.election.declared': event({ version: 1, payload: election, internal: false }),
      'elections.election.final': event({ version: 1, payload: election, internal: false }),
    },
  },

  tasks: {
    // Part 3: moves each election whose time has come, so nobody opens or closes voting late by forgetting.
    'elections.advance-elections': task({ every: '5m' }),
    // EL-32: daily, each final election past a retention period is pruned.
    'elections.prune-elections': task({ dailyAt: '04:20' }),
  },

  jobs: {
    // EL-22: a notice to an electorate, a page at a time, worked out when it runs.
    'elections.send-notices': job({ payload: z.object({ electionId: z.string(), kind: z.enum(BULK_NOTICES), after: z.string().nullable() }), retries: 5, lane: 'bulk' }),
  },

  contributes: {
    'core.health-check': [{ id: 'elections.electorate', file: 'electorate' }],
    'core.merge-handler': [{ id: 'elections.voters', file: 'voters' }],
    // The privacy notice's "what we hold" lines. Ballots name nobody: nothing joins a ballot to a voter (B1 to B3).
    'core.privacy-record': [
      { id: 'elections.register', holds: 'Whether you voted in an election and how (online or in person), never what you voted for', why: 'So nobody votes twice and turnout can be checked', basis: 'Our legitimate interests in running fair elections under our constitution', keptFor: 'elections.retention.register', order: 650 },
      { id: 'elections.nominations', holds: 'Nominations you made, supported or received, with a candidate\'s statement and photo. Those elected stay as part of the theatre\'s history', why: 'To run the election and show voters who is standing', basis: 'Our legitimate interests in running fair elections under our constitution', keptFor: 'elections.retention.manifestos', order: 660 },
      { id: 'elections.ballots', holds: 'Ballots, which hold the choices made and nothing that says whose they are', why: 'To count the votes and allow a recount', basis: 'Our legitimate interests in running fair elections under our constitution', keptFor: 'elections.retention.ballots', order: 670 },
    ],
    'core.erasure-hold': [{ id: 'elections.on-register', file: 'register' }],
    'core.erasure-handler': [{ id: 'elections.photos', file: 'photos' }],
    'core.file-access': [{ id: 'elections.nomination', file: 'nomination' }],
    'elections.method': ['stv', 'plurality', 'approval', 'motion'].map(file => ({ id: `elections.${file}`, file })),
    'core.record-resolver': ['election', 'contest', 'nomination', 'result'].map(file => ({ id: `elections.${file}`, file })),
    // A general meeting under way, for tellers to practise the desk before the real one.
    'core.practice-scenario': [{
      id: 'elections.meeting',
      version: 1,
      label: 'elections.practice.label',
      summary: 'elections.practice.summary',
      minutes: 10,
      needs: ['elections'],
      samples: ['core.people', 'elections.meeting'],
      start: '/live/elections/{meeting}',
      routes: ['/live/elections'],
      abilities: ['elections.register.check-in', 'elections.election.view'],
      tasks: [
        { id: 'hand-over', label: 'elections.practice.hand-over' },
        { id: 'hands', label: 'elections.practice.tally' },
        { id: 'papers', label: 'elections.practice.papers' },
      ],
    }],
    'core.practice-sample': [{ id: 'elections.meeting', file: 'meeting' }],
    'core.practice-check': [{ id: 'elections.meeting', file: 'meeting' }],
    'core.count': ['mine', 'open-for-me', 'answers-waiting', 'nominations-waiting', 'ties-waiting', 'ready-to-declare'].map(file => ({ id: `elections.${file}`, file })),
    // EL-34: each card is absent while its count is nought; officials' cards count only elections they run.
    'core.home-card': [
      { id: 'elections.vote', home: 'members', ability: 'signed-in', component: 'ElectionsVoteHomeCard', urgency: 'today', count: 'elections.open-for-me' },
      { id: 'elections.answers', home: 'members', ability: 'signed-in', component: 'ElectionsAnswersHomeCard', urgency: 'today', count: 'elections.answers-waiting' },
      { id: 'elections.nominations', home: 'console', ability: 'signed-in', component: 'ElectionsNominationsHomeCard', urgency: 'today', count: 'elections.nominations-waiting' },
      { id: 'elections.ties', home: 'console', ability: 'signed-in', component: 'ElectionsTiesHomeCard', urgency: 'today', count: 'elections.ties-waiting' },
      { id: 'elections.declare', home: 'console', ability: 'signed-in', component: 'ElectionsDeclareHomeCard', urgency: 'today', count: 'elections.ready-to-declare' },
    ],
    // EL-33: turnout for Reports; a row under the minimum group is refused whole.
    'core.measure': ['ballots-cast', 'eligible-voters', 'turnout'].map(file => ({ id: `elections.${file}`, file })),
    'reports.key': [{ id: 'elections.election', file: 'election' }],
    'core.notification-type': noticeTypes,
    'core.file-slot': [{ id: 'elections.candidate-photo', owner: 'elections.nomination', ability: 'elections.election.run', accepts: ['png' as const, 'jpeg' as const, 'webp' as const], limit: 'core.files.image-limit', access: 'record' as const, textClass: 'personal' as const, clean: true }],
    'core.navigation': [
      { id: 'elections.elections', menu: 'console', group: 'governance', section: 'everyday', to: '/console/elections', match: '/console/elections', icon: 'i-lucide-vote', ability: 'elections.election.view', order: 50 },
      { id: 'elections.desk', menu: 'live', to: '/live/elections', icon: 'i-lucide-vote', ability: 'elections.register.check-in', order: 40 },
      { id: 'elections.mine', menu: 'account', group: 'theatre', to: '/account/elections', icon: 'i-lucide-vote', ability: 'signed-in', order: 41, count: 'elections.mine', hideEmpty: true },
    ],
  },
})
