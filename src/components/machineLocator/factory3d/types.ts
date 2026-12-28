// =========================================================
// MẶT BẰNG 3D: dữ liệu một dự án
// Toạ độ mét, gốc ở góc trên-trái của nhà, trục y hướng xuống (như bản vẽ).
// Cùng định dạng với file .xuong của app "Khối Xưởng" nên mở qua lại được.
// =========================================================

export const KIND_IDS = [
  'may', 'lathe', 'swiss', 'bar', 'mc', 'mcd', 'indu', 'mill', 'gdrill', 'dpress', 'cutoff',
  'grind', 'cgrind', 'sgrind', 'hone', 'edm', 'wedm', 'jag', 'press', 'cpress', 'upset',
  'furnace', 'thermal', 'vessel', 'temper', 'anneal', 'washer', 'blast', 'cmm', 'insp', 'bowl',
  'turnt', 'pump', 'conv', 'tank', 'sep', 'db', 'chiller', 'cab', 'rack', 'desk', 'pcdesk',
  'printer', 'trolley', 'bin', 'drum', 'h2', 'box', 'stair', 'lift', 'wc',
] as const

export type Kind = (typeof KIND_IDS)[number]

// Mặt trước của máy quay về hướng nào trên bản vẽ
export type Facing = 'N' | 'S' | 'E' | 'W'

// w = tường đặc, g = tường có cửa kính, s = cửa cuốn / lối mở
export type WallKind = 'w' | 'g' | 's'

export type Rect = [x0: number, y0: number, x1: number, y1: number]
export type Wall = [x0: number, y0: number, x1: number, y1: number, kind: WallKind]
export type Slab = [x0: number, y0: number, x1: number, y1: number, material: string]
export type Point = [x: number, y: number]
// tâm x, y và cạnh cột (thiếu = DEFAULT_COLUMN)
export type Column = [x: number, y: number, size?: number]

export const DEFAULT_COLUMN = 0.56

export interface PlanItem {
  // chỉ dùng khi chạy, không ghi ra file
  id: string
  k: Kind
  // mã máy, có thể còn dấu "?" khi đọc chưa rõ
  c: string
  model: string
  x0: number
  y0: number
  x1: number
  y1: number
  f: Facing
  // khu vực (khoá của Project.areas)
  a: string
  // mã hoặc loại chưa chắc, cần đối chiếu
  u: boolean
}

export interface FloorText {
  t: string
  x: number
  y: number
  // cỡ chữ (m) và góc xoay (độ)
  s: number
  r: number
}

// Ảnh bản vẽ: k = mét / pixel, (x0, y0) = pixel của góc trên-trái nhà
export interface PlanImage {
  k: number
  x0: number
  y0: number
  w: number
  h: number
  // ảnh có sẵn của app (A / B / C); thiếu = ảnh người dùng thêm
  ref?: string
}

export interface Project {
  name: string
  w: number
  h: number
  wallH: number
  img: PlanImage | null
  // đã đặt tỷ lệ / đã kéo khung nhà
  scaled: boolean
  framed: boolean
  areas: Record<string, string>
  items: PlanItem[]
  zones: Rect[]
  walls: Wall[]
  cols: Column[]
  people: Point[]
  texts: FloorText[]
  slabs: Slab[]
}

export interface DisplayOptions {
  labels: boolean
  zoneNames: boolean
  walls: boolean
  people: boolean
  trees: boolean
}

export type SelectableLayer = 'items' | 'zones' | 'walls' | 'cols' | 'people' | 'texts'

export interface Selection {
  t: SelectableLayer
  i: number
}

export type Tool =
  | 'sel'
  | 'item'
  | 'zone'
  | 'wallw'
  | 'wallg'
  | 'walls'
  | 'col'
  | 'man'
  | 'text'
  | 'ruler'
  | 'cal'
  | 'frame'

export type CameraView = 'iso' | 'front' | 'right' | 'back' | 'top'
