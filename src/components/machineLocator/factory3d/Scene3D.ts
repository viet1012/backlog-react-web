import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

import { itemRect } from './project'
import { B, buildItem, buildShell, bush, matOf, person, ROT, tree } from './gen'
import {
  type CameraView,
  type DisplayOptions,
  type Kind,
  type PlanItem,
  type Point,
  type Project,
  type Rect,
} from './types'

/*
 * KHUNG NHÌN 3D
 * Chỉ vẽ khi có thay đổi (không chạy vòng lặp), dựng lại đúng phần đã đổi:
 * từng máy theo khoá riêng, phần nhà, người và cây.
 */

export interface SceneEvents {
  // máy kéo được ngay trên sàn (đang chọn + có quyền sửa)
  canDrag: (id: string) => boolean
  drag: (dx: number, dy: number) => void
  dragEnd: () => void
  pick: (id: string | null, additive: boolean) => void
}

const SKY = '#c3ccd0'
const SELECT_COLOR = '#c98a00'
// tên vật liệu kính trong gen.ts: tách lưới riêng vì trong suốt
const GLASS = 'Kinh'
const UP = new THREE.Vector3(0, 1, 0)
const FLOOR = new THREE.Plane(UP, 0)
const VIEW_DIRECTION: Record<CameraView, [number, number, number]> = {
  iso: [-0.62, 0.74, 0.85],
  front: [0, 0.62, 1],
  top: [0, 1, 0.0012],
  right: [1, 0.62, 0.12],
  back: [0.6, 0.74, -0.85],
}

type Placement = [x: number, z: number, rotation: number, scale: number]

// Một vật liệu cho mọi thứ: màu, độ nhám, kim loại, phát sáng nằm trong đỉnh lưới -> ít lệnh vẽ
function vertexMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true })

  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aRM; varying vec3 vRM;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = aRM;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRM;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vRM.z;')
  }

  return m
}

const indexArray = (vertices: number, length: number) =>
  (vertices > 65535 ? new Uint32Array(length) : new Uint16Array(length))

