import { describe, expect, it } from 'vitest'

import type { Box, MachineMap } from '../types/machineLocator'
import { layoutUpdateOps, parseLayoutUpdate, planLayoutUpdate } from './machineLocatorLayoutUpdate'

const box = (x: number, y: number, w = 10, h = 20, p: Box['p'] = null): Box => ({ x, y, w, h, p })
const live = (m: Record<string, Box[]>): MachineMap =>
  Object.fromEntries(Object.entries(m).map(([c, boxes]) => [c, { boxes, manual: true, u: false, review: false }]))
const plan = (changes: object[], current: MachineMap, checked?: string[]) => {
  const result = planLayoutUpdate({ f: { changes, checked } }, 'f', current)
  if (!result) throw new Error('planLayoutUpdate')
  return result
}

describe('parseLayoutUpdate', () => {
  it('only accepts layout update files', () => {
    expect(parseLayoutUpdate('{"machines":[]}')).toBeNull()
    expect(parseLayoutUpdate('not json')).toBeNull()
    expect(parseLayoutUpdate('{"kind":"machine-locator/layout-update","floors":{}}')).toEqual({})
    expect(planLayoutUpdate({}, 'f', {})).toBeNull()
  })

  it('finds the layout whether the id is written factoryA-f1 or factory-a-f1', () => {
    const floors = { 'factory-a-f1': { changes: [] } }
    expect(planLayoutUpdate(floors, 'factoryA-f1', {})).toEqual({ rows: [], unchecked: [] })
    expect(planLayoutUpdate(floors, 'factoryB-f1', {})).toBeNull()
  })
})

