import { describe, expect, it } from 'vitest'

import factoryA from '../../../data/machineLocator3d/factoryA.json?raw'
import factoryB from '../../../data/machineLocator3d/factoryB.json?raw'
import factoryC from '../../../data/machineLocator3d/factoryC.json?raw'
import { blenderScript } from './blenderScript'
import { detect } from './detect'
import { buildItem, buildShell } from './gen'
import { factory3dMessages } from './messages'
import { presetOfLayout } from './presets'
import {
  applyDetection,
  buildItemsCsv,
  calibrate,
  duplicateCodes,
  fileBaseName,
  moveSelection,
  overlappingPairs,
  parseProject,
  projectFromImage,
  removeSelection,
  resizeSelection,
  rotateItem,
  searchItems,
  serializeProject,
  setFrame,
} from './project'
import { KIND_IDS, type Facing, type PlanItem, type Project } from './types'

const kindLabel = (k: PlanItem['k']) => factory3dMessages.vi.kinds[k]

function project(raw: object = {}): Project {
  const p = parseProject({ w: 20, h: 10, items: [], ...raw }, 'Test')
  if (!p) throw new Error('parseProject')
  return p
}

const machine = (c: string, x0: number, y0: number, x1: number, y1: number, extra: object = {}) =>
  ({ k: 'mc', c, m: '', x0, y0, x1, y1, f: 'S', a: 'Phay', u: 0, ...extra })

const allFinite = (b: ReturnType<typeof buildItem>) =>
  [...b.parts.values()].every((p) => p.pos.every(Number.isFinite) && p.nor.every(Number.isFinite))

describe('built-in factories', () => {
  it.each([['A', factoryA], ['B', factoryB], ['C', factoryC]])('factory %s parses in full and builds clean meshes', (ref, raw) => {
    const data = JSON.parse(raw) as { items: { k: string }[] }
    const p = project(data)

    expect(p.items).toHaveLength(data.items.length)
    // loại máy lạ sẽ bị đổi thành "may": dữ liệu có sẵn thì không được xảy ra
    expect(p.items.map((i) => i.k)).toEqual(data.items.map((i) => i.k))
    expect(p.img?.ref).toBe(ref)
    expect(p.items.every((i) => p.areas[i.a])).toBe(true)
    expect(p.items.every((i) => allFinite(buildItem(i, p.areas[i.a])))).toBe(true)
    expect(Object.values(buildShell(p, { walls: true, zoneNames: true })).every(allFinite)).toBe(true)
  })

  it('opens the 3D plan of the layout being viewed', () => {
    expect(['factoryA-f1', 'factory-a-f1', 'factoryC-f1', 'factory-c-f1', 'warehouse'].map(presetOfLayout))
      .toEqual(['A', 'A', 'C', 'C', 'B'])
  })
})

describe('machine models', () => {
  it('build for every type, side and proportion', () => {
    for (const k of KIND_IDS) {
      for (const f of ['N', 'S', 'E', 'W'] as Facing[]) {
        for (const [w, h] of [[1.5, 1.2], [0.5, 2.5], [4, 0.6]]) {
          const b = buildItem({ id: 'x', k, c: 'A-1', model: '', x0: 0, y0: 0, x1: w, y1: h, f, a: '', u: false }, '#2f6fb5')
          expect(b.parts.size > 0 && allFinite(b), `${k} ${f}`).toBe(true)
        }
      }
    }
  })
})