export class Scene3D {
  private readonly el: HTMLElement
  private readonly on: SceneEvents
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 0.3, 900)
  private readonly controls: OrbitControls
  private readonly sun = new THREE.DirectionalLight(0xfff0d8, 3.3)
  private readonly environment: THREE.WebGLRenderTarget
  private readonly material = vertexMaterial()
  private readonly glass = new THREE.MeshStandardMaterial({
    color: '#a9d3de',
    transparent: true,
    opacity: 0.28,
    roughness: 0.05,
    depthWrite: false,
  })
  private readonly outlineMaterial = new THREE.LineBasicMaterial({ color: SELECT_COLOR })
  private readonly haloMaterial = new THREE.MeshBasicMaterial({
    color: '#ffb000',
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  })
  private readonly ground: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>
  private readonly itemGroup = new THREE.Group()
  private readonly shellGroup = new THREE.Group()
  private readonly decoGroup = new THREE.Group()
  private readonly selectionGroup = new THREE.Group()
  private readonly items = new Map<string, { key: string, mesh: THREE.Mesh }>()
  private readonly abort = new AbortController()
  private readonly resizeObserver: ResizeObserver
  private project: Project | null = null
  private options: DisplayOptions = { labels: true, zoneNames: true, walls: true, people: true, trees: true }
  private shellKey = ''
  private decoKey = ''
  private sized = false
  private frame = 0
  private animate: (() => void) | null = null

  // Ném lỗi khi trình duyệt không có WebGL
  constructor(el: HTMLElement, on: SceneEvents) {
    this.el = el
    this.on = on

    const r = new THREE.WebGLRenderer({ antialias: true })
    this.renderer = r
    r.setPixelRatio(Math.min(devicePixelRatio, 2))
    r.shadowMap.enabled = true
    r.shadowMap.type = THREE.PCFShadowMap
    r.shadowMap.autoUpdate = false
    r.toneMapping = THREE.NeutralToneMapping
    r.toneMappingExposure = 0.92
    r.domElement.style.display = 'block'
    el.append(r.domElement)

    const pmrem = new THREE.PMREMGenerator(r)
    const room = new RoomEnvironment()
    this.environment = pmrem.fromScene(room, 0.04)
    room.dispose()
    pmrem.dispose()

    this.scene.background = new THREE.Color(SKY)
    this.scene.fog = new THREE.Fog(SKY, 330, 900)
    this.scene.environment = this.environment.texture
    this.scene.environmentIntensity = 0.38

    this.controls = new OrbitControls(this.camera, r.domElement)
    this.controls.maxPolarAngle = Math.PI * 0.495
    this.controls.minDistance = 2
    this.controls.maxDistance = 260
    this.controls.zoomToCursor = true
    this.controls.addEventListener('change', () => this.draw())
    // người dùng xoay / kéo thì bỏ chuyển động camera đang chạy
    this.controls.addEventListener('start', () => {
      this.animate = null
    })

    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(4096, 4096)
    this.sun.shadow.bias = -0.0004
    this.sun.shadow.normalBias = 0.04

    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#9fabb0', roughness: 0.95 }),
    )
    this.ground.position.y = -0.28
    this.ground.receiveShadow = true

    this.scene.add(
      new THREE.HemisphereLight(0xe3eeff, 0x7f8a80, 0.75),
      this.sun,
      this.sun.target,
      this.ground,
      this.itemGroup,
      this.shellGroup,
      this.decoGroup,
      this.selectionGroup,
    )

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(el)
    this.bind()
  }

  dispose() {
    this.abort.abort()
    this.resizeObserver.disconnect()
    cancelAnimationFrame(this.frame)
    // draw() gọi sau khi đã huỷ (vd ảnh tải xong muộn) thì bỏ qua
    this.frame = -1
    this.controls.dispose()
    for (const g of [this.itemGroup, this.shellGroup, this.decoGroup, this.selectionGroup]) this.wipe(g)
    this.items.clear()
    this.ground.geometry.dispose()
    for (const m of [this.ground.material, this.material, this.glass, this.outlineMaterial, this.haloMaterial]) {
      m.dispose()
    }
    this.sun.dispose()
    this.environment.dispose()
    this.renderer.dispose()
    // trả ngữ cảnh WebGL ngay, không chờ dọn rác: trình duyệt chỉ cho mở khoảng 16 cái
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }

  private resize() {
    const w = this.el.clientWidth
    const h = this.el.clientHeight
    if (!w || !h) return

    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    if (!this.sized) {
      this.sized = true
      this.home()
    }
    this.draw()
  }

  private draw() {
    if (this.frame) return
    this.frame = requestAnimationFrame(() => {
      this.frame = 0
      this.animate?.()
      this.renderer.render(this.scene, this.camera)
    })
  }

  // =======================================================
  // DỰNG LƯỚI
  // =======================================================

  // Gộp mọi vật liệu của một khối thành 1 lưới đục + 1 lưới kính
  private mesh(b: B): THREE.Mesh {
    let vertices = 0
    let indices = 0
    for (const [name, p] of b.parts) {
      if (name === GLASS) continue
      vertices += p.pos.length / 3
      indices += p.idx.length
    }

    const pos = new Float32Array(vertices * 3)
    const nor = new Float32Array(vertices * 3)
    const col = new Float32Array(vertices * 3)
    const rm = new Float32Array(vertices * 3)
    const idx = indexArray(vertices, indices)
    const color = new THREE.Color()
    let v = 0
    let k = 0

    for (const [name, p] of b.parts) {
      if (name === GLASS) continue

      const [hex, roughness, metalness = 0, emissive = 0] = matOf(name)
      const count = p.pos.length / 3

      color.set(hex)
      pos.set(p.pos, v * 3)
      nor.set(p.nor, v * 3)
      for (let i = 0; i < count; i++) {
        color.toArray(col, (v + i) * 3)
        rm.set([roughness, metalness, emissive], (v + i) * 3)
      }
      for (const i of p.idx) idx[k++] = i + v
      v += count
    }

    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.setAttribute('aRM', new THREE.BufferAttribute(rm, 3))
    g.setIndex(new THREE.BufferAttribute(idx, 1))

    const mesh = new THREE.Mesh(g, this.material)
    mesh.castShadow = true
    mesh.receiveShadow = true

    const glass = b.parts.get(GLASS)
    if (glass) {
      const h = new THREE.BufferGeometry()
      h.setAttribute('position', new THREE.Float32BufferAttribute(glass.pos, 3))
      h.setAttribute('normal', new THREE.Float32BufferAttribute(glass.nor, 3))
      h.setIndex(glass.idx)
      mesh.add(new THREE.Mesh(h, this.glass))
    }

    return mesh
  }

  private wipe(root: THREE.Object3D) {
    root.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose()
      if (o instanceof THREE.InstancedMesh) o.dispose()
    })
    root.clear()
  }

  private place(o: THREE.Object3D, it: PlanItem, p: Project) {
    o.position.set((it.x0 + it.x1) / 2 - p.w / 2, 0.014, (it.y0 + it.y1) / 2 - p.h / 2)
    o.rotation.y = ROT[it.f]
  }

  // reset: mở dự án khác hoặc đổi khung nhà -> đặt lại đèn và camera
  update(p: Project, options: DisplayOptions, reset: boolean) {
    this.project = p
    this.options = options

    const seen = new Set<string>()
    for (const it of p.items) {
      const color = p.areas[it.a]
      const key = JSON.stringify([
        it.k, it.c, it.model, it.u, it.f, color, options.labels,
        +(it.x1 - it.x0).toFixed(3), +(it.y1 - it.y0).toFixed(3),
      ])
      let entry = this.items.get(it.id)

      seen.add(it.id)
      if (entry?.key !== key) {
        if (entry) this.removeItem(entry.mesh)
        entry = { key, mesh: this.mesh(buildItem(it, color, options.labels)) }
        entry.mesh.userData.id = it.id
        this.items.set(it.id, entry)
        this.itemGroup.add(entry.mesh)
      }
      this.place(entry.mesh, it, p)
    }
    for (const [id, { mesh }] of this.items) {
      if (seen.has(id)) continue
      this.removeItem(mesh)
      this.items.delete(id)
    }

    const shellKey = JSON.stringify([
      p.w, p.h, p.walls, p.cols, p.zones, p.texts, p.slabs, p.wallH, options.walls, options.zoneNames,
    ])
    if (shellKey !== this.shellKey) {
      this.shellKey = shellKey
      this.wipe(this.shellGroup)
      for (const [name, b] of Object.entries(buildShell(p, options))) {
        if (!b.parts.size) continue
        const mesh = this.mesh(b)
        // sàn, vạch sơn và chữ sát mặt đất: không cần đổ bóng
        if (/^(Nen|Khu|Vach|Ten)/.test(name)) mesh.castShadow = false
        this.shellGroup.add(mesh)
      }
    }

    const machines = options.people ? p.items.map((i) => [i.x0, i.y0, i.x1, i.y1, !!i.c]) : null
    const decoKey = JSON.stringify([p.w, p.h, p.people, p.slabs, options.people, options.trees, machines])
    if (decoKey !== this.decoKey) {
      this.decoKey = decoKey
      this.wipe(this.decoGroup)
      for (const { block, places } of this.decorations(p)) {
        const source = this.mesh(block)
        const instances = new THREE.InstancedMesh(source.geometry, this.material, places.length)
        places.forEach(([x, z, rotation, scale], i) => {
          instances.setMatrixAt(i, new THREE.Matrix4().compose(
            new THREE.Vector3(x, 0.012, z),
            new THREE.Quaternion().setFromAxisAngle(UP, rotation),
            new THREE.Vector3(scale, scale, scale),
          ))
        })
        instances.castShadow = true
        instances.receiveShadow = true
        this.decoGroup.add(instances)
      }
    }

    if (reset) {
      const radius = Math.hypot(p.w, p.h) / 2 + 6
      const c = this.sun.shadow.camera

      this.sun.position.set(-radius * 0.75, radius * 1.25, radius * 0.85)
      Object.assign(c, { left: -radius, right: radius, top: radius, bottom: -radius, near: 1, far: radius * 4 })
      c.updateProjectionMatrix()
      this.home()
    }
    this.renderer.shadowMap.needsUpdate = true
    this.draw()
  }

  private removeItem(mesh: THREE.Mesh) {
    this.itemGroup.remove(mesh)
    this.wipe(mesh)
  }

  // Đang kéo: chỉ dời các máy, chưa dựng lại
  movePreview(p: Project, ids: readonly string[]) {
    const moving = new Set(ids)

    this.project = p
    for (const it of p.items) {
      const mesh = moving.has(it.id) && this.items.get(it.id)?.mesh
      if (mesh) this.place(mesh, it, p)
    }
    this.renderer.shadowMap.needsUpdate = true
    this.select(ids)
  }

  // Người quay mặt về máy gần nhất; dải cây xanh bao quanh nhà
  private decorations(p: Project): { name: string, block: B, places: Placement[] }[] {
    const out: { name: string, block: B, places: Placement[] }[] = []
    const add = (name: string, block: B, places: Placement[]) => {
      if (places.length) out.push({ name, block, places })
    }

    if (this.options.people) {
      const machines = p.items
        .filter((i) => i.c || i.k === 'insp')
        .map((i): Point => [(i.x0 + i.x1) / 2, (i.y0 + i.y1) / 2])
      const places = p.people.map(([x, y]): Placement => {
        let nearest: Point | null = null
        let best = Infinity
        for (const m of machines) {
          const d = (m[0] - x) ** 2 + (m[1] - y) ** 2
          if (d < best) {
            best = d
            nearest = m
          }
        }
        return [x - p.w / 2, y - p.h / 2, nearest ? Math.atan2(nearest[0] - x, nearest[1] - y) : 0, 1]
      })

      // hai màu áo xen kẽ
      add('Nguoi_1', person('Ao'), places.filter((_, i) => i % 2 === 0))
      add('Nguoi_2', person('May_Xam'), places.filter((_, i) => i % 2 === 1))
    }

    if (this.options.trees) {
      // phần bao ngoài gồm cả các sàn phụ
      const x0 = Math.min(0, ...p.slabs.map((s) => s[0]))
      const y0 = Math.min(0, ...p.slabs.map((s) => s[1]))
      const x1 = Math.max(p.w, ...p.slabs.map((s) => s[2]))
      const y1 = Math.max(p.h, ...p.slabs.map((s) => s[3]))
      const gap = 2.2
      const width = 2
      const X = [x0 - gap - p.w / 2, x1 + gap - p.w / 2]
      const Z = [y0 - gap - p.h / 2, y1 + gap - p.h / 2]
      const beds = new B(3)
      // 3 kiểu cây + 3 kiểu bụi
      const plants: Placement[][] = [[], [], [], [], [], []]
      const band = (bx0: number, bz0: number, bx1: number, bz1: number) => {
        beds.box(bx0, -bz1, -0.27, bx1, -bz0, -0.03, 'Be_Tong', 0.04)
        beds.box(bx0 + 0.15, -bz1 + 0.15, -0.1, bx1 - 0.15, -bz0 - 0.15, 0.02, 'Co', 0.03)
        const count = (bx1 - bx0) * (bz1 - bz0) / 1.7
        for (let i = 0; i < count; i++) {
          const isTree = beds.rnd() < 0.22
          plants[(isTree ? 0 : 3) + Math.floor(beds.rnd() * 3)].push([
            bx0 + 0.45 + beds.rnd() * (bx1 - bx0 - 0.9),
            bz0 + 0.45 + beds.rnd() * (bz1 - bz0 - 0.9),
            beds.rnd() * 6,
            0.8 + beds.rnd() * 0.4,
          ])
        }
      }

      band(X[0] - width, Z[0] - width, X[1] + width, Z[0])
      band(X[0] - width, Z[1], X[1] + width, Z[1] + width)
      band(X[0] - width, Z[0] + 0.3, X[0], Z[1] - 0.3)
      band(X[1], Z[0] + 0.3, X[1] + width, Z[1] - 0.3)

      add('Vuon', beds, [[0, 0, 0, 1]])
      plants.forEach((places, i) => add(
        `${i < 3 ? 'Cay' : 'Bui'}_${i + 1}`,
        i < 3 ? tree(i) : bush(i),
        places,
      ))
    }

    return out
  }

  // =======================================================
  // CAMERA
  // =======================================================

  // Lùi máy quay vừa đủ để mọi góc nhà nằm trong khung
  view(name: CameraView) {
    const p = this.project
    if (!p) return

    const direction = new THREE.Vector3(...VIEW_DIRECTION[name]).normalize()
    const camera = this.camera.clone()
    const margin = name === 'top' ? 1.2 : 2.6
    const corners = [-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [0, p.wallH].map((y) =>
      new THREE.Vector3(x * (p.w / 2 + margin), y, z * (p.h / 2 + margin)))))
    const target = new THREE.Vector3()
    let distance = 900

    camera.near = 0.1
    camera.updateProjectionMatrix()

    // tìm khoảng cách rồi dời tâm về giữa khung, lặp vài lần là ổn định
    for (let pass = 0; pass < 4; pass++) {
      let near = 5
      let far = 900
      for (let i = 0; i < 24; i++) {
        const mid = (near + far) / 2
        camera.position.copy(target).addScaledVector(direction, mid)
        camera.lookAt(target)
        camera.updateMatrixWorld()
        const fits = corners.every((q) => {
          const v = q.clone().project(camera)
          return Math.abs(v.x) < 0.97 && Math.abs(v.y) < 0.93 && v.z < 1
        })
        if (fits) far = mid
        else near = mid
      }
      distance = far

      const projected = corners.map((q) => q.clone().project(camera))
      const xs = projected.map((v) => v.x)
      const ys = projected.map((v) => v.y)
      const ray = new THREE.Raycaster()
      ray.setFromCamera(new THREE.Vector2(
        (Math.max(...xs) + Math.min(...xs)) / 2,
        (Math.max(...ys) + Math.min(...ys)) / 2,
      ), camera)
      const hit = ray.ray.intersectPlane(FLOOR, new THREE.Vector3())
      if (hit) target.copy(hit)
    }

    this.fly(target, direction.multiplyScalar(distance))
  }

  // Về toàn cảnh ngay, không chuyển động
  private home() {
    if (!this.project || !this.sized) return
    this.view('iso')
    this.flight?.(1)
    this.animate = null
    this.draw()
  }

  private flight: ((t: number) => void) | null = null

  private fly(target: THREE.Vector3, offset: THREE.Vector3) {
    const fromTarget = this.controls.target.clone()
    const fromPosition = this.camera.position.clone()
    const toPosition = target.clone().add(offset)
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 550
    const start = performance.now()

    this.flight = (t) => {
      const e = 1 - (1 - t) ** 3
      this.controls.target.lerpVectors(fromTarget, target, e)
      this.camera.position.lerpVectors(fromPosition, toPosition, e)
      this.camera.lookAt(this.controls.target)
      if (t >= 1) this.controls.update()
    }
    this.animate = () => {
      const t = Math.min(1, (performance.now() - start) / duration)
      if (t >= 1) this.animate = null
      this.flight?.(t)
      if (t < 1) this.draw()
    }
    this.draw()
  }

  focus([x0, y0, x1, y1]: Rect) {
    const p = this.project
    if (!p) return
    this.fly(
      new THREE.Vector3((x0 + x1) / 2 - p.w / 2, 0.8, (y0 + y1) / 2 - p.h / 2),
      new THREE.Vector3(-4.5, 6, 7.5),
    )
  }

  // =======================================================
  // CHỌN / KÉO
  // =======================================================

  select(ids: readonly string[]) {
    const p = this.project
    this.wipe(this.selectionGroup)
    if (!p) return

    const wanted = new Set(ids)
    for (const it of p.items) {
      const mesh = wanted.has(it.id) && this.items.get(it.id)?.mesh
      if (!mesh) continue

      mesh.geometry.computeBoundingBox()
      const h = mesh.geometry.boundingBox?.max.y ?? 1
      const w = it.x1 - it.x0 + 0.16
      const d = it.y1 - it.y0 + 0.16
      const box = new THREE.BoxGeometry(w, h + 0.1, d)
      const outline = new THREE.LineSegments(new THREE.EdgesGeometry(box), this.outlineMaterial)
      const halo = new THREE.Mesh(
        new THREE.PlaneGeometry(w + 0.3, d + 0.3).rotateX(-Math.PI / 2),
        this.haloMaterial,
      )
      const group = new THREE.Group()

      box.dispose()
      outline.position.y = h / 2
      halo.position.y = 0.035
      group.add(outline, halo)
      group.position.set((it.x0 + it.x1) / 2 - p.w / 2, 0, (it.y0 + it.y1) / 2 - p.h / 2)
      this.selectionGroup.add(group)
    }
    this.draw()
  }

  private ray(e: PointerEvent | MouseEvent) {
    const r = this.renderer.domElement.getBoundingClientRect()
    const caster = new THREE.Raycaster()
    caster.setFromCamera(new THREE.Vector2(
      (e.clientX - r.left) / r.width * 2 - 1,
      1 - (e.clientY - r.top) / r.height * 2,
    ), this.camera)
    return caster
  }

  private hit(e: PointerEvent | MouseEvent): string | null {
    const id: unknown = this.ray(e).intersectObjects(this.itemGroup.children, false)[0]?.object.userData.id
    return typeof id === 'string' ? id : null
  }

  // Điểm trên sàn dưới con trỏ
  private floor(e: PointerEvent): THREE.Vector3 | null {
    return this.ray(e).ray.intersectPlane(FLOOR, new THREE.Vector3())
  }

  private bind() {
    const el = this.renderer.domElement
    const { signal } = this.abort
    let drag: { from: THREE.Vector3, moved: boolean } | null = null
    let down: Point | null = null

    // capture: chạy trước OrbitControls để kịp tắt xoay khi kéo máy
    el.addEventListener('pointerdown', (e) => {
      down = [e.clientX, e.clientY]
      if (e.button) return

      const id = this.hit(e)
      const from = id && this.on.canDrag(id) ? this.floor(e) : null
      if (!from) return

      this.controls.enabled = false
      drag = { from, moved: false }
      el.setPointerCapture(e.pointerId)
    }, { capture: true, signal })

    el.addEventListener('pointermove', (e) => {
      const at = drag && this.floor(e)
      if (!drag || !at) return

      // bước 5 cm
      const dx = Math.round((at.x - drag.from.x) * 20) / 20
      const dy = Math.round((at.z - drag.from.z) * 20) / 20
      if (!drag.moved && !dx && !dy) return

      drag.moved = true
      this.on.drag(dx, dy)
    }, { signal })

    const up = (e: PointerEvent) => {
      const moved = drag?.moved
      this.controls.enabled = true
      drag = null

      if (moved) this.on.dragEnd()
      else if (down && e.type === 'pointerup' && e.button === 0
        && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) {
        this.on.pick(this.hit(e), e.shiftKey || e.ctrlKey || e.metaKey)
      }
      down = null
    }
    el.addEventListener('pointerup', up, { signal })
    el.addEventListener('pointercancel', up, { signal })

    el.addEventListener('dblclick', (e) => {
      const id = this.hit(e)
      const it = this.project?.items.find((i) => i.id === id)
      if (it) this.focus(itemRect(it))
    }, { signal })
  }

  // =======================================================
  // XUẤT
  // =======================================================

  async png(width = 2560, height = 1440): Promise<Blob> {
    const r = this.renderer
    const size = r.getSize(new THREE.Vector2())
    const ratio = r.getPixelRatio()
    const { aspect } = this.camera

    this.selectionGroup.visible = false
    r.setPixelRatio(1)
    r.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    r.render(this.scene, this.camera)

    const blob = await new Promise<Blob | null>((resolve) => {
      r.domElement.toBlob(resolve, 'image/png')
    })

    this.selectionGroup.visible = true
    r.setPixelRatio(ratio)
    r.setSize(size.x, size.y)
    this.camera.aspect = aspect
    this.camera.updateProjectionMatrix()
    this.draw()

    if (!blob) throw new Error('canvas.toBlob')
    return blob
  }

  // Lưới nhiều vật liệu có tên, chia nhóm theo khu vực, mã máy nằm trong extras (Custom Properties)
  async glb(kindLabel: (k: Kind) => string): Promise<ArrayBuffer> {
    const p = this.project
    if (!p) throw new Error('no project')

    const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js')
    const materials = new Map<string, THREE.MeshStandardMaterial>()
    const geometries: THREE.BufferGeometry[] = []

    const material = (name: string) => {
      let m = materials.get(name)
      if (!m) {
        const [color, roughness, metalness = 0, emissive = 0, opacity = 0] = matOf(name)
        m = new THREE.MeshStandardMaterial({
          color,
          roughness,
          metalness,
          name: name.startsWith('#') ? `Mau_Nhan_${name.slice(1)}` : name,
        })
        if (emissive) {
          m.emissive.set(color)
          m.emissiveIntensity = emissive
        }
        if (opacity) {
          m.transparent = true
          m.opacity = opacity
        }
        materials.set(name, m)
      }
      return m
    }

    const solid = (b: B, name: string) => {
      const parts = [...b.parts]
      const vertices = parts.reduce((s, [, q]) => s + q.pos.length, 0) / 3
      const idx = indexArray(vertices, parts.reduce((s, [, q]) => s + q.idx.length, 0))
      const pos = new Float32Array(vertices * 3)
      const nor = new Float32Array(vertices * 3)
      const g = new THREE.BufferGeometry()
      let v = 0
      let k = 0

      parts.forEach(([, q], i) => {
        pos.set(q.pos, v * 3)
        nor.set(q.nor, v * 3)
        g.addGroup(k, q.idx.length, i)
        for (const n of q.idx) idx[k++] = n + v
        v += q.pos.length / 3
      })
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
      g.setIndex(new THREE.BufferAttribute(idx, 1))
      geometries.push(g)

      const list = parts.map(([n]) => material(n))
      const mesh = new THREE.Mesh(g, list.length > 1 ? list : list[0])
      mesh.name = name
      return mesh
    }

    const root = new THREE.Group()
    root.name = p.name.replace(/\s+/g, '_')
    const group = (name: string) => {
      const g = new THREE.Group()
      g.name = name
      root.add(g)
      return g
    }

    const house = group('01_Nha_Xuong')
    for (const [name, b] of Object.entries(buildShell(p, this.options))) {
      if (b.parts.size) house.add(solid(b, name))
    }

    const areas = new Map<string, THREE.Group>()
    const used = new Map<string, number>()
    for (const it of p.items) {
      let g = areas.get(it.a)
      if (!g) {
        g = group(`May_${it.a}`)
        areas.set(it.a, g)
      }

      const base = [it.c, it.model].filter(Boolean).join(' ') || kindLabel(it.k)
      const n = (used.get(base) ?? 0) + 1
      used.set(base, n)

      const o = solid(buildItem(it, p.areas[it.a], this.options.labels), n > 1 ? `${base} #${n}` : base)
      this.place(o, it, p)
      o.userData = {
        ma_may: it.c,
        model: it.model,
        loai: kindLabel(it.k),
        khu_vuc: it.a,
        rong_x_m: +(it.x1 - it.x0).toFixed(2),
        sau_y_m: +(it.y1 - it.y0).toFixed(2),
        ...(it.u ? { can_doi_chieu: 1 } : {}),
      }
      g.add(o)
    }

    const deco = group('90_Nguoi_Canh_Quan')
    for (const { name, block, places } of this.decorations(p)) {
      const source = solid(block, name)
      places.forEach(([x, z, rotation, scale], i) => {
        const o = new THREE.Mesh(source.geometry, source.material)
        o.name = `${name}_${i + 1}`
        o.position.set(x, 0.012, z)
        o.rotation.y = rotation
        o.scale.setScalar(scale)
        deco.add(o)
      })
    }

    try {
      const result = await new GLTFExporter().parseAsync(root, { binary: true })
      if (!(result instanceof ArrayBuffer)) throw new Error('GLB')
      return result
    } finally {
      for (const g of geometries) g.dispose()
      for (const m of materials.values()) m.dispose()
    }
  }
}
