import type { Detection } from './project'

// Nhận diện cột và khung bao máy từ ảnh bản vẽ (không đọc chữ). Chạy trong detect.worker.ts

interface Blob {
  x0: number
  y0: number
  x1: number
  y1: number
  // số pixel mực
  n: number
}

const INK_BELOW = 140
// nét thẳng dài hơn chừng này (m) là tường, trục, đường kích thước -> bỏ
const LONG_LINE_M = 6

// gray: W×H (0 đen, 255 trắng), k: mét/pixel, frame: khung nhà theo pixel [x0, y0, x1, y1]
export function detect(gray: Uint8Array, W: number, H: number, k: number, frame: readonly number[]): Detection {
  const N = W * H
  const ink = new Uint8Array(N)
  for (let i = 0; i < N; i++) ink[i] = gray[i] < INK_BELOW ? 1 : 0

  const [fx0, fy0, fx1, fy1] = frame.map(Math.round)
  const cols = findColumns(ink, W, H, k, [fx0, fy0, fx1, fy1])

  eraseLongLines(ink, W, H, Math.round(LONG_LINE_M / k))

  const boxes: number[][] = []
  for (const c of components(ink, W, H)) {
    const w = (c.x1 - c.x0) * k
    const h = (c.y1 - c.y0) * k
    if (Math.min(w, h) < 0.35 || Math.max(w, h) > 7.5) continue

    const cx = (c.x0 + c.x1) / 2
    const cy = (c.y0 + c.y1) / 2
    if (cx < fx0 || cx > fx1 || cy < fy0 || cy > fy1) continue
    if (cols.some((q) => Math.hypot(q[0] - cx, q[1] - cy) * k < 0.3)) continue

    boxes.push([c.x0, c.y0, c.x1, c.y1])
  }

  return { cols, boxes: separate(boxes).filter((b) => {
    // chữ và biểu tượng người: nhỏ -> bỏ
    const w = (b[2] - b[0]) * k
    const h = (b[3] - b[1]) * k
    return w > 0.35 && h > 0.35 && w * h > 0.22
  }) }
}

// Cột: mảng đen đặc gần vuông. Ăn mòn bằng ảnh tích phân để mất hết nét mảnh
function findColumns(ink: Uint8Array, W: number, H: number, k: number, [fx0, fy0, fx1, fy1]: number[]) {
  const r = Math.max(2, Math.round(0.11 / k))
  const stride = W + 1
  const S = new Int32Array(stride * (H + 1))

  for (let y = 0; y < H; y++) {
    let row = 0
    for (let x = 0; x < W; x++) {
      row += ink[y * W + x]
      S[(y + 1) * stride + x + 1] = S[y * stride + x + 1] + row
    }
  }

  const sum = (x0: number, y0: number, x1: number, y1: number) =>
    S[y1 * stride + x1] - S[y0 * stride + x1] - S[y1 * stride + x0] + S[y0 * stride + x0]
  const eroded = new Uint8Array(W * H)
  const full = (2 * r + 1) ** 2

  for (let y = r; y < H - r; y++) {
    for (let x = r; x < W - r; x++) {
      if (sum(x - r, y - r, x + r + 1, y + r + 1) === full) eroded[y * W + x] = 1
    }
  }

  const cols: Detection['cols'] = []
  const margin = 1 / k

  for (const c of components(eroded, W, H)) {
    const w = (c.x1 - c.x0 + 2 * r) * k
    const h = (c.y1 - c.y0 + 2 * r) * k
    const cx = (c.x0 + c.x1) / 2
    const cy = (c.y0 + c.y1) / 2
    const solid = c.n / ((c.x1 - c.x0) * (c.y1 - c.y0)) > 0.9

    if (w > 0.33 && h > 0.33 && w < 1.15 && h < 1.15 && w / h < 1.7 && h / w < 1.7 && solid
      && cx > fx0 - margin && cx < fx1 + margin && cy > fy0 - margin && cy < fy1 + margin) {
      cols.push([cx, cy, Math.max(w, h)])
    }
  }

  return cols
}

function eraseLongLines(ink: Uint8Array, W: number, H: number, minLength: number) {
  const mark = new Uint8Array(W * H)

  const scan = (lines: number, length: number, step: number, lineStep: number) => {
    for (let a = 0; a < lines; a++) {
      let start = -1
      for (let b = 0; b <= length; b++) {
        const on = b < length && ink[a * lineStep + b * step]
        if (on && start < 0) start = b
        if (!on && start >= 0) {
          if (b - start >= minLength) for (let c = start; c < b; c++) mark[a * lineStep + c * step] = 1
          start = -1
        }
      }
    }
  }

  scan(H, W, 1, W)
  scan(W, H, W, 1)

  // xoá rộng thêm 1 pixel mỗi phía cho hết nét
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x
      if (ink[i] && (mark[i] || mark[i - 1] || mark[i + 1] || mark[i - W] || mark[i + W])) ink[i] = 0
    }
  }
}

// Bỏ hộp nằm phần lớn trong hộp khác, rồi co các hộp còn chồng nhẹ để không đè nhau
function separate(boxes: number[][]): number[][] {
  const area = (b: number[]) => (b[2] - b[0]) * (b[3] - b[1])
  const overlap = (a: number[], b: number[]) =>
    Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]))
    * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]))
  const keep: number[][] = []

  for (const b of [...boxes].sort((p, q) => area(q) - area(p))) {
    if (!keep.some((q) => overlap(b, q) > 0.6 * area(b))) keep.push(b)
  }

  for (let i = 0; i < keep.length; i++) {
    for (let j = i + 1; j < keep.length; j++) {
      const a = keep[i]
      const b = keep[j]
      const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0])
      const h = Math.min(a[3], b[3]) - Math.max(a[1], b[1])
      if (w <= 0 || h <= 0) continue

      if (w < h) {
        if (b[0] < a[0]) b[2] = a[0]
        else b[0] = Math.min(a[2], b[2])
      } else if (b[1] < a[1]) b[3] = a[1]
      else b[1] = Math.min(a[3], b[3])
    }
  }

  return keep
}

// Vùng liên thông 8 hướng, hợp nhất theo đoạn chạy trên từng hàng
function components(a: Uint8Array, W: number, H: number): Blob[] {
  const parent: number[] = []
  const runs: Blob[] = []
  const find = (i: number) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]]
    return i
  }
  let prev: number[][] = []

  for (let y = 0; y < H; y++) {
    const cur: number[][] = []
    const row = y * W
    let x = 0
    let p = 0

    while (x < W) {
      while (x < W && !a[row + x]) x++
      if (x >= W) break

      const start = x
      while (x < W && a[row + x]) x++

      const id = parent.length
      parent.push(id)
      runs.push({ x0: start, y0: y, x1: x, y1: y + 1, n: x - start })

      while (p < prev.length && prev[p][1] < start) p++
      for (let j = p; j < prev.length && prev[j][0] <= x; j++) {
        const u = find(prev[j][2])
        const v = find(id)
        if (u !== v) parent[Math.max(u, v)] = Math.min(u, v)
      }
      cur.push([start, x, id])
    }
    prev = cur
  }

  const merged = new Map<number, Blob>()

  runs.forEach((b, i) => {
    const root = find(i)
    const c = merged.get(root)
    if (!c) {
      merged.set(root, { ...b })
      return
    }
    c.x0 = Math.min(c.x0, b.x0)
    c.x1 = Math.max(c.x1, b.x1)
    c.y0 = Math.min(c.y0, b.y0)
    c.y1 = Math.max(c.y1, b.y1)
    c.n += b.n
  })

  return [...merged.values()]
}