describe('planLayoutUpdate', () => {
  const move = { type: 'move', code: 'A-11', from: [0, 0, 10, 20], to: [100, 50, 10, 20], turns: 0, sure: true }

  it('moves the frame that is saved now, keeping hand edits', () => {
    const current = live({ 'A-11': [box(1, 2, 9, 18, [[[1, 2], [10, 2], [10, 20]]])], 'A-12': [box(500, 0)] })
    const { rows } = plan([move], current)

    expect(rows).toMatchObject([{ on: true, edited: false }])
    expect(layoutUpdateOps(rows, current)).toEqual([{
      type: 'set', code: 'A-11', boxes: [{ x: 101, y: 52, w: 9, h: 18, p: [[[101, 52], [110, 52], [110, 70]]] }],
    }])
  })

  it('turns the frame with the machine', () => {
    const current = live({ 'A-11': [box(0, 0, 10, 20, [[[0, 0], [10, 0], [10, 20]]])] })
    // 1 × 90° ngược chiều kim đồng hồ: góc trên-trái thành góc dưới-trái
    const { rows } = plan([{ ...move, to: [100, 50, 20, 10], turns: 1 }], current)
    expect(rows[0].box).toMatchObject({ x: 100, y: 50, w: 20, h: 10, p: [[[100, 60], [100, 50], [120, 50]]] })
  })

  it('skips machines already in place, so the file can be opened again', () => {
    const current = live({ 'A-11': [box(0, 0)] })
    const [op] = layoutUpdateOps(plan([move], current).rows, current)
    if (op.type !== 'set') throw new Error('set')
    expect(plan([move], live({ 'A-11': op.boxes })).rows).toEqual([])
  })

  it('handles a small shift where old and new places overlap', () => {
    const small = { ...move, to: [3, 0, 10, 20] }
    expect(plan([small], live({ 'A-11': [box(0, 0)] })).rows).toHaveLength(1)
    expect(plan([small], live({ 'A-11': [box(3, 0)] })).rows).toHaveLength(0)
  })

  it('does not tick a machine someone has placed elsewhere since', () => {
    const { rows } = plan([move], live({ 'A-11': [box(300, 300)] }))
    expect(rows).toMatchObject([{ on: false, edited: true, index: 0 }])
  })

  it('ticks removal only when the machine went to another layout', () => {
    const at = { type: 'remove', from: [0, 0, 10, 20] }
    const current = live({ 'A-11': [box(0, 0)], 'A-12': [box(0, 0)], 'A-13': [box(900, 0)] })
    const { rows } = plan([
      { ...at, code: 'A-11' }, { ...at, code: 'A-12', other: 'g', sure: true }, { ...at, code: 'A-13' },
    ], current)

    expect(rows.map((r) => [r.code, r.on])).toEqual([['A-11', false], ['A-12', true]])
    expect(layoutUpdateOps(rows, current)).toEqual([{ type: 'del', code: 'A-12' }])
  })

  it('keeps the other places of a machine', () => {
    const current = live({ 'A-11': [box(0, 0), box(200, 0)] })
    const rows = plan([{ type: 'remove', code: 'A-11', from: [0, 0, 10, 20], other: 'g', sure: true }], current).rows
    expect(layoutUpdateOps(rows, current)).toMatchObject([{ type: 'set', code: 'A-11', boxes: [{ x: 200 }] }])
  })

  it('adds a new machine only with a valid code', () => {
    const { rows } = plan([{ type: 'look', to: [50, 50, 10, 10] }], live({}))
    expect(rows).toMatchObject([{ on: false, code: '' }])
    expect(layoutUpdateOps([{ ...rows[0], on: true, code: 'xyz' }], {})).toEqual([])
    expect(layoutUpdateOps([{ ...rows[0], on: true, code: 'a1083' }], {})).toMatchObject([{ type: 'set', code: 'A-1083' }])
  })

  it('uses the outline drawn for the new place, also for machines that are already there', () => {
    const outline = [[[100, 50], [112, 50], [112, 70], [104, 70], [104, 60], [100, 60]]]
    const drawn = { x: 100, y: 50, w: 12, h: 20, p: outline }
    const change = { ...move, outline }
    const before = live({ 'A-11': [box(0, 0)] })
    const applied = layoutUpdateOps(plan([change], before).rows, before)
    expect(applied).toMatchObject([{ code: 'A-11', boxes: [drawn] }])

    const moved = live({ 'A-11': [box(500, 500), box(100, 50)] })
    const { rows } = plan([change], moved)
    expect(rows).toMatchObject([{ type: 'outline', index: 1, on: true }])
    expect(layoutUpdateOps(rows, moved)).toMatchObject([{ boxes: [{ x: 500 }, drawn] }])
    expect(plan([change], live({ 'A-11': [box(100, 50, 12, 20, drawn.p as Box['p'])] })).rows).toEqual([])
  })

  it('redraws outlines in place and leaves codes that are not there yet', () => {
    const shape = (x: number) => [[[x, 0], [x + 10, 0], [x + 10, 20], [x + 5, 20], [x + 5, 10], [x, 10]]]
    const redraw = (code: string, x: number) => ({ type: 'outline', code, to: [x, 0, 10, 20], outline: shape(x) })
    const changes = [
      { type: 'label', code: 'A-12', from: [100, 0, 10, 20], label: 'A-13', outline: shape(100) },
      redraw('A-11', 0), redraw('A-13', 100), redraw('A-99', 300),
    ]
    const current = live({ 'A-11': [box(0, 0), box(500, 0)], 'A-12': [box(100, 0)] })
    const { rows } = plan(changes, current)

    expect(rows.map((r) => [r.type, r.code, r.index])).toEqual([['label', 'A-13', 0], ['outline', 'A-11', 0]])
    expect(layoutUpdateOps(rows, current)).toMatchObject([
      { type: 'del', code: 'A-12' },
      { code: 'A-13', boxes: [{ x: 100, p: shape(100) }] },
      { code: 'A-11', boxes: [{ x: 0, p: shape(0) }, { x: 500 }] },
    ])
  })

  it('gives a frame to another code, including swaps and a code that left its old place', () => {
    const label = (code: string, x: number, to: string) => ({ type: 'label', code, from: [x, 0, 10, 20], label: to })
    const current = live({
      'A-11': [box(0, 0)], 'A-12': [box(100, 0)], 'A-13': [box(200, 0)], 'A-14': [box(300, 0), box(400, 0)],
    })
    const { rows } = plan([
      label('A-11', 0, 'A-12'),
      label('A-12', 100, 'A-11'),
      { type: 'remove', code: 'A-13', from: [200, 0, 10, 20] },
      label('A-14', 400, 'A-13'),
      label('A-14', 300, ''),
    ], current)

    expect(rows.map((r) => r.on)).toEqual([true, true, true, true, false])
    const ops = layoutUpdateOps(rows, current)
    expect(ops.map((op) => [op.code, op.type === 'set' ? op.boxes.map((b) => b.x) : 'del'])).toEqual([
      ['A-11', [100]], ['A-12', [0]], ['A-13', [400]], ['A-14', [300]],
    ])
  })

  it('lists machines the script has not seen', () => {
    expect(plan([], live({ 'A-11': [box(0, 0)], 'A-19': [box(0, 0)] }), ['A-11']).unchecked).toEqual(['A-19'])
  })
})
