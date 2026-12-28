/*
 * DỰNG HÌNH MẶT BẰNG 3D
 * Mỗi loại máy là một hàm tham số nhận bề rộng W, bề sâu D (m), màu khu vực a; mặt trước ở phía -y.
 * Hàm trả về cao độ gắn bảng mã (thiết bị phụ có thể không trả về gì).
 * Khung cục bộ có trục z hướng lên; chỉ đổi sang trục y hướng lên (three.js) khi ghi vào lưới.
 *
 * Thêm loại máy: thêm khoá ở KIND_IDS (types.ts), một hàm trong GEN và nhãn trong messages.ts.
 * Phông chữ 3D: Be Vietnam Pro Bold (OFL-1.1) đã đổi thành tam giác phẳng.
 */
import { Euler, Matrix4, Quaternion, Vector3 } from 'three'

import fontJson from '../../../data/machineLocator3d/font.json?raw'
import { DEFAULT_COLUMN, type DisplayOptions, type Facing, type Kind, type PlanItem, type Project } from './types'

type Vec = number[]
type Smooth = boolean | boolean[]
interface MeshPart {
  pos: number[]
  nor: number[]
  idx: number[]
}
interface GlyphFont {
  cap: number
  g: Record<string, [advance: number, verts: number[], idx: number[]]>
}
type Material = [color: string, roughness: number, metalness?: number, emissive?: number, opacity?: number]
type Generator = (b: B, W: number, D: number, a: string) => number | void
const FONT = JSON.parse(fontJson) as GlyphFont
const { min, max, cos, sin, PI, round, hypot, atan2 } = Math

// tên: [màu, độ nhám, kim loại, phát sáng, độ trong]
const MATS: Record<string, Material> = {
  May_Trang: ['#d6dad8', 0.36],
  May_Xam: ['#aeb6ba', 0.42],
  May_Toi: ['#2e363c', 0.5],
  Thep: ['#b9bfc3', 0.28, 1],
  Thep_Toi: ['#6b7378', 0.38, 1],
  Kinh_Cua: ['#15222b', 0.08],
  Cao_Su: ['#17191b', 0.75],
  Vang_AT: ['#f2b90f', 0.45],
  Do: ['#c62d21', 0.4],
  Xanh_May: ['#2f7a72', 0.42],
  Go: ['#c79a62', 0.7],
  Carton: ['#b98a58', 0.85],
  Nhua_Xanh: ['#2f6fb5', 0.45],
  Nhua_Luc: ['#3c9a62', 0.45],
  Da: ['#e0b48f', 0.6],
  Ao: ['#4d7fa8', 0.8],
  Quan: ['#33404d', 0.85],
  Granite: ['#34383b', 0.22],
  San_Loi_Di: ['#3f7364', 0.3],
  San_Khu: ['#c4c9c4', 0.32],
  San_Nha: ['#c9ccc8', 0.45],
  San_WC: ['#a9c3cc', 0.3],
  Be_Tong: ['#b4b4ae', 0.85],
  Co: ['#6f9a4e', 0.95],
  La: ['#4f8040', 0.9],
  La_2: ['#6b9a48', 0.9],
  Than: ['#6e5238', 0.9],
  Vach_Vang: ['#f6c21a', 0.5],
  Tuong: ['#e2e2dd', 0.7],
  Dinh_Tuong: ['#39444c', 0.6],
  Nen_Ngoai: ['#b9c1c4', 0.95],
  Chu_Toi: ['#12324a', 0.5],
  Chu_Trang: ['#ffffff', 0.5],
  Bang_Ten: ['#1a2833', 0.4],
  Bang_Ten_Can_Kiem_Tra: ['#d98200', 0.4],
  Kinh: ['#a9d3de', 0.05, 0, 0, 0.28],
  Man_Hinh: ['#5fc3f2', 0.4, 0, 1.4],
  Den_Xanh: ['#35e07a', 0.4, 0, 1.6],
  Den_Vang: ['#ffb52b', 0.4, 0, 0.6],
  Den_Do: ['#e0392b', 0.4, 0, 0.4]
}
export const matOf = (n: string): Material => MATS[n] || [n, 0.4] // tên bắt đầu bằng # là màu nhấn của khu vực

export class B {
  readonly parts = new Map<string, MeshPart>()
  top = 0
  private T = new Matrix4()
  private s: number
  constructor(seed = 1) {
    this.s = seed
  }
  rnd() {
    this.s = this.s * 16807 % 2147483647
    return this.s / 2147483647
  }
  with(m: Matrix4, fn: () => void) {
    const o = this.T
    this.T = o.clone().multiply(m)
    fn()
    this.T = o
  }
  add(vs: Vec[], fs: number[][], m: string, smooth: Smooth = false) {
    // smooth: true | mảng bool theo mặt
    let p = this.parts.get(m)
    if (!p) this.parts.set(m, p = {
      pos: [],
      nor: [],
      idx: []
    })
    const V = vs.map(v => new Vector3(v[0], v[1], v[2]).applyMatrix4(this.T)),
      N = fs.map(f => {
        const n = new Vector3(),
          a = V[f[0]]
        for (let i = 1; i < f.length - 1; i++) n.add(new Vector3().subVectors(V[f[i]], a).cross(new Vector3().subVectors(V[f[i + 1]], a)))
        return n.normalize()
      }),
      sm = (i: number) => Array.isArray(smooth) ? smooth[i] : smooth
    for (const v of V) if (v.z > this.top) this.top = v.z
    const acc = smooth ? V.map(() => new Vector3()) : null
    if (acc) fs.forEach((f, i) => sm(i) && f.forEach(j => acc[j].add(N[i])))
    const at = new Map<number, number>()
    fs.forEach((f, i) => {
      const ids = f.map(j => {
        const s = sm(i),
          seen = s ? at.get(j) : undefined
        if (seen !== undefined) return seen
        const n = s && acc ? acc[j].clone().normalize() : N[i],
          v = V[j],
          k = p.pos.length / 3
        p.pos.push(v.x, v.z, -v.y)
        p.nor.push(n.x, n.z, -n.y)
        if (s) at.set(j, k)
        return k
      })
      for (let q = 1; q < ids.length - 1; q++) p.idx.push(ids[0], ids[q], ids[q + 1])
    })
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: string, b = 0.02): void {
    if (x0 > x1) [x0, x1] = [x1, x0]
    if (y0 > y1) [y0, y1] = [y1, y0]
    if (z0 > z1) [z0, z1] = [z1, z0]
    b = min(b, (x1 - x0) * 0.3, (y1 - y0) * 0.3, (z1 - z0) * 0.3)
    if (b < 0.004) {
      const V: Vec[] = []
      for (const z of [z0, z1]) for (const y of [y0, y1]) for (const x of [x0, x1]) V.push([x, y, z])
      return this.add(V, [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]], m)
    }
    const V: Vec[] = [],
      I = (i: number, j: number, k: number, a: number) => (i * 4 + j * 2 + k) * 3 + a
    for (const [i, x] of [x0, x1].entries()) for (const [j, y] of [y0, y1].entries()) for (const [k, z] of [z0, z1].entries()) {
      const dx = i ? -b : b,
        dy = j ? -b : b,
        dz = k ? -b : b
      V.push([x, y + dy, z + dz], [x + dx, y, z + dz], [x + dx, y + dy, z])
    }
    const c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
      F: number[][] = [],
      q = (ids: number[]) => {
        const [p, r, s] = ids.map(i => V[i]),
          u = r.map((v, i) => v - p[i]),
          w = s.map((v, i) => v - p[i]),
          n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
        F.push(n[0] * (p[0] - c[0]) + n[1] * (p[1] - c[1]) + n[2] * (p[2] - c[2]) > 0 ? ids : ids.reverse())
      }
    for (const t of [0, 1]) {
      q([I(t, 0, 0, 0), I(t, 1, 0, 0), I(t, 1, 1, 0), I(t, 0, 1, 0)])
      q([I(0, t, 0, 1), I(1, t, 0, 1), I(1, t, 1, 1), I(0, t, 1, 1)])
      q([I(0, 0, t, 2), I(1, 0, t, 2), I(1, 1, t, 2), I(0, 1, t, 2)])
      for (const u of [0, 1]) {
        q([I(0, t, u, 1), I(1, t, u, 1), I(1, t, u, 2), I(0, t, u, 2)])
        q([I(t, 0, u, 0), I(t, 1, u, 0), I(t, 1, u, 2), I(t, 0, u, 2)])
        q([I(t, u, 0, 0), I(t, u, 1, 0), I(t, u, 1, 1), I(t, u, 0, 1)])
        for (const w of [0, 1]) q([I(t, u, w, 0), I(t, u, w, 1), I(t, u, w, 2)])
      }
    }
    this.add(V, F, m)
  }
  cb(cx: number, cy: number, cz: number, w: number, d: number, h: number, m: string, b = 0.02, {
    rx = 0,
    ry = 0,
    rz = 0
  }: {
    rx?: number
    ry?: number
    rz?: number
  } = {}) {
    this.with(new Matrix4().compose(new Vector3(cx, cy, cz), new Quaternion().setFromEuler(new Euler(rx, ry, rz, 'ZYX')), new Vector3(1, 1, 1)), () => this.box(-w / 2, -d / 2, -h / 2, w / 2, d / 2, h / 2, m, b))
  }
  dir(p: Vec, d: Vec, fn: () => void) {
    this.with(new Matrix4().compose(new Vector3(p[0], p[1], p[2]), new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(d[0], d[1], d[2]).normalize()), new Vector3(1, 1, 1)), fn)
  }
  cyl(p: Vec, q: Vec, r: number, m: string, n = 20, {
    r2 = r,
    cap = true,
    bev = 0
  }: {
    r2?: number
    cap?: boolean
    bev?: number
  } = {}) {
    const d = q.map((v, i) => v - p[i]),
      L = hypot(...d)
    this.dir(p, d, () => {
      const rings = bev ? [[r - bev, 0], [r, bev], [r2, L - bev], [r2 - bev, L]] : [[r, 0], [r2, L]],
        V: Vec[] = [],
        F: number[][] = [],
        S: boolean[] = []
      for (const [a, z] of rings) for (let i = 0; i < n; i++) V.push([a * cos(2 * PI * i / n), a * sin(2 * PI * i / n), z])
      for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) {
        F.push([k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i])
        S.push(true)
      }
      if (cap) {
        const a = [...Array(n).keys()],
          o = (rings.length - 1) * n
        F.push(a.slice().reverse(), a.map(i => i + o))
        S.push(false, false)
      }
      this.add(V, F, m, S)
    })
  }
  dome(c: Vec, r: number, m: string, ax: Vec = [0, 0, 1], k = 0.5, n = 20, rg = 5) {
    this.dir(c, ax, () => {
      const V: Vec[] = [],
        F: number[][] = []
      for (let j = 0; j < rg; j++) {
        const a = PI / 2 * j / rg
        for (let i = 0; i < n; i++) V.push([r * cos(a) * cos(2 * PI * i / n), r * cos(a) * sin(2 * PI * i / n), r * k * sin(a)])
      }
      V.push([0, 0, r * k])
      for (let j = 0; j < rg - 1; j++) for (let i = 0; i < n; i++) F.push([j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i])
      for (let i = 0; i < n; i++) F.push([(rg - 1) * n + i, (rg - 1) * n + (i + 1) % n, rg * n])
      this.add(V, F, m, true)
    })
  }
  ball(c: Vec, r: number, m: string, n = 12, rg = 4, k = 1) {
    this.dome(c, r, m, [0, 0, 1], k, n, rg)
    this.dome(c, r, m, [0, 0, -1], k, n, rg)
  }
  prism(pr: Vec[], x0: number, x1: number, m: string) {
    const n = pr.length,
      V = [...pr.map(p => [x0, ...p]), ...pr.map(p => [x1, ...p])],
      ar = pr.reduce((s, p, i) => {
        const q = pr[(i + 1) % n]
        return s + p[0] * q[1] - q[0] * p[1]
      }, 0),
      a = [...Array(n).keys()]
    let F = [a.slice().reverse(), a.map(i => i + n), ...a.map(i => [i, (i + 1) % n, (i + 1) % n + n, i + n])]
    if (ar < 0) F = F.map(f => f.reverse())
    this.add(V, F, m)
  }
  tube(pts: Vec[], r: number, m: string, n = 8) {
    for (let i = 1; i < pts.length; i++) this.cyl(pts[i - 1], pts[i], r, m, n)
    for (const a of pts.slice(1, -1)) this.ball(a, r, m, n, 2)
  }
  text(t: string, x: number, y: number, z: number, size: number, m: string, rz = 0) {
    // chữ phẳng nằm ngang, canh giữa
    let w = 0
    const g = [...t].map(ch => {
      const q = FONT.g[ch] || FONT.g['?'],
        at = w
      w += q[0]
      return [at, q] as const
    })
    const pos: Vec[] = [],
      F: number[][] = []
    for (const [at, [, v, idx]] of g) {
      const o = pos.length
      for (let i = 0; i < v.length; i += 2) pos.push([(v[i] + at - w / 2) * size, (v[i + 1] - FONT.cap / 2) * size, 0])
      for (let i = 0; i < idx.length; i += 3) F.push([idx[i] + o, idx[i + 1] + o, idx[i + 2] + o])
    }
    if (F.length) {
      const top = this.top
      this.with(new Matrix4().makeRotationZ(rz).setPosition(x, y, z), () => this.add(pos, F, m))
      this.top = top
    }
    return w * size
  }
}
const textWidth = (t: string) => [...t].reduce((s, c) => s + (FONT.g[c] || FONT.g['?'])[0], 0)
const RZ90 = new Matrix4().makeRotationZ(PI / 2)
const along = (b: B, W: number, D: number, fn: (W: number, D: number) => void) => D > W ? b.with(RZ90, () => fn(D, W)) : fn(W, D)
const lamp = (b: B, x: number, y: number, z: number) => {
  b.cyl([x, y, z], [x, y, z + 0.16], 0.012, 'Thep', 6);
  ['Den_Xanh', 'Den_Vang', 'Den_Do'].forEach((c, i) => b.cyl([x, y, z + 0.16 + i * 0.075], [x, y, z + 0.23 + i * 0.075], 0.032, c, 10))
}
const panel = (b: B, x: number, y: number, z: number, w = 0.34, h = 0.42) => {
  const r = {
    rx: -0.12
  }
  b.cb(x, y, z, w, 0.09, h, 'May_Toi', 0.015, r)
  b.cb(x, y - 0.05, z + 0.07, w * 0.78, 0.012, h * 0.46, 'Man_Hinh', 0, r)
  b.cb(x, y - 0.05, z - 0.13, w * 0.7, 0.012, h * 0.2, 'May_Xam', 0, r)
  b.cyl([x + w * 0.28, y - 0.05, z - 0.17], [x + w * 0.28, y - 0.085, z - 0.17], 0.022, 'Do', 8)
}
const legs = (b: B, W: number, D: number, h: number, m = 'May_Toi') => {
  for (const x of [-1, 1]) for (const y of [-1, 1]) b.box(x * (W / 2 - 0.05) - 0.025, y * (D / 2 - 0.05) - 0.025, 0, x * (W / 2 - 0.05) + 0.025, y * (D / 2 - 0.05) + 0.025, h, m, 0.004)
}

