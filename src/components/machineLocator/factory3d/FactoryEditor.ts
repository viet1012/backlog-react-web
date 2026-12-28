import { getCurrentLanguage } from '../../../i18n/i18nContext'
import { saveBlob } from '../../../utils/download'
import { listFloors, loadMachineStore } from '../../../services/machineLocatorService'
import { errorDetail, notify } from '../../common/notify/notifyStore'
import { blenderScript } from './blenderScript'
import type { DetectRequest, DetectResponse } from './detect.worker'
import { applyLocatorSync, planLocatorSync, type SyncPlan } from './locatorSync'
import { factory3dMessages } from './messages'
import { Plan2D } from './Plan2D'
import { isPresetKey, PRESETS, usesPresetImage, type PresetKey } from './presets'
import {
  addArea,
  applyDetection,
  buildItemsCsv,
  calibrate,
  fileBaseName,
  itemRect,
  moveSelection,
  needsReview,
  newItemId,
  parseProject,
  projectFromImage,
  removeSelection,
  resizeSelection,
  rotateItem,
  serializeProject,
  setFrame,
} from './project'
import { deleteStoredProject, listStoredProjects, loadStoredProject, saveStoredProject } from './projectStore'
import { Scene3D } from './Scene3D'
import {
  DEFAULT_COLUMN,
  type CameraView,
  type DisplayOptions,
  type PlanItem,
  type Point,
  type Project,
  type Rect,
  type Selection,
  type Tool,
  type WallKind,
} from './types'

/*
 * BỘ ĐIỀU KHIỂN TAB 3D
 * Giữ dự án đang mở, lịch sử hoàn tác, và nối bản vẽ 2D với cảnh 3D.
 * React đọc qua useSyncExternalStore: state luôn được thay bằng đối tượng mới, không sửa tại chỗ
 * (React Compiler nhớ theo tham chiếu). Đang kéo thì chỉ 2 khung nhìn đổi, thả tay mới ghi vào state.
 */

type Busy = 'open' | 'detect' | 'sync' | 'png' | 'glb'

// Đề xuất lấy từ Machine Locator đang chờ người dùng duyệt
export interface SyncState extends SyncPlan {
  // tên layout nguồn, vd "Fac A"
  source: string
  // dòng đang xem trên bản vẽ
  active: string | null
}

export interface CodeRun {
  ids: string[]
  at: number
}

export interface EditorState {
  key: string
  project: Project | null
  sel: Selection[]
  // tăng mỗi lần chọn / vẽ trên khung nhìn (không tính chọn từ danh sách) -> hiện tab Thiết bị
  pickSeq: number
  tool: Tool
  options: DisplayOptions
  // đã kéo xong đoạn đặt tỷ lệ: chiều dài theo tỷ lệ hiện tại (m), chờ nhập số mm
  measured: number | null
  // đang gõ mã lần lượt
  codes: CodeRun | null
  sync: SyncState | null
  canUndo: boolean
  canRedo: boolean
  busy: Busy | null
  imageReady: boolean
  webglFailed: boolean
  // tên các dự án lưu trong trình duyệt
  names: Record<string, string>
}

const MAX_UNDO = 60
const SAVE_DELAY = 500

const L = () => factory3dMessages[getCurrentLanguage()]

const formatMetre = (v: number, digits = 1) =>
  v.toLocaleString(getCurrentLanguage() === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: digits })

// nhường 1 nhịp để dòng "Đang dựng…" kịp hiện trước khi luồng chính bận
const tick = () => new Promise((resolve) => setTimeout(resolve, 30))

const readDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result))
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(blob)
})

