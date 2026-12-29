import { describe, expect, it } from 'vitest'
import { softOutlinePath } from './machineLocatorGeometry'

describe('softOutlinePath', () => {
  it('rounds every corner and keeps the corner as control point', () => {
    expect(softOutlinePath([[[0, 0], [10, 0], [10, 10], [0, 10]]], 1))
      .toBe('M0 1Q0 0 1 0L9 0Q10 0 10 1L10 9Q10 10 9 10L1 10Q0 10 0 9Z')
  })

  it('never cuts more than the short side allows', () => {
    expect(softOutlinePath([[[0, 0], [10, 0], [10, 1], [0, 1]]], 1)).toContain('L9.6 0Q10 0 10 0.4')
  })

  it('survives repeated points', () => {
    expect(softOutlinePath([[[0, 0], [0, 0], [5, 0], [5, 5]]])).not.toContain('NaN')
  })
})
