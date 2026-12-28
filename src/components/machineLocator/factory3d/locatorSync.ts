import type { LayoutData } from '../../../types/machineLocator'
import { isAuxiliary, itemRect, newItemId } from './project'
import type { PlanItem, Project, Rect } from './types'

/*
 * LẤY MÃ VÀ VỊ TRÍ MÁY TỪ MACHINE LOCATOR (Fac A / B / C)
 * Hai bên dùng cùng ảnh bản vẽ nên đổi được pt -> pixel -> mét chính xác.
 * Nhưng khung bên Machine Locator thường ôm cả thiết bị phụ quanh máy, và cả hai bên đều có mã đọc sai,
 * nên ở đây chỉ lập danh sách đề xuất: chỗ chắc chắn thì chọn sẵn, chỗ mâu thuẫn để người dùng quyết.
 */

export interface SyncRow {
  id: string
  // code: đặt mã cho máy đang có; move: dời máy theo khung; add: thêm máy chưa có trong 3D
  kind: 'code' | 'move' | 'add'
  code: string
  // Machine Locator cũng đánh dấu mã này chưa chắc
  uncertain: boolean
  itemId: string | null
  // mã đang có trong 3D
  oldCode: string
  // khung bên Machine Locator (m)
  rect: Rect
  // move: khe hở giữa máy 3D và khung (m)
  gap: number
  // đang chọn để áp dụng
  on: boolean
}

export interface SyncPlan {
  rows: SyncRow[]
  // mã rõ ràng trong 3D mà Machine Locator không có
  onlyIn3d: string[]
}

// phần diện tích trùng (theo hình nhỏ hơn) để coi là cùng chỗ
const SAME_PLACE = 0.3
// phần máy 3D nằm trong khung để coi là máy của khung đó
const INSIDE = 0.4
// cách khung từ chừng này (m) mới chọn sẵn việc dời; gần hơn thường chỉ do cách vẽ khung
const FAR_MOVE = 1
// khung bị che hơn mức này: có thể đang là thiết bị khác -> không chọn sẵn việc thêm
const FREE_SPOT = 0.1

// vùng cắt được làm tròn tới 1 pt, nên tỉ lệ lệch nhẹ là bình thường (Fac B: 0,1%)
const SCALE_TOLERANCE = 0.005

interface LocatorBox {
  code: string
  key: string
  uncertain: boolean
  // số vị trí của mã này
  count: number
  rect: Rect
}

// A-005, A005, a-5 là một mã
export function codeKey(code: string): string {
  const s = code.trim().toUpperCase()
  const m = /^([A-Z]+)[-\s]*0*(\d+)$/.exec(s)
  return m ? m[1] + m[2] : s
}

const isUnclear = (i: PlanItem) => i.u || !i.c || i.c.includes('?')

// Mã đọc dở "A-20??" có thể là A-2032 (mỗi dấu ? là một ký tự hoặc không có gì)
export function fitsPattern(pattern: string, code: string): boolean {
  if (!pattern.includes('?')) return codeKey(pattern) === codeKey(code)
  if (!/[A-Z0-9]/i.test(pattern)) return false

  const source = pattern.trim().toUpperCase().replace(/[^A-Z0-9?]/g, '').replaceAll('?', '[A-Z0-9]?')
  return new RegExp(`^${source}$`).test(code.toUpperCase().replace(/[^A-Z0-9]/g, ''))
}

const area = (r: Rect) => (r[2] - r[0]) * (r[3] - r[1])
const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]))
const gapBetween = (a: Rect, b: Rect) => Math.hypot(
  Math.max(0, a[0] - b[2], b[0] - a[2]),
  Math.max(0, a[1] - b[3], b[1] - a[3]),
)

function locatorBoxes(p: Project, layout: LayoutData): LocatorBox[] | null {
  const { img } = p
  const { crop, ppp, m } = layout

  if (!img) return null

  // Machine Locator kéo ảnh vừa khít vùng cắt, nên lấy tỉ lệ từ chính ảnh; ppp chỉ là số gần đúng.
  const sx = img.w / crop[2]
  const sy = img.h / crop[3]
  // lệch nhiều = không còn cùng bản vẽ, quy đổi sẽ sai
  if (![sx, sy].every((s) => Math.abs(s / ppp - 1) < SCALE_TOLERANCE)) return null

  const x = (pt: number) => ((pt - crop[0]) * sx - img.x0) * img.k
  const y = (pt: number) => ((pt - crop[1]) * sy - img.y0) * img.k

  return Object.entries(m).flatMap(([code, machine]) => machine.b
    .filter((b) => b[2] > 0 && b[3] > 0)
    .map((b): LocatorBox => ({
      code,
      key: codeKey(code),
      uncertain: machine.u,
      count: machine.b.length,
      rect: [x(b[0]), y(b[1]), x(b[0] + b[2]), y(b[1] + b[3])],
    })))
}