export class FactoryEditor {
  private readonly initialKey: string
  private readonly fallbackKey: PresetKey
  private readonly canEdit: boolean
  private readonly listeners = new Set<() => void>()
  private state: EditorState
  private plan: Plan2D | null = null
  private scene: Scene3D | null = null
  // ảnh bản vẽ người dùng thêm
  private imageBlob: Blob | null = null
  private bitmap: ImageBitmap | null = null
  private undoStack: Project[] = []
  private redoStack: Project[] = []
  // dự án tạm trong lúc kéo
  private draft: Project | null = null
  private openSeq = 0
  private imageSeq = 0
  private saveTimer: ReturnType<typeof setTimeout> | undefined
  private worker: Worker | null = null
  private lastArea = ''

  constructor(initialKey: string, fallbackKey: PresetKey, canEdit: boolean) {
    this.initialKey = initialKey
    this.fallbackKey = fallbackKey
    this.canEdit = canEdit
    this.state = {
      key: initialKey,
      project: null,
      sel: [],
      pickSeq: 0,
      tool: 'sel',
      options: { labels: true, zoneNames: true, walls: true, people: true, trees: true },
      measured: null,
      codes: null,
      sync: null,
      canUndo: false,
      canRedo: false,
      busy: 'open',
      imageReady: false,
      webglFailed: false,
      names: {},
    }
  }

  readonly getState = () => this.state

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private set(changes: Partial<EditorState>) {
    this.state = { ...this.state, ...changes }
    for (const listener of this.listeners) listener()
  }

  // =======================================================
  // GẮN / GỠ KHUNG NHÌN
  // Trang bị ẩn (KeepAliveOutlet) cũng gỡ: trả lại WebGL và ảnh nền, hiện lại thì dựng lại từ state
  // =======================================================

  mount(planEl: HTMLElement, sceneEl: HTMLElement) {
    this.plan = new Plan2D(planEl, {
      select: (sel) => this.select(sel),
      move: (dx, dy) => this.preview((p, base) => moveSelection(p, base, this.state.sel, dx, dy)),
      resize: (handle, at) => this.preview((p, base) => resizeSelection(p, base, this.state.sel[0], handle, at)),
      editEnd: this.endPreview,
      tap: this.tap,
      drawn: this.drawn,
      open: (it) => this.scene?.focus(itemRect(it)),
    })

    let webglFailed = false
    try {
      this.scene = new Scene3D(sceneEl, {
        canDrag: (id) => this.canEdit && this.selectedIds().includes(id),
        drag: (dx, dy) => this.preview((p, base) => moveSelection(p, base, this.state.sel, dx, dy)),
        dragEnd: this.endPreview,
        pick: this.pick,
      })
    } catch {
      webglFailed = true
    }
    this.set({ webglFailed })

    if (this.state.project) {
      this.syncViews(true)
      this.plan.fit()
      void this.loadImage()
    } else {
      void this.refreshNames()
      void this.open(this.initialKey)
    }
  }

  unmount() {
    this.endPreview()
    this.flushSave()
    this.cancelDetect()
    this.plan?.dispose()
    this.scene?.dispose()
    this.plan = null
    this.scene = null
    this.imageSeq++
    this.bitmap?.close()
    this.bitmap = null
    this.set({ imageReady: false })
  }

  private syncViews(reset = false) {
    const { project, sel, tool, options, sync } = this.state
    if (!project) return

    this.plan?.setTool(tool, this.canEdit)
    this.plan?.setProject(project, sel)
    this.plan?.setGhost(sync?.rows.find((r) => r.id === sync.active)?.rect ?? null)
    this.scene?.update(project, options, reset)
    this.scene?.select(this.selectedIds())
  }

  // =======================================================
  // MỞ / LƯU DỰ ÁN
  // =======================================================

  private async refreshNames() {
    const stored = await listStoredProjects().catch(() => [])
    this.set({ names: { ...Object.fromEntries(stored.map((s) => [s.key, s.name])), ...this.state.names } })
  }

