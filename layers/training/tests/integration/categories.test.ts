// Course categories (vocabulary training.course-category): offered, saved on the write, and filtered by.
import { beforeEach, describe, expect, it } from 'vitest'
import { rows } from '../../../../tests/integration/helpers'
import { liveCourse, MANAGER, ready, req, someone } from './stage'

beforeEach(ready)

const term = async (slug: string) => (await rows<{ id: string }>('SELECT id FROM core_terms WHERE vocabulary_key = \'training.course-category\' AND slug = ?', slug))[0]!.id

describe('course categories', () => {
  it('offers the starting categories in order, and only live ones', async () => {
    const member = await someone(['training.course.view'])
    const first = await req(member, 'GET', '/api/training/course-categories')
    expect(first.status).toBe(200)
    expect(first.body.categories.map((c: { label: string }) => c.label)).toEqual(['Safety', 'Front of house', 'Technical', 'Stage management', 'Production'])
    await rows('UPDATE core_terms SET retired_at = 1 WHERE id = ?', await term('production'))
    expect((await req(member, 'GET', '/api/training/course-categories')).body.categories).toHaveLength(4)
  })

  it('saves a category on a course, names it on the catalogue, and filters the console list by it', async () => {
    const manager = await someone(MANAGER)
    const safety = await term('safety')
    const { courseId } = await liveCourse(manager, undefined, { categoryTermId: safety })
    await liveCourse(manager)
    const listed = (await req(manager, 'GET', '/api/training/catalogue')).body.courses.find((c: { id: string }) => c.id === courseId)
    expect(listed.category).toEqual({ id: safety, label: 'Safety' })
    const filtered = await req(manager, 'GET', `/api/training/console/courses?category=${safety}`)
    expect(filtered.body.rows.map((r: { id: string, category: string }) => [r.id, r.category])).toEqual([[courseId, 'Safety']])
  })

  it('refuses a category that is retired or from another list, and keeps one retired since', async () => {
    const manager = await someone(MANAGER)
    const safety = await term('safety')
    const technical = await term('technical')
    const made = await req(manager, 'POST', '/api/training/courses', { title: 'Fire marshal', expires: false, categoryTermId: 'term_not_ours' })
    expect(made.body.code).toBe('training.course.bad-category')
    const { courseId } = await liveCourse(manager, undefined, { categoryTermId: safety })
    await rows('UPDATE core_terms SET retired_at = 1 WHERE id IN (?, ?)', safety, technical)
    expect((await req(manager, 'PATCH', `/api/training/courses/${courseId}`, { categoryTermId: technical })).body.code).toBe('training.course.bad-category')
    const kept = await req(manager, 'PATCH', `/api/training/courses/${courseId}`, { title: 'Fire marshal (2027)', categoryTermId: safety })
    expect(kept.status, JSON.stringify(kept.body)).toBe(200)
    expect((await req(manager, 'PATCH', `/api/training/courses/${courseId}`, { categoryTermId: null })).status).toBe(200)
  })
})
