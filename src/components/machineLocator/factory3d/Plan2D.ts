import {
  DEFAULT_COLUMN,
  type PlanItem,
  type Point,
  type Project,
  type Rect,
  type Selection,
  type Tool,
} from './types'

/*
 * KHUNG BẢN VẼ 2D: ảnh nền + lớp dữ liệu, công cụ vẽ và chỉnh sửa.
 * Màu cố định theo giấy vẽ (nền sáng) ở cả giao diện sáng lẫn tối.
 */

export interface PlanEvents {
  select: (sel: Selection[]) => void
  // kéo các đối tượng đang chọn: độ dời so với lúc bắt đầu kéo (m)
  move: (dx: number, dy: number) => void
  resize: (handle: number, at: Point) => void
  editEnd: () => void
  // bấm 1 điểm bằng công cụ cột / người / chữ
  tap: (tool: Tool, at: Point) => void
  // vẽ xong 1 đoạn hoặc 1 khung
  drawn: (tool: Tool, a: Point, b: Point) => void
  open: (item: PlanItem) => void
}

const C = {
  paper: '#f6f8f8',
  ink: '#14222c',
  select: '#c98a00',
  zone: '#d9a400',
  wall: { w: '#39444c', g: '#3d8fa6', s: '#d9a400' },
  person: '#2a6f9e',
  text: 'rgba(42,63,168,.8)',
  review: 'rgba(217,130,0,.30)',
  reviewLine: '#b86e00',
  ghost: '#0b62c4',
}
const FONT = '"Be Vietnam Pro",system-ui,sans-serif'
const TAP_TOOLS: readonly Tool[] = ['col', 'man', 'text']
const RECT_TOOLS: readonly Tool[] = ['item', 'zone', 'frame']
const isWallTool = (t: Tool) => t === 'wallw' || t === 'wallg' || t === 'walls'

// bước 5 cm
const snap = (v: number) => Math.round(v * 20) / 20
const snapPoint = ([x, y]: Point): Point => [snap(x), snap(y)]

const formatMetre = (v: number) => v.toFixed(2)

type Mode = '' | 'pan' | 'pinch' | 'move' | 'resize' | 'draw' | 'tap'

export class Plan2D {
  private readonly el: HTMLElement
  private readonly on: PlanEvents
  private readonly canvas = document.createElement('canvas')
  private readonly abort = new AbortController()
  private readonly resizeObserver: ResizeObserver
  private project: Project | null = null
  private sel: Selection[] = []
  private tool: Tool = 'sel'
  private canEdit = false
  // ảnh gốc và 2 bản thu nhỏ 1/2, 1/4 để nét khi nhìn toàn cảnh
  private images: CanvasImageSource[] = []
  private alpha = 0.85
  private w = 0
  private h = 0
  private ratio = 1
  // pixel màn hình / mét và vị trí gốc toạ độ trên màn hình
  private zoom = 10
  private origin: Point = [0, 0]
  // khung bên Machine Locator đang xem (lấy mã / vị trí)
  private ghost: Rect | null = null
  private rubber: { a: Point, b: Point, rect: boolean } | null = null
  private frame = 0

  constructor(el: HTMLElement, on: PlanEvents) {
    this.el = el
    this.on = on
    this.canvas.style.cssText = 'display:block;touch-action:none'
    el.append(this.canvas)
    this.resizeObserver = new ResizeObserver(() => {
      const first = !this.w
      this.resize()
      if (first) this.fit()
    })
    this.resizeObserver.observe(el)
    this.bind()
  }

  dispose() {
    this.abort.abort()
    this.resizeObserver.disconnect()
    cancelAnimationFrame(this.frame)
    this.frame = -1
    this.canvas.remove()
  }

  setProject(p: Project, sel: Selection[]) {
    this.project = p
    this.sel = sel
    this.draw()
  }