  readonly open = async (key: string) => {
    const seq = ++this.openSeq

    this.flushSave()
    this.cancelDetect()
    this.set({ busy: 'open' })

    try {
      const stored = await loadStoredProject(key).catch(() => undefined)
      // dự án tự thêm đã bị xoá ở tab trình duyệt khác -> mở xưởng mặc định
      const target = stored || isPresetKey(key) ? key : this.fallbackKey
      const data: unknown = stored?.project
        ?? JSON.parse((await PRESETS[target as PresetKey].load()).default)
      const project = parseProject(data, target)

      if (!project) throw new Error(L().notProject)
      await tick()
      if (seq === this.openSeq) this.show(target, project, stored?.image ?? null)
    } catch (e) {
      if (seq === this.openSeq) notify.error(L().openFailed, { detail: errorDetail(e) })
    } finally {
      if (seq === this.openSeq) this.set({ busy: null })
    }
  }

  private show(key: string, project: Project, image: Blob | null, tool: Tool = 'sel') {
    this.undoStack = []
    this.redoStack = []
    this.draft = null
    this.imageBlob = image
    this.set({
      key,
      project,
      sel: [],
      tool,
      measured: null,
      codes: null,
      sync: null,
      canUndo: false,
      canRedo: false,
      names: { ...this.state.names, [key]: project.name },
    })
    this.syncViews(true)
    this.plan?.fit()
    void this.loadImage()
  }

  private async loadImage() {
    const seq = ++this.imageSeq
    const ref = this.state.project?.img?.ref

    this.plan?.setImage(null)
    this.bitmap?.close()
    this.bitmap = null
    this.set({ imageReady: false })

    try {
      let blob = this.imageBlob
      if (!blob && isPresetKey(ref)) {
        const response = await fetch(PRESETS[ref].imageUrl)
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        blob = await response.blob()
      }
      if (!blob) return

      const bitmap = await createImageBitmap(blob)
      if (seq !== this.imageSeq || !this.plan) {
        bitmap.close()
        return
      }
      this.bitmap = bitmap
      this.plan.setImage(bitmap)
      this.set({ imageReady: true })
    } catch (e) {
      if (seq === this.imageSeq) notify.warning(L().drawingFailed, { detail: errorDetail(e) })
    }
  }

  private scheduleSave() {
    clearTimeout(this.saveTimer)
    this.saveTimer = setTimeout(() => this.flushSave(), SAVE_DELAY)
  }

  private cancelSave() {
    clearTimeout(this.saveTimer)
    this.saveTimer = undefined
  }

  private flushSave() {
    const { key, project } = this.state
    if (this.saveTimer === undefined || !project) return

    this.cancelSave()
    saveStoredProject(key, { project: serializeProject(project), image: this.imageBlob }).catch((e: unknown) => {
      notify.error(L().storeFailed, { key: 'factory3d-store', detail: errorDetail(e) })
    })
  }

  // Ảnh = bản vẽ mới; còn lại = file dự án. true = bản vẽ mới, cần nhìn khung 2D
  async openFile(file: File): Promise<boolean> {
    const seq = ++this.openSeq
    const key = `u${Date.now().toString(36)}`
    const isImage = file.type.startsWith('image/')

    this.flushSave()
    this.cancelDetect()
    this.set({ busy: 'open' })

    try {
      if (isImage) {
        let size: { width: number, height: number }
        try {
          const bitmap = await createImageBitmap(file)
          size = { width: bitmap.width, height: bitmap.height }
          bitmap.close()
        } catch {
          notify.error(L().imageFailed)
          return false
        }
        if (seq !== this.openSeq) return false
        this.show(key, projectFromImage(file.name.replace(/\.\w+$/, ''), size.width, size.height), file, 'cal')
        this.scheduleSave()
        return true
      }

      let data: Record<string, unknown> | null = null
      try {
        data = JSON.parse(await file.text()) as Record<string, unknown> | null
      } catch {
        // không phải JSON: báo cùng một câu ở dưới
      }
      const project = parseProject(data, file.name.replace(/\.\w+$/, ''))
      if (!project) {
        notify.error(L().notProject)
        return false
      }

      const imgData = data?.imgData
      const image = typeof imgData === 'string' && imgData.startsWith('data:image/')
        ? await (await fetch(imgData)).blob()
        : null
      if (!image && !isPresetKey(project.img?.ref)) project.img = null

      await tick()
      if (seq !== this.openSeq) return false
      this.show(key, project, image)
      this.scheduleSave()
      return false
    } catch (e) {
      notify.error(L().openFailed, { detail: errorDetail(e) })
      return false
    } finally {
      if (seq === this.openSeq) this.set({ busy: null })
    }
  }

