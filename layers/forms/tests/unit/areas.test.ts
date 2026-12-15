// The Forms list filed by area (part 17): which views get a tab, what each holds, how a search finds
// forms in every area, and the page a place links back to.
import { describe, expect, it } from 'vitest'
import { FORMS_ALL, FORMS_STANDALONE, formsAreaOf, formsCount, formsGroups, formsInView, formsMatching, formsViews, type FormsFiled, type FormsUse } from '../../app/utils/forms-areas'
import { SLOT_PATH, slotPath } from '../../shared/slot-paths'

const use = (module: string, name: string | null = null): FormsUse => ({ slot: `${module}.slot`, label: `${module}.label`, subject: `rec-${name ?? module}`, name, module, to: null })
const form = (title: string, uses: FormsUse[] = [], status = 'live'): FormsFiled => ({ title, slug: title.toLowerCase().replaceAll(' ', '-'), status, uses })
const NAMES: Record<string, string> = { awards: 'Awards', training: 'Training', membership: 'Membership' }
const nameOf = (id: string) => NAMES[id] ?? id

const survey = form('Audience survey')
const signUp = form('Workshop sign-up')
const fellowship = form('Fellowship nominations', [use('awards', 'Fellowship')])
const quiz = form('Fire safety quiz', [use('training', 'Fire safety')])
const shared = form('Two places', [use('training', 'Ladders'), use('awards', 'Best set')])
const old = form('Old application', [use('membership')], 'archived')
const forms = [survey, signUp, fellowship, quiz, shared, old]

describe('the views of the Forms list', () => {
  it('opens on stand-alone forms, then each area by name, then All', () => {
    expect(formsViews(forms, nameOf)).toEqual([FORMS_STANDALONE, 'awards', 'membership', 'training', FORMS_ALL])
  })

  it('draws no tabs when every form is in one view', () => {
    expect(formsViews([survey, signUp], nameOf)).toEqual([])
    expect(formsViews([fellowship], nameOf)).toEqual([])
    expect(formsViews([], nameOf)).toEqual([])
  })

  it('leaves out stand-alone when every form is in a place', () => {
    expect(formsViews([fellowship, quiz], nameOf)).toEqual(['awards', 'training', FORMS_ALL])
  })

  it('puts a form in two places in both areas, and counts only forms not archived', () => {
    expect(forms.filter(f => formsInView(f, 'awards'))).toEqual([fellowship, shared])
    expect(forms.filter(f => formsInView(f, 'training'))).toEqual([quiz, shared])
    expect(forms.filter(f => formsInView(f, FORMS_STANDALONE))).toEqual([survey, signUp])
    expect(forms.filter(f => formsInView(f, FORMS_ALL))).toEqual(forms)
    expect(formsCount(forms, 'membership')).toBe(0)
    expect(formsCount(forms, FORMS_ALL)).toBe(5)
  })
})

describe('the whole register, grouped', () => {
  it('lists each form once, under its first place\'s area, in the order of the tabs', () => {
    expect(formsAreaOf(shared)).toBe('training')
    expect(formsAreaOf(survey)).toBe(FORMS_STANDALONE)
    const groups = formsGroups(forms.filter(f => f.status !== 'archived'), formsViews(forms, nameOf))
    expect(groups.map(g => [g.id, g.forms.map(f => f.title)])).toEqual([
      [FORMS_STANDALONE, ['Audience survey', 'Workshop sign-up']],
      ['awards', ['Fellowship nominations']],
      ['training', ['Fire safety quiz', 'Two places']],
    ])
  })
})

describe('searching the list', () => {
  const placesOf = (f: FormsFiled) => f.uses.map(u => `${u.name ?? ''} ${nameOf(u.module)}`).join(' ')

  it('finds forms in every area, by title, address or what they are for', () => {
    expect(formsMatching(forms, 'survey', placesOf)).toEqual([survey])
    expect(formsMatching(forms, 'fire-safety', placesOf)).toEqual([quiz])
    expect(formsMatching(forms, 'best set', placesOf)).toEqual([shared])
    expect(formsMatching(forms, 'AWARDS', placesOf)).toEqual([fellowship, shared])
  })

  it('needs every word, in any order, and finds everything with none', () => {
    expect(formsMatching(forms, '  quiz   safety ', placesOf)).toEqual([quiz])
    expect(formsMatching(forms, 'quiz awards', placesOf)).toEqual([])
    expect(formsMatching(forms, '   ', placesOf)).toEqual(forms)
  })
})

describe('the page a place links back to', () => {
  it('puts the record into the slot\'s address as one part of it', () => {
    expect(slotPath('/console/programme/{subject}/call', 'season-1')).toBe('/console/programme/season-1/call')
    expect(slotPath('/admin/modules/awards/types?type={subject}', 'a b/c')).toBe('/admin/modules/awards/types?type=a%20b%2Fc')
  })

  it('gives none where the slot gives none, or needs a record and the place is on every record', () => {
    expect(slotPath(undefined, 'rec-1')).toBeNull()
    expect(slotPath('/console/gallery/productions/{subject}?tab=fields', '*')).toBeNull()
    expect(slotPath('/admin/modules/membership/schemes', '*')).toBe('/admin/modules/membership/schemes')
  })

  it('takes only a console or Admin address with nothing to fill in but the record', () => {
    for (const ok of ['/console/training/courses/{subject}?tab=forms', '/admin/modules/membership/schemes', '/console/programme/{subject}/call'])
      expect(SLOT_PATH.test(ok), ok).toBe(true)
    for (const bad of ['/forms/{subject}', 'https://example.org/console/x', '/console/{season}/call', '/console/{subject', '/console/a b', 'console/x', '/members/x'])
      expect(SLOT_PATH.test(bad), bad).toBe(false)
  })
})
