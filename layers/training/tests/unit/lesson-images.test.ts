import { describe, expect, it } from 'vitest'
import { bodyPieces, imageIds } from '../../shared/lesson-images'

describe('image lines in a section\'s text', () => {
  it('splits the text around each image line, keeping their order', () => {
    expect(bodyPieces('Above.\n\n::image fil_a\nBetween.\n  ::image fil_b  \n')).toEqual([
      { kind: 'text', text: 'Above.' },
      { kind: 'image', fileId: 'fil_a' },
      { kind: 'text', text: 'Between.' },
      { kind: 'image', fileId: 'fil_b' },
    ])
    expect(bodyPieces(null)).toEqual([])
    expect(imageIds('::image fil_a\ntext ::image fil_b')).toEqual(['fil_a'])
  })
})
