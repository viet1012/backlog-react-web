import {
  DEFAULT_COLUMN,
  KIND_IDS,
  type Facing,
  type Kind,
  type PlanItem,
  type Point,
  type Project,
  type Rect,
  type Selection,
  type WallKind,
} from './types'

// =========================================================
// LOGIC THUẦN CỦA DỰ ÁN 3D (không đụng DOM / three.js), có test ở project.test.ts
// Các hàm sửa dự án nhận bản nháp (đã clone) và sửa trực tiếp lên đó.
// =========================================================

export const AREA_PALETTE = [
  '#2f6fb5', '#2c8f5a', '#7a55b0', '#c0392b', '#12908e', '#b98a2b', '#c23b78', '#d9681d', '#5d6b75',
]

export const DETECTED_AREA = 'Tự_nhận_diện'
const DEFAULT_AREA = 'Khu_1'

// Kích thước nhỏ nhất của máy / khung (m)
const MIN_SIZE = 0.2

// Thiết bị phụ: không có mã cũng không tính là "cần đối chiếu"
const AUXILIARY = new Set<Kind>([
  'tank', 'sep', 'db', 'cab', 'rack', 'desk', 'insp', 'pcdesk', 'box', 'conv', 'bar', 'trolley',
  'bin', 'drum', 'h2', 'stair', 'lift', 'wc', 'chiller', 'pump', 'bowl', 'printer',
])

export const itemRect = (i: PlanItem): Rect => [i.x0, i.y0, i.x1, i.y1]

let idSeq = 0

export const newItemId = () => `n${Date.now().toString(36)}${(++idSeq).toString(36)}`

export const areaLabel = (area: string) => area.replaceAll('_', ' ')
export const areaKey = (label: string) => label.trim().replace(/\s+/g, '_')

export function addArea(p: Project, area: string) {
  p.areas[area] ??= AREA_PALETTE[Object.keys(p.areas).length % AREA_PALETTE.length]
}

// =========================================================
// ĐỌC / GHI FILE .xuong
// =========================================================

type Raw = Record<string, unknown>

const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)

const num = (v: unknown, fallback = 0) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

const rows = (v: unknown, length: number): unknown[][] =>
  (Array.isArray(v) ? v : []).filter((x): x is unknown[] => Array.isArray(x) && x.length >= length)

const rect = (z: unknown[]): Rect => [num(z[0]), num(z[1]), num(z[2]), num(z[3])]

const isKind = (v: unknown): v is Kind => (KIND_IDS as readonly unknown[]).includes(v)
const isFacing = (v: unknown): v is Facing => v === 'N' || v === 'S' || v === 'E' || v === 'W'
const isWallKind = (v: unknown): v is WallKind => v === 'w' || v === 'g' || v === 's'

// Dữ liệu trong file là của người dùng: chỉ lấy đúng các trường biết, sai kiểu thì về mặc định.
// null = không phải dự án
export function parseProject(data: unknown, fallbackName: string): Project | null {
  if (!isRaw(data) || !Array.isArray(data.items)) return null

  const w = num(data.w)
  const h = num(data.h)

  if (!(w > 0) || !(h > 0)) return null

  const img = isRaw(data.img) && num(data.img.k) > 0 ? data.img : null
  const framed = data.framed !== false

  const p: Project = {
    name: String(data.name || fallbackName),
    w,
    h,
    wallH: Math.min(6, Math.max(0.4, num(data.wallH) || 2.4)),
    img: img && {
      k: num(img.k),
      x0: num(img.x0),
      y0: num(img.y0),
      w: num(img.w),
      h: num(img.h),
      ...(typeof img.ref === 'string' ? { ref: img.ref } : {}),
    },
    scaled: data.scaled === true || framed,
    framed,
    areas: {},
    items: data.items.filter(isRaw).map((i, index): PlanItem => ({
      id: `i${index}`,
      k: isKind(i.k) ? i.k : 'may',
      c: String(i.c || ''),
      model: String(i.m || ''),
      x0: num(i.x0),
      y0: num(i.y0),
      x1: num(i.x1),
      y1: num(i.y1),
      f: isFacing(i.f) ? i.f : 'S',
      a: String(i.a || DEFAULT_AREA),
      u: !!i.u,
    })).filter((i) => i.x1 > i.x0 && i.y1 > i.y0),
    zones: rows(data.zones, 4).map(rect),
    walls: rows(data.walls, 5).map((z) => [...rect(z), isWallKind(z[4]) ? z[4] : 'w']),
    cols: rows(data.cols, 2).map((z) => [num(z[0]), num(z[1]), num(z[2]) || DEFAULT_COLUMN]),
    people: rows(data.people, 2).map((z): Point => [num(z[0]), num(z[1])]),
    texts: (Array.isArray(data.texts) ? data.texts : []).filter(isRaw).map((t) => ({
      t: String(t.t ?? ''),
      x: num(t.x),
      y: num(t.y),
      s: num(t.s) || 0.5,
      r: num(t.r),
    })),
    slabs: rows(data.slabs, 5).map((z) => [...rect(z), String(z[4])]),
  }

  if (isRaw(data.areas)) {
    for (const [area, color] of Object.entries(data.areas)) {
      p.areas[area] = typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) ? color : AREA_PALETTE[0]
    }
  }

  for (const i of p.items) addArea(p, i.a)
  if (!Object.keys(p.areas).length) addArea(p, DEFAULT_AREA)

  return p
}