// null = bản vẽ hai bên không khớp nhau
export function planLocatorSync(p: Project, layout: LayoutData): SyncPlan | null {
  const boxes = locatorBoxes(p, layout)
  if (!boxes) return null

  const known = new Set(boxes.map((b) => b.key))
  const taken = new Set<string>()
  const pending = new Set(boxes)
  const rows: SyncRow[] = []
  const push = (row: Omit<SyncRow, 'id'>) => rows.push({ id: `s${rows.length}`, ...row })

  // Ghép từ cặp tốt nhất trở xuống, mỗi khung và mỗi máy chỉ dùng một lần
  const assign = (
    score: (b: LocatorBox, i: PlanItem) => number | null,
    done: (b: LocatorBox, i: PlanItem) => void,
  ) => {
    const pairs: { b: LocatorBox, i: PlanItem, s: number }[] = []
    for (const b of pending) {
      for (const i of p.items) {
        const s = taken.has(i.id) ? null : score(b, i)
        if (s !== null) pairs.push({ b, i, s })
      }
    }
    for (const { b, i } of pairs.sort((q, r) => r.s - q.s)) {
      if (!pending.has(b) || taken.has(i.id)) continue
      pending.delete(b)
      taken.add(i.id)
      done(b, i)
    }
  }

  // 1. Cùng mã rõ ràng: đúng chỗ thì thôi, lệch chỗ thì đề xuất dời
  const samePlace = (b: LocatorBox, i: PlanItem) =>
    overlap(b.rect, itemRect(i)) / Math.min(area(b.rect), area(itemRect(i))) > SAME_PLACE
  assign(
    (b, i) => (!i.c.includes('?') && i.c && codeKey(i.c) === b.key
      ? overlap(b.rect, itemRect(i)) - gapBetween(b.rect, itemRect(i))
      : null),
    (b, i) => {
      const common = { code: b.code, uncertain: b.uncertain, itemId: i.id, oldCode: i.c, rect: b.rect }
      if (!samePlace(b, i)) {
        const gap = gapBetween(b.rect, itemRect(i))
        push({ ...common, kind: 'move', gap, on: gap >= FAR_MOVE })
      } else if (i.u && !b.uncertain) {
        // bên 3D còn nghi ngờ, bên kia đã chắc
        push({ ...common, kind: 'code', gap: 0, on: true })
      }
    },
  )

  // 2. Khung chưa có máy cùng mã: tìm máy nằm trong khung
  const insideShare = (b: LocatorBox, i: PlanItem) => overlap(b.rect, itemRect(i)) / area(itemRect(i))
  const covers = (b: LocatorBox, i: PlanItem) => overlap(b.rect, itemRect(i)) / area(b.rect)
  // tủ điện, bàn, thùng… không có mã: hiếm khi là máy của khung
  const plain = (i: PlanItem) => !i.c && !i.u && isAuxiliary(i.k)
  assign(
    (b, i) => {
      if (insideShare(b, i) <= INSIDE) return null
      // mã rõ ràng và có ở chỗ khác bên Machine Locator thì không đổi
      if (!isUnclear(i) && known.has(codeKey(i.c))) return null
      if (plain(i)) return covers(b, i) >= 0.5 ? covers(b, i) - 1 : null
      return covers(b, i) + (fitsPattern(i.c, b.code) ? 1 : 0)
    },
    (b, i) => push({
      kind: 'code',
      code: b.code,
      uncertain: b.uncertain,
      itemId: i.id,
      oldCode: i.c,
      rect: b.rect,
      gap: 0,
      // hai bên đều ghi rõ nhưng khác nhau: bên nào cũng có thể sai -> để người dùng xem bản vẽ
      on: isUnclear(i) && !plain(i) && (fitsPattern(i.c, b.code) || covers(b, i) >= 0.4),
    }),
  )

  // 3. Còn lại: chưa có trong 3D
  for (const b of pending) {
    const covered = p.items.reduce((s, i) => s + overlap(b.rect, itemRect(i)), 0) / area(b.rect)
    push({
      kind: 'add',
      code: b.code,
      uncertain: b.uncertain,
      itemId: null,
      oldCode: '',
      rect: b.rect,
      gap: 0,
      on: b.count === 1 && covered < FREE_SPOT,
    })
  }

  const renamed = new Set(rows.flatMap((r) => (r.kind === 'code' && r.itemId ? [r.itemId] : [])))
  const onlyIn3d = p.items
    .filter((i) => !isUnclear(i) && !known.has(codeKey(i.c)) && !renamed.has(i.id))
    .map((i) => i.c)

  return {
    rows: rows.sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true })),
    onlyIn3d,
  }
}

// Áp dụng các dòng đang chọn lên bản nháp; trả về số dòng đã áp dụng (máy bị xoá giữa chừng thì bỏ qua)
export function applyLocatorSync(p: Project, rows: readonly SyncRow[]): number {
  const byId = new Map(p.items.map((i) => [i.id, i]))
  let applied = 0

  for (const row of rows) {
    if (!row.on) continue

    const cx = (row.rect[0] + row.rect[2]) / 2
    const cy = (row.rect[1] + row.rect[3]) / 2

    if (row.kind === 'add') {
      const nearest = p.items.reduce<{ a: string, d: number } | null>((best, i) => {
        const d = Math.hypot((i.x0 + i.x1) / 2 - cx, (i.y0 + i.y1) / 2 - cy)
        return !best || d < best.d ? { a: i.a, d } : best
      }, null)
      const [x0, y0, x1, y1] = row.rect.map((v) => +v.toFixed(2))

      p.items.push({
        id: newItemId(),
        k: 'may',
        c: row.code,
        model: '',
        x0,
        y0,
        x1,
        y1,
        f: x1 - x0 >= y1 - y0 ? 'S' : 'E',
        a: nearest?.a ?? Object.keys(p.areas)[0],
        u: row.uncertain,
      })
      applied++
      continue
    }

    const it = row.itemId ? byId.get(row.itemId) : undefined
    if (!it) continue

    if (row.kind === 'code') {
      it.c = row.code
      it.u = row.uncertain
    } else {
      // giữ kích thước máy, đưa tâm về giữa khung
      const dx = cx - (it.x0 + it.x1) / 2
      const dy = cy - (it.y0 + it.y1) / 2
      it.x0 += dx
      it.x1 += dx
      it.y0 += dy
      it.y1 += dy
    }
    applied++
  }

  return applied
}