  // Xưởng có sẵn: bỏ bản đã sửa, về bản gốc. Dự án tự thêm: xoá hẳn
  async discardProject() {
    const { key } = this.state

    this.cancelSave()
    try {
      await deleteStoredProject(key)
    } catch (e) {
      notify.error(L().openFailed, { detail: errorDetail(e) })
      return
    }

    const { [key]: _gone, ...names } = this.state.names
    this.set({ names })
    await this.open(isPresetKey(key) ? key : this.fallbackKey)
  }

  // =======================================================
  // SỬA
  // =======================================================

  selectedIds(): string[] {
    const { project, sel } = this.state
    return sel.flatMap((s) => (s.t === 'items' && project?.items[s.i] ? [project.items[s.i].id] : []))
  }

  private indexesOf(project: Project, ids: readonly string[]): Selection[] {
    return project.items.flatMap((it, i) => (ids.includes(it.id) ? [{ t: 'items', i }] : []))
  }

  commit(edit: (p: Project) => void, sel?: (p: Project) => Selection[]) {
    const { project } = this.state
    if (!project || !this.canEdit) return

    const next = structuredClone(project)
    edit(next)
    this.apply(next, sel?.(next))
  }

  private apply(next: Project, sel = this.state.sel, reset = false) {
    const { project } = this.state
    if (!project) return

    this.draft = null
    this.undoStack = [...this.undoStack.slice(1 - MAX_UNDO), project]
    this.redoStack = []
    this.replace(next, sel, reset)
  }

  private replace(project: Project, sel: Selection[], reset: boolean) {
    const before = this.state.project?.img
    const { img } = project
    // đổi tỷ lệ / khung nhà: toạ độ trong danh sách đề xuất không còn đúng
    if (img?.k !== before?.k || img?.x0 !== before?.x0 || img?.y0 !== before?.y0) this.cancelSync()

    this.set({
      project,
      sel,
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
      names: { ...this.state.names, [this.state.key]: project.name },
    })
    this.syncViews(reset)
    this.scheduleSave()
  }

  readonly undo = () => this.step(this.undoStack, this.redoStack)

  readonly redo = () => this.step(this.redoStack, this.undoStack)

  private step(from: Project[], to: Project[]) {
    const { project } = this.state
    const target = from.at(-1)
    if (!project || !target) return

    from.pop()
    to.push(project)
    this.draft = null
    this.set({ codes: null, measured: null })
    // đổi tỷ lệ / khung nhà thì kích thước nhà khác -> đặt lại camera
    const reset = target.w !== project.w || target.h !== project.h
    this.replace(target, [], reset)
    if (reset) this.plan?.fit()
  }

  // Kéo / đổi kích thước: tính lại từ dự án lúc bắt đầu, chỉ vẽ lên 2 khung nhìn
  private preview(edit: (p: Project, base: Project) => void) {
    const { project, sel } = this.state
    if (!project || !this.canEdit || !sel.length) return

    const draft = structuredClone(project)
    edit(draft, project)
    this.draft = draft
    this.plan?.setProject(draft, sel)
    this.scene?.movePreview(draft, this.selectedIds())
  }

  private readonly endPreview = () => {
    if (this.draft) this.apply(this.draft)
  }