  setTool(tool: Tool, canEdit: boolean) {
    this.tool = tool
    this.canEdit = canEdit
    this.canvas.style.cursor = tool === 'sel' ? 'default' : 'crosshair'
  }

  setGhost(rect: Rect | null) {
    this.ghost = rect
    this.draw()
  }

  setAlpha(alpha: number) {
    this.alpha = alpha
    this.draw()
  }

  setImage(image: ImageBitmap | null) {
    this.images = []
    if (image) {
      let { width, height } = image
      let source: CanvasImageSource = image

      this.images.push(image)
      for (let i = 0; i < 2; i++) {
        width = Math.max(1, width >> 1)
        height = Math.max(1, height >> 1)
        const c = document.createElement('canvas')
        c.width = width
        c.height = height
        const g = c.getContext('2d')
        if (!g) break
        g.imageSmoothingQuality = 'high'
        g.drawImage(source, 0, 0, width, height)
        this.images.push(c)
        source = c
      }
    }
    this.draw()
  }

  // =======================================================
  // TOẠ ĐỘ
  // =======================================================

  private toScreen(x: number, y: number): Point {
    return [x * this.zoom + this.origin[0], y * this.zoom + this.origin[1]]
  }

  private toMetre([x, y]: Point): Point {
    return [(x - this.origin[0]) / this.zoom, (y - this.origin[1]) / this.zoom]
  }

  private screenRect(r: readonly number[]): [number, number, number, number] {
    const [x, y] = this.toScreen(r[0], r[1])
    return [x, y, (r[2] - r[0]) * this.zoom, (r[3] - r[1]) * this.zoom]
  }

  private resize() {
    const w = this.el.clientWidth
    const h = this.el.clientHeight

    if (!w || !h) {
      this.w = 0
      return
    }
    this.w = w
    this.h = h
    this.ratio = Math.min(devicePixelRatio, 2)
    this.canvas.width = w * this.ratio
    this.canvas.height = h * this.ratio
    this.canvas.style.width = `${w}px`
    this.canvas.style.height = `${h}px`
    this.draw()
  }

  // Vừa khung: cả ảnh khi chưa đặt khung nhà, xong thì chỉ phần nhà
  fit() {
    const p = this.project
    if (!p || !this.w) return

    const { img } = p
    const r: Rect = img && !p.framed && img.w
      ? [-img.x0 * img.k, -img.y0 * img.k, (img.w - img.x0) * img.k, (img.h - img.y0) * img.k]
      : [-2, -2, p.w + 2, p.h + 2]

    this.zoom = Math.min(this.w / (r[2] - r[0]), this.h / (r[3] - r[1])) * 0.96
    this.center((r[0] + r[2]) / 2, (r[1] + r[3]) / 2)
  }

  goTo([x0, y0, x1, y1]: Rect) {
    if (!this.w) return
    this.zoom = Math.max(this.zoom, 38)
    this.center((x0 + x1) / 2, (y0 + y1) / 2)
  }

  private center(x: number, y: number) {
    this.origin = [this.w / 2 - x * this.zoom, this.h / 2 - y * this.zoom]
    this.draw()
  }

  private zoomAt(at: Point, factor: number) {
    const [mx, my] = this.toMetre(at)
    this.zoom = Math.max(1, Math.min(400, this.zoom * factor))
    this.origin = [at[0] - mx * this.zoom, at[1] - my * this.zoom]
    this.draw()
  }

  // =======================================================
  // VẼ
  // =======================================================

  private draw() {
    if (this.frame) return
    this.frame = requestAnimationFrame(() => {
      this.frame = 0
      this.paint()
    })
  }

  private paint() {
    const g = this.canvas.getContext('2d')
    const p = this.project
    if (!g || !this.w) return

    const z = this.zoom
    const selected = (t: Selection['t'], i: number) => this.sel.some((s) => s.t === t && s.i === i)

    g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0)
    g.fillStyle = C.paper
    g.fillRect(0, 0, this.w, this.h)
    if (!p) return

    this.paintImage(g, p)

