import { describe, expect, it } from 'vitest'

import type { LayoutData, RawMachine } from '../../../types/machineLocator'
import { applyLocatorSync, codeKey, fitsPattern, planLocatorSync } from './locatorSync'
import { parseProject } from './project'
import type { Project } from './types'

// Ảnh 2000 × 1000 px, 1 cm / pixel, nhà bắt đầu ở pixel (100, 50); 1 pt = 2 pixel, vùng cắt bắt đầu ở pt (10, 20)
const IMG = { ref: 'A', k: 0.01, x0: 100, y0: 50, w: 2000, h: 1000 }

const item = (c: string, x0: number, y0: number, x1: number, y1: number, extra: object = {}) =>
  ({ k: 'mc', c, x0, y0, x1, y1, a: 'Phay', u: c.includes('?') ? 1 : 0, ...extra })

function project(items: object[]): Project {
  const p = parseProject({ w: 18, h: 9, img: IMG, items }, 'x')
  if (!p) throw new Error('parseProject')
  return p
}

// khung bên Machine Locator, nhập bằng mét cho dễ đọc
const box = (...rects: [number, number, number, number][]): RawMachine => ({
  u: false,
  b: rects.map(([x0, y0, x1, y1]) => [
    (x0 / 0.01 + 100) / 2 + 10, (y0 / 0.01 + 50) / 2 + 20, (x1 - x0) / 0.01 / 2, (y1 - y0) / 0.01 / 2,
  ]),
})
const layout = (m: Record<string, RawMachine>): LayoutData => ({ crop: [10, 20, 1000, 500], page: [1200, 600], ppp: 2, m })

const plan = (p: Project, m: Record<string, RawMachine>) => {
  const result = planLocatorSync(p, layout(m))
  if (!result) throw new Error('planLocatorSync')
  return result
}

describe('machine codes', () => {
  it('compare without dash, case and leading zeros', () => {
    expect(new Set(['A-005', 'a5', 'A 05'].map(codeKey)).size).toBe(1)
    expect(codeKey('A-5')).not.toBe(codeKey('L-5'))
  })

  it('match half-read codes', () => {
    expect(fitsPattern('A-20??', 'A-2032')).toBe(true)
    expect(fitsPattern('A-340?', 'A-340')).toBe(true)
    expect(fitsPattern('A-20??', 'A-2132')).toBe(false)
    // chưa đọc được gì thì không coi là khớp
    expect(fitsPattern('?', 'A-1')).toBe(false)
    expect(fitsPattern('', 'A-1')).toBe(false)
  })
})

describe('planLocatorSync', () => {
  it('leaves machines alone when the bigger locator frame contains them', () => {
    const p = project([item('A-1', 1, 1, 2, 2)])
    expect(plan(p, { 'A-001': box([0.5, 0.5, 4, 3]) })).toEqual({ rows: [], onlyIn3d: [] })
  })

  it('fills unclear codes but leaves two clear, different codes to the user', () => {
    const p = project([item('A-20??', 1, 1, 3, 3), item('A-470', 5, 1, 7, 3), item('', 9, 1, 11, 3, { u: 1 })])
    const { rows } = plan(p, {
      'A-2032': box([1, 1, 3, 3]),
      'A-476': box([5, 1, 7, 3]),
      'A-77': box([9, 1, 11, 3]),
    })

    expect(rows.map((r) => [r.kind, r.oldCode, r.code, r.on])).toEqual([
      ['code', '', 'A-77', true],
      ['code', 'A-470', 'A-476', false],
      ['code', 'A-20??', 'A-2032', true],
    ])
  })

  it('never takes the machine of another locator code', () => {
    const p = project([item('A-1', 1, 1, 3, 3)])
    const { rows } = plan(p, { 'A-1': box([1, 1, 3, 3]), 'A-2': box([1, 1, 3, 3]) })
    expect(rows).toMatchObject([{ kind: 'add', code: 'A-2', on: false }])
  })

  it('ticks a move only when the machine is really somewhere else', () => {
    const p = project([item('A-1', 1, 1, 2, 2), item('A-2', 5, 5, 6, 6)])
    const { rows } = plan(p, { 'A-1': box([2, 1, 3, 2]), 'A-2': box([10, 5, 12, 6]) })

    expect(rows).toMatchObject([
      { kind: 'move', code: 'A-1', on: false },
      { kind: 'move', code: 'A-2', on: true },
    ])
    expect(rows[1].gap).toBeCloseTo(4)
  })

  it('uses the nearest place when a code has several', () => {
    const p = project([item('A-1', 1, 1, 2, 2)])
    const { rows } = plan(p, { 'A-1': box([10, 1, 11, 2], [1, 1, 2, 2]) })
    expect(rows).toMatchObject([{ kind: 'add', code: 'A-1', on: false }])
  })

  it('refuses a layout drawn on another image', () => {
    expect(planLocatorSync(project([]), { ...layout({}), ppp: 3 })).toBeNull()
  })

  it('accepts a crop rounded to whole points', () => {
    expect(planLocatorSync(project([]), { ...layout({}), ppp: 2.004 })).not.toBeNull()
  })

  it('lists clear 3D codes the locator does not have', () => {
    const p = project([item('EP2', 1, 1, 2, 2), item('EP?', 4, 4, 5, 5)])
    expect(plan(p, {}).onlyIn3d).toEqual(['EP2'])
  })
})

describe('applyLocatorSync', () => {
  it('applies ticked rows only, keeps sizes, and is stable when run again', () => {
    const p = project([item('A-1?', 1, 1, 2, 2), item('A-2', 5, 5, 6, 6), item('A-470', 1, 5, 3, 7)])
    const m = {
      'A-10': box([1, 1, 2, 2]),
      'A-2': box([10, 5, 12, 7]),
      'A-3': box([14, 1, 16, 2]),
      'A-476': box([1, 5, 3, 7]),
    }

    expect(applyLocatorSync(p, plan(p, m).rows)).toBe(3)
    expect(p.items.map((i) => i.c)).toEqual(['A-10', 'A-2', 'A-470', 'A-3'])
    expect(p.items[0].u).toBe(false)
    expect(p.items[1].x0).toBeCloseTo(10.5)
    expect(p.items[1].x1).toBeCloseTo(11.5)
    expect(p.items[3]).toMatchObject({ k: 'may', x0: 14, y0: 1, x1: 16, y1: 2, a: 'Phay' })

    // chỉ còn cặp mã mâu thuẫn chưa chọn
    expect(plan(p, m).rows.map((r) => r.code)).toEqual(['A-476'])
  })

  it('skips machines deleted while the list was open', () => {
    const p = project([item('A-1?', 1, 1, 2, 2)])
    const { rows } = plan(p, { 'A-10': box([1, 1, 2, 2]) })
    p.items = []
    expect(applyLocatorSync(p, rows)).toBe(0)
  })
})