  select(sel: Selection[], fromList = false) {
    this.set({ sel, codes: null })
    if (sel.length && !fromList) this.markPicked()
    this.syncSelection()
  }

  private markPicked() {
    this.set({ pickSeq: this.state.pickSeq + 1 })
  }

  private syncSelection() {
    const { project, sel } = this.state
    if (project) this.plan?.setProject(project, sel)
    this.scene?.select(this.selectedIds())
  }

  private readonly pick = (id: string | null, additive: boolean) => {
    const { project } = this.state
    if (!project) return

    if (!id) {
      if (!additive) this.select([])
      return
    }

    const ids = this.selectedIds()
    this.select(this.indexesOf(
      project,
      !additive ? [id] : ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
    ))
  }

  // Chọn từ danh sách: đưa cả 2 khung nhìn tới máy
  reveal(ids: readonly string[]) {
    const { project } = this.state
    if (!project) return

    this.select(this.indexesOf(project, ids), true)
    const it = project.items.find((i) => i.id === ids[0])
    if (it) this.goTo(it)
  }

  goTo(it: PlanItem) {
    this.goToRect(itemRect(it))
  }

  private goToRect(rect: Rect) {
    this.plan?.goTo(rect)
    this.scene?.focus(rect)
  }

  updateSelected(changes: Partial<Pick<PlanItem, 'k' | 'f' | 'a'>>) {
    if (changes.a) this.lastArea = changes.a
    const ids = new Set(this.selectedIds())
    this.commit((p) => {
      for (const i of p.items) if (ids.has(i.id)) Object.assign(i, changes)
    })
  }

  updateItem(id: string, edit: (i: PlanItem) => void) {
    this.commit((p) => {
      const it = p.items.find((i) => i.id === id)
      if (it) edit(it)
    })
  }

  addArea(area: string, assign: boolean) {
    if (!area) return
    const ids = new Set(assign ? this.selectedIds() : [])
    if (assign) this.lastArea = area
    this.commit((p) => {
      addArea(p, area)
      for (const i of p.items) if (ids.has(i.id)) i.a = area
    })
  }

  readonly removeSelected = () => {
    const { sel } = this.state
    if (!sel.length) return
    this.set({ codes: null })
    this.commit((p) => removeSelection(p, sel), () => [])
  }

  readonly duplicateSelected = () => {
    const ids = new Set(this.selectedIds())
    if (!ids.size) return

    const copies: string[] = []
    this.commit((p) => {
      for (const it of p.items.filter((i) => ids.has(i.id))) {
        const id = newItemId()
        copies.push(id)
        p.items.push({
          ...it, id, c: '', u: false, x0: it.x0 + 0.4, x1: it.x1 + 0.4, y0: it.y0 + 0.4, y1: it.y1 + 0.4,
        })
      }
    }, (p) => this.indexesOf(p, copies))
  }

  readonly rotateSelected = () => {
    const ids = new Set(this.selectedIds())
    if (!ids.size) return
    this.commit((p) => {
      for (const i of p.items) if (ids.has(i.id)) rotateItem(i)
    })
  }

  nudge(dx: number, dy: number) {
    const { project, sel } = this.state
    if (project && sel.length) this.commit((p) => moveSelection(p, project, sel, dx, dy))
  }

  // =======================================================
  // CÔNG CỤ VẼ
  // =======================================================

  readonly setTool = (tool: Tool) => {
    this.set({ tool, measured: null })
    this.plan?.setTool(tool, this.canEdit)
  }

  readonly escape = () => {
    if (this.state.tool !== 'sel') this.setTool('sel')
    else this.select([])
  }

