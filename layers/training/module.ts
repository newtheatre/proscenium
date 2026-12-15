// Training (module `training`): courses and the sign-offs that complete them, the training records
// that result, and the competencies other modules ask for (docs/specs/training-records, amended by
// docs/specs/training). Whether a person is trained is worked out from rows and dates when asked.
// This file grows with the build; it declares what the code so far uses.
import { z } from 'zod'
import { ability, credentialDecl, defineAbilities, defineFacts, defineModule, defineRecords, defineSettingRules, defineSettings, event, factDecl, job, point, setting, task } from '#kit'
import { tables } from './server/db/schema'
import { SIGN_OFF_KINDS } from './shared/states'

const change = 'training.settings.manage'
const record = { recordId: z.string(), accountId: z.string(), courseId: z.string() }
const session = z.object({ sessionId: z.string(), courseId: z.string() })
const place = { placeId: z.string(), sessionId: z.string(), accountId: z.string() }

// Session notices (second-round part 4). Only the reminder can be switched off.
const sessionNotice = (id: string, subject: string, body: string, { extra = {}, optional = false }: { extra?: Record<string, 'text'>, optional?: boolean } = {}) => ({
  id,
  category: optional ? 'optional' as const : 'transactional' as const,
  ...(optional ? { topic: 'training.sessions' } : {}),
  side: 'members' as const,
  channels: ['email' as const, 'inbox' as const],
  link: '/members/training',
  variables: { session: 'text' as const, when: 'text' as const, ...extra },
  wording: { 'en-GB': { subject, body, action: 'See my training' } },
})
const SESSION_NOTICES = [
  sessionNotice('training.place-booked', 'Your place on {{ session }}', 'You have a place on **{{ session }}**, {{ when }}.'),
  sessionNotice('training.place-promoted', 'A place has come up on {{ session }}', 'A place came up on **{{ session }}**, {{ when }}, and it is yours. If you cannot come after all, cancel it so the next person can have it.'),
  sessionNotice('training.session-reminder', 'Reminder: {{ session }}', '**{{ session }}** is {{ when }}. Where: {{ where }}.', { extra: { where: 'text' }, optional: true }),
  sessionNotice('training.session-changed', '{{ session }} has changed', '**{{ session }}** has moved. It is now {{ when }}.'),
  sessionNotice('training.session-cancelled', '{{ session }} is cancelled', '**{{ session }}**, {{ when }}, is cancelled: {{ reason }}', { extra: { reason: 'text' } }),
  sessionNotice('training.place-cancelled-by-staff', 'Your place on {{ session }} is cancelled', 'Your place on **{{ session }}**, {{ when }}, has been cancelled. If you think this is a mistake, talk to whoever runs training.'),
]