    g.strokeStyle = C.ink
    g.lineWidth = 1
    g.setLineDash([8, 5])
    g.strokeRect(...this.screenRect([0, 0, p.w, p.h]))
    g.setLineDash([])

    p.zones.forEach((r, i) => {
      const on = selected('zones', i)
      g.strokeStyle = on ? C.select : C.zone
      g.lineWidth = on ? 4 : 2
      g.strokeRect(...this.screenRect(r))
    })

    p.walls.forEach((r, i) => {
      g.strokeStyle = selected('walls', i) ? C.select : C.wall[r[4]]
      g.lineWidth = Math.max(2.5, 0.2 * z)
      g.beginPath()
      g.moveTo(...this.toScreen(r[0], r[1]))
      g.lineTo(...this.toScreen(r[2], r[3]))
      g.stroke()
    })

    p.items.forEach((it, i) => this.paintItem(g, it, p.areas[it.a], selected('items', i)))

    p.cols.forEach(([x, y, size = DEFAULT_COLUMN], i) => {
      const half = size / 2
      g.fillStyle = selected('cols', i) ? C.select : C.ink
      g.fillRect(...this.screenRect([x - half, y - half, x + half, y + half]))
    })

    p.people.forEach((q, i) => {
      g.fillStyle = selected('people', i) ? C.select : C.person
      g.beginPath()
      g.arc(...this.toScreen(...q), Math.max(2.5, 0.22 * z), 0, 7)
      g.fill()
    })

    g.textAlign = 'center'
    g.textBaseline = 'middle'
    p.texts.forEach((q, i) => {
      g.save()
      g.translate(...this.toScreen(q.x, q.y))
      g.rotate(-q.r * Math.PI / 180)
      g.font = `600 ${Math.max(4, q.s * z)}px ${FONT}`
      g.fillStyle = selected('texts', i) ? C.select : C.text
      g.fillText(q.t, 0, 0)
      g.restore()
    })

    g.fillStyle = '#fff'
    g.strokeStyle = C.select
    g.lineWidth = 2
    for (const [x, y] of this.handles()) {
      const s = this.toScreen(x, y)
      g.fillRect(s[0] - 5, s[1] - 5, 10, 10)
      g.strokeRect(s[0] - 5, s[1] - 5, 10, 10)
    }

    if (this.ghost) {
      g.strokeStyle = C.ghost
      g.lineWidth = 3
      g.setLineDash([10, 5])
      g.strokeRect(...this.screenRect(this.ghost))
      g.setLineDash([])
    }