// Mỗi hàm trả về cao độ gắn bảng mã (hoặc không trả về gì cho thiết bị phụ)
const lathe = (b: B, W: number, D: number, a: string, H = 1.72) => {
  const f = -D / 2,
    k = D / 2,
    s = min(0.42, D * 0.3)
  b.box(-W / 2 + 0.04, f + 0.05, 0, W / 2 - 0.04, k - 0.04, 0.16, 'May_Toi', 0.01)
  b.prism([[f, 0.14], [f, 0.88], [f + s, H], [k, H], [k, 0.14]], -W / 2, W / 2, 'May_Trang')
  b.box(-W / 2 - 0.006, f - 0.008, 0.3, W / 2 + 0.006, f + 0.05, 0.42, a, 0.005)
  const an = atan2(H - 0.88, s),
    L = hypot(H - 0.88, s),
    cx = -W * 0.1
  b.with(new Matrix4().makeRotationX(an).setPosition(cx, f + s / 2, (0.88 + H) / 2), () => {
    b.box(-W * 0.3, -L * 0.42, 0, W * 0.3, L * 0.42, 0.035, 'May_Xam', 0.01)
    b.box(-W * 0.22, -L * 0.3, 0.03, W * 0.16, L * 0.28, 0.045, 'Kinh_Cua', 0.005)
    b.box(W * 0.2, -L * 0.3, 0.035, W * 0.225, L * 0.3, 0.075, 'Thep', 0.008)
  })
  b.box(cx - W * 0.3, f - 0.015, 0.5, cx + W * 0.3, f + 0.02, 0.86, 'May_Xam', 0.01)
  panel(b, W * 0.36, f + 0.02, 1.12, min(0.34, W * 0.22))
  lamp(b, W / 2 - 0.1, k - 0.12, H)
  b.box(-W / 2 + 0.08, k - 0.02, 0.5, W / 2 - 0.3, k + 0.03, 1.3, 'May_Toi', 0.01)
  b.box(-W * 0.42, k - 0.34, H, -W * 0.05, k - 0.08, H + 0.12, 'May_Xam', 0.015)
  return H + 0.1
}
export const GEN: Record<Kind, Generator> = {
  lathe: (b, W, D, a) => lathe(b, W, D, a),
  swiss: (b, W, D, a) => lathe(b, W, D, a, 1.6),
  bar(b, W0, D0, a) {
    along(b, W0, D0, (W, D) => {
      for (let i = 0; i < 3; i++) {
        const x = -W / 2 + 0.2 + (W - 0.4) * i / 2
        b.box(x - 0.05, -D * 0.36, 0, x + 0.05, D * 0.36, 0.62, 'May_Toi', 0.01)
        b.box(x - 0.13, -D * 0.45, 0, x + 0.13, D * 0.45, 0.03, 'Cao_Su', 0.005)
      }
      b.box(-W / 2, -D / 2, 0.6, W / 2, D / 2, 0.84, 'May_Trang')
      b.prism([[-D * 0.46, 0.84], [-D * 0.25, 1.08], [D * 0.25, 1.08], [D * 0.46, 0.84]], -W / 2 + 0.03, W / 2 - 0.03, a)
      b.box(-W / 2 + 0.15, -0.03, 1.08, W / 2 - 0.15, 0.03, 1.11, 'Thep', 0.005)
      for (let i = 1; i < 4; i++) {
        const x = -W / 2 + W * i / 4
        b.box(x - 0.012, -D * 0.48, 0.835, x + 0.012, D * 0.48, 1.095, 'May_Toi', 0.003)
      }
    })
  },
  mc(b, W, D, a) {
    const H = 2.05
    const f = -D / 2,
      k = D / 2
    b.box(-W / 2 + 0.04, f + 0.05, 0, W / 2 - 0.04, k - 0.03, 0.15, 'May_Toi', 0.01)
    b.box(-W / 2, f, 0.13, W / 2, k, H, 'May_Trang', 0.035)
    b.box(-W / 2 - 0.006, f - 0.008, H - 0.22, W / 2 + 0.006, k * 0.2, H - 0.1, a, 0.005)
    for (const s of [-1, 1]) {
      const [x0, x1] = s < 0 ? [-W * 0.4, -0.012] : [0.012, W * 0.24]
      b.box(x0, f - 0.035, 0.62, x1, f, 1.76, 'May_Xam', 0.012)
      b.box(x0 + 0.05, f - 0.043, 1, x1 - 0.05, f - 0.03, 1.62, 'Kinh_Cua', 0.004)
      b.box(s < 0 ? x1 - 0.05 : x0 + 0.02, f - 0.07, 0.95, s < 0 ? x1 - 0.02 : x0 + 0.05, f - 0.03, 1.5, 'Thep', 0.006)
    }
    b.box(-W * 0.4, f - 0.02, 0.2, W * 0.24, f, 0.56, 'May_Xam', 0.01)
    panel(b, W * 0.37, f - 0.04, 1.35, min(0.34, W * 0.2))
    lamp(b, W / 2 - 0.12, k - 0.12, H)
    b.box(-W * 0.2, k - min(0.62, D * 0.45), H, W * 0.2, k - 0.06, H + 0.42, 'May_Xam', 0.03)
    b.cyl([0, k - min(0.36, D * 0.27), H + 0.42], [0, k - min(0.36, D * 0.27), H + 0.6], 0.1, 'May_Toi', 14)
    b.tube([[W * 0.12, k - 0.12, H + 0.38], [W * 0.32, k - 0.12, H + 0.38], [W * 0.32, k - 0.12, H]], 0.03, 'Cao_Su')
    return H + 0.52
  },
  edm(b, W, D, a) {
    const f = -D / 2,
      k = D / 2
    b.box(-W / 2, f, 0.05, W / 2, k, 0.72, 'May_Trang', 0.025)
    b.box(-W / 2 - 0.004, f - 0.006, 0.56, W / 2 + 0.004, f + 0.03, 0.64, a, 0.004)
    b.box(-W * 0.42, f + 0.05, 0.72, W * 0.42, k - D * 0.36, 0.98, 'Kinh', 0.01)
    b.box(-W * 0.25, f + 0.12, 0.72, W * 0.25, k - D * 0.42, 0.82, 'Thep_Toi', 0.01)
    b.box(-W * 0.3, k - D * 0.32, 0.7, W * 0.3, k, 1.72, 'May_Trang', 0.03)
    b.box(-W * 0.17, f + D * 0.25, 1.2, W * 0.17, k - D * 0.3, 1.62, a, 0.03)
    b.cyl([0, f + D * 0.38, 0.86], [0, f + D * 0.38, 1.2], 0.028, 'Thep', 10)
    panel(b, W * 0.36, f + 0.02, 1.2, min(0.28, W * 0.3), 0.34)
    lamp(b, -W * 0.2, k - 0.08, 1.72)
    return 1.73
  },
  wedm(b, W, D, a) {
    const f = -D / 2,
      k = D / 2
    b.box(-W / 2, f + 0.1, 0.05, W / 2, k, 0.85, 'May_Trang', 0.03)
    b.box(-W * 0.45, f + 0.02, 0.6, W * 0.25, f + D * 0.62, 1.18, 'May_Xam', 0.025)
    b.box(-W * 0.38, f, 0.82, W * 0.18, f + 0.03, 1.1, 'Kinh_Cua', 0.005)
    b.box(-W * 0.4, f + D * 0.08, 1.18, W * 0.2, f + D * 0.56, 1.2, 'Kinh', 0.003)
    b.box(-W * 0.32, k - D * 0.36, 0.8, W * 0.12, k - 0.02, 2, 'May_Trang', 0.03)
    b.box(-W * 0.2, f + D * 0.3, 1.5, 0, k - D * 0.3, 1.9, a, 0.03)
    b.cyl([-W * 0.1, f + D * 0.38, 1.2], [-W * 0.1, f + D * 0.38, 1.5], 0.03, 'Thep', 10)
    b.box(W * 0.28, f + 0.12, 0.8, W * 0.48, k - 0.04, 1.75, 'May_Trang', 0.025)
    panel(b, W * 0.38, f + 0.08, 1.3)
    lamp(b, W * 0.44, k - 0.1, 1.75)
    return 2
  },
  gdrill(b, W, D, a) {
    const f = -D / 2,
      k = D / 2
    b.box(-W / 2, f, 0.05, W / 2, k, 0.72, 'May_Trang', 0.025)
    b.box(-W / 2, f + 0.04, 0.72, -W * 0.22, k - 0.04, 1.42, a, 0.03)
    b.box(-W * 0.22, f + 0.1, 0.72, W * 0.36, k - 0.1, 1.12, 'Kinh', 0.01)
    b.cyl([-W * 0.22, 0, 0.92], [W * 0.36, 0, 0.92], 0.03, 'Thep', 10)
    for (let i = 0; i < 3; i++) b.box(-W * 0.05 + i * W * 0.14, -0.1, 0.72, -W * 0.02 + i * W * 0.14, 0.1, 1, 'Thep_Toi', 0.008)
    b.box(W * 0.36, f + 0.03, 0.72, W / 2, k - 0.03, 1.3, 'May_Trang', 0.025)
    b.cyl([-W / 2 - 0.1, 0, 1.05], [-W / 2, 0, 1.05], 0.12, 'May_Toi', 14)
    panel(b, -W * 0.36, f, 1.2, 0.26, 0.3)
    lamp(b, -W * 0.45, k - 0.1, 1.42)
    return 1.43
  },
  grind(b, W, D, a) {
    const f = -D / 2,
      k = D / 2,
      r = min(0.36, D * 0.3)
    b.box(-W / 2 + 0.02, f + 0.04, 0, W / 2 - 0.02, k, 0.78, 'May_Trang', 0.03)
    b.box(-W / 2 + 0.01, f + 0.03, 0.6, W / 2 - 0.01, f + 0.07, 0.7, a, 0.004)
    for (const [x, s, m] of [[-W * 0.17, 1, a], [W * 0.16, 0.78, 'May_Trang']] as const) {
      b.cyl([x - W * 0.12, k - D * 0.42, 1.08], [x + W * 0.12, k - D * 0.42, 1.08], r * s + 0.07, m, 24, {
        bev: 0.025
      })
      b.cyl([x + W * 0.1, k - D * 0.42, 1.08], [x + W * 0.125, k - D * 0.42, 1.08], r * s * 0.5, 'Thep', 18)
    }
    b.box(-W * 0.32, k - D * 0.32, 0.76, W * 0.32, k - 0.02, 1.42, 'May_Trang', 0.03)
    b.box(-W * 0.08, f + 0.06, 0.78, W * 0.04, f + D * 0.32, 0.92, 'Thep', 0.01)
    b.box(W * 0.34, f + 0.06, 0.76, W * 0.49, k - 0.06, 1.56, 'May_Trang', 0.025)
    panel(b, W * 0.415, f + 0.02, 1.28, min(0.3, W * 0.14), 0.36)
    b.tube([[-W * 0.44, f + 0.12, 0.78], [-W * 0.44, f + 0.12, 1.62], [-W * 0.08, k - D * 0.4, 1.62], [-W * 0.08, k - D * 0.4, 1.44]], 0.03, 'Vang_AT')
    lamp(b, W * 0.44, k - 0.12, 1.56)
    return 1.58
  },
  sgrind(b, W, D, a) {
    const f = -D / 2,
      k = D / 2,
      c = min(0.34 * W, 0.55),
      q = min(0.23, D * 0.2)
    b.box(-W * 0.3, f + 0.06, 0, W * 0.3, k - 0.02, 0.62, 'May_Trang', 0.03)
    b.box(-W * 0.46, f + D * 0.16, 0.62, W * 0.46, f + D * 0.52, 0.72, 'May_Xam', 0.015)
    b.box(-W * 0.4, f + D * 0.2, 0.72, W * 0.4, f + D * 0.48, 0.8, 'Thep', 0.01)
    for (const s of [-1, 1]) b.box(s * W * 0.45 - W * 0.01, f + D * 0.14, 0.72, s * W * 0.45 + W * 0.01, f + D * 0.54, 0.98, 'Kinh', 0.003)
    b.box(-c * 0.72, k - D * 0.36, 0.55, c * 0.72, k - 0.02, 1.78, 'May_Trang', 0.035)
    b.box(-c * 0.52, f + D * 0.2, 1.2, c * 0.52, k - D * 0.3, 1.55, a, 0.035)
    b.cyl([0, f + D * 0.13, 1.08], [0, f + D * 0.24, 1.08], min(0.2, D * 0.17), 'Thep_Toi', 22)
    b.box(-q, f + D * 0.12, 1.08, q, f + D * 0.25, 1.34, 'May_Toi')
    for (const x of [-W * 0.16, W * 0.1]) {
      b.cyl([x, f + 0.07, 0.42], [x, f + 0.01, 0.42], 0.1, 'Thep', 14)
      b.cyl([x + 0.06, f + 0.02, 0.46], [x + 0.06, f - 0.05, 0.46], 0.014, 'May_Toi', 6)
    }
    b.box(W * 0.31, k - D * 0.34, 0, W * 0.46, k - 0.03, 1.35, 'May_Trang')
    panel(b, W * 0.385, k - D * 0.37, 1.1, min(0.28, W * 0.14), 0.32)
    lamp(b, -c * 0.4, k - 0.1, 1.78)
    return 1.79
  },
  cgrind(b, W, D, a) {
    const f = -D / 2,
      k = D / 2
    b.box(-W / 2 + 0.02, f + 0.03, 0, W / 2 - 0.02, k - D * 0.08, 0.72, 'May_Trang', 0.03)
    b.box(-W / 2, f + D * 0.08, 0.72, W / 2, f + D * 0.36, 0.84, 'Thep_Toi', 0.012)
    b.box(-W * 0.42, f + D * 0.1, 0.84, -W * 0.24, f + D * 0.34, 1.18, a, 0.025)
    b.box(W * 0.2, f + D * 0.12, 0.84, W * 0.32, f + D * 0.32, 1.12, a, 0.025)
    b.cyl([-W * 0.24, f + D * 0.22, 1.02], [W * 0.2, f + D * 0.22, 1.02], 0.04, 'Thep', 14)
    b.box(-W * 0.18, k - D * 0.52, 0.7, W * 0.24, k - D * 0.08, 1.38, 'May_Trang', 0.035)
    b.cyl([-W * 0.02, k - D * 0.46, 1.05], [W * 0.08, k - D * 0.46, 1.05], min(0.32, D * 0.18), 'May_Toi', 26, {
      bev: 0.02
    })
    b.box(-W / 2 + 0.01, f, 0.2, W / 2 - 0.01, f + 0.05, 0.62, 'May_Xam', 0.012)
    b.box(-W / 2 + 0.01, f - 0.006, 0.5, W / 2 - 0.01, f + 0.03, 0.57, a, 0.003)
    b.box(-W / 2, k - D * 0.42, 0, -W * 0.24, k, 1.62, 'May_Trang', 0.025)
    b.box(W * 0.3, k - D * 0.4, 0, W / 2, k, 1.05, 'Xanh_May')
    panel(b, W * 0.42, f + 0.06, 1.18)
    lamp(b, -W * 0.4, k - 0.12, 1.62)
    return 1.63
  },
  hone(b, W, D, a) {
    const f = -D / 2,
      k = D / 2
    b.box(-W / 2 + 0.03, f + 0.05, 0, W / 2 - 0.03, k - 0.02, 0.82, 'May_Trang', 0.025)
    b.box(-W / 2, f + 0.02, 0.8, W / 2, k, 0.88, a, 0.012)
    b.box(-W * 0.38, k - D * 0.45, 0.86, W * 0.38, k - D * 0.08, 1.4, 'May_Trang', 0.03)
    b.cyl([0, k - D * 0.45, 1.12], [0, f + D * 0.2, 1.12], 0.03, 'Thep', 12)
    b.cyl([0, k - D * 0.47, 1.12], [0, k - D * 0.42, 1.12], 0.11, 'Thep_Toi', 18)
    b.box(-W * 0.3, f + D * 0.12, 0.88, W * 0.3, f + D * 0.4, 0.94, 'Thep_Toi', 0.008)
    b.cyl([-W * 0.2, k - D * 0.2, 0.88], [-W * 0.2, k - D * 0.2, 1.0], 0.05, 'May_Toi', 10)
    panel(b, W * 0.28, f + D * 0.3, 1.12, min(0.24, W * 0.34), 0.28)
    lamp(b, W * 0.3, k - 0.12, 1.4)
    return 1.41
  },
  mill(b, W, D, a) {
    const f = -D / 2,
      k = D / 2,
      c = min(0.62, W * 0.34)
    b.box(-c * 0.7, f + D * 0.3, 0, c * 0.7, k - 0.02, 0.3, a, 0.03)
    b.box(-c * 0.5, k - D * 0.42, 0.28, c * 0.5, k - 0.04, 1.75, a, 0.05)
    b.box(-c * 0.42, f + D * 0.28, 0.3, c * 0.42, k - D * 0.42, 0.82, a, 0.03)
    b.box(-W * 0.46, f + D * 0.22, 0.84, W * 0.46, f + D * 0.52, 0.96, 'Thep', 0.012)
    b.box(-c * 0.8, f + D * 0.24, 0.8, c * 0.8, f + D * 0.5, 0.85, 'Thep_Toi', 0.008)
    for (const s of [-1, 1]) {
      b.cyl([s * W * 0.46, f + D * 0.37, 0.9], [s * W * 0.495, f + D * 0.37, 0.9], 0.1, 'Thep', 16)
      b.box(s * W * 0.3 - 0.06, f + D * 0.2, 0.9, s * W * 0.3 + 0.06, f + D * 0.23, 0.97, 'May_Toi', 0.004)
    }
    b.box(-c * 0.36, f + D * 0.22, 1.5, c * 0.36, k - D * 0.1, 1.86, a, 0.04)
    b.cyl([0, f + D * 0.36, 1.15], [0, f + D * 0.36, 1.55], 0.09, 'Thep', 18)
    b.cyl([0, f + D * 0.36, 1.02], [0, f + D * 0.36, 1.16], 0.035, 'Thep_Toi', 12)
    b.cyl([0, f + D * 0.36, 1.84], [0, f + D * 0.36, 2.1], 0.13, 'May_Toi', 18, {
      bev: 0.02
    })
    b.cyl([c * 0.34, f + D * 0.3, 1.6], [c * 0.5, f + D * 0.24, 1.5], 0.012, 'May_Toi', 6)
    panel(b, c * 0.85, f + D * 0.3, 1.3, 0.28, 0.34)
    return 2.11
  },
  cutoff(b, W, D, a) {
    b.box(-W / 2, -D / 2, 0, W / 2, D / 2, 0.7, 'Xanh_May', 0.025)
    b.cyl([-0.05, 0, 1], [0.05, 0, 1], min(0.3, D * 0.34), 'May_Toi', 22)
    b.box(-0.09, -0.05, 1, 0.09, D * 0.35, 1.3, a, 0.03)
    b.cyl([0, D * 0.3, 1.1], [0, D * 0.45, 1.1], 0.1, 'May_Xam', 12)
    b.box(-W * 0.45, -D * 0.2, 0.7, -W * 0.15, D * 0.2, 0.78, 'Thep', 0.008)
    lamp(b, W * 0.4, D * 0.35, 0.7)
    return 1.32
  },
  jag(b, W, D, a) {
    const f = -D / 2,
      k = D / 2
    b.box(-W / 2, f, 0.04, W / 2, k, 0.95, 'May_Trang', 0.03)
    b.prism([[f, 0.95], [f + 0.16, 1.42], [k, 1.42], [k, 0.95]], -W / 2, W / 2, 'May_Trang')
    b.box(-W * 0.34, f - 0.012, 0.3, W * 0.34, f + 0.01, 0.8, 'May_Xam', 0.008)
    b.box(-W / 2 - 0.004, f - 0.006, 0.86, W / 2 + 0.004, f + 0.04, 0.93, a, 0.003)
    b.cb(0, f + 0.068, 1.18, W * 0.6, 0.012, 0.3, 'Kinh_Cua', 0, {
      rx: -0.33
    })
    lamp(b, W * 0.36, k - 0.08, 1.42)
    return 1.43
  },
  furnace(b, W, D, a) {
    const f = -D / 2,
      k = D / 2,
      r = min(W * 0.46, 0.68),
      z = 1.18,
      y0 = f + D * 0.16,
      y1 = k - D * 0.14
    b.box(-W * 0.45, f + D * 0.1, 0, W * 0.45, k - D * 0.05, 0.14, 'May_Toi', 0.015)
    for (const y of [y0 + 0.25, y1 - 0.35]) b.box(-r * 0.85, y - 0.08, 0.12, r * 0.85, y + 0.08, z - r * 0.55, 'May_Xam')
    b.cyl([0, y0, z], [0, y1, z], r, 'May_Trang', 40)
    for (const y of [y0 + 0.02, y0 + (y1 - y0) * 0.33, y0 + (y1 - y0) * 0.66, y1 - 0.06]) b.cyl([0, y - 0.035, z], [0, y + 0.035, z], r + 0.06, a, 40, {
      bev: 0.012
    })
    b.dome([0, y0 - 0.01, z], r, 'May_Xam', [0, -1, 0], 0.42, 40, 6)
    b.dome([0, y1, z], r * 0.98, 'May_Trang', [0, 1, 0], 0.42, 40, 6)
    for (let i = 0; i < 14; i++) {
      const t = 2 * PI * i / 14,
        x = (r + 0.03) * cos(t),
        q = z + (r + 0.03) * sin(t)
      b.cyl([x, y0 - 0.05, q], [x, y0 + 0.08, q], 0.022, 'Thep', 6)
    }
    b.cyl([0, f + D * 0.05, z], [0, f + D * 0.09, z], 0.05, 'Thep', 12)
    b.cyl([0, y1 + 0.18, z], [0, k, z], 0.24, 'May_Toi', 20, {
      bev: 0.02
    });
    [-0.24, 0, 0.24].forEach((x, i) => {
      const y = (y0 + y1) / 2 + i * 0.28 - 0.2
      b.cyl([x * W, y, z + r * 0.85], [x * W, y, z + r + 0.24], 0.07, 'Thep', 14)
      b.cyl([x * W, y, z + r + 0.22], [x * W, y, z + r + 0.26], 0.1, 'Thep_Toi', 14)
    })
    b.tube([[-r - 0.12, y0 + 0.2, 0.3], [-r - 0.12, y0 + 0.2, z + r * 0.7], [-r - 0.12, y1 - 0.2, z + r * 0.7], [-r - 0.12, y1 - 0.2, 0.3]], 0.045, 'Xanh_May', 10)
    b.tube([[r + 0.1, y0 + 0.3, 0.2], [r + 0.1, y0 + 0.3, z + 0.2], [r + 0.1, y1 - 0.4, z + 0.2]], 0.035, 'Do', 10)
    lamp(b, r * 0.5, y1 - 0.2, z + r * 0.8)
    return z + r + 0.28
  },
  thermal(b, W, D, a) {
    // lò giếng đứng trong khung thép, có băng nạp phía trước
    const f = -D / 2,
      k = D / 2,
      fd = min(D * 0.62, W * 1.1),
      y0 = k - fd,
      H = 3,
      r = min(W, fd) * 0.3,
      cy = y0 + fd * 0.45
    b.box(-W / 2, y0, 0, W / 2, k, 0.1, 'May_Toi', 0.015)
    for (const x of [-1, 1]) for (const y of [y0 + 0.07, k - 0.07]) b.box(x * (W / 2 - 0.07) - 0.06, y - 0.06, 0.08, x * (W / 2 - 0.07) + 0.06, y + 0.06, H, a, 0.012)
    for (const z of [1.5, H - 0.06]) {
      for (const x of [-1, 1]) b.box(x * (W / 2 - 0.07) - 0.04, y0 + 0.07, z - 0.05, x * (W / 2 - 0.07) + 0.04, k - 0.07, z + 0.05, a, 0.01)
      for (const y of [y0 + 0.07, k - 0.07]) b.box(-W / 2 + 0.07, y - 0.04, z - 0.05, W / 2 - 0.07, y + 0.04, z + 0.05, a, 0.01)
    }
    b.cyl([0, cy, 0.1], [0, cy, 1.75], r, 'May_Trang', 40, {
      bev: 0.03
    })
    for (const z of [0.5, 1.05, 1.62]) b.cyl([0, cy, z], [0, cy, z + 0.07], r + 0.05, a, 40, {
      bev: 0.012
    })
    b.dome([0, cy, 1.74], r * 0.97, 'May_Xam', [0, 0, 1], 0.36, 40, 6)
    b.cyl([0, cy, 1.95], [0, cy, 2.35], 0.16, 'Thep', 20)
    b.cyl([0, cy, 2.33], [0, cy, 2.6], 0.22, 'May_Toi', 22, {
      bev: 0.02
    })
    b.tube([[r * 0.7, cy, 1.8], [r * 0.7, cy, 2.5], [W / 2 - 0.25, k - 0.3, 2.5], [W / 2 - 0.25, k - 0.3, 0.1]], 0.055, 'Thep', 10)
    b.tube([[-r * 0.7, cy, 1.8], [-r * 0.7, cy, 2.2], [-W / 2 + 0.25, k - 0.35, 2.2], [-W / 2 + 0.25, k - 0.35, 0.1]], 0.04, 'Do', 10)
    b.box(-W / 2 + 0.12, k - 0.5, 0.1, -W / 2 + 0.6, k - 0.12, 1.6, 'May_Trang')
    const L = y0 - f
    if (L > 0.4) {
      const w = min(0.55, W * 0.24)
      for (const x of [-w, w]) b.box(x - 0.03, f, 0.62, x + 0.03, y0 + 0.1, 0.76, a, 0.008)
      const n = max(3, round(L / 0.16))
      for (let i = 0; i < n; i++) {
        const y = f + (i + 0.5) * L / n
        b.cyl([-w, y, 0.72], [w, y, 0.72], 0.035, 'Thep', 10, {
          cap: false
        })
      }
      for (const x of [-w, w]) for (const y of [f + 0.06, y0 - 0.1]) b.box(x - 0.03, y - 0.03, 0, x + 0.03, y + 0.03, 0.64, 'May_Toi', 0.005)
    }
    panel(b, W * 0.4, y0 - 0.02, 1.35)
    lamp(b, W / 2 - 0.1, y0 + 0.1, H)
    return H + 0.02
  },
  vessel(b, W, D, a) {
    const r = min(W, D) * 0.3
    b.box(-W * 0.46, -D * 0.46, 0, W * 0.46, D * 0.46, 0.1, 'Thep_Toi', 0.015)
    for (let i = 0; i < 4; i++) {
      const t = PI / 4 + i * PI / 2
      b.box(r * 0.8 * cos(t) - 0.08, r * 0.8 * sin(t) - 0.08, 0.1, r * 0.8 * cos(t) + 0.08, r * 0.8 * sin(t) + 0.08, 0.6, 'May_Toi', 0.01)
    }
    b.cyl([0, 0, 0.55], [0, 0, 2.2], r, 'May_Trang', 44, {
      bev: 0.02
    })
    for (const z of [0.75, 1.35, 1.95]) b.cyl([0, 0, z], [0, 0, z + 0.08], r + 0.06, a, 44, {
      bev: 0.012
    })
    b.dome([0, 0, 2.19], r, 'May_Xam', [0, 0, 1], 0.4, 44, 7)
    b.cyl([0, 0, 2.5], [0, 0, 2.95], 0.2, 'May_Toi', 22, {
      bev: 0.02
    })
    b.tube([[-r * 0.5, r * 0.4, 2.3], [-r * 0.5, r * 0.4, 2.8], [-r * 0.5, D * 0.4, 2.8], [W * 0.36, D * 0.4, 2.8], [W * 0.36, D * 0.4, 0.4]], 0.09, 'Thep', 12)
    b.cyl([-W * 0.36, D * 0.3, 0.1], [-W * 0.36, D * 0.3, 1.5], 0.28, a, 24, {
      bev: 0.03
    })
    b.cyl([W * 0.36, -D * 0.36, 0.1], [W * 0.36, -D * 0.36, 1.3], 0.26, 'Xanh_May', 24, {
      bev: 0.03
    })
    b.box(-W * 0.44, -D * 0.44, 0.1, -W * 0.2, -D * 0.26, 1.6, 'May_Trang')
    panel(b, -W * 0.32, -D * 0.46, 1.2)
    lamp(b, r * 0.6, -r * 0.5, 2.35)
    return 3
  },
  pump(b, W, D, a) {
    b.box(-W / 2, -D / 2, 0, W / 2, D / 2, 0.12, 'May_Toi', 0.015)
    b.cyl([-W * 0.1, -D * 0.22, 0.45], [W * 0.4, -D * 0.22, 0.45], 0.24, a, 20, {
      bev: 0.03
    })
    b.cyl([-W * 0.42, -D * 0.22, 0.45], [-W * 0.1, -D * 0.22, 0.45], 0.16, 'May_Xam', 16)
    b.box(-W * 0.3, -D * 0.35, 0.1, W * 0.3, -D * 0.08, 0.25, 'May_Toi', 0.01)
    const r = min(W, D) * 0.27
    b.cyl([0, D * 0.24, 0.12], [0, D * 0.24, 1.15], r, 'May_Trang', 22, {
      bev: 0.03
    })
    b.dome([0, D * 0.24, 1.13], r * 0.95, 'May_Trang', [0, 0, 1], 0.4)
    b.tube([[W * 0.15, -D * 0.22, 0.65], [W * 0.15, -D * 0.22, 1.35], [0, D * 0.24, 1.35], [0, D * 0.24, 1.2]], 0.05, 'Thep')
  },
  washer(b, W, D, a) {
    const f = -D / 2,
      k = D / 2,
      H = 2.15,
      n = max(2, round(W / 0.78))
    b.box(-W / 2, f, 0.08, W / 2, k, H, 'May_Trang', 0.04)
    b.box(-W / 2 - 0.006, f - 0.008, H - 0.3, W / 2 + 0.006, f + 0.04, H - 0.14, a, 0.004)
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + 0.08 + (W - 0.16) * i / n,
        w = (W - 0.16) / n - 0.04
      b.box(x, f - 0.03, 0.22, x + w, f, 1.75, 'May_Xam', 0.012)
      b.box(x + w - 0.07, f - 0.06, 0.9, x + w - 0.04, f - 0.02, 1.15, 'Thep', 0.006)
      if (i % 2) b.box(x + 0.12, f - 0.036, 1.15, x + 0.5, f - 0.02, 1.55, 'Kinh_Cua', 0.004)
    }
    for (const x of W > 3 ? [-W * 0.3, -W * 0.05, W * 0.22] : [0]) b.cyl([x, k * 0.45, H], [x, k * 0.45, H + 0.36], min(0.26, D * 0.16), 'Thep', 22, {
      bev: 0.03
    })
    b.tube([[-W * 0.4, k - 0.3, H], [-W * 0.4, k - 0.3, H + 0.45], [W * 0.4, k - 0.3, H + 0.45], [W * 0.4, k - 0.3, H]], 0.06, 'Xanh_May', 10)
    panel(b, W * 0.44, f - 0.08, 1.3, min(0.34, W * 0.2))
    lamp(b, W / 2 - 0.15, f + 0.15, H)
    return H + 0.42
  },
  anneal(b, W, D, a) {
    const f = -D / 2,
      k = D / 2
    b.box(-W / 2, f, 0.05, W / 2, k, 0.62, 'May_Toi')
    b.box(-W / 2, f + 0.03, 0.6, W / 2, k - 0.03, 1.75, 'May_Trang', 0.04)
    b.box(-W / 2 - 0.006, f + 0.02, 1.42, W / 2 + 0.006, f + 0.06, 1.54, a, 0.004)
    for (const s of [-1, 1]) b.box(s * W / 2 - 0.05, -0.28, 0.78, s * W / 2 + 0.05, 0.28, 1.15, 'Cao_Su', 0.01)
    for (let i = 0; i < 3; i++) {
      const x = -W * 0.33 + i * W * 0.33
      b.box(x - W * 0.13, f, 0.75, x + W * 0.13, f + 0.04, 1.35, 'May_Xam', 0.012)
    }
    for (const x of [-W * 0.25, W * 0.25]) {
      b.cyl([x, k * 0.4, 1.74], [x, k * 0.4, 2.35], 0.11, 'Thep', 18)
      b.cyl([x, k * 0.4, 2.35], [x, k * 0.4, 2.42], 0.17, 'Thep_Toi', 18, {
        r2: 0.06
      })
    }
    lamp(b, W * 0.42, k - 0.15, 1.75)
    return 1.76
  },
  conv(b, W0, D0, a) {
    along(b, W0, D0, (W, D) => {
      for (const y of [-D / 2, D / 2 - 0.05]) b.box(-W / 2, y, 0.66, W / 2, y + 0.05, 0.8, a, 0.008)
      const n = max(4, W / 0.14 | 0),
        m = max(2, (W / 1.1 | 0) + 1)
      for (let i = 0; i < n; i++) {
        const x = -W / 2 + (i + 0.5) * W / n
        b.cyl([x, -D / 2 + 0.05, 0.76], [x, D / 2 - 0.05, 0.76], 0.035, 'Thep', 10, {
          cap: false
        })
      }
      for (let i = 0; i < m; i++) {
        const x = -W / 2 + 0.08 + (W - 0.16) * i / (m - 1)
        for (const y of [-D / 2 + 0.03, D / 2 - 0.03]) b.box(x - 0.03, y - 0.025, 0, x + 0.03, y + 0.025, 0.68, 'May_Toi', 0.005)
      }
    })
  },
  press(b, W, D, a) {
    const f = -D / 2,
      k = D / 2,
      H = 2.45,
      w = min(W * 0.62, 2.2),
      L = W / 2 - w / 2
    b.box(-w / 2, f + 0.05, 0, w / 2, k - 0.05, 0.7, 'May_Toi', 0.035)
    for (const s of [-1, 1]) b.box(s < 0 ? -w / 2 : w / 2 - 0.3, f + 0.15, 0.6, s < 0 ? -w / 2 + 0.3 : w / 2, k - 0.12, 1.85, a, 0.03)
    b.box(-w / 2 - 0.04, f + 0.1, 1.75, w / 2 + 0.04, k - 0.08, H, a, 0.05)
    b.box(-w * 0.26, f + 0.2, 1.2, w * 0.26, k - 0.3, 1.78, 'Thep_Toi')
    b.box(-w * 0.24, f + 0.22, 0.7, w * 0.24, k - 0.32, 0.86, 'Thep', 0.015)
    b.box(-w * 0.3, f + 0.13, 0.66, w * 0.3, f + 0.16, 1.6, 'Kinh', 0.003)
    b.cyl([-w * 0.3, k - 0.1, 2.05], [-w * 0.3, k + 0.02, 2.05], min(0.42, D * 0.32), 'May_Toi', 28, {
      bev: 0.02
    })
    if (L > 0.3) {
      b.box(w / 2 + 0.06, f + 0.2, 0, W / 2, k - 0.2, 1.1, 'May_Trang', 0.03)
      b.box(-W / 2, f + 0.25, 0.55, -w / 2 - 0.05, f + 0.75, 0.68, 'Thep', 0.012)
      for (const x of [-W / 2 + 0.08, -w / 2 - 0.15]) b.box(x - 0.03, f + 0.45, 0, x + 0.03, f + 0.55, 0.56, 'May_Toi', 0.006)
      b.cyl([-W / 2 + 0.35, k - 0.35, 0], [-W / 2 + 0.35, k - 0.35, 0.95], 0.24, 'Nhua_Xanh', 20, {
        bev: 0.02
      })
    }
    b.box(-w * 0.42, f + 0.085, 1.95, w * 0.42, f + 0.11, 2.2, 'Vang_AT', 0.004)
    lamp(b, w * 0.4, k - 0.2, H)
    return H + 0.01
  },
  cpress(b, W, D, a) {
    const f = -D / 2,
      k = D / 2
    b.box(-W * 0.4, f + 0.02, 0, W * 0.4, k, 0.75, a, 0.03)
    b.box(-W * 0.4, k - D * 0.42, 0.7, W * 0.4, k, 1.8, a, 0.03)
    b.box(-W * 0.4, f + D * 0.1, 1.6, W * 0.4, k, 2.35, a, 0.04)
    b.box(-W * 0.22, f + D * 0.16, 1.15, W * 0.22, f + D * 0.46, 1.62, 'Thep_Toi')
    b.box(-W * 0.32, f + D * 0.08, 0.75, W * 0.32, f + D * 0.52, 0.86, 'Thep', 0.012)
    b.cyl([W * 0.4, k - D * 0.35, 2], [W * 0.5, k - D * 0.35, 2], min(0.36, D * 0.28), 'May_Toi', 26)
    b.box(-W * 0.3, f + D * 0.085, 1.95, W * 0.3, f + D * 0.1, 2.15, 'Vang_AT', 0.003)
    panel(b, -W * 0.32, f, 1.2, 0.24, 0.3)
    lamp(b, -W * 0.3, k - 0.12, 2.35)
    return 2.36
  },
  upset(b, W, D, a) {
    const f = -D / 2,
      k = D / 2
    b.box(-W / 2, f, 0.05, W / 2, k, 0.8, 'May_Trang', 0.03)
    b.box(-W * 0.48, f + 0.08, 0.8, -W * 0.05, k - 0.06, 1.6, 'May_Trang', 0.035)
    b.box(-W * 0.4, f + 0.06, 1, -W * 0.12, f + 0.09, 1.45, 'Kinh_Cua', 0.004)
    b.box(-W * 0.02, f + 0.2, 0.8, W * 0.44, k - 0.3, 1.2, a, 0.035)
    b.cyl([W * 0.44, 0, 1], [W * 0.5, 0, 1], 0.17, 'Thep_Toi', 18)
    b.box(-W / 2 - 0.005, f - 0.006, 0.6, W / 2 + 0.005, f + 0.03, 0.7, a, 0.003)
    panel(b, W * 0.36, f + 0.02, 1.32, 0.28, 0.34)
    b.tube([[W * 0.1, k - 0.1, 0.8], [W * 0.1, k - 0.1, 1.75], [-W * 0.2, k - 0.1, 1.75], [-W * 0.2, k - 0.1, 1.6]], 0.04, 'Do')
    lamp(b, -W * 0.4, k - 0.15, 1.6)
    return 1.62
  },
  turnt(b, W, D, a) {
    const r = min(W, D) * 0.4
    b.box(-W / 2, -D / 2, 0, W / 2, D / 2, 0.1, 'Thep_Toi')
    b.cyl([0, 0, 0.1], [0, 0, 0.42], r, 'May_Toi', 36, {
      bev: 0.02
    })
    b.cyl([0, 0, 0.42], [0, 0, 0.5], r * 0.96, a, 36, {
      bev: 0.015
    })
    b.cyl([0, 0, 0.5], [0, 0, 1.15], 0.12, 'Thep', 18)
    for (let i = 0; i < 6; i++) {
      const x = r * 0.62 * cos(PI * i / 3),
        y = r * 0.62 * sin(PI * i / 3)
      b.cyl([x, y, 0.5], [x, y, 0.78], r * 0.2, 'Thep_Toi', 16, {
        bev: 0.01
      })
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) b.cyl([x * W * 0.48, y * D * 0.48, 0], [x * W * 0.48, y * D * 0.48, 1], 0.03, 'Vang_AT', 8)
    for (const y of [-1, 1]) b.cyl([-W * 0.48, y * D * 0.48, 0.95], [W * 0.48, y * D * 0.48, 0.95], 0.022, 'Vang_AT', 8)
  },
  bowl(b, W, D, a) {
    const r = min(W, D) * 0.42
    b.box(-W / 2, -D / 2, 0, W / 2, D / 2, 0.62, 'May_Trang', 0.025)
    b.cyl([0, 0, 0.62], [0, 0, 0.74], r * 0.6, 'May_Toi', 26)
    b.cyl([0, 0, 0.74], [0, 0, 1.0], r * 0.82, 'Thep', 32, {
      r2: r,
      bev: 0.01
    })
    b.cyl([0, 0, 0.98], [0, 0, 1.02], r * 0.86, 'Thep_Toi', 32)
    b.cyl([0, 0, 1.0], [0, 0, 1.12], r * 0.2, a, 18, {
      r2: 0.02
    })
  },
  temper(b, W, D, a) {
    const f = -D / 2,
      k = D / 2
    b.box(-W * 0.5, f, 0.1, W * 0.3, k, 1.75, 'May_Trang', 0.035)
    b.box(-W * 0.43, f - 0.045, 0.7, W * 0.23, f, 1.55, a, 0.025)
    b.box(-W * 0.3, f - 0.075, 1.05, W * 0.1, f - 0.04, 1.09, 'Thep', 0.008)
    b.box(-W * 0.43, f - 0.01, 0.2, W * 0.23, f, 0.6, 'May_Xam', 0.01)
    b.box(W * 0.31, f + 0.12, 0, W * 0.5, k - 0.1, 1.45, 'May_Trang')
    b.cb(W * 0.405, f + 0.115, 1.15, W * 0.13, 0.012, 0.18, 'Man_Hinh', 0)
    b.cyl([-W * 0.1, 0, 1.74], [-W * 0.1, 0, 2], 0.12, 'May_Toi', 18)
    lamp(b, W * 0.2, k - 0.1, 1.75)
    return 2
  },
  db(b, W, D) {
    const H = 1.65,
      n = max(1, round(W / 0.65))
    b.box(-W / 2, -D / 2, 0, W / 2, D / 2, 0.09, 'May_Toi', 0.006)
    b.box(-W / 2, -D / 2, 0.08, W / 2, D / 2, H, 'May_Xam', 0.018)
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + 0.03 + (W - 0.06) * i / n,
        w = (W - 0.06) / n - 0.02
      b.box(x, -D / 2 - 0.014, 0.14, x + w, -D / 2 + 0.005, H - 0.07, 'May_Trang', 0.006)
      b.box(x + w - 0.06, -D / 2 - 0.03, 0.8, x + w - 0.035, -D / 2 - 0.01, 0.98, 'May_Toi', 0.004)
    }
    b.cb(n === 1 ? 0 : -W / 2 + 0.03 + (W - 0.06) / n / 2, -D / 2 - 0.016, 1.35, 0.13, 0.006, 0.13, 'Vang_AT', 0, {
      ry: PI / 4
    })
  },
  cab(b, W, D, a) {
    const H = 1.75,
      n = max(2, round(W / 0.45))
    b.box(-W / 2, -D / 2, 0.05, W / 2, D / 2, H, a, 0.015)
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + 0.02 + (W - 0.04) * i / n,
        w = (W - 0.04) / n - 0.012
      b.box(x, -D / 2 - 0.012, 0.1, x + w, -D / 2 + 0.004, H - 0.05, 'May_Xam', 0.005)
      b.box(x + w - 0.05, -D / 2 - 0.028, 0.85, x + w - 0.03, -D / 2 - 0.01, 1.05, 'May_Toi', 0.003)
    }
  },
  tank(b, W, D) {
    const H = 0.62
    b.box(-W / 2, -D / 2, 0.05, W / 2, D / 2, H, 'Xanh_May')
    b.box(-W * 0.44, -D * 0.42, H, W * 0.44, D * 0.42, H + 0.015, 'Thep_Toi', 0.003)
    b.cyl([W * 0.24, D * 0.15, H], [W * 0.24, D * 0.15, H + 0.34], min(0.09, W * 0.16, D * 0.16), 'May_Toi', 14, {
      bev: 0.012
    })
    b.tube([[W * 0.24, D * 0.15, H + 0.2], [-W * 0.1, D * 0.15, H + 0.2], [-W * 0.1, D * 0.15, H]], 0.022, 'Thep')
    for (const x of [-1, 1]) for (const y of [-1, 1]) b.cyl([x * W * 0.42, y * D * 0.4, 0], [x * W * 0.42, y * D * 0.4, 0.07], 0.03, 'Cao_Su', 8)
  },
  sep(b, W, D) {
    b.box(-W / 2, -D / 2, 0.05, W / 2, D / 2, 0.5, 'Nhua_Xanh')
    const r = min(W, D) * 0.3,
      h = W >= D,
      L = max(W, D) * 0.36,
      p = (t: number) => h ? [t, 0, 0.62] : [0, t, 0.62]
    b.cyl(p(-L), p(L), r, 'Thep', 20, {
      bev: 0.01
    })
    b.cyl(p(L), p(L * 1.3), r * 0.6, 'May_Toi', 14)
  },
  chiller(b, W0, D0, a) {
    along(b, W0, D0, (W, D) => {
      const H = 1.5,
        n = max(1, round(W / max(D, 0.6))),
        r = min(W / n, D) * 0.38
      b.box(-W / 2, -D / 2, 0.08, W / 2, D / 2, H, 'May_Trang', 0.025)
      b.box(-W * 0.46, -D / 2 - 0.01, 0.2, W * 0.46, -D / 2 + 0.01, 1.15, 'May_Toi', 0.006)
      for (let i = 0; i < 9; i++) b.box(-W * 0.44, -D / 2 - 0.022, 0.24 + i * 0.1, W * 0.44, -D / 2, 0.28 + i * 0.1, 'May_Xam', 0.003)
      for (let i = 0; i < n; i++) {
        const x = -W / 2 + (i + 0.5) * W / n
        b.cyl([x, 0, H], [x, 0, H + 0.1], r, 'May_Toi', 26)
        b.cyl([x, 0, H + 0.09], [x, 0, H + 0.115], r * 0.25, 'Thep', 14)
        for (let t = 0; t < 5; t++) b.cb(x + r * 0.55 * cos(t * 1.2566), r * 0.55 * sin(t * 1.2566), H + 0.105, r * 0.62, r * 0.24, 0.01, 'Thep', 0, {
          rz: t * 1.2566
        })
      }
      b.box(-W / 2 - 0.004, -D / 2 - 0.006, 1.25, W / 2 + 0.004, -D / 2 + 0.03, 1.35, a, 0.003)
    })
  },
  desk(b, W, D) {
    legs(b, W, D, 0.75)
    b.box(-W / 2, -D / 2, 0.75, W / 2, D / 2, 0.8, 'Go', 0.01)
    b.box(-W / 2 + 0.06, -D / 2 + 0.06, 0.25, W / 2 - 0.06, D / 2 - 0.06, 0.28, 'May_Xam', 0.005)
    b.box(-W * 0.34, -D * 0.2, 0.8, -W * 0.05, D * 0.25, 0.95, 'Nhua_Xanh', 0.012)
    b.box(W * 0.05, -D * 0.25, 0.8, W * 0.3, D * 0.1, 0.87, 'Nhua_Luc', 0.01)
  },
  insp(b, W, D) {
    const s = min(1, W / 0.9),
      x = W * 0.28
    legs(b, W, D, 0.75)
    b.box(-W / 2, -D / 2, 0.75, W / 2, D / 2, 0.8, 'May_Trang', 0.01)
    b.box(-W * 0.42, D * 0.12, 0.8, -W * 0.36, D * 0.2, 1, 'May_Toi', 0.004)
    b.cb(-W * 0.18, D * 0.16, 1.1, 0.46 * s, 0.035, 0.3, 'May_Toi', 0.008)
    b.cb(-W * 0.18, D * 0.16 - 0.02, 1.1, 0.41 * s, 0.006, 0.25, 'Man_Hinh', 0)
    b.box(-W * 0.35, -D * 0.3, 0.8, -W * 0.02, -D * 0.08, 0.825, 'May_Toi', 0.004)
    b.box(x - 0.09, -D * 0.15, 0.8, x + 0.09, D * 0.3, 0.84, 'May_Toi', 0.006)
    b.box(x - 0.03, D * 0.12, 0.84, x + 0.03, D * 0.24, 1.18, 'May_Trang', 0.008)
    b.cyl([x, -0.02, 0.9], [x, -0.02, 1.14], 0.035, 'Thep', 12)
    b.cyl([x, -0.02, 1.12], [x, -D * 0.25, 1.26], 0.028, 'May_Toi', 10)
    return 1.3
  },
  pcdesk(b, W, D, a) {
    GEN.insp(b, W, D, a)
    const y = -D / 2 - 0.4
    b.cyl([0, y, 0.02], [0, y, 0.44], 0.025, 'Thep', 8)
    b.box(-0.22, y - 0.22, 0.44, 0.22, y + 0.2, 0.5, 'Ao', 0.025)
    b.box(-0.2, y - 0.26, 0.55, 0.2, y - 0.21, 0.95, 'Ao')
    for (let i = 0; i < 5; i++) {
      const t = i * 1.2566
      b.cb(0.13 * cos(t), y + 0.13 * sin(t), 0.04, 0.26, 0.04, 0.03, 'May_Toi', 0.004, {
        rz: t
      })
    }
  },
  printer(b, W, D) {
    b.box(-W / 2, -D / 2, 0, W / 2, D / 2, 0.85, 'May_Trang', 0.03)
    b.box(-W * 0.45, -D * 0.4, 0.85, W * 0.15, D * 0.45, 1.1, 'May_Xam', 0.03)
    b.box(-W * 0.4, -D / 2 - 0.12, 0.55, W * 0.1, -D / 2, 0.6, 'May_Toi', 0.01)
    b.cb(W * 0.35, -D * 0.2, 0.95, W * 0.18, 0.02, 0.14, 'Man_Hinh', 0, {
      rx: -0.6
    })
  },
  rack(b, W0, D0) {
    along(b, W0, D0, (W, D) => {
      const H = 1.95,
        n = max(2, round(W / 1.2) + 1),
        C = ['Nhua_Xanh', 'Nhua_Luc', 'Carton', 'Carton', 'Vang_AT', 'May_Xam']
      for (let i = 0; i < n; i++) {
        const x = -W / 2 + 0.025 + (W - 0.05) * i / (n - 1)
        for (const y of [-D / 2 + 0.025, D / 2 - 0.025]) b.box(x - 0.022, y - 0.022, 0, x + 0.022, y + 0.022, H, 'Nhua_Xanh', 0.004)
      }
      for (let j = 0; j < 4; j++) {
        const z = 0.14 + j * 0.56
        b.box(-W / 2, -D / 2, z, W / 2, D / 2, z + 0.035, 'May_Xam', 0.004)
        let x = -W / 2 + 0.06
        while (x < W / 2 - 0.2) {
          const w = min([0.2, 0.26, 0.32][b.rnd() * 3 | 0], W / 2 - 0.05 - x)
          if (b.rnd() < 0.82 && w > 0.1) b.box(x, -D * 0.4, z + 0.035, x + w - 0.02, D * 0.4, z + 0.195 + b.rnd() * 0.18, C[b.rnd() * 6 | 0], 0.012)
          x += w + 0.02
        }
      }
    })
  },
  bin(b, W, D, a) {
    const H = 0.95,
      t = 0.04
    b.box(-W / 2, -D / 2, 0.1, W / 2, D / 2, 0.16, a, 0.008)
    for (const s of [-1, 1]) {
      b.box(s * (W / 2 - t / 2) - t / 2, -D / 2, 0.12, s * (W / 2 - t / 2) + t / 2, D / 2, H, a, 0.01)
      b.box(-W / 2, s * (D / 2 - t / 2) - t / 2, 0.12, W / 2, s * (D / 2 - t / 2) + t / 2, H, a, 0.01)
    }
    b.box(-W / 2 + 0.05, -D / 2 + 0.05, 0.3, W / 2 - 0.05, D / 2 - 0.05, 0.62, 'Thep_Toi', 0.02)
    for (let i = 0; i < 9; i++) b.cb((b.rnd() - 0.5) * W * 0.7, (b.rnd() - 0.5) * D * 0.7, 0.66, W * 0.22, 0.06, 0.05, 'Thep', 0, {
      rz: b.rnd() * 3,
      rx: b.rnd()
    })
    for (const x of [-1, 1]) for (const y of [-1, 1]) b.cyl([x * W * 0.4 - 0.02, y * D * 0.38, 0.07], [x * W * 0.4 + 0.02, y * D * 0.38, 0.07], 0.07, 'Cao_Su', 12)
  },
  drum(b, W, D) {
    const r = min(W, D) * 0.46
    b.cyl([0, 0, 0.03], [0, 0, 0.88], r, 'Nhua_Xanh', 26, {
      bev: 0.02
    })
    for (const z of [0.3, 0.58]) b.cyl([0, 0, z], [0, 0, z + 0.03], r + 0.012, 'Nhua_Xanh', 26)
    b.cyl([r * 0.5, 0, 0.88], [r * 0.5, 0, 0.91], 0.04, 'Thep', 10)
  },
  h2(b, W, D) {
    const r = min(W, D) * 0.46
    b.cyl([0, 0, 0], [0, 0, 2.5], r, 'Tuong', 28)
    b.dome([0, 0, 2.5], r, 'Tuong')
    b.cyl([0, 0, 1.5], [0, 0, 1.72], r + 0.005, 'Do', 28)
  },
  dpress(b, W, D, a) {
    b.box(-W * 0.4, -D * 0.4, 0, W * 0.4, D * 0.4, 0.72, 'Xanh_May')
    b.box(-W * 0.32, -D * 0.35, 0.72, W * 0.32, D * 0.1, 0.78, 'Thep', 0.01)
    b.cyl([0, D * 0.22, 0.72], [0, D * 0.22, 1.7], 0.05, 'Thep', 14)
    b.box(-W * 0.18, -D * 0.2, 1.3, W * 0.18, D * 0.38, 1.68, a, 0.035)
    b.cyl([0, -D * 0.1, 0.95], [0, -D * 0.1, 1.3], 0.03, 'Thep', 12)
    b.cyl([W * 0.18, 0, 1.42], [W * 0.36, -0.1, 1.3], 0.014, 'May_Toi', 6)
    return 1.7
  },
  cmm(b, W, D, a) {
    b.box(-W * 0.46, -D * 0.36, 0, W * 0.46, D * 0.4, 0.55, 'May_Trang', 0.035)
    b.box(-W / 2 + 0.03, -D * 0.4, 0.55, W / 2 - 0.03, D * 0.42, 0.82, 'Granite', 0.03)
    for (const x of [-W * 0.42, W * 0.42]) b.box(x - 0.12, -0.2, 0.82, x + 0.12, 0.25, 2.15, 'May_Trang', 0.035)
    b.box(-W * 0.47, -0.17, 2.05, W * 0.47, 0.22, 2.42, a, 0.04)
    b.box(-0.2, -0.36, 1.75, 0.2, -0.1, 2.62, 'May_Trang', 0.03)
    b.cyl([0, -0.24, 1.15], [0, -0.24, 1.76], 0.045, 'Thep', 14)
    b.cyl([0, -0.24, 1.02], [0, -0.24, 1.15], 0.012, 'Thep', 8)
    b.ball([0, -0.24, 1.02], 0.03, 'Do')
    b.box(-W * 0.25, -D * 0.2, 0.82, W * 0.05, -D * 0.02, 1, 'Thep', 0.015)
    return 2.64
  },
  trolley(b, W, D) {
    b.box(-W / 2, -D / 2, 0.2, W / 2, D / 2, 0.26, 'Nhua_Xanh', 0.012)
    for (const x of [-1, 1]) for (const y of [-1, 1]) b.cyl([x * W * 0.4, y * D * 0.4 - 0.02, 0.08], [x * W * 0.4, y * D * 0.4 + 0.02, 0.08], 0.08, 'Cao_Su', 14)
    b.tube([[-W / 2 + 0.03, -D * 0.42, 0.26], [-W / 2 + 0.03, -D * 0.42, 0.95], [-W / 2 + 0.03, D * 0.42, 0.95], [-W / 2 + 0.03, D * 0.42, 0.26]], 0.018, 'Thep')
    const h = W >= D;
    ['Carton', 'Nhua_Luc', 'Vang_AT'].forEach((c, i) => h ? b.box(-W * 0.3 + i * W * 0.25, -D * 0.38, 0.26, -W * 0.3 + (i + 0.85) * W * 0.25, D * 0.38, 0.55, c, 0.015) : b.box(-W * 0.3, -D * 0.4 + i * D * 0.27, 0.26, W * 0.42, -D * 0.4 + (i + 0.88) * D * 0.27, 0.55, c, 0.015))
  },
  box(b, W, D) {
    b.box(-W / 2, -D / 2, 0.04, W / 2, D / 2, 0.8, 'May_Xam', 0.025)
    b.box(-W * 0.4, -D / 2 - 0.01, 0.18, W * 0.4, -D / 2 + 0.01, 0.62, 'May_Trang', 0.008)
  },
  may(b, W, D, a) {
    const f = -D / 2,
      k = D / 2
    b.box(-W / 2 + 0.04, f + 0.05, 0, W / 2 - 0.04, k - 0.04, 0.16, 'May_Toi', 0.01)
    b.box(-W / 2, f, 0.14, W / 2, k, 0.9, 'May_Trang', 0.03)
    b.box(-W * 0.42, f + D * 0.28, 0.88, W * 0.42, k - D * 0.06, 1.55, 'May_Xam', 0.04)
    b.box(-W / 2 - 0.005, f - 0.006, 0.74, W / 2 + 0.005, f + 0.03, 0.82, a, 0.003)
    b.box(-W * 0.3, f - 0.012, 0.25, W * 0.3, f + 0.01, 0.65, 'May_Xam', 0.008)
    panel(b, W * 0.36, f + D * 0.2, 1.15, min(0.3, W * 0.24), 0.34)
    lamp(b, W * 0.34, k - D * 0.15, 1.55)
    return 1.56
  },
  mcd: (b, W, D, a) => (max(W, D) > 1.5 && min(W, D) > 0.75 ? GEN.mc : GEN.edm)(b, W, D, a),
  indu(b, W, D, a) {
    const h = max(W, D) > 1.5 && min(W, D) > 0.75 ? GEN.mc(b, W, D, a) : GEN.edm(b, W, D, a)
    for (let i = 0; i < 4; i++) b.cyl([W * 0.42 - 0.03, D * 0.3, 0.95 + i * 0.09], [W * 0.42 + 0.02, D * 0.3, 0.95 + i * 0.09], 0.09, 'Vang_AT', 16)
    return h
  },
  blast(b, W, D) {
    b.box(-W / 2, -D / 2, 0, W / 2, D / 2, 1.7, 'Xanh_May', 0.035)
    b.box(-W * 0.4, -D / 2 - 0.03, 0.45, W * 0.4, -D / 2, 1.5, 'May_Xam', 0.015)
    b.box(-W * 0.2, -D / 2 - 0.036, 1.05, W * 0.2, -D / 2 - 0.025, 1.3, 'Kinh_Cua', 0.003)
    b.cyl([W * 0.2, D * 0.2, 1.7], [W * 0.2, D * 0.2, 2.1], 0.13, 'Thep', 16)
    return 1.71
  },
  stair(b, W0, D0) {
    along(b, W0, D0, (W, D) => {
      const n = max(6, round(W / 0.3)),
        h = 2.2
      for (let i = 0; i < n; i++) b.box(-W / 2 + i * W / n, -D / 2, 0, -W / 2 + (i + 1) * W / n, D / 2, h * (i + 1) / n, 'Be_Tong', 0.008)
      for (const y of [-D / 2 + 0.05, D / 2 - 0.05]) {
        b.tube([[-W / 2, y, 0.95], [W / 2, y, h + 0.95]], 0.025, 'Thep')
        for (let j = 0; j < 6; j++) {
          const t = (j + 0.5) / 6
          b.cyl([-W / 2 + W * t, y, h * t], [-W / 2 + W * t, y, 0.95 + h * t], 0.015, 'Thep', 6)
        }
      }
    })
  },
  lift(b, W, D) {
    const t = 0.1,
      H = 2.4
    b.box(-W / 2, -D / 2, 0, W / 2, D / 2, 0.05, 'Thep', 0.01)
    b.box(-W / 2, D / 2 - t, 0, W / 2, D / 2, H, 'Thep', 0.01)
    for (const s of [-1, 1]) {
      b.box(s * (W / 2 - t / 2) - t / 2, -D / 2, 0, s * (W / 2 - t / 2) + t / 2, D / 2, H, 'Thep', 0.01)
      b.box(s > 0 ? W * 0.2 : -W / 2, -D / 2, 0, s > 0 ? W / 2 : -W * 0.2, -D / 2 + t, H, 'Thep', 0.01)
    }
    return H
  },
  wc(b, _W, D) {
    b.box(-0.19, D * 0.18, 0, 0.19, D / 2, 0.8, 'Tuong', 0.03)
    b.cyl([0, -0.05, 0], [0, -0.05, 0.4], 0.16, 'Tuong', 18, {
      r2: 0.21
    })
    b.cyl([0, -0.05, 0.4], [0, -0.05, 0.43], 0.22, 'May_Xam', 18)
  }
}

