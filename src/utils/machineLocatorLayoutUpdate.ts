import type { Box, MachineBulkOp, MachineMap, Polygon, RawBox } from '../types/machineLocator'
import { compareCodes, editBoxes, normalizeCode, normalizeOutline, sameOutlines } from './machineLocatorGeometry'

/*
 * CẬP NHẬT LAYOUT THEO BẢN VẼ MỚI
 * File do scripts/machine-locator/update_layout.py tạo: chỉ ghi máy có thay đổi và phép dời của từng máy.
 * Phép dời được áp lên khung ĐANG CÓ trên server, nên khung và đường bao đã chỉnh tay vẫn giữ nguyên hình.
 */

const KIND = 'machine-locator/layout-update'

export type LayoutChangeType = 'move' | 'label' | 'add' | 'remove' | 'look' | 'outline'

export interface LayoutUpdateRow {
  id: string
  type: LayoutChangeType
  // look / label: người dùng nhìn bản vẽ rồi gõ
  code: string
  // label: mã đang ghi cho khung này
  oldCode: string
  // chỗ cần xem trên bản vẽ mới (pt)
  at: RawBox
  // khung của máy sau khi áp dụng; null = bỏ khung này
  box: Box | null
  // khung đang có bị thay / bỏ (vị trí trong danh sách khung của máy); null = thêm khung mới
  index: number | null
  // layout máy chuyển đến (remove) / chuyển từ (add)
  other: string | null
  // khung trên server không còn ở chỗ cũ như lúc so bản vẽ: có người đã sửa
  edited: boolean
  on: boolean
}

export interface LayoutUpdatePlan {
  rows: LayoutUpdateRow[]
  // máy đang có trên server nhưng chưa được so (thêm sau lúc chạy script)
  unchecked: string[]
}

interface RawChange {
  type?: unknown
  code?: unknown
  from?: unknown
  to?: unknown
  turns?: unknown
  sure?: unknown
  label?: unknown
  other?: unknown
  p?: unknown
  // viền vẽ lại theo bản mới (pt): thay cho viền mang từ chỗ cũ sang
  outline?: unknown
}

export function parseLayoutUpdate(text: string): Record<string, unknown> | null {
  try {
    const doc = JSON.parse(text) as { kind?: unknown, floors?: unknown } | null
    return doc?.kind === KIND && doc.floors && typeof doc.floors === 'object'
      ? doc.floors as Record<string, unknown>
      : null
  } catch {
    return null
  }
}

const rawBox = (v: unknown): RawBox | null =>
  (Array.isArray(v) && v.length === 4 && v.every(Number.isFinite) && v[2] > 0 && v[3] > 0 ? v as RawBox : null)

const toRaw = (b: Box): RawBox => [b.x, b.y, b.w, b.h]

// Viền ghi trong file -> khung của máy
function outlineBox(v: unknown): Box | null {
  const p = normalizeOutline(v)
  if (!p) return null
  const xs = p.flat().map(([x]) => x)
  const ys = p.flat().map(([, y]) => y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)

  return editBoxes([{ x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, p }])[0]
}

// phần trùng trên phần chung của 2 khung (0..1)
function iou(a: RawBox, b: RawBox): number {
  const w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])
  const h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])
  const both = Math.max(0, w) * Math.max(0, h)

  return both / (a[2] * a[3] + b[2] * b[3] - both)
}