export function serializeProject(p: Project): Raw {
  return {
    v: 1,
    ...p,
    items: p.items.map(({ id: _id, model, u, ...i }) => ({ ...i, m: model, u: u ? 1 : 0 })),
  }
}

// Dự án mới từ ảnh: tạm coi ảnh rộng 80 m cho tới khi người dùng đặt tỷ lệ
export function projectFromImage(name: string, width: number, height: number): Project {
  const k = 80 / width
  const p: Project = {
    name,
    w: width * k,
    h: height * k,
    wallH: 2.4,
    img: { k, x0: 0, y0: 0, w: width, h: height },
    scaled: false,
    framed: false,
    areas: {},
    items: [],
    zones: [],
    walls: [],
    cols: [],
    people: [],
    texts: [],
    slabs: [],
  }

  addArea(p, DEFAULT_AREA)

  return p
}

export const fileBaseName = (name: string) =>
  name.replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, '_') || 'mat_bang'

// =========================================================
// TRA CỨU
// =========================================================

export const isAuxiliary = (k: Kind) => AUXILIARY.has(k)
export const needsReview = (i: PlanItem) => i.u || (!i.c && !AUXILIARY.has(i.k))
// Dòng của danh sách / file CSV: có mã, hoặc là máy chính
export const isListed = (i: PlanItem) => !!i.c || i.u || !AUXILIARY.has(i.k)

export function duplicateCodes(items: readonly PlanItem[]): Set<string> {
  const seen = new Set<string>()
  const dup = new Set<string>()

  for (const { c } of items) {
    if (!c) continue
    if (seen.has(c)) dup.add(c)
    seen.add(c)
  }

  return dup
}

// Các cặp thiết bị chồng nhau quá 6 cm mỗi chiều
export function overlappingPairs(items: readonly PlanItem[]): [string, string][] {
  const out: [string, string][] = []
  const EPS = 0.06

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i]
      const b = items[j]

      if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > EPS
        && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > EPS) out.push([a.id, b.id])
    }
  }

  return out
}

const normalize = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}?]/gu, '')

export function searchItems(
  items: readonly PlanItem[],
  query: string,
  kindLabel: (k: Kind) => string,
): PlanItem[] {
  const q = normalize(query)

  return items
    .filter((i) => isListed(i) && (!q || normalize(i.c + i.model + kindLabel(i.k) + i.a).includes(q)))
    .sort((a, b) => a.c.localeCompare(b.c, 'vi', { numeric: true }))
}

// =========================================================
// SỬA DỰ ÁN
// =========================================================