// thiết bị phụ: không có mã thì cũng không gắn bảng tên model
const NOLABEL = new Set<Kind>(['bar', 'conv', 'tank', 'sep', 'db', 'cab', 'rack', 'desk', 'pcdesk', 'insp', 'trolley', 'bin', 'drum', 'h2', 'box', 'stair', 'lift', 'wc', 'chiller', 'bowl', 'pump', 'printer', 'turnt', 'cmm'])
export const ROT: Record<Facing, number> = {
  S: 0,
  N: PI,
  E: PI / 2,
  W: -PI / 2
}

// Dựng một thiết bị: trả về B chứa lưới trong khung cục bộ (gốc ở tâm đáy, đã xoay sẵn khi đặt vào cảnh)
export function buildItem(it: PlanItem, color: string, label = true): B {
  const wx = it.x1 - it.x0,
    wy = it.y1 - it.y0,
    side = it.f === 'E' || it.f === 'W',
    W = side ? wy : wx,
    D = side ? wx : wy
  let sd = 7
  for (const c of it.id) sd = (sd * 31 + c.charCodeAt(0)) % 2147483646 + 1
  const b = new B(sd),
    h = GEN[it.k](b, W, D, color)
  const name = it.c || (NOLABEL.has(it.k) ? '' : it.model)
  if (!label || !name) return b
  const lab = name.length > 16 ? name.slice(0, 15) + '…' : name,
    tw = textWidth(lab),
    z0 = h || b.top,
    fit = (a: number, c: number) => min(0.4, (a * 0.94 - 0.08) / tw, c * 0.62),
    sh = fit(wx, wy),
    sv = fit(wy, wx),
    hor = sh >= 0.2 || sh >= sv * 0.8,
    s = max(hor ? sh : sv, 0.14),
    z = z0 + 0.12
  let pw = tw * s + 0.12,
    ph = s * 1.45
  if (!hor) [pw, ph] = [ph, pw]
  if (side) [pw, ph] = [ph, pw]
  for (const q of [-1, 1]) b.cyl([q * pw * 0.3, 0, z0 - 0.35], [q * pw * 0.3, 0, z], 0.015, 'Thep_Toi', 6)
  b.box(-pw / 2, -ph / 2, z, pw / 2, ph / 2, z + 0.035, it.u ? 'Bang_Ten_Can_Kiem_Tra' : 'Bang_Ten', 0.008)
  b.text(lab, 0, 0, z + 0.037, s, 'Chu_Trang', (hor ? 0 : PI / 2) - ROT[it.f])
  return b
}