    this.paintRubber(g)
  }

  private paintImage(g: CanvasRenderingContext2D, { img }: Project) {
    if (!img || !this.images.length) return

    const scale = img.k * this.zoom
    const density = scale * this.ratio
    const level = density < 0.3 ? 2 : density < 0.62 ? 1 : 0
    const source = this.images[Math.min(level, this.images.length - 1)]
    const [x, y] = this.toScreen(-img.x0 * img.k, -img.y0 * img.k)

    g.globalAlpha = this.alpha
    g.drawImage(source, x, y, img.w * scale, img.h * scale)
    g.globalAlpha = 1
  }

  private paintItem(g: CanvasRenderingContext2D, it: PlanItem, color: string, on: boolean) {
    const [x, y, w, h] = this.screenRect([it.x0, it.y0, it.x1, it.y1])

    g.fillStyle = it.u ? C.review : `${color}38`
    g.fillRect(x, y, w, h)
    g.strokeStyle = on ? C.select : it.u ? C.reviewLine : color
    g.lineWidth = on ? 3.5 : 1.4
    g.strokeRect(x, y, w, h)

    // cạnh dày = mặt trước máy
    if (this.zoom > 7) {
      const [ax, ay, bx, by] = {
        S: [x, y + h, x + w, y + h],
        N: [x, y, x + w, y],
        W: [x, y, x, y + h],
        E: [x + w, y, x + w, y + h],
      }[it.f]
      g.lineWidth = 4
      g.beginPath()
      g.moveTo(ax, ay)
      g.lineTo(bx, by)
      g.stroke()
    }

    if (!it.c || this.zoom <= 13) return

    const vertical = h > w * 1.25
    g.font = `600 12px ${FONT}`
    const textW = g.measureText(it.c).width
    const scale = Math.min(1.3, (vertical ? h : w) * 0.96 / textW, (vertical ? w : h) / 14)
    if (scale <= 0.55) return

    g.save()
    g.translate(x + w / 2, y + h / 2)
    if (vertical) g.rotate(-Math.PI / 2)
    g.scale(scale, scale)
    g.fillStyle = 'rgba(246,248,248,.86)'
    g.fillRect(-textW / 2 - 3, -8, textW + 6, 16)
    g.fillStyle = C.ink
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(it.c, 0, 0.5)
    g.restore()
  }

  // Khung / đoạn đang kéo, kèm kích thước
  private paintRubber(g: CanvasRenderingContext2D) {
    if (!this.rubber) return

    const { a, b, rect } = this.rubber
    const dx = Math.abs(b[0] - a[0])
    const dy = Math.abs(b[1] - a[1])

    g.strokeStyle = C.select
    g.lineWidth = 2
    g.setLineDash([6, 4])
    if (rect) {
      g.strokeRect(...this.screenRect([
        Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]),
      ]))
    } else {
      g.beginPath()
      g.moveTo(...this.toScreen(...a))
      g.lineTo(...this.toScreen(...b))
      g.stroke()
    }
    g.setLineDash([])

    const label = rect ? `${formatMetre(dx)} × ${formatMetre(dy)} m` : `${formatMetre(Math.hypot(dx, dy))} m`
    const [x, y] = this.toScreen(...b)
    g.font = `600 13px ${FONT}`
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    g.fillStyle = C.ink
    g.fillRect(x + 12, y - 24, g.measureText(label).width + 12, 22)
    g.fillStyle = '#fff'
    g.fillText(label, x + 18, y - 12.5)
  }

  // Mảnh bản vẽ gốc quanh một khung, để đọc mã
  crop(target: HTMLCanvasElement, [x0, y0, x1, y1]: Rect, quarterTurns: number) {
    const g = target.getContext('2d')
    const img = this.project?.img
    if (!g || !img || !this.images.length) return

    const pad = 0.35
    const x = (x0 - pad) / img.k + img.x0
    const y = (y0 - pad) / img.k + img.y0
    const w = (x1 - x0 + 2 * pad) / img.k
    const h = (y1 - y0 + 2 * pad) / img.k
    const sideways = quarterTurns % 2 === 1
    const s = Math.min(target.width / (sideways ? h : w), target.height / (sideways ? w : h))

    g.setTransform(1, 0, 0, 1, 0, 0)
    g.fillStyle = '#fff'
    g.fillRect(0, 0, target.width, target.height)
    g.translate(target.width / 2, target.height / 2)
    g.rotate(quarterTurns * Math.PI / 2)
    g.imageSmoothingQuality = 'high'
    g.drawImage(this.images[0], x, y, w, h, -w * s / 2, -h * s / 2, w * s, h * s)
  }

  // =======================================================
  // CHẠM TRÚNG
  // =======================================================

  // Ô vuông kéo đổi kích thước: 4 góc máy / khu vực, 2 đầu tường
  private handles(): Point[] {
    const s = this.sel.length === 1 && this.canEdit ? this.sel[0] : null
    const p = this.project
    if (!s || !p) return []

    if (s.t === 'walls') {
      const w = p.walls[s.i]
      return w ? [[w[0], w[1]], [w[2], w[3]]] : []
    }

    const it = s.t === 'items' ? p.items[s.i] : null
    const r = it ? [it.x0, it.y0, it.x1, it.y1] : s.t === 'zones' ? p.zones[s.i] : null
    return r ? [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]] : []
  }

  private hit([x, y]: Point): Selection | null {
    const p = this.project
    if (!p) return null

    const tolerance = 7 / this.zoom
    const find = <T>(t: Selection['t'], list: readonly T[], test: (v: T) => boolean): Selection | null => {
      const i = list.findLastIndex(test)
      return i < 0 ? null : { t, i }
    }

    return find('people', p.people, (q) => Math.hypot(q[0] - x, q[1] - y) < Math.max(0.25, tolerance))
      ?? find('items', p.items, (q) => x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1)
      ?? find('cols', p.cols, (q) => Math.abs(q[0] - x) < 0.3 && Math.abs(q[1] - y) < 0.3)
      ?? find('texts', p.texts, (q) => {
        const a = q.r * Math.PI / 180
        const dx = x - q.x
        const dy = y - q.y
        return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) < q.t.length * q.s * 0.33
          && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) < q.s * 0.6
      })
      ?? find('walls', p.walls, (q) => {
        const dx = q[2] - q[0]
        const dy = q[3] - q[1]
        const t = ((x - q[0]) * dx + (y - q[1]) * dy) / (dx * dx + dy * dy || 1)
        const c = Math.max(0, Math.min(1, t))
        return Math.hypot(x - q[0] - dx * c, y - q[1] - dy * c) < Math.max(0.13, tolerance)
      })
      // khu vực chỉ bắt ở đường viền để bấm được các thứ bên trong
      ?? find('zones', p.zones, (q) =>
        x > q[0] - tolerance && x < q[2] + tolerance && y > q[1] - tolerance && y < q[3] + tolerance
        && (Math.min(Math.abs(x - q[0]), Math.abs(x - q[2])) < tolerance
          || Math.min(Math.abs(y - q[1]), Math.abs(y - q[3])) < tolerance))
  }

  // =======================================================
  // CHUỘT / CẢM ỨNG
  // =======================================================

  private bind() {
    const c = this.canvas
    const { signal } = this.abort
    const pointers = new Map<number, Point>()
    let mode: Mode = ''
    // vị trí bấm xuống (màn hình / mét)
    let down: Point = [0, 0]
    let from: Point = [0, 0]
    let moved = false
    let handle = 0
    let clearOnUp = false
    let pinchGap = 0

    const local = (e: MouseEvent): Point => {
      const r = c.getBoundingClientRect()
      return [e.clientX - r.left, e.clientY - r.top]
    }
    const far = (at: Point) => Math.hypot(at[0] - down[0], at[1] - down[1]) > 4

    c.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
    c.addEventListener('wheel', (e) => {
      e.preventDefault()
      this.zoomAt(local(e), Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016)))
    }, { passive: false, signal })

    const press = (e: PointerEvent, at: Point, m: Point) => {
      if (e.button) {
        mode = 'pan'
        return
      }

      if (this.tool !== 'sel') {
        if (TAP_TOOLS.includes(this.tool)) {
          mode = 'tap'
          return
        }
        const a = isWallTool(this.tool) || this.tool === 'item' || this.tool === 'zone' ? snapPoint(m) : m
        this.rubber = { a, b: a, rect: RECT_TOOLS.includes(this.tool) }
        mode = 'draw'
        return
      }

      const h = this.handles().findIndex((q) => {
        const s = this.toScreen(...q)
        return Math.hypot(s[0] - at[0], s[1] - at[1]) < 11
      })
      if (h >= 0) {
        mode = 'resize'
        handle = h
        return
      }

      const hit = this.hit(m)
      const additive = e.shiftKey || e.ctrlKey || e.metaKey
      if (!hit) {
        mode = 'pan'
        clearOnUp = !additive
        return
      }

      const isHit = (s: Selection) => s.t === hit.t && s.i === hit.i
      const was = this.sel.some(isHit)
      if (additive) this.on.select(was ? this.sel.filter((s) => !isHit(s)) : [...this.sel, hit])
      else if (!was) this.on.select([hit])
      mode = this.canEdit ? 'move' : 'pan'
    }

    c.addEventListener('pointerdown', (e) => {
      if (!this.project) return

      const at = local(e)
      c.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, at)

      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()]
        // đang kéo dở 1 ngón mà đặt thêm ngón: chốt phần đã kéo rồi mới phóng to
        if ((mode === 'move' || mode === 'resize') && moved) this.on.editEnd()
        pinchGap = Math.hypot(a[0] - b[0], a[1] - b[1])
        mode = 'pinch'
        clearOnUp = false
        this.rubber = null
        return
      }

      down = at
      from = this.toMetre(at)
      moved = false
      clearOnUp = false
      press(e, at, from)
    }, { signal })

    c.addEventListener('pointermove', (e) => {
      const last = pointers.get(e.pointerId)
      if (!last) return

      const at = local(e)
      const m = this.toMetre(at)
      const dx = at[0] - last[0]
      const dy = at[1] - last[1]
      pointers.set(e.pointerId, at)

      if (mode === 'pinch' && pointers.size === 2) {
        const [a, b] = [...pointers.values()]
        const gap = Math.hypot(a[0] - b[0], a[1] - b[1])
        this.origin = [this.origin[0] + dx / 2, this.origin[1] + dy / 2]
        this.zoomAt([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], gap / (pinchGap || gap || 1))
        pinchGap = gap
      } else if (mode === 'pan') {
        this.origin = [this.origin[0] + dx, this.origin[1] + dy]
        if (far(at)) clearOnUp = false
        this.draw()
      } else if (mode === 'move' || mode === 'resize') {
        // bấm chọn bị rung tay vài pixel thì không dời máy
        if (!moved && !far(at)) return
        moved = true
        if (mode === 'move') this.on.move(snap(m[0] - from[0]), snap(m[1] - from[1]))
        else this.on.resize(handle, snapPoint(m))
      } else if (mode === 'draw' && this.rubber) {
        this.rubber.b = this.straighten(e, m)
        this.draw()
      }
    }, { signal })

    c.addEventListener('pointerup', (e) => {
      const at = pointers.get(e.pointerId)
      if (!at) return
      pointers.delete(e.pointerId)
      if (pointers.size) return

      const done = mode
      mode = ''
      if (done === 'pan' && clearOnUp) this.on.select([])
      else if ((done === 'move' || done === 'resize') && moved) this.on.editEnd()
      else if (done === 'tap') this.on.tap(this.tool, this.toMetre(at))
      else if (done === 'draw' && this.rubber) {
        const { a, b } = this.rubber
        this.rubber = null
        this.draw()
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) * this.zoom > 6) this.on.drawn(this.tool, a, b)
      }
    }, { signal })

    c.addEventListener('pointercancel', (e) => {
      pointers.delete(e.pointerId)
      if ((mode === 'move' || mode === 'resize') && moved) this.on.editEnd()
      mode = ''
      this.rubber = null
      this.draw()
    }, { signal })

    c.addEventListener('dblclick', (e) => {
      const hit = this.hit(this.toMetre(local(e)))
      if (hit?.t === 'items' && this.project) this.on.open(this.project.items[hit.i])
    }, { signal })
  }

  // Đoạn gần ngang / dọc thì nắn thẳng (giữ Shift để vẽ tự do)
  private straighten(e: PointerEvent, m: Point): Point {
    const { a, rect } = this.rubber ?? { a: m, rect: true }
    const b = isWallTool(this.tool) || this.tool === 'item' || this.tool === 'zone' ? snapPoint(m) : m
    if (rect || e.shiftKey) return b

    const dx = Math.abs(b[0] - a[0])
    const dy = Math.abs(b[1] - a[1])
    if (dx < dy * 0.07) return [a[0], b[1]]
    if (dy < dx * 0.07) return [b[0], a[1]]
    return b
  }
}