// Dời các đối tượng đang chọn; base = dự án lúc bắt đầu kéo
export function moveSelection(p: Project, base: Project, sel: readonly Selection[], dx: number, dy: number) {
  for (const { t, i } of sel) {
    if (t === 'items') {
      const from = base.items[i]
      if (from) Object.assign(p.items[i], { x0: from.x0 + dx, x1: from.x1 + dx, y0: from.y0 + dy, y1: from.y1 + dy })
    } else if (t === 'texts') {
      const from = base.texts[i]
      if (from) Object.assign(p.texts[i], { x: from.x + dx, y: from.y + dy })
    } else {
      const from = base[t][i]
      if (!from) continue
      // cột và người là 1 điểm (phần tử thứ 3 của cột là cạnh), khu vực và tường là 2 điểm
      const points = t === 'cols' || t === 'people' ? 1 : 2
      const to = p[t][i] as number[]
      for (let k = 0; k < points * 2; k += 2) {
        to[k] = (from[k] as number) + dx
        to[k + 1] = (from[k + 1] as number) + dy
      }
    }
  }
}

// Kéo 1 góc (0 trên-trái, 1 trên-phải, 2 dưới-phải, 3 dưới-trái) hoặc 1 đầu tường (0, 1)
export function resizeSelection(p: Project, base: Project, { t, i }: Selection, handle: number, [x, y]: Point) {
  if (t === 'walls') {
    p.walls[i][handle === 0 ? 0 : 2] = x
    p.walls[i][handle === 0 ? 1 : 3] = y
    return
  }

  if (t !== 'items' && t !== 'zones') return

  const from = t === 'items' ? base.items[i] : null
  const r: Rect = from ? [from.x0, from.y0, from.x1, from.y1] : [...base.zones[i]]

  if (handle === 0 || handle === 3) r[0] = Math.min(r[2] - MIN_SIZE, x)
  else r[2] = Math.max(r[0] + MIN_SIZE, x)
  if (handle < 2) r[1] = Math.min(r[3] - MIN_SIZE, y)
  else r[3] = Math.max(r[1] + MIN_SIZE, y)

  if (from) Object.assign(p.items[i], { x0: r[0], y0: r[1], x1: r[2], y1: r[3] })
  else p.zones[i] = r
}

const NEXT_FACING: Record<Facing, Facing> = { S: 'W', W: 'N', N: 'E', E: 'S' }

// Xoay 90° theo chiều kim đồng hồ quanh tâm máy
export function rotateItem(i: PlanItem) {
  const cx = (i.x0 + i.x1) / 2
  const cy = (i.y0 + i.y1) / 2
  const halfW = (i.y1 - i.y0) / 2
  const halfH = (i.x1 - i.x0) / 2

  Object.assign(i, {
    f: NEXT_FACING[i.f],
    x0: cx - halfW,
    x1: cx + halfW,
    y0: cy - halfH,
    y1: cy + halfH,
  })
}

export function removeSelection(p: Project, sel: readonly Selection[]) {
  const drop = (layer: Selection['t']) => new Set(sel.filter((s) => s.t === layer).map((s) => s.i))
  const keep = <T>(list: T[], gone: Set<number>) => list.filter((_, i) => !gone.has(i))

  p.items = keep(p.items, drop('items'))
  p.zones = keep(p.zones, drop('zones'))
  p.walls = keep(p.walls, drop('walls'))
  p.cols = keep(p.cols, drop('cols'))
  p.people = keep(p.people, drop('people'))
  p.texts = keep(p.texts, drop('texts'))
}

function mapPoints(p: Project, f: (x: number, y: number) => Point) {
  for (const i of p.items) {
    ;[i.x0, i.y0] = f(i.x0, i.y0)
    ;[i.x1, i.y1] = f(i.x1, i.y1)
  }
  for (const list of [p.zones, p.walls, p.slabs]) {
    for (const z of list) {
      ;[z[0], z[1]] = f(z[0], z[1])
      ;[z[2], z[3]] = f(z[2], z[3])
    }
  }
  for (const list of [p.cols, p.people]) for (const z of list) [z[0], z[1]] = f(z[0], z[1])
  for (const t of p.texts) [t.x, t.y] = f(t.x, t.y)
}

// Đoạn dài `measured` (m theo tỷ lệ hiện tại) thật ra dài `actual` mét
export function calibrate(p: Project, measured: number, actual: number) {
  const r = actual / measured

  if (p.img) p.img.k *= r
  p.w *= r
  p.h *= r
  mapPoints(p, (x, y) => [x * r, y * r])
  p.scaled = true
}