// Dời khung (cả đường bao) theo máy: tâm `from` về tâm `to`, xoay `turns` × 90° ngược chiều kim đồng hồ
function moveBox(b: Box, from: RawBox, to: RawBox, turns: number): Box {
  const go = (x: number, y: number): [number, number] => {
    const dx = x - from[0] - from[2] / 2
    const dy = y - from[1] - from[3] / 2
    const [rx, ry] = [[dx, dy], [dy, -dx], [-dx, -dy], [-dy, dx]][turns]

    return [to[0] + to[2] / 2 + rx, to[1] + to[3] / 2 + ry]
  }
  const [cx, cy] = go(b.x + b.w / 2, b.y + b.h / 2)
  const [w, h] = turns % 2 ? [b.h, b.w] : [b.w, b.h]
  const p = b.p?.map((poly): Polygon => poly.map(([x, y]) => {
    const [px, py] = go(x, y)
    return [Math.round(px * 10) / 10, Math.round(py * 10) / 10]
  }))

  return editBoxes([{ x: cx - w / 2, y: cy - h / 2, w, h, p: p ?? null, fit: b.fit }])[0]
}

// server đặt id là factoryA-f1, file ảnh / script là factory-a-f1
const floorKey = (id: string) => id.toLowerCase().replace(/[^a-z0-9]/g, '')

// null = file không có layout này
export function planLayoutUpdate(
  floors: Record<string, unknown>,
  layoutId: string,
  current: MachineMap,
): LayoutUpdatePlan | null {
  const id = Object.keys(floors).find((k) => floorKey(k) === floorKey(layoutId))
  const floor = (id === undefined ? undefined : floors[id]) as { changes?: unknown, checked?: unknown } | undefined
  if (!Array.isArray(floor?.changes)) return null

  const rows: LayoutUpdateRow[] = []

  for (const [n, c] of (floor.changes as RawChange[]).entries()) {
    const code = normalizeCode(String(c?.code ?? '')) ?? ''
    const from = rawBox(c?.from)
    const to = rawBox(c?.to)
    const boxes = (code && Object.hasOwn(current, code) && current[code].boxes) || []
    const sure = c?.sure === true
    const base = { id: `u${n}`, code, other: typeof c?.other === 'string' ? c.other : null, edited: false, oldCode: '' }

    // khung đang nằm ở chỗ cũ / đã nằm ở chỗ mới
    const best = (at: RawBox) => boxes
      .map((b, index) => ({ index, score: iou(toRaw(b), at) }))
      .sort((p, q) => q.score - p.score)[0]
    const atOld = from && best(from)
    const atNew = to && best(to)
    const done = !!atNew && atNew.score > 0.3 && atNew.score > (atOld?.score ?? 0)
    const drawn = outlineBox(c?.outline)

    // máy đứng yên, chỉ thay viền; mã chưa có ở chỗ đó (vd. chờ đổi mã) thì bỏ qua
    if (c?.type === 'outline') {
      const found = to && drawn && [best(toRaw(drawn)), best(to)].find((f) => f && f.score > 0.3)
      if (found && !sameOutlines([boxes[found.index]], [drawn])) {
        rows.push({ ...base, type: 'outline', at: toRaw(drawn), box: drawn, index: found.index, on: true })
      }
      continue
    }

    // máy đã ở chỗ mới nhưng viền chưa theo bản vẽ
    if (done && to && drawn) {
      if (!sameOutlines([boxes[atNew.index]], [drawn])) {
        rows.push({ ...base, type: 'outline', at: to, box: drawn, index: atNew.index, on: true })
      }
      continue
    }

    if (c?.type === 'move' && code && from && to) {
      if (done) continue

      const turns = Number.isInteger(c.turns) ? Number(c.turns) & 3 : 0
      const found = !!atOld && atOld.score > 0.2
      // khung đã bị sửa đi chỗ khác: đề xuất khung lúc so bản vẽ, để người dùng quyết
      const index = found ? atOld.index : boxes.length === 1 ? 0 : null
      const box = drawn ?? (found
        ? moveBox(boxes[atOld.index], from, to, turns)
        : { x: to[0], y: to[1], w: to[2], h: to[3], p: normalizeOutline(c.p) })

      rows.push({ ...base, type: 'move', at: to, box, index, edited: !found, on: found && sure })
    } else if (c?.type === 'add' && code && to) {
      if (done) continue
      rows.push({
        ...base,
        type: 'add',
        at: to,
        box: drawn ?? { x: to[0], y: to[1], w: to[2], h: to[3], p: normalizeOutline(c.p) },
        index: null,
        edited: boxes.length > 0,
        on: sure && !boxes.length,
      })
    } else if (c?.type === 'remove' && code && from) {
      if (!atOld || atOld.score <= 0.2) continue
      // chắc chắn (vd. chuyển sang xưởng khác) thì chọn sẵn; chỉ là không thấy trên bản vẽ thì để người dùng xác nhận
      rows.push({ ...base, type: 'remove', at: from, box: null, index: atOld.index, on: sure })
    } else if (c?.type === 'label' && code && from) {
      // máy đứng yên, bản vẽ mới ghi mã khác: khung chuyển sang mã mới
      if (!atOld || atOld.score <= 0.2) continue
      const label = normalizeCode(String(c.label ?? '')) ?? ''
      rows.push({
        ...base, type: 'label', code: label, oldCode: code, at: from, box: drawn ?? boxes[atOld.index], index: atOld.index, on: !!label,
      })
    } else if (c?.type === 'look' && to) {
      const covered = Object.values(current).some((m) => m.boxes.some((b) => iou(toRaw(b), to) > 0.3))
      if (covered) continue
      rows.push({
        ...base, type: 'look', at: to, box: drawn ?? { x: to[0], y: to[1], w: to[2], h: to[3] }, index: null, on: !!code,
      })
    }
  }

  // máy đã có dòng khác (dời, đổi mã…) cho đúng khung đó thì không cần dòng viền riêng
  const touched = new Set(rows.flatMap((r) => (r.type === 'outline' ? [] : [`${r.oldCode || r.code}:${r.index}`])))
  const seen = new Set<string>()
  const unique = rows.filter((r) => {
    if (r.type !== 'outline') return true
    const key = `${r.code}:${r.index}`
    if (touched.has(key) || seen.has(key)) return false
    seen.add(key)
    return true
  })

  // mã đã được gán cho khung khác thì khung cũ của nó là thừa
  const relabelled = new Set(rows.flatMap((r) => (r.type === 'label' && r.code ? [r.code] : [])))
  for (const row of rows) if (row.type === 'remove' && relabelled.has(row.code)) row.on = true

  const checked = Array.isArray(floor.checked) ? new Set(floor.checked) : null

  return {
    rows: unique,
    unchecked: checked ? Object.keys(current).filter((c) => !checked.has(c)).sort(compareCodes) : [],
  }
}