export function person(shirt: string): B {
  const b = new B()
  for (const s of [-1, 1]) {
    b.cyl([s * 0.09, 0, 0.05], [s * 0.09, 0, 0.82], 0.07, 'Quan', 10, {
      r2: 0.085
    })
    b.box(s * 0.09 - 0.055, -0.17, 0, s * 0.09 + 0.055, 0.08, 0.08, 'Cao_Su')
    b.cyl([s * 0.24, 0, 1.38], [s * 0.27, -0.06, 1.1], 0.05, shirt, 10)
    b.cyl([s * 0.27, -0.06, 1.1], [s * 0.17, -0.32, 1.06], 0.042, shirt, 10)
    b.ball([s * 0.17, -0.34, 1.06], 0.045, 'Da', 8, 3)
  }
  b.cyl([0, 0, 0.8], [0, 0, 1.42], 0.15, shirt, 14, {
    r2: 0.2,
    bev: 0.03
  })
  b.cyl([0, 0, 1.4], [0, 0, 1.5], 0.05, 'Da', 10)
  b.ball([0, -0.01, 1.6], 0.105, 'Da', 14, 5, 1.1)
  b.dome([0, 0, 1.63], 0.122, 'Tuong', [0, 0, 1], 0.9, 14, 4)
  b.box(-0.09, -0.2, 1.63, 0.09, -0.08, 1.65, 'Tuong', 0.006)
  return b
}