// Đặt khung nhà: góc trên-trái của khung thành gốc toạ độ mới
export function setFrame(p: Project, [x0, y0, x1, y1]: Rect) {
  if (p.img) {
    p.img.x0 += x0 / p.img.k
    p.img.y0 += y0 / p.img.k
  }
  mapPoints(p, (x, y) => [x - x0, y - y0])
  p.w = x1 - x0
  p.h = y1 - y0
  if (!p.walls.length) {
    p.walls = [
      [0, 0, p.w, 0, 'w'],
      [p.w, 0, p.w, p.h, 'w'],
      [0, p.h, p.w, p.h, 'w'],
      [0, 0, 0, p.h, 'w'],
    ]
  }
  p.framed = true
}

// =========================================================
// NHẬN DIỆN TỪ ẢNH
// =========================================================

// Kết quả của detect(): toạ độ pixel ảnh
export interface Detection {
  // tâm x, y (pixel) và cạnh cột (m)
  cols: [number, number, number][]
  // x0, y0, x1, y1 (pixel)
  boxes: number[][]
}

const overlapArea = (a: Rect, i: PlanItem) =>
  Math.max(0, Math.min(a[2], i.x1) - Math.max(a[0], i.x0))
  * Math.max(0, Math.min(a[3], i.y1) - Math.max(a[1], i.y0))

// Thêm cột và vùng máy mới tìm thấy, bỏ những cái trùng với phần đã có
export function applyDetection(p: Project, found: Detection): { items: number, cols: number } {
  const img = p.img
  if (!img) return { items: 0, cols: 0 }

  const toMetre = (x: number, y: number): Point =>
    [+((x - img.x0) * img.k).toFixed(2), +((y - img.y0) * img.k).toFixed(2)]
  let cols = 0
  let items = 0

  for (const [px, py, size] of found.cols) {
    const [x, y] = toMetre(px, py)
    if (p.cols.some((c) => Math.hypot(c[0] - x, c[1] - y) < 0.6)) continue
    p.cols.push([x, y, Math.min(0.8, Math.max(0.4, size))])
    cols++
  }

  const existing = [...p.items]

  for (const b of found.boxes) {
    const r: Rect = [...toMetre(b[0], b[1]), ...toMetre(b[2], b[3])]
    const w = r[2] - r[0]
    const h = r[3] - r[1]
    if (w < 0.3 || h < 0.3) continue
    if (existing.some((i) => overlapArea(r, i) > 0.25 * Math.min(w * h, (i.x1 - i.x0) * (i.y1 - i.y0)))) continue

    const long = Math.max(w, h)
    const short = Math.min(w, h)

    addArea(p, DETECTED_AREA)
    p.items.push({
      id: newItemId(),
      k: long / short > 4.5 && short < 0.75 ? 'conv' : long * short < 0.75 ? 'box' : 'may',
      c: '',
      model: '',
      x0: r[0],
      y0: r[1],
      x1: r[2],
      y1: r[3],
      f: w >= h ? 'S' : 'E',
      a: DETECTED_AREA,
      u: true,
    })
    items++
  }

  return { items, cols }
}

// =========================================================
// CSV
// =========================================================

// Chữ bắt đầu bằng = + - @ bị Excel hiểu là công thức -> thêm dấu nháy
const csvCell = (value: string) => {
  const s = /^[=+\-@\t]/.test(value) && !Number.isFinite(Number(value)) ? `'${value}` : value
  return /[",;\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}

export function buildItemsCsv(p: Project, header: readonly string[], kindLabel: (k: Kind) => string): string {
  const body = searchItems(p.items, '', kindLabel).map((i) => [
    i.c,
    kindLabel(i.k),
    i.model,
    areaLabel(i.a),
    ((i.x0 + i.x1) / 2).toFixed(2),
    ((i.y0 + i.y1) / 2).toFixed(2),
    (i.x1 - i.x0).toFixed(2),
    (i.y1 - i.y0).toFixed(2),
    i.u ? 'x' : '',
  ])

  // BOM để Excel mở đúng tiếng Việt
  return `\ufeff${[header, ...body].map((r) => r.map(csvCell).join(',')).join('\r\n')}`
}
