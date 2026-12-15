// Signing someone off and sending evidence: what is offered, what is sent and how a refusal or a file still being checked is met.
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { needs } from '../../../core/app/utils/needs'
import { useEvidenceForm, type EvidenceStep } from '../../app/composables/useEvidenceForm'
import { useSignOffForm } from '../../app/composables/useSignOffForm'
import type { Teaching } from '../../server/teaching'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function globals(act: (path: string, init?: unknown) => Promise<unknown>, reply: (path: string) => unknown = () => ({ steps: [] })) {
  const app = stubApp(null, { reply })
  vi.stubGlobal('reactive', reactive)
  vi.stubGlobal('watch', watch)
  vi.stubGlobal('needs', needs)
  vi.stubGlobal('translate', (key: string) => key)
  vi.stubGlobal('useTrainingAct', () => act)
  vi.stubGlobal('useRefusal', () => ({ toRefusal: (e: unknown) => e }))
  return app
}

const teaching = (courses: { id: string, title: string, steps: { id: string, title: string, timesRequired: number }[] }[]) => ({ today: '2026-03-02', courses }) as unknown as Teaching
const twoSteps = [{ id: 's1', title: 'Rig a lamp', timesRequired: 3 }, { id: 's2', title: 'Focus', timesRequired: 1 }]

describe('useSignOffForm', () => {
  it('picks the only course with steps, and today, once the teaching arrives', async () => {
    globals(async () => ({}))
    const data = ref<Teaching | undefined>(undefined)
    const f = useSignOffForm(data, undefined)
    expect(f.form.courseId).toBe('')
    data.value = teaching([{ id: 'c1', title: 'Rigging', steps: twoSteps }, { id: 'c0', title: 'Theory', steps: [] }])
    await nextTick()
    expect(f.form).toMatchObject({ courseId: 'c1', occurredOn: '2026-03-02' })
    expect(f.courses.value.map(c => c.id)).toEqual(['c1'])
    expect(f.courseItems.value).toEqual([{ value: 'c1', label: 'Rigging' }])
    expect(f.course.value?.id).toBe('c1')
  })

  it('starts on the course asked for, and leaves the choice open between several', () => {
    globals(async () => ({}))
    const many = teaching([{ id: 'c1', title: 'A', steps: twoSteps }, { id: 'c2', title: 'B', steps: twoSteps }])
    expect(useSignOffForm(ref(many), 'c2').form.courseId).toBe('c2')
    expect(useSignOffForm(ref(many), undefined).form.courseId).toBe('')
  })

  it('words each step with what it needs and how far the person is', async () => {
    const app = globals(async () => ({}), () => ({ steps: [{ stepId: 's1', title: '', needed: 3, done: 1, met: false }, { stepId: 's2', title: '', needed: 1, done: 1, met: true }] }))
    const f = useSignOffForm(ref(teaching([{ id: 'c1', title: 'Rigging', steps: twoSteps }])), undefined)
    expect(f.stepItems.value[0]!.description).toBe('training.sign-off.needed {"count":3}')
    f.form.accountId = 'acc'
    await vi.waitFor(() => expect(app.calls).toHaveLength(1))
    expect(app.calls[0]).toMatchObject({ path: '/api/training/teaching/progress', options: { query: { courseId: 'c1', accountId: 'acc' } } })
    await vi.waitFor(() => expect(f.stepItems.value[0]!.description).toContain('so-far {"done":1,"needed":3}'))
    expect(f.stepItems.value[1]!.description).toContain('training.sign-off.met')
  })

  it('clears the ticked steps and any refusal when the person changes, and asks for what is missing', async () => {
    globals(async () => ({}))
    const f = useSignOffForm(ref(teaching([{ id: 'c1', title: 'Rigging', steps: twoSteps }])), undefined)
    f.form.steps = ['s1']
    f.form.accountId = 'acc'
    await nextTick()
    expect(f.form.steps).toEqual([])
    expect(f.validate().map(n => n.name)).toEqual(['steps'])
  })

  it('labels the button with how many and for whom', () => {
    globals(async () => ({}))
    const f = useSignOffForm(ref(teaching([])), undefined)
    expect(f.submitLabel.value).toBe('training.sign-off.submit')
    f.person.value = 'Ann'
    f.form.steps = ['s1', 's2']
    expect(f.submitLabel.value).toBe('training.sign-off.submit-for {"count":2,"name":"Ann"}')
  })

  it('signs every ticked step, offers an undo that voids them, and clears the form', async () => {
    const act = vi.fn(async (path: string) => path.endsWith('/sign-offs') ? { signOffId: `so${act.mock.calls.length}` } : {})
    const app = globals(act)
    const f = useSignOffForm(ref(teaching([{ id: 'c1', title: 'Rigging', steps: twoSteps }])), undefined)
    f.person.value = 'Ann'
    Object.assign(f.form, { accountId: 'acc', steps: ['s1', 's2'], note: ' well done ' })
    await nextTick()
    f.form.steps = ['s1', 's2']
    await f.submit()
    expect(act.mock.calls.map(c => [c[0], (c[1] as { body: unknown }).body])).toEqual([
      ['/api/training/courses/c1/sign-offs', { accountId: 'acc', stepId: 's1', occurredOn: '2026-03-02', note: 'well done' }],
      ['/api/training/courses/c1/sign-offs', { accountId: 'acc', stepId: 's2', occurredOn: '2026-03-02', note: 'well done' }],
    ])
    expect(f.form).toMatchObject({ steps: [], note: '' })
    expect(app.offers[0]!.message).toBe('training.sign-off.done {"count":2,"name":"Ann"}')
    await app.offers[0]!.undo()
    expect(act.mock.calls.slice(2).map(c => c[0])).toEqual(['/api/training/sign-offs/so1/void', '/api/training/sign-offs/so2/void'])
  })

  it('keeps what was signed before a refusal, and offers nothing when none was', async () => {
    let n = 0
    const act = vi.fn(async () => {
      if (n++) throw { reason: 'no' }
      return { signOffId: 'so1' }
    })
    const app = globals(act)
    const f = useSignOffForm(ref(teaching([{ id: 'c1', title: 'Rigging', steps: twoSteps }])), undefined)
    f.form.accountId = 'acc'
    await nextTick()
    f.form.steps = ['s1', 's2']
    await f.submit()
    expect(f.refusal.value).toEqual({ reason: 'no' })
    expect(app.offers).toHaveLength(1)
    const none = globals(async () => { throw { reason: 'no' } })
    const g = useSignOffForm(ref(teaching([{ id: 'c1', title: 'Rigging', steps: twoSteps }])), undefined)
    g.form.accountId = 'acc'
    await nextTick()
    g.form.steps = ['s1']
    await g.submit()
    expect(none.offers).toEqual([])
    expect(g.form.steps).toEqual(['s1'])
  })
})