describe('project files', () => {
  it('survive a save and open round trip', () => {
    const p = project(JSON.parse(factoryC) as object)
    expect(project(JSON.parse(JSON.stringify(serializeProject(p))) as object)).toEqual(p)
  })

  it('reject other JSON and repair bad fields', () => {
    for (const bad of [null, [], 'x', {}, { items: [] }, { items: [], w: 0, h: 5 }]) {
      expect(parseProject(bad, 'x')).toBeNull()
    }

    const p = project({
      wallH: 99,
      areas: { Phay: 'url(javascript:1)' },
      walls: [[0, 0, 5, 0, 'zzz'], [1, 2]],
      cols: [[1, 'x'], null],
      items: [
        machine('A-1', 0, 0, 1, 1, { k: 'constructor', f: 'Q', a: 'Mới' }),
        machine('A-2', 3, 0, 1, 1),
        null,
      ],
    })

    expect(p.wallH).toBe(6)
    expect(p.areas.Phay).toMatch(/^#[0-9a-f]{6}$/)
    expect(p.areas['Mới']).toMatch(/^#[0-9a-f]{6}$/)
    expect(p.walls).toEqual([[0, 0, 5, 0, 'w']])
    expect(p.cols).toEqual([[1, 0, 0.56]])
    // máy có cạnh âm bị bỏ, loại lạ thành "chưa rõ loại"
    expect(p.items).toHaveLength(1)
    expect(p.items[0]).toMatchObject({ k: 'may', f: 'S', c: 'A-1' })
  })

  it('make safe file names, also inside the Blender script', () => {
    expect(fileBaseName('Xưởng "C": <mới>/1')).toBe('Xưởng_C_mới1')
    expect(fileBaseName('***')).toBe('mat_bang')

    const script = blenderScript('Factory_A.glb', { w: 75, h: 40 })
    expect(script).toContain('TEN = "Factory_A.glb"; W, H = 75.00, 40.00')
    expect(script).not.toMatch(/__[A-Z]+__/)
  })
})

describe('editing', () => {
  it('moves only what is selected, from where the drag began', () => {
    const base = project({
      items: [machine('A-1', 1, 1, 2, 2), machine('A-2', 5, 5, 6, 6)],
      cols: [[3, 3, 0.7]],
      walls: [[0, 0, 4, 0, 'g']],
    })
    const p = structuredClone(base)
    const sel = [{ t: 'items', i: 0 }, { t: 'cols', i: 0 }, { t: 'walls', i: 0 }] as const

    moveSelection(p, base, sel, 9, 9)
    moveSelection(p, base, sel, 1, 0.5)

    expect(p.items[0]).toMatchObject({ x0: 2, y0: 1.5, x1: 3, y1: 2.5 })
    expect(p.items[1]).toEqual(base.items[1])
    expect(p.cols[0]).toEqual([4, 3.5, 0.7])
    expect(p.walls[0]).toEqual([1, 0.5, 5, 0.5, 'g'])
  })

  it('never lets a resized machine flip over', () => {
    const base = project({ items: [machine('A-1', 1, 1, 3, 3)] })
    const p = structuredClone(base)

    resizeSelection(p, base, { t: 'items', i: 0 }, 0, [9, 0])
    expect(p.items[0]).toMatchObject({ x0: 2.8, y0: 0, x1: 3, y1: 3 })
  })

  it('rotates around the center and comes back after 4 turns', () => {
    const [item] = project({ items: [machine('A-1', 0, 0, 4, 2)] }).items
    const before = { ...item }

    rotateItem(item)
    expect(item).toMatchObject({ x0: 1, y0: -1, x1: 3, y1: 3, f: 'W' })
    for (let i = 0; i < 3; i++) rotateItem(item)
    expect(item).toEqual(before)
  })

  it('removes a mixed selection by its original positions', () => {
    const p = project({ items: ['A-1', 'A-2', 'A-3'].map((c, i) => machine(c, i, 0, i + 1, 1)), people: [[1, 1], [2, 2]] })

    removeSelection(p, [{ t: 'items', i: 0 }, { t: 'items', i: 2 }, { t: 'people', i: 1 }])
    expect(p.items.map((i) => i.c)).toEqual(['A-2'])
    expect(p.people).toEqual([[1, 1]])
  })

  it('sets the scale, then the building frame, on a new drawing', () => {
    const p = projectFromImage('Mới', 4000, 2000)
    expect([p.w, p.scaled, p.framed]).toEqual([80, false, false])

    // đoạn dài 20 m theo tỷ lệ tạm thật ra dài 10 m
    calibrate(p, 20, 10)
    expect([p.w, p.h, p.img?.k, p.scaled]).toEqual([40, 20, 0.01, true])

    p.items = project({ items: [machine('A-1', 6, 6, 8, 8)] }).items
    setFrame(p, [5, 4, 35, 18])
    expect([p.w, p.h, p.framed, p.walls.length]).toEqual([30, 14, true, 4])
    // gốc toạ độ dời về góc nhà, ảnh dời theo đúng bấy nhiêu pixel
    expect(p.items[0]).toMatchObject({ x0: 1, y0: 2 })
    expect([p.img?.x0, p.img?.y0]).toEqual([500, 400])
  })
})

describe('list', () => {
  const p = project({
    items: [
      machine('A-10', 0, 0, 2, 2),
      machine('A-9', 1, 1, 3, 3, { m: 'BROTHER' }),
      machine('A-9', 10, 1, 12, 3, { u: 1 }),
      machine('', 6, 0, 7, 1, { k: 'rack' }),
    ],
  })

  it('sorts codes by number and leaves out unnamed auxiliary equipment', () => {
    expect(searchItems(p.items, '', kindLabel).map((i) => i.c)).toEqual(['A-9', 'A-9', 'A-10'])
    expect(searchItems(p.items, 'a10', kindLabel).map((i) => i.c)).toEqual(['A-10'])
    expect(searchItems(p.items, 'brother', kindLabel)).toHaveLength(1)
  })

  it('finds duplicate codes and overlapping machines', () => {
    expect([...duplicateCodes(p.items)]).toEqual(['A-9'])
    expect(overlappingPairs(p.items)).toEqual([[p.items[0].id, p.items[1].id]])
  })

  it('exports CSV without letting Excel run formulas', () => {
    const risky = project({ items: [machine('=1+1', 0, 0, 2, 1, { m: 'a,"b"' })] })
    const [header, row] = buildItemsCsv(risky, factory3dMessages.vi.csvHeader, kindLabel).split('\r\n')

    expect(header.startsWith('\ufeffMã máy,Loại')).toBe(true)
    expect(row).toBe('\'=1+1,Trung tâm gia công,"a,""b""",Phay,1.00,0.50,2.00,1.00,')
  })
})

describe('detection', () => {
  // ảnh trắng 600 × 400, 2 cm / pixel, vẽ mực đen
  const W = 600
  const H = 400
  const K = 0.02
  const image = new Uint8Array(W * H).fill(255)
  const fill = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y < y1; y++) image.fill(0, y * W + x0, y * W + x1)
  }
  const outline = (x0: number, y0: number, x1: number, y1: number) => {
    fill(x0, y0, x1, y0 + 2)
    fill(x0, y1 - 2, x1, y1)
    fill(x0, y0, x0 + 2, y1)
    fill(x1 - 2, y0, x1, y1)
  }

  fill(20, 20, 580, 22) // tường: nét dài
  fill(100, 100, 128, 128) // cột đặc 0,56 m
  outline(300, 150, 400, 210) // máy 2 × 1,2 m
  outline(450, 300, 460, 310) // chữ, quá nhỏ

  const found = detect(image, W, H, K, [0, 0, W, H])

  it('tells columns and machines from walls and text', () => {
    expect(found.cols).toHaveLength(1)
    expect(found.cols[0][0]).toBeCloseTo(114, 0)
    expect(found.cols[0][2]).toBeCloseTo(0.56, 1)
    expect(found.boxes).toEqual([[300, 150, 400, 210]])
  })

  it('adds only what the project does not have yet', () => {
    const p = project({ w: 12, h: 8, img: { k: K, x0: 0, y0: 0, w: W, h: H } })

    expect(applyDetection(p, found)).toEqual({ items: 1, cols: 1 })
    expect(p.items[0]).toMatchObject({ k: 'may', x0: 6, y0: 3, x1: 8, y1: 4.2, u: true, c: '' })
    expect(applyDetection(p, found)).toEqual({ items: 0, cols: 0 })
  })
})
