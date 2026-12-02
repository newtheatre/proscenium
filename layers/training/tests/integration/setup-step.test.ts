// "Get your theatre ready": Training's step, "Add your first course", is done once a course is live.
import { beforeAll, describe, expect, it } from 'vitest'
import { inContext } from '../../../../tests/integration/helpers'
import firstCourse from '../../server/contributions/core.setup-step/first-course'
import { liveCourse, MANAGER, ready, req, someone } from './stage'

beforeAll(ready)

describe('the first course setup step', () => {
  it('is done once a course is live, not when one is only drafted', async () => {
    const manager = await someone(MANAGER)
    expect(await inContext(() => firstCourse.done())).toBe(false)
    expect((await req(manager, 'POST', '/api/training/courses', { title: 'Drafted only', expires: false })).status).toBe(200)
    expect(await inContext(() => firstCourse.done())).toBe(false)
    await liveCourse(manager)
    expect(await inContext(() => firstCourse.done())).toBe(true)
  })
})