export default defineModule({
  id: 'training',
  manifest: 1,
  since: '0.5.0',
  stability: 'experimental',
  requires: ['forms', 'occupancy', 'calendar-feed'],
  uses: ['front-of-house', 'bar', 'spaces', 'availability', 'reports'],

  // Part 6. No rule holds a number; every period is one of these. A course's own validity is a
  // column on the course that defaults from records.default-valid-for.
  settings: defineSettings('training', {
    'records.default-valid-for': setting.duration({ default: '730d', min: '30d', max: '3650d', change, audience: 'staff' }),
    'records.warn-before': setting.duration({ default: '30d', min: '1d', max: '180d', change, audience: 'signed-in' }),
    'records.renew-window': setting.duration({ default: '60d', min: '0d', max: '365d', change, audience: 'signed-in' }),
    'records.renew-grace': setting.duration({ default: '30d', min: '0d', max: '365d', change, audience: 'signed-in' }),
    'records.digest': setting.boolean({ default: true, change, audience: 'staff' }),
    // Lengthening it keeps people competent on training a new version has replaced.
    'versions.retrain-grace': setting.duration({ default: '28d', min: '0d', max: '180d', change, audience: 'staff', onChange: 'confirm' }),
    'progress.complete-within': setting.duration({ default: '180d', min: '7d', max: '730d', change, audience: 'signed-in' }),
    'sessions.default-capacity': setting.integer({ default: 12, min: 1, max: 500, unit: 'training.units.places', change, audience: 'staff' }),
    'sessions.sign-up-closes-before': setting.duration({ default: '2h', min: '0m', max: '14d', change, audience: 'signed-in' }),
    'sessions.cancel-until': setting.duration({ default: '24h', min: '0m', max: '14d', change, audience: 'signed-in' }),
    'sessions.reminder-before': setting.duration({ default: '24h', min: '1h', max: '14d', change, audience: 'staff' }),
    'sessions.waiting-list': setting.boolean({ default: true, change, audience: 'signed-in' }),
    'sessions.mark-within': setting.duration({ default: '7d', min: '1d', max: '60d', change, audience: 'staff' }),
    'evidence.self-submit': setting.boolean({ default: true, change, audience: 'signed-in' }),
    'evidence.chase-after': setting.duration({ default: '7d', min: '1d', max: '60d', change, audience: 'staff' }),
    'quizzes.default-max-attempts': setting.integer({ default: 3, min: 1, max: 20, unit: 'training.units.attempts', change, audience: 'staff' }),
    'quizzes.retry-after': setting.duration({ default: '1d', min: '10m', max: '30d', change, audience: 'signed-in' }),
    // Shortening one lets the next retention run remove rows that cannot be brought back.
    'retention.records': setting.duration({ default: '1095d', min: '0d', max: '3650d', change, audience: 'staff', onChange: 'confirm' }),
    'retention.evidence': setting.duration({ default: '90d', min: '0d', max: '1095d', change, audience: 'staff', onChange: 'confirm' }),
    'retention.attendance': setting.duration({ default: '730d', min: '30d', max: '3650d', change, audience: 'staff', onChange: 'confirm' }),
    // Uploaded lesson videos (VD1 to VD9). Saving the account switches Stream on in core.video.player-hosts.
    'videos.stream-account': setting.text({ unset: true, minLength: 32, maxLength: 32, change, audience: 'staff' }),
    'videos.max-duration': setting.duration({ default: '30m', min: '1m', max: '6h', change, audience: 'staff' }),
    'videos.playback-for': setting.duration({ default: '2h', min: '10m', max: '24h', change, audience: 'staff' }),
    'videos.delete-after': setting.duration({ default: '90d', min: '7d', max: '730d', change, audience: 'staff' }),
  }),
  // The Videos tab draws them beside the Stream token and the minutes stored (VD9).
  settingGroups: {
    videos: { screen: '/admin/modules/training/videos' },
  },
  credentials: {
    // A Cloudflare API token with Stream edit on that account; never a Worker secret (part 6).
    TRAINING_STREAM_TOKEN: credentialDecl({ needed: 'when-used', manage: 'training.settings.manage', confirm: true }),
    // Made through Stream's API on the first upload and never shown; playback tokens are signed with it (VD4).
    TRAINING_STREAM_SIGNING_KEY: credentialDecl({ needed: 'when-used' }),
  },
  settingRules: defineSettingRules('training', [
    { id: 'warn-inside-validity', check: s => (s['records.warn-before'] as number) < (s['records.default-valid-for'] as number) },
    { id: 'renew-inside-validity', check: s => (s['records.renew-window'] as number) <= (s['records.default-valid-for'] as number) },
    { id: 'evidence-not-outliving-record', check: s => (s['retention.evidence'] as number) <= (s['retention.records'] as number) },
    { id: 'reminder-before-cancel-deadline', check: s => (s['sessions.reminder-before'] as number) >= (s['sessions.cancel-until'] as number) },
    { id: 'retry-inside-progress', check: s => (s['quizzes.retry-after'] as number) < (s['progress.complete-within'] as number) },
  ]),

  // A grant on a course reaches its sessions and the training records for it.
  records: defineRecords('training', {
    course: { table: 'training_courses' },
    session: { table: 'training_sessions', parent: 'training.course' },
    record: { table: 'training_records', parent: 'training.course', owner: 'account_id' },
    competency: { table: 'training_competencies' },
    evidence: { table: 'training_evidence', parent: 'training.course', owner: 'account_id' },
  }),

  // Each ability is declared with the first route that needs it (part 6).
  abilities: defineAbilities('training', {
    'course.view': ability({ grantAt: ['site'] }),
    'course.manage': ability({ on: 'training.course', implies: ['course.view'] }),
    'sign-off.record': ability({ on: 'training.course', implies: ['course.view', 'core.account.find', 'teaching.view'] }),
    // The trainer's own pages (M7 to M9): comes with signing off or running sessions on any one course.
    'teaching.view': ability({ impliable: true, implies: ['course.view'] }),
    // A person sees their own training records by ownership; every other read is audited.
    'record.view': ability({ on: 'training.record', owner: 'grants', audit: 'read', implies: ['course.view', 'core.account.find'] }),
    'record.award': ability({ on: 'training.course', risk: 'privileged', implies: ['record.view'] }),
    'record.revoke': ability({ on: 'training.record', risk: 'privileged', implies: ['record.view'] }),
    // K5 and K7 as files; site-wide only, since an export holds everyone's training.
    'record.export': ability({ grantAt: ['site'], risk: 'privileged', implies: ['record.view'] }),
    // Changes who meets every requirement that names the competency (R9).
    'competency.manage': ability({ on: 'training.competency', risk: 'privileged', implies: ['course.view'] }),
    'session.manage': ability({ on: 'training.course', implies: ['course.view'] }),
    // Marking attendance, a walk-in and closing; mapped to the course-trainer fact by default.
    'session.run': ability({ on: 'training.course', implies: ['course.view', 'core.account.find', 'teaching.view'] }),
    'place.book': ability({ grantAt: ['site'], implies: ['course.view'] }),
    'place.manage': ability({ on: 'training.course', implies: ['course.view', 'core.account.find'] }),
    // Open evidence and verify or reject it; never one's own (S4). Does not imply record.view.
    'evidence.verify': ability({ on: 'training.course', risk: 'privileged' }),
    'settings.manage': ability({ risk: 'privileged' }),
  }),

  // Part 6, "The facts". The first two may be pinned to one record on Identity's permission screen.
  facts: defineFacts('training', {
    'course-trainer': factDecl({ on: 'training.course', pin: true, defaults: ['training.sign-off.record', 'training.session.run'] }),
    'competent': factDecl({ on: 'training.competency', pin: true }),
    // TR-58: practice is reached only through a course (Matt, 24 November 2026).
    'practice-open': factDecl({ on: 'core.practice-scenario', defaults: ['core.practice.use'] }),
  }),

  // Part 6's preset mappings: members, and anyone on a rota (TR-53), may take courses and book places.
  factOffers: {
    'core.member': ['training.course.view', 'training.place.book'],
    'front-of-house.rostered': ['training.course.view', 'training.place.book'],
  },

  tables,

  jobs: {
    // Tells holders a retraining version cut their training short, a page at a time (V6).
    'training.notify-holders': job({ payload: z.object({ courseId: z.string(), versionId: z.string(), after: z.string().nullable() }), lane: 'bulk' }),
  },

  tasks: {
    'training.send-reminders': task({ every: '30m' }),
    // Warns of expiry, announces lapses (L3) and reads step sources again (H2).
    'training.sweep-records': task({ dailyAt: '06:00' }),
    // Retention (part 2): redacts ended records and their sign-offs, and removes old evidence.
    'training.sweep-retention': task({ dailyAt: '03:30' }),
    // VD7: unused uploaded videos are deleted from Stream.
    'training.sweep-videos': task({ dailyAt: '03:45' }),
  },

  points: {
    // Another module's activity that signs off an activity step, such as a shadowed shift (H1 to H4).
    'training.step-source': point({ kind: 'code', contract: 'step-source' }),
  },

  contributes: {
    // Availability (part 5): a course's waiting list is a group, and a time found for it becomes a session.
    'availability.group': [{ id: 'training.course-waiting', file: 'course-waiting' }],
    'availability.target': [{ id: 'training.session', file: 'session' }],
    'core.notification-topic': [
      { id: 'training.records', side: 'members' as const, order: 70 },
      { id: 'training.sessions', side: 'members' as const, order: 71 },
    ],
    'core.space-busy': [{ id: 'training' }],
    // PM-12: the course and lesson that open each practice scenario, for the practice list.
    'core.practice-opener': [{ id: 'training' }],
    // C-70: sessions the person has a place on or trains, in their one calendar feed.
    'core.calendar-feed': [{ id: 'training.sessions', file: 'sessions', from: ['training_courses.title', 'core_spaces.name', 'core_venues.name'] }],
    // A course's category, offered in the course dialog and as a filter on both course lists.
    'core.vocabulary': [{
      id: 'training.course-category',
      label: 'Course categories',
      description: 'Groups courses by area, such as safety or front of house, on the course lists.',
      terms: [
        { slug: 'safety', label: 'Safety' },
        { slug: 'front-of-house', label: 'Front of house' },
        { slug: 'technical', label: 'Technical' },
        { slug: 'stage-management', label: 'Stage management' },
        { slug: 'production', label: 'Production' },
      ],
    }],
    // TR-42: "Create a quiz" in the step editor starts from this template.
    'forms.template': [{ id: 'training.quiz', file: 'quiz' }],
    // A marked form on a course, for its quiz steps (Q1).
    'forms.slot': [
      { id: 'training.quiz', subject: 'training.course', attach: 'training.course.manage', label: 'training.forms.quiz.label', named: true, to: '/console/training/courses/{subject}?tab=forms' },
      // Questions asked beside a declaration's statement (E5).
      { id: 'training.declaration', subject: 'training.course', attach: 'training.course.manage', label: 'training.forms.declaration.label', named: true, to: '/console/training/courses/{subject}?tab=forms' },
    ],
    // One file per piece of evidence, uploaded through Training's own route (E2, E4).
    'core.file-slot': [
      { id: 'training.evidence-file', owner: 'training.evidence', ability: 'training.settings.manage', accepts: ['png' as const, 'jpeg' as const, 'webp' as const, 'pdf' as const], limit: 'core.files.document-limit', access: 'record' as const, textClass: 'personal' as const, clean: true },
      // Images in lesson sections (K10), read by whoever may open the course's lessons.
      { id: 'training.lesson-media', owner: 'training.course', ability: 'training.course.manage', many: true, accepts: ['png' as const, 'jpeg' as const, 'webp' as const], limit: 'core.files.image-limit', access: 'record' as const, textClass: 'internal' as const, clean: true },
    ],
    'core.file-access': [{ id: 'training.evidence', file: 'evidence' }, { id: 'training.course', file: 'course' }],
    // TR-15: evidence files in the person's download, and gone at once on erasure.
    'core.export-contributor': [{ id: 'training.evidence-files', file: 'evidence-files' }],
    'core.erasure-handler': [{ id: 'training.evidence-files', file: 'evidence-files' }],
    // Two places on one session after an account merge: the stronger is kept.
    'core.merge-handler': [{ id: 'training.places', file: 'places' }],
    'core.notification-type': [{
      id: 'training.record-awarded',
      category: 'optional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      topic: 'training.records',
      digest: true,
      link: '/members/training',
      variables: { course: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'You have completed {{ course }}',
          body: 'Your training record for **{{ course }}** has been awarded. You can see it, and when it runs until, on your training page.',
          action: 'See my training',
        },
      },
    }, {
      id: 'training.record-expiring',
      category: 'optional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      topic: 'training.records',
      digest: true,
      link: '/members/training',
      variables: { course: 'text' as const, until: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your training for {{ course }} runs out on {{ until }}',
          body: 'Your training record for **{{ course }}** runs out on {{ until }}. To keep it, renew it before then; your training page shows how.',
          action: 'See my training',
        },
      },
    }, {
      id: 'training.record-lapsed',
      category: 'optional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      topic: 'training.records',
      link: '/members/training',
      variables: { course: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your training for {{ course }} has run out',
          body: 'Your training record for **{{ course }}** has run out, so it no longer counts. Your training page shows how to take it again.',
          action: 'See my training',
        },
      },
    }, {
      // It changes when their training stops counting, so it cannot be switched off.
      id: 'training.record-cut-short',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/training',
      variables: { course: 'text' as const, until: 'text' as const },
      wording: {
        'en-GB': {
          subject: '{{ course }} has changed: retrain by {{ until }}',
          body: 'The course **{{ course }}** has changed enough that everyone must retrain. Your training for it now counts until {{ until }}.',
          action: 'See my training',
        },
      },
    }, {
      // About something taken away from them, so it cannot be switched off.
      id: 'training.record-revoked',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/training',
      variables: { course: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your training record for {{ course }} has been withdrawn',
          body: 'Your training record for **{{ course }}** has been withdrawn, so it no longer counts. If you think this is a mistake, talk to whoever runs training.',
          action: 'See my training',
        },
      },
    }, {
      id: 'training.evidence-submitted',
      category: 'optional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      topic: 'training.records',
      digest: true,
      link: '/console/training/evidence',
      variables: { course: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Evidence to check for {{ course }}',
          body: 'Someone has sent in a certificate or declaration for **{{ course }}**. It counts once somebody has checked it.',
          action: 'Check evidence',
        },
      },
    }, {
      // The answer to something the person sent, so it cannot be switched off.
      id: 'training.evidence-decided',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/training',
      variables: { course: 'text' as const, outcome: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your evidence for {{ course }} has been checked',
          body: 'Your evidence for **{{ course }}** has been looked at. {{ outcome }}',
          action: 'See my training',
        },
      },
    }, {
      // TR-44: once, on the failure that uses the last try.
      id: 'training.quiz-locked',
      category: 'optional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      topic: 'training.records',
      link: '/members/training',
      variables: { course: 'text' as const, quiz: 'text' as const, when: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'You can try {{ quiz }} again from {{ when }}',
          body: 'You have used the tries **{{ quiz }}** on **{{ course }}** allows for now. You can try again from {{ when }}, or ask a trainer of the course for another try sooner.',
          action: 'See my training',
        },
      },
    }, {
      // TR-45: the answer to the person's own request, so it cannot be switched off.
      id: 'training.quiz-allowance',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/training',
      variables: { course: 'text' as const, quiz: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'You can try {{ quiz }} again now',
          body: 'A trainer has given you another try at **{{ quiz }}** on **{{ course }}**. You can take it now.',
          action: 'See my training',
        },
      },
    }, {
      // UI/UX pass 3: the answer to the person's own request for the course, so it cannot be switched off.
      id: 'training.course-session-published',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/training/sessions/{{ sessionId }}',
      variables: { course: 'text' as const, when: 'text' as const, sessionId: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'A session of {{ course }} is planned',
          body: 'You asked for **{{ course }}**. A session is now planned for {{ when }}. Book a place while there is room.',
          action: 'Book a place',
        },
      },
    }, ...SESSION_NOTICES],
    'core.requirement': [{ id: 'training', file: 'training' }],
    // Figures for Reports (TR-51), their own breakdowns and the ready-made Training report (REP-23).
    'core.measure': ['holders', 'lapsing', 'completions', 'session-attendance', 'quiz-first-attempts', 'quiz-first-passes', 'quiz-pass-rate'].map(file => ({ id: `training.${file}`, file })),
    'reports.key': ['competency', 'course', 'quiz-step', 'route-kind', 'place-outcome'].map(file => ({ id: `training.${file}`, file })),
    'reports.report': [{
      id: 'training.held-and-lapsing',
      label: 'training.ready-made.held-and-lapsing',
      description: 'training.ready-made.held-and-lapsing.description',
      area: 'training',
      scope: 'none',
      period: 'committee-year',
      breakdown: 'training.course',
      figures: ['training.completions', 'training.lapsing', 'training.session-attendance'],
      ability: 'training.record.view',
      order: 10,
    }, {
      id: 'training.holders',
      label: 'training.ready-made.holders',
      description: 'training.ready-made.holders.description',
      area: 'training',
      scope: 'none',
      period: 'chosen',
      breakdown: 'training.competency',
      figures: ['training.holders'],
      ability: 'training.record.view',
      order: 20,
    }],
    // TR-07: My account's Training section, for anyone who has held a training record.
    'core.account-section': [{ id: 'training.mine', target: 'account' as const, side: 'members' as const, ability: 'training.course.view', component: 'TrainingMine', order: 37, to: '/members/training/mine', icon: 'i-lucide-graduation-cap', count: 'training.records-held', hideEmpty: true }],
    'core.record-tab': [{ id: 'training.account', record: 'core.account', ability: 'training.record.view', component: 'TrainingAccountTab', order: 40 }],
    'core.count': [
      { id: 'training.sessions-unmarked', file: 'sessions-unmarked' },
      { id: 'training.evidence-waiting', file: 'evidence-waiting' },
      { id: 'training.lapsing-soon', file: 'lapsing-soon' },
      { id: 'training.members-home', file: 'members-home' },
      { id: 'training.records-held', file: 'records-held' },
      { id: 'training.teaching-waiting', file: 'teaching-waiting' },
    ],
    // Part 5, "Home cards": each is absent while its count is nought.
    'core.home-card': [
      { id: 'training.evidence', home: 'console', ability: 'training.evidence.verify', component: 'TrainingEvidenceCard', urgency: 'today', count: 'training.evidence-waiting' },
      { id: 'training.sessions', home: 'console', ability: 'training.session.manage', component: 'TrainingSessionsCard', urgency: 'today', count: 'training.sessions-unmarked' },
      { id: 'training.lapsing', home: 'console', ability: 'training.record.view', component: 'TrainingLapsingCard', urgency: 'info', count: 'training.lapsing-soon' },
      { id: 'training.mine', home: 'members', ability: 'training.course.view', component: 'TrainingMineCard', urgency: 'info', count: 'training.members-home' },
      { id: 'training.teaching', home: 'members', ability: 'training.teaching.view', component: 'TrainingTeachingCard', urgency: 'info', count: 'training.teaching-waiting' },
    ],
    // Part 5, "Navigation entries": each is added with its screens.
    'core.setup-step': [{ id: 'training.first-course', file: 'first-course' }],
    'core.navigation-area': [{ id: 'training.courses', group: 'training', icon: 'i-lucide-graduation-cap', order: 10 }, { id: 'training.people', group: 'training', icon: 'i-lucide-users', order: 30 }],
    'core.navigation': [
      { id: 'training.home', menu: 'members', to: '/members/training', icon: 'i-lucide-graduation-cap', ability: 'training.course.view', order: 50 },
      { id: 'training.teach', menu: 'members', to: '/members/training/teaching', icon: 'i-lucide-presentation', ability: 'training.teaching.view', order: 51 },
      { id: 'training.courses', menu: 'console', area: 'training.courses', group: 'training', section: 'everyday', to: '/console/training/courses', match: '/console/training/courses', icon: 'i-lucide-graduation-cap', ability: 'training.course.manage', order: 10 },
      { id: 'training.sessions', menu: 'console', area: 'training.courses', group: 'training', section: 'everyday', to: '/console/training/sessions', match: '/console/training/sessions', icon: 'i-lucide-calendar-days', ability: ['training.session.manage', 'training.place.manage'], order: 20, count: 'training.sessions-unmarked' },
      { id: 'training.people', menu: 'console', area: 'training.people', group: 'training', section: 'everyday', to: '/console/training/people', match: '/console/training/matrix', icon: 'i-lucide-users', ability: 'training.record.view', order: 30 },
      { id: 'training.evidence', menu: 'console', area: 'training.people', group: 'training', section: 'everyday', to: '/console/training/evidence', match: '/console/training/evidence', icon: 'i-lucide-file-check', ability: 'training.evidence.verify', order: 40, count: 'training.evidence-waiting' },
      { id: 'training.competencies', menu: 'admin', group: 'modules', to: '/admin/modules/training/competencies', match: '/admin/modules/training/competencies', icon: 'i-lucide-badge-check', ability: 'training.competency.manage', order: 50 },
      { id: 'training.videos', menu: 'admin', group: 'modules', to: '/admin/modules/training/videos', icon: 'i-lucide-clapperboard', ability: 'training.settings.manage', order: 20 },
    ],
    'core.record-resolver': [
      { id: 'training.course', file: 'course' },
      { id: 'training.session', file: 'session' },
      { id: 'training.record', file: 'record' },
      { id: 'training.competency', file: 'competency' },
      { id: 'training.evidence', file: 'evidence' },
    ],
  },

  // Payloads carry ids and codes. Every event about a person is internal: that somebody was trained,
  // lapsed or had training revoked must not reach a webhook.
  events: {
    announces: {
      'training.course.published': event({ version: 1, payload: z.object({ courseId: z.string(), versionId: z.string(), number: z.number().int(), changeKind: z.enum(['records-stand', 'retraining-required']) }), internal: false }),
      'training.course.retired': event({ version: 1, payload: z.object({ courseId: z.string() }), internal: false }),
      'training.sign-off.recorded': event({ version: 1, payload: z.object({ signOffId: z.string(), accountId: z.string(), courseId: z.string(), stepId: z.string(), kind: z.enum(SIGN_OFF_KINDS) }), internal: true }),
      'training.sign-off.voided': event({ version: 1, payload: z.object({ signOffId: z.string(), accountId: z.string(), courseId: z.string() }), internal: true }),
      'training.record.awarded': event({ version: 1, payload: z.object({ ...record, expiresAt: z.number().int().nullable() }), internal: true }),
      'training.record.revoked': event({ version: 1, payload: z.object(record), internal: true }),
      // Announced by the daily task, so up to a day late: nothing may decide on them (part 4).
      'training.record.expiring': event({ version: 1, payload: z.object({ ...record, expiresAt: z.number().int() }), internal: true }),
      'training.record.lapsed': event({ version: 1, payload: z.object(record), internal: true }),
      'training.record.cut-short': event({ version: 1, payload: z.object({ ...record, expiresAt: z.number().int() }), internal: true }),
      // Who holds the competency may have changed; listeners ask core.requirement again.
      'training.session.published': event({ version: 1, payload: session, internal: false }),
      'training.session.changed': event({ version: 1, payload: session, internal: false }),
      'training.session.cancelled': event({ version: 1, payload: session, internal: false }),
      'training.session.completed': event({ version: 1, payload: session, internal: false }),
      'training.place.booked': event({ version: 1, payload: z.object({ ...place, state: z.enum(['booked', 'waiting', 'attended']) }), internal: true }),
      'training.place.promoted': event({ version: 1, payload: z.object(place), internal: true }),
      'training.place.cancelled': event({ version: 1, payload: z.object(place), internal: true }),
      'training.quiz.attempted': event({ version: 1, payload: z.object({ attemptId: z.string(), accountId: z.string(), courseId: z.string(), stepId: z.string(), passed: z.boolean() }), internal: true }),
      'training.evidence.submitted': event({ version: 1, payload: z.object({ evidenceId: z.string(), courseId: z.string() }), internal: true }),
      'training.evidence.decided': event({ version: 1, payload: z.object({ evidenceId: z.string(), accountId: z.string(), state: z.enum(['verified', 'rejected']) }), internal: true }),
      'training.competency.routes-changed': event({ version: 1, payload: z.object({ competencyId: z.string() }), internal: false }),
    },
    // Each step source's confirming event, read again for that person (H2).
    listens: {
      'front-of-house.shadow.confirmed': 'step-source-confirmed',
      // Saving the Stream account lets Stream's player frame lesson pages (part 5).
      'core.setting.changed': 'stream-host',
    },
  },

  presets: {
    'student-society': { settings: { 'training.records.default-valid-for': '365d' } },
    'small-venue': { on: false },
  },
})