const certStep = (action: Record<string, unknown> = {}): EvidenceStep => ({ id: 's/1', title: 'Cert', action: { kind: 'certificate', qualifications: [], otherQualification: true, file: 'optional', expiry: 'optional', ...action } as never })
const declStep = (action: Record<string, unknown> = {}): EvidenceStep => ({ id: 'd1', title: 'Declaration', action: { kind: 'declaration', file: 'forbidden', hasQuestions: false, ...action } as never })

function evidence(step: EvidenceStep | null, act: (path: string, init?: unknown) => Promise<unknown> = async () => ({}), reply: (path: string) => unknown = () => ({})) {
  const app = globals(act, reply)
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('ref', ref)
  const stepRef = ref(step)
  return { form: useEvidenceForm(ref('c 1'), stepRef), step: stepRef, app }
}

describe('useEvidenceForm', () => {
  it('lists the qualifications and its own other option, choosing a lone one', () => {
    const lone = evidence(certStep({ qualifications: [{ title: 'First aid', issuers: ['Red Cross'] }], otherQualification: false })).form
    expect(lone.form.qualification).toBe('First aid')
    expect(lone.issuers.value).toEqual(['Red Cross'])
    const several = evidence(certStep({ qualifications: [{ title: 'A', issuers: [] }, { title: 'B', issuers: [] }] })).form
    expect(several.qualificationItems.value.map(i => i.value)).toEqual(['A', 'B', '__other'])
    expect(several.form.qualification).toBe('')
    expect(several.issuers.value).toEqual([])
  })

  it('shows the file, expiry and own qualification fields as the step asks', () => {
    expect(evidence(certStep()).form.shows.value).toEqual({ file: true, expiry: true, otherQualification: true })
    expect(evidence(certStep({ file: 'forbidden', expiry: 'none', qualifications: [{ title: 'A', issuers: [] }] })).form.shows.value).toEqual({ file: false, expiry: false, otherQualification: false })
    expect(evidence(declStep()).form.shows.value.expiry).toBe(false)
    expect(evidence(declStep()).form.certificate.value).toBe(false)
  })

  it('asks for what the step requires', () => {
    const cert = evidence(certStep({ qualifications: [{ title: 'A', issuers: [] }, { title: 'B', issuers: [] }], expiry: 'required', file: 'required' })).form
    expect(cert.check().map(n => n.name)).toEqual(['issuer', 'issuedOn', 'qualification', 'expiresOn', 'file'])
    expect(evidence(declStep()).form.check().map(n => n.name)).toEqual(['statement'])
  })

  it('reads a declaration\'s own questions, and says when they cannot be read', async () => {
    const asked = evidence(declStep({ hasQuestions: true }), async () => ({}), () => ({ definition: { pages: [] }, today: '2026-03-02' }))
    await vi.waitFor(() => expect(asked.form.questions.value).toEqual({ definition: { pages: [] }, today: '2026-03-02' }))
    expect(asked.app.calls[0]!.path).toBe('/api/training/courses/c%201/steps/d1/declaration')
    expect(asked.form.asks.value).toBe(true)
    const failing = evidence(declStep({ hasQuestions: true }), async () => ({}), () => { throw new Error('x') })
    await vi.waitFor(() => expect(failing.form.questionsFailed.value).toBe(true))
    expect(failing.form.questions.value).toBeNull()
  })

  it('sends a certificate with its file uploaded first and its text trimmed', async () => {
    const act = vi.fn(async () => ({}))
    const e = evidence(certStep(), act, () => ({ evidenceId: 'ev1', fileId: 'f1' }))
    const file = new File(['x'], 'cert.pdf', { type: 'application/pdf' })
    Object.assign(e.form.form, { file, otherQualification: ' Rope access ', issuer: ' IRATA ', issuedOn: '2026-01-01', reference: '  ' })
    await e.form.send()
    expect(e.app.calls[0]).toMatchObject({ path: '/api/training/courses/c%201/steps/s%2F1/evidence-file', options: { method: 'POST', query: { name: 'cert.pdf' }, headers: { 'content-type': 'application/pdf' } } })
    expect(act).toHaveBeenCalledWith('/api/training/courses/c%201/evidence', { method: 'POST', body: { stepId: 's/1', evidenceId: 'ev1', fileId: 'f1', qualification: 'Rope access', issuer: 'IRATA', issuedOn: '2026-01-01', expiresOn: null, reference: null } })
  })

  it('sends a declaration with its answers and no file', async () => {
    const act = vi.fn(async () => ({}))
    const e = evidence(declStep(), act)
    Object.assign(e.form.form, { statement: ' I did ', organisation: 'Club', doneFrom: '2025-01-01', linkUrl: ' ' })
    await e.form.send({ q1: 'yes' } as never)
    expect(act).toHaveBeenCalledWith('/api/training/courses/c%201/evidence', { method: 'POST', body: { stepId: 'd1', statement: 'I did', organisation: 'Club', doneFrom: '2025-01-01', doneTo: null, linkUrl: null, referee: null, answers: { q1: 'yes' } } })
    expect(e.app.calls).toEqual([])
  })

  it('asks again while the file is being checked, then gives up, and never retries another refusal', async () => {
    vi.useFakeTimers()
    const notReady = { data: { code: 'core.files.not-ready' } }
    let n = 0
    const act = vi.fn(async () => {
      if (n++ < 2) throw notReady
      return {}
    })
    const e = evidence(declStep(), act)
    const sent = e.form.send()
    await vi.advanceTimersByTimeAsync(3000)
    await sent
    expect(act).toHaveBeenCalledTimes(3)
    const stuck = vi.fn(async () => { throw notReady })
    const g = evidence(declStep(), stuck)
    const gaveUp = g.form.send().catch(x => x)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(await gaveUp).toBe(notReady)
    expect(stuck).toHaveBeenCalledTimes(8)
    const other = { data: { code: 'other' } }
    const h = evidence(declStep(), vi.fn(async () => { throw other }))
    await expect(h.form.send()).rejects.toBe(other)
  })
})