  private readonly tap = (tool: Tool, at: Point) => {
    const [x, y] = at.map((v) => Math.round(v * 20) / 20)

    if (tool === 'col') this.commit((p) => { p.cols.push([x, y, DEFAULT_COLUMN]) })
    else if (tool === 'man') this.commit((p) => { p.people.push([x, y]) })
    else if (tool === 'text') {
      this.commit(
        (p) => { p.texts.push({ t: L().newText, x, y, s: 0.6, r: 0 }) },
        (p) => [{ t: 'texts', i: p.texts.length - 1 }],
      )
      this.markPicked()
      this.setTool('sel')
    }
  }

  private readonly drawn = (tool: Tool, a: Point, b: Point) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])

    if (tool === 'cal') {
      this.set({ measured: length })
      return
    }
    if (tool === 'ruler') {
      notify.info(L().distance(formatMetre(length, 2)), { key: 'factory3d-ruler' })
      return
    }
    if (tool === 'wallw' || tool === 'wallg' || tool === 'walls') {
      const kind = tool.at(-1) as WallKind
      this.commit((p) => { p.walls.push([...a, ...b, kind]) })
      return
    }

    const r: Rect = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]
    if (r[2] - r[0] <= 0.15 || r[3] - r[1] <= 0.15) return

    if (tool === 'zone') this.commit((p) => { p.zones.push(r) })
    else if (tool === 'frame') this.reshape((p) => setFrame(p, r), 'sel')
    else if (tool === 'item') {
      this.commit((p) => {
        const area = [this.lastArea, p.items.at(-1)?.a].find((x) => x && x in p.areas) ?? Object.keys(p.areas)[0]
        p.items.push({
          id: newItemId(), k: 'may', c: '', model: '', x0: r[0], y0: r[1], x1: r[2], y1: r[3], f: 'S', a: area, u: false,
        })
      }, (p) => [{ t: 'items', i: p.items.length - 1 }])
      this.markPicked()
      this.setTool('sel')
    }
  }

  // Đổi tỷ lệ / khung nhà: toạ độ mọi thứ thay đổi, đặt lại cả 2 khung nhìn
  private reshape(edit: (p: Project) => void, tool: Tool) {
    const { project } = this.state
    if (!project || !this.canEdit) return

    const next = structuredClone(project)
    edit(next)
    this.set({ tool, measured: null })
    this.apply(next, [], true)
    this.plan?.fit()
  }

  applyScale(mm: number) {
    const { measured, project } = this.state
    if (!measured || !project) return

    if (!(mm >= 100) || !Number.isFinite(mm)) {
      notify.warning(L().scaleInvalid)
      return
    }
    this.reshape((p) => calibrate(p, measured, mm / 1000), project.framed ? 'sel' : 'frame')

    const img = this.state.project?.img
    if (img) notify.success(L().scaled(formatMetre(img.w * img.k)))
  }

  // =======================================================
  // NHẬN DIỆN + GÕ MÃ
  // =======================================================

  readonly autodetect = () => {
    const { project, busy } = this.state
    const img = project?.img

    if (busy) return
    if (!project || !img || !this.bitmap) {
      notify.warning(L().detectNoImage)
      return
    }
    if (!project.framed) {
      notify.warning(L().detectNeedsFrame)
      return
    }

    const { width: w, height: h } = this.bitmap
    const canvas = new OffscreenCanvas(w, h)
    const g = canvas.getContext('2d', { willReadFrequently: true })
    if (!g) return

    // nền trắng: ảnh PNG trong suốt không bị thành mực đen
    g.fillStyle = '#fff'
    g.fillRect(0, 0, w, h)
    g.drawImage(this.bitmap, 0, 0)

    const worker = new Worker(new URL('./detect.worker.ts', import.meta.url), { type: 'module' })
    const request: DetectRequest = {
      rgba: g.getImageData(0, 0, w, h).data as Uint8ClampedArray<ArrayBuffer>,
      w,
      h,
      k: img.k,
      frame: [img.x0, img.y0, img.x0 + project.w / img.k, img.y0 + project.h / img.k],
    }

    this.worker = worker
    this.set({ busy: 'detect' })
    worker.onerror = () => {
      this.cancelDetect()
      notify.error(L().detectFailed)
    }
    worker.onmessage = ({ data }: MessageEvent<DetectResponse>) => {
      this.cancelDetect()
      if ('error' in data) {
        notify.error(L().detectFailed, { detail: data.error })
        return
      }

      const next = structuredClone(this.state.project)
      const added = next && applyDetection(next, data.ok)
      if (!next || !added || !(added.items || added.cols)) {
        notify.info(L().detectedNone)
        return
      }
      this.apply(next)
      notify.success(L().detected(added.items, added.cols))
    }
    worker.postMessage(request, [request.rgba.buffer])
  }

  // Đổi dự án / rời tab giữa chừng: bỏ kết quả của ảnh cũ
  private cancelDetect() {
    if (!this.worker) return
    this.worker.terminate()
    this.worker = null
    this.set({ busy: null })
  }

  readonly startCodes = () => {
    const ids = this.state.project?.items.filter(needsReview).map((i) => i.id) ?? []
    if (!ids.length) {
      notify.info(L().codesNone)
      return
    }
    this.cancelSync()
    this.goToCode({ ids, at: 0 })
  }

  readonly nextCode = () => {
    const { codes } = this.state
    if (codes) this.goToCode({ ...codes, at: codes.at + 1 })
  }

  readonly stopCodes = () => this.set({ codes: null })

  private goToCode({ ids, at }: CodeRun) {
    const { project } = this.state
    if (!project) return

    // bỏ qua máy đã bị xoá trong lúc gõ
    while (at < ids.length && !project.items.some((i) => i.id === ids[at])) at++

    const it = project.items.find((i) => i.id === ids[at])
    if (!it) {
      this.select([])
      notify.success(L().codesDone)
      return
    }
    this.set({ sel: this.indexesOf(project, [it.id]), codes: { ids, at }, tool: 'sel' })
    this.syncSelection()
    this.goTo(it)
  }

  saveCode(id: string, value: string) {
    this.updateItem(id, (i) => {
      i.c = value
      i.u = value.includes('?')
    })
    this.nextCode()
  }

  rejectMachine(id: string) {
    this.commit((p) => { p.items = p.items.filter((i) => i.id !== id) }, () => [])
    this.nextCode()
  }

  // =======================================================
  // LẤY MÃ / VỊ TRÍ TỪ MACHINE LOCATOR
  // Chỉ đọc dữ liệu đã lưu trên server; không ghi gì ngược lại
  // =======================================================

  readonly loadSync = async () => {
    const ref = this.state.project?.img?.ref
    if (!isPresetKey(ref) || this.state.busy || !this.canEdit) return

    const seq = this.openSeq
    this.setTool('sel')
    this.set({ busy: 'sync', codes: null })

    try {
      const layout = (await listFloors()).find((l) => usesPresetImage(ref, l.image))
      const store = layout && await loadMachineStore(layout)
      const { project } = this.state
      // đã mở dự án khác trong lúc chờ
      if (seq !== this.openSeq || !project) return

      const plan = store ? planLocatorSync(project, store.data) : null
      if (!layout || !plan) notify.warning(L().syncMismatch)
      else if (!plan.rows.length) notify.success(L().syncNothing(layout.name))
      else {
        this.select([])
        this.set({ sync: { ...plan, source: layout.name, active: null } })
      }
    } catch (e) {
      if (seq === this.openSeq) notify.error(L().syncFailed, { detail: errorDetail(e) })
    } finally {
      if (seq === this.openSeq) this.set({ busy: null })
    }
  }

  toggleSync(ids: readonly string[], on: boolean) {
    const { sync } = this.state
    if (!sync) return
    this.set({ sync: { ...sync, rows: sync.rows.map((r) => (ids.includes(r.id) ? { ...r, on } : r)) } })
  }

  // Bấm một dòng: đưa cả 2 khung nhìn tới đó, vẽ khung của Machine Locator; bấm lại thì thu gọn
  showSyncRow(id: string) {
    const { sync, project } = this.state
    const row = sync?.rows.find((r) => r.id === id)
    if (!sync || !row || !project) return

    const active = sync.active === id ? null : id
    this.select(active && row.itemId ? this.indexesOf(project, [row.itemId]) : [], true)
    this.set({ sync: { ...sync, active } })
    this.plan?.setGhost(active ? row.rect : null)
    if (active) this.goToRect(row.rect)
  }

  readonly cancelSync = () => {
    if (!this.state.sync) return
    this.set({ sync: null })
    this.plan?.setGhost(null)
  }

  readonly applySync = () => {
    const { sync, project } = this.state
    if (!sync || !project || !this.canEdit) return

    const next = structuredClone(project)
    const applied = applyLocatorSync(next, sync.rows)

    this.cancelSync()
    if (!applied) return
    this.apply(next, [])
    notify.success(L().syncDone(applied, sync.source))
  }

  // =======================================================
  // HIỂN THỊ
  // =======================================================

  setOption(name: keyof DisplayOptions, on: boolean) {
    this.set({ options: { ...this.state.options, [name]: on } })
    this.syncViews()
  }

  setDrawingAlpha(alpha: number) {
    this.plan?.setAlpha(alpha)
  }

  readonly fitPlan = () => this.plan?.fit()

  viewFrom(view: CameraView) {
    this.scene?.view(view)
  }

  drawCrop(canvas: HTMLCanvasElement, rect: Rect, quarterTurns: number) {
    this.plan?.crop(canvas, rect, quarterTurns)
  }

  // =======================================================
  // XUẤT
  // =======================================================

  private baseName() {
    return fileBaseName(this.state.project?.name ?? '')
  }

  readonly saveProjectFile = async () => {
    const { project } = this.state
    if (!project) return

    try {
      const data = {
        ...serializeProject(project),
        ...(this.imageBlob ? { imgData: await readDataUrl(this.imageBlob) } : {}),
      }
      saveBlob(new Blob([JSON.stringify(data)], { type: 'application/json' }), `${this.baseName()}.xuong`)
    } catch (e) {
      notify.error(L().exportFailed, { detail: errorDetail(e) })
    }
  }

  readonly exportCsv = () => {
    const { project } = this.state
    if (!project) return

    const t = L()
    const csv = buildItemsCsv(project, t.csvHeader, (k) => t.kinds[k])
    saveBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${this.baseName()}_${t.csvSuffix}.csv`)
  }

  readonly exportPng = async () => {
    const { scene } = this
    if (!scene || this.state.busy) return

    this.set({ busy: 'png' })
    try {
      await tick()
      saveBlob(await scene.png(), `${this.baseName()}.png`)
    } catch (e) {
      notify.error(L().exportFailed, { detail: errorDetail(e) })
    } finally {
      this.set({ busy: null })
    }
  }

  // Tên file đã tạo; null = lỗi (đã báo)
  readonly exportGlb = async (): Promise<string | null> => {
    const { scene } = this
    if (!scene || this.state.busy) return null

    this.set({ busy: 'glb' })
    try {
      await tick()
      const file = `${this.baseName()}.glb`
      const { kinds } = L()
      saveBlob(new Blob([await scene.glb((k) => kinds[k])], { type: 'model/gltf-binary' }), file)
      return file
    } catch (e) {
      notify.error(L().exportFailed, { detail: errorDetail(e) })
      return null
    } finally {
      this.set({ busy: null })
    }
  }

  saveBlenderScript(glbFile: string) {
    const { project } = this.state
    if (!project) return
    saveBlob(
      new Blob([blenderScript(glbFile, project)], { type: 'text/x-python' }),
      glbFile.replace(/\.glb$/, '_blender.py'),
    )
  }
}