export const canApplyRow = (row: LayoutUpdateRow) => row.on && !!normalizeCode(row.code)

// Các dòng đang chọn -> thao tác cho POST /bulk (1 máy 1 thao tác, kể cả máy nhiều vị trí)
export function layoutUpdateOps(rows: readonly LayoutUpdateRow[], current: MachineMap): MachineBulkOp[] {
  // vị trí khung cũ giữ nguyên số thứ tự (bỏ = null), khung thêm nối vào cuối
  const next = new Map<string, (Box | null)[]>()
  const boxesOf = (code: string) => {
    const boxes = next.get(code) ?? [...(Object.hasOwn(current, code) ? current[code].boxes : [])]
    next.set(code, boxes)
    return boxes
  }

  for (const row of rows) {
    const code = normalizeCode(row.code)
    if (!code || !canApplyRow(row)) continue

    if (row.type === 'label') {
      if (row.index === null || code === row.oldCode) continue
      boxesOf(row.oldCode)[row.index] = null
      boxesOf(code).push(row.box)
    } else if (row.index === null) boxesOf(code).push(row.box)
    else boxesOf(code)[row.index] = row.box
  }

  return [...next].map(([code, boxes]): MachineBulkOp => {
    const left = boxes.filter((b) => b !== null)
    return left.length ? { type: 'set', code, boxes: editBoxes(left) } : { type: 'del', code }
  })
}
