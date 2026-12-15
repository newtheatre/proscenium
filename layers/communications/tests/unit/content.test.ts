// content-checks and merge-field-fallback (part 8): what a campaign body may hold, and a first name's fallback.
import { describe, expect, it } from 'vitest'
import { contentProblems, firstName, imageIds, withFields } from '../../shared/content'

describe('content checks', () => {
  it('takes an image block naming a file, and refuses one naming nothing or another block', () => {
    expect(contentProblems('Hi', 'Look.\n\n::image fil_abc123\n\nThere.')).toEqual([])
    expect(contentProblems('Hi', 'Look.\n\n::image\n\n::image a picture')).toEqual(['image'])
    expect(contentProblems('Hi', '::video fil_abc123')).toEqual(['unknown-block'])
    expect(imageIds('::image fil_a\ntext\n  ::image fil_b  ')).toEqual(['fil_a', 'fil_b'])
  })

  it('passes a subject and a body with a button, a divider and the two merge fields', () => {
    expect(contentProblems('Tonight at {{ theatre }}', 'Dear {{ first_name | friend }},\n\nDoors open at 8pm.\n\n---\n\n[See the new time](https://example.org/time)')).toEqual([])
  })

  it('catches a missing subject, an unknown merge field, a first name with no fallback and an unknown block', () => {
    expect(contentProblems('', 'Hello')).toEqual(['subject'])
    expect(contentProblems('Hi', '')).toEqual(['body'])
    expect(contentProblems('Hi {{ email }}', 'Hello')).toEqual(['unknown-field'])
    expect(contentProblems('Hi', 'Hello {{ first_name }}')).toEqual(['fallback'])
    expect(contentProblems('Hi', 'Hello {{ theatre | x }}')).toEqual(['unknown-field'])
    expect(contentProblems('Hi', '::production-card{id="prd_1"}')).toEqual(['unknown-block'])
  })
})

describe('merge-field fallback', () => {
  it('renders the fallback for an account with no name, and the first word otherwise', () => {
    expect(firstName(null, 'friend')).toBe('friend')
    expect(firstName('  ', 'friend')).toBe('friend')
    expect(firstName('Ada Lovelace', 'friend')).toBe('Ada')
  })

  it('turns each first name into a variable of its own, so a name is never read as Markdown', () => {
    expect(withFields('Hi {{ first_name | there }}, from {{ theatre }}', '**Bold** Name')).toEqual({ text: 'Hi {{ firstName0 }}, from {{ theatre }}', values: { firstName0: '**Bold**' } })
  })
})