export function tree(k: number): B {
  const b = new B(k * 97 + 5),
    h = 1.5 + b.rnd() * 0.4
  b.cyl([0, 0, 0], [0, 0, h], 0.09, 'Than', 10, {
    r2: 0.06
  })
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4,
      r = i ? 0.42 : 0
    b.ball([r * cos(a), r * sin(a), h + 0.25 + (i ? b.rnd() * 0.45 - 0.1 : 0.45)], 0.42 + b.rnd() * 0.18, b.rnd() < 0.5 ? 'La' : 'La_2', 12, 4, 0.9)
  }
  return b
}

export function bush(k: number): B {
  const b = new B(k * 131 + 3)
  for (let i = 0; i < 4; i++) b.ball([(b.rnd() - 0.5) * 0.44, (b.rnd() - 0.5) * 0.3, 0.18], 0.2 + b.rnd() * 0.1, b.rnd() < 0.5 ? 'La' : 'La_2', 10, 3, 0.85)
  return b
}

// Phần nhà: sàn, khu vực, tường, cột. Tọa độ dự án (m, y xuống) → khung dựng (x - w/2, h/2 - y)
export function buildShell(p: Project, o: Pick<DisplayOptions, 'walls' | 'zoneNames'>): Record<string, B> {
  const X = (x: number) => x - p.w / 2,
    Y = (y: number) => p.h / 2 - y,
    out: Record<string, B> = {},
    mk = (n: string) => out[n] = new B(),
    slab = (b: B, [x0, y0, x1, y1]: readonly [number, number, number, number, ...unknown[]], z0: number, z1: number, m: string, v = 0) => b.box(X(x0), Y(y1), z0, X(x1), Y(y0), z1, m, v)
  const base = mk('Nen_Xuong')
  slab(base, [0, 0, p.w, p.h], -0.25, 0, 'San_Loi_Di')
  p.slabs.forEach((s, i) => {
    const wc = s[4] === 'San_WC'
    slab(base, s, wc ? 0 : -0.25, wc ? 0.006 : s[4] === 'Be_Tong' ? -0.02 - i * 0.0004 : -0.002 - i * 0.0004, s[4])
  })
  const z = mk('Khu_Vuc'),
    l = mk('Vach_Son_Vang'),
    w = 0.045
  p.zones.forEach((q, i) => {
    const [a, c, d, e] = [X(q[0]), Y(q[3]), X(q[2]), Y(q[1])]
    z.box(a, c, 0, d, e, 0.008 + i * 0.0002, 'San_Khu', 0)
    for (const r of [[a - w, c - w, d + w, c + w], [a - w, e - w, d + w, e + w], [a - w, c - w, a + w, e + w], [d - w, c - w, d + w, e + w]]) l.box(r[0], r[1], 0, r[2], r[3], 0.017, 'Vach_Vang', 0)
  })
  const t = mk('Ten_Khu')
  if (o.zoneNames) for (const q of p.texts) t.text(q.t, X(q.x), Y(q.y), 0.022, q.s * (q.s < 0.65 ? 1.25 : 1.05), 'Chu_Toi', q.r * PI / 180)
  const H = p.wallH,
    W = mk('Tuong_Bao'),
    G = mk('Kinh_Cua_So'),
    T = 0.2
  if (o.walls) for (const [x0, y0, x1, y1, k] of p.walls) {
    const L = hypot(x1 - x0, y1 - y0)
    if (L < 0.05) continue
    const m = new Matrix4().makeRotationZ(atan2(-(y1 - y0), x1 - x0)).setPosition((X(x0) + X(x1)) / 2, (Y(y0) + Y(y1)) / 2, 0)
    for (const b of [W, G]) b.with(m, () => {
      if (b === G) {
        if (k === 'g' && H > 1) G.box(-L / 2, -0.015, 0.85, L / 2, 0.015, min(2.05, H - 0.1), 'Kinh', 0)
        return
      }
      if (k === 's') {
        W.box(-L / 2, -0.09, 0, L / 2, 0.09, 0.012, 'Vang_AT', 0)
        for (const s of [-1, 1]) W.box(s * L / 2 - 0.1, -0.1, 0, s * L / 2 + 0.1, 0.1, H + 0.05, 'Vang_AT', 0.01)
        return
      }
      if (k === 'g' && H > 1) {
        const z1 = min(2.05, H - 0.1),
          n = max(1, round(L / 1.1))
        W.box(-L / 2, -T / 2, 0, L / 2, T / 2, 0.85, 'Tuong', 0)
        W.box(-L / 2, -T / 2, z1, L / 2, T / 2, H, 'Tuong', 0)
        for (let i = 0; i <= n; i++) {
          const c = -L / 2 + L * i / n
          W.box(c - 0.03, -0.03, 0.85, c + 0.03, 0.03, z1, 'Dinh_Tuong', 0)
        }
      } else W.box(-L / 2, -T / 2, 0, L / 2, T / 2, H, 'Tuong', 0)
      W.box(-L / 2 - 0.01, -T / 2 - 0.01, H, L / 2 + 0.01, T / 2 + 0.01, H + 0.05, 'Dinh_Tuong', 0)
    })
  }
  const c = mk('Cot_Nha')
  if (o.walls) for (const [x, y, s = DEFAULT_COLUMN] of p.cols) {
    const a = X(x),
      d = Y(y),
      r = s / 2
    c.box(a - r, d - r, 0, a + r, d + r, H, 'Tuong', 0.015)
    c.box(a - r - 0.01, d - r - 0.01, H, a + r + 0.01, d + r + 0.01, H + 0.08, 'Dinh_Tuong', 0)
    for (let i = 0; i < 5; i++) if (0.23 + i * 0.18 < H) c.box(a - r - 0.008, d - r - 0.008, i * 0.18 + 0.05, a + r + 0.008, d + r + 0.008, i * 0.18 + 0.23, i % 2 ? 'Cao_Su' : 'Vang_AT', 0.004)
  }
  return out
}