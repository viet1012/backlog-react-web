import CropSquareRoundedIcon from '@mui/icons-material/CropSquareRounded'
import GarageRoundedIcon from '@mui/icons-material/GarageRounded'
import HelpOutlineRoundedIcon from '@mui/icons-material/HelpOutlineRounded'
import HighlightAltRoundedIcon from '@mui/icons-material/HighlightAltRounded'
import HorizontalRuleRoundedIcon from '@mui/icons-material/HorizontalRuleRounded'
import KeyboardRoundedIcon from '@mui/icons-material/KeyboardRounded'
import NearMeRoundedIcon from '@mui/icons-material/NearMeRounded'
import PersonRoundedIcon from '@mui/icons-material/PersonRounded'
import PrecisionManufacturingRoundedIcon from '@mui/icons-material/PrecisionManufacturingRounded'
import RedoRoundedIcon from '@mui/icons-material/RedoRounded'
import StraightenRoundedIcon from '@mui/icons-material/StraightenRounded'
import SyncRoundedIcon from '@mui/icons-material/SyncRounded'
import TitleRoundedIcon from '@mui/icons-material/TitleRounded'
import UndoRoundedIcon from '@mui/icons-material/UndoRounded'
import WindowRoundedIcon from '@mui/icons-material/WindowRounded'
import { Box, CircularProgress, Slider, Typography } from '@mui/material'
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'

import { useStableCallback } from '../../../hooks/useStableCallback'
import { loadPreference, savePreference } from '../../../utils/uiPreferences'
import { GlassPanel } from '../../common/GlassPanel'
import { PanelButton } from '../MachineInfo'
import { FactoryEditor, type EditorState } from './FactoryEditor'
import { BlenderDialog, Factory3DHelp } from './Factory3DDialogs'
import { Factory3DSidePanel, type SideTab } from './Factory3DSidePanel'
import { Factory3DSyncPanel } from './Factory3DSyncPanel'
import { SelectField } from './fields'
import { isPresetKey, PRESET_KEYS, PRESETS, presetOfLayout } from './presets'
import { needsReview } from './project'
import type { CameraView, Project, Tool } from './types'
import { useFactory3DMessages } from './useFactory3DMessages'

/*
 * Tab "Mặt bằng 3D" của Machine Locator: dựng mô hình 3D từ bản vẽ 2D.
 * Làm theo app "Khối Xưởng": xem Fac A / B / C, chỉnh máy ở cả 2 khung, dựng bản vẽ mới từ ảnh,
 * xuất ảnh PNG và file GLB cho Blender. Dữ liệu lưu trong trình duyệt; chỉ gọi API để đọc
 * mã và vị trí máy của Fac A / B / C (nút "Lấy từ Machine Locator").
 */

const PREF_LAST = 'machine-locator:3d:last'
const NARROW = '@media (max-width: 1000px)'
const ADD_TOOLS: Tool[] = ['item', 'zone', 'wallw', 'wallg', 'walls', 'col', 'man', 'text']
const TOOL_ICONS: Partial<Record<Tool, typeof NearMeRoundedIcon>> = {
  sel: NearMeRoundedIcon,
  ruler: StraightenRoundedIcon,
  item: PrecisionManufacturingRoundedIcon,
  zone: HighlightAltRoundedIcon,
  wallw: HorizontalRuleRoundedIcon,
  wallg: WindowRoundedIcon,
  walls: GarageRoundedIcon,
  col: CropSquareRoundedIcon,
  man: PersonRoundedIcon,
  text: TitleRoundedIcon,
}
const VIEWS: CameraView[] = ['iso', 'front', 'right', 'back', 'top']

type ViewLayout = '2d' | 'both' | '3d'

interface Factory3DPanelProps {
  // layout đang mở ở Machine Locator -> mở đúng xưởng đó
  layoutId: string
  canEdit: boolean
  canExport: boolean
}

// Mở lại dự án xem gần nhất, trừ khi vừa chuyển sang xưởng khác ở bản đồ 2D
function initialKey(layoutId: string): string {
  const last = loadPreference(PREF_LAST) as { layoutId?: unknown, key?: unknown } | null | undefined
  return last?.layoutId === layoutId && typeof last.key === 'string' ? last.key : presetOfLayout(layoutId)
}

export function Factory3DPanel({ layoutId, canEdit, canExport }: Factory3DPanelProps) {
  const t = useFactory3DMessages()
  const [editor] = useState(() => new FactoryEditor(initialKey(layoutId), presetOfLayout(layoutId), canEdit))
  const state = useSyncExternalStore(editor.subscribe, editor.getState)
  const { project, key } = state

  const [viewLayout, setViewLayout] = useState<ViewLayout>('both')
  const [sideTab, setSideTab] = useState<SideTab>('item')
  const [helpOpen, setHelpOpen] = useState(false)
  const [glbFile, setGlbFile] = useState<string | null>(null)

  const rootRef = useRef<HTMLDivElement>(null)
  const planRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!planRef.current || !sceneRef.current) return undefined
    editor.mount(planRef.current, sceneRef.current)
    return () => editor.unmount()
  }, [editor])

  const opened = project !== null
  useEffect(() => {
    if (opened) savePreference(PREF_LAST, { layoutId, key })
  }, [opened, layoutId, key])

  // Chọn trên bản vẽ / mô hình thì hiện tab Thiết bị; chọn từ danh sách thì giữ nguyên danh sách
  const [shownPick, setShownPick] = useState(state.pickSeq)
  if (state.pickSeq !== shownPick) {
    setShownPick(state.pickSeq)
    setSideTab('item')
  }

  const pickTool = (tool: Tool) => {
    // vẽ trên khung 2D nên phải mở khung đó
    if (tool !== 'sel' && viewLayout === '3d') setViewLayout('both')
    editor.setTool(tool)
  }

  const showLayout = (next: ViewLayout) => {
    if (next === '3d') editor.setTool('sel')
    setViewLayout(next)
  }

  const openFile = async (file: File) => {
    const isDrawing = await editor.openFile(file)
    if (isDrawing && viewLayout === '3d') setViewLayout('both')
  }

  const onKeyDown = useStableCallback((e: KeyboardEvent) => {
    const el = e.target instanceof HTMLElement ? e.target : null
    // chỉ nhận phím khi đang ở trong tab này và không gõ chữ (hộp thoại nằm ngoài rootRef nên tự loại)
    if (!el || (el !== document.body && !rootRef.current?.contains(el))) return
    if (el.closest('input:not([type=checkbox]), select, textarea, [role=tablist]')) return

    const pressed = e.key.toLowerCase()
    let run: (() => void) | undefined

    if (pressed === 'escape') run = editor.escape
    else if (!canEdit) return
    else if (e.ctrlKey || e.metaKey) {
      if (pressed === 'z') run = e.shiftKey ? editor.redo : editor.undo
      else if (pressed === 'y') run = editor.redo
      else if (pressed === 'd') run = editor.duplicateSelected
    } else if (e.altKey) return
    else if (pressed === 'delete' || pressed === 'backspace') run = editor.removeSelected
    else if (pressed === 'r') run = editor.rotateSelected
    else if (pressed.startsWith('arrow')) {
      const step = e.shiftKey ? 0.5 : 0.05
      const [dx, dy] = {
        arrowleft: [-step, 0],
        arrowright: [step, 0],
        arrowup: [0, -step],
        arrowdown: [0, step],
      }[pressed] ?? [0, 0]
      if (state.sel.length) run = () => editor.nudge(dx, dy)
    }

    if (!run) return
    e.preventDefault()
    run()
  })

  useEffect(() => {
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onKeyDown])

  const projectOptions: Record<string, string> = {
    ...Object.fromEntries(PRESET_KEYS.map((k) => [k, PRESETS[k].name])),
    ...state.names,
  }
  const busyText = state.busy && { open: t.busyOpen, detect: t.busyDetect, sync: t.busySync, png: t.busyPng, glb: t.busyGlb }[state.busy]
  const show2d = viewLayout !== '3d'
  const show3d = viewLayout !== '2d'

  return (
    <GlassPanel
      ref={rootRef}
      // Rời ô đang gõ trước khi khung vẽ nhận cú bấm: giá trị được ghi vào đúng máy đang sửa
      onPointerDownCapture={(e) => {
        if (e.target instanceof HTMLCanvasElement && document.activeElement instanceof HTMLElement) {
          document.activeElement.blur()
        }
      }}
      sx={{ position: 'relative', flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}
    >
      <Bar>
        <Box sx={{ width: 190 }}>
          <SelectField value={key} options={projectOptions} label={t.project} onChange={(k) => void editor.open(k)} />
        </Box>
        <Group label={t.layout}>
          {(['2d', 'both', '3d'] as const).map((v) => (
            <Toggle key={v} on={viewLayout === v} onClick={() => showLayout(v)}>
              {{ '2d': '2D', both: t.layoutBoth, '3d': '3D' }[v]}
            </Toggle>
          ))}
        </Group>
        {canEdit && (
          <>
            <PanelButton compact aria-label={t.undo} title={t.undo} disabled={!state.canUndo} icon={<UndoRoundedIcon sx={{ fontSize: 18 }} />} onClick={editor.undo} />
            <PanelButton compact aria-label={t.redo} title={t.redo} disabled={!state.canRedo} icon={<RedoRoundedIcon sx={{ fontSize: 18 }} />} onClick={editor.redo} />
          </>
        )}
        <Box sx={{ flex: 1 }} />
        {canEdit && <FileButton label={t.addDrawing} accept="image/png,image/jpeg" onFile={openFile} />}
        <FileButton label={t.openProject} accept=".xuong,.json" onFile={openFile} />
        {canExport && (
          <>
            <PanelButton disabled={!opened} onClick={() => void editor.saveProjectFile()}>{t.saveProject}</PanelButton>
            <PanelButton disabled={!opened || state.webglFailed} onClick={() => void editor.exportPng()}>{t.exportPng}</PanelButton>
            <PanelButton
              appearance="action"
              disabled={!opened || state.webglFailed}
              onClick={() => void editor.exportGlb().then(setGlbFile)}
            >
              {t.exportBlender}
            </PanelButton>
          </>
        )}
        <PanelButton compact aria-label={t.help} title={t.help} icon={<HelpOutlineRoundedIcon sx={{ fontSize: 18 }} />} onClick={() => setHelpOpen(true)} />
      </Bar>

      {canEdit && project && (
        <EditBar
          editor={editor}
          state={state}
          project={project}
          onTool={pickTool}
          onCodes={() => {
            setSideTab('item')
            editor.startCodes()
          }}
        />
      )}

      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: `${show2d ? 'minmax(0, 1fr)' : '0'} ${show3d ? 'minmax(0, 1.25fr)' : '0'} 320px`,
          gridTemplateRows: 'minmax(0, 1fr)',

          [NARROW]: {
            gridTemplateColumns: 'minmax(0, 1fr)',
            gridTemplateRows: `${show2d ? '50vh' : '0'} ${show3d ? '50vh' : '0'} auto`,
            overflowY: 'auto',
          },
        }}
      >
        <Box sx={{ position: 'relative', overflow: 'hidden', visibility: show2d ? 'visible' : 'hidden' }}>
          <Box ref={planRef} sx={{ position: 'absolute', inset: 0 }} />
          {canEdit && <ToolHint editor={editor} state={state} />}
          <Overlay>
            <Caption>{t.drawingOpacity}</Caption>
            <Slider
              size="small"
              defaultValue={0.85}
              min={0}
              max={1}
              step={0.05}
              aria-label={t.drawingOpacity}
              onChange={(_, v) => editor.setDrawingAlpha(v as number)}
              sx={{ width: 80, mx: 1 }}
            />
            <PanelButton onClick={editor.fitPlan}>{t.fit}</PanelButton>
          </Overlay>
        </Box>

        <Box
          sx={{
            position: 'relative',
            overflow: 'hidden',
            visibility: show3d ? 'visible' : 'hidden',
            borderLeft: show2d && show3d ? 1 : 0,
            borderColor: 'divider',
          }}
        >
          <Box ref={sceneRef} sx={{ position: 'absolute', inset: 0 }} />
          {state.webglFailed ? (
            <Typography role="alert" sx={{ position: 'absolute', inset: 0, m: 'auto', height: 'fit-content', p: 3, textAlign: 'center', fontSize: 13 }}>
              {t.noWebgl}
            </Typography>
          ) : (
            <Overlay>
              {VIEWS.map((v) => <PanelButton key={v} onClick={() => editor.viewFrom(v)}>{t.views[v]}</PanelButton>)}
            </Overlay>
          )}
        </Box>

        <Box
          component="aside"
          sx={{
            display: 'flex',
            flexDirection: 'column',
            minHeight: 0,
            borderLeft: 1,
            borderColor: 'divider',
            [NARROW]: { borderLeft: 0, borderTop: 1, borderColor: 'divider' },
          }}
        >
          {state.sync ? (
            <Factory3DSyncPanel editor={editor} sync={state.sync} imageReady={state.imageReady} />
          ) : project && (
            <Factory3DSidePanel
              editor={editor}
              state={state}
              project={project}
              canEdit={canEdit}
              canExport={canExport}
              tab={sideTab}
              onTab={setSideTab}
            />
          )}
        </Box>
      </Box>

      {busyText && (
        <Box
          role="status"
          sx={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -50%)',
            zIndex: 3,
            display: 'flex',
            alignItems: 'center',
            gap: 1.25,
            px: 2.5,
            py: 1.5,
            borderRadius: 2,
            boxShadow: 4,
            bgcolor: 'background.paper',
            fontSize: 13,
          }}
        >
          <CircularProgress size={16} />
          {busyText}
        </Box>
      )}

      {helpOpen && <Factory3DHelp onClose={() => setHelpOpen(false)} />}
      {glbFile && (
        <BlenderDialog file={glbFile} onScript={() => editor.saveBlenderScript(glbFile)} onClose={() => setGlbFile(null)} />
      )}
    </GlassPanel>
  )
}

// Thanh sửa, chia theo việc cần làm: dựng từ ảnh (chỉ bản vẽ mới), chọn / đo, thêm, mã máy
function EditBar({ editor, state, project, onTool, onCodes }: {
  editor: FactoryEditor
  state: EditorState
  project: Project
  onTool: (tool: Tool) => void
  onCodes: () => void
}) {
  const t = useFactory3DMessages()
  const missing = project.items.filter(needsReview).length
  // Fac A / B / C đã dựng sẵn nên không cần các bước dựng từ ảnh
  const isPreset = isPresetKey(project.img?.ref)

  const toolButton = (tool: Tool) => {
    const Icon = TOOL_ICONS[tool]
    return (
      <Toggle
        key={tool}
        on={state.tool === tool}
        title={t.hints[tool]}
        icon={Icon && <Icon />}
        onClick={() => onTool(tool)}
      >
        {t.tools[tool]}
      </Toggle>
    )
  }

  return (
    <Bar>
      {project.img && !isPreset && (
        <Section label={t.fromImage}>
          <Toggle on={state.tool === 'cal'} done={project.scaled} title={t.hints.cal} onClick={() => onTool('cal')}>{t.stepScale}</Toggle>
          <Toggle on={state.tool === 'frame'} done={project.framed} title={t.hints.frame} onClick={() => onTool('frame')}>{t.stepFrame}</Toggle>
          <Toggle
            on={false}
            title={t.stepDetectHint}
            disabled={!state.imageReady || !!state.busy || !!state.sync}
            onClick={editor.autodetect}
          >
            {t.stepDetect}
          </Toggle>
        </Section>
      )}
      <Section>
        {toolButton('sel')}
        {toolButton('ruler')}
      </Section>
      <Section label={t.drawing}>{ADD_TOOLS.map(toolButton)}</Section>
      <Section>
        <Toggle
          on={!!state.codes}
          done={project.items.length > 0 && !missing}
          title={t.stepCodesHint}
          icon={<KeyboardRoundedIcon />}
          onClick={onCodes}
        >
          {t.stepCodes(missing)}
        </Toggle>
        {isPreset && (
          <Toggle
            on={!!state.sync}
            title={t.syncButtonHint}
            icon={<SyncRoundedIcon />}
            disabled={!!state.busy || !!state.sync}
            onClick={() => void editor.loadSync()}
          >
            {t.syncButton}
          </Toggle>
        )}
      </Section>
    </Bar>
  )
}

// Dòng nhắc trên bản vẽ theo công cụ đang chọn; kéo xong đoạn đặt tỷ lệ thì hỏi số mm
function ToolHint({ editor, state }: { editor: FactoryEditor, state: EditorState }) {
  const t = useFactory3DMessages()
  const inputRef = useRef<HTMLInputElement>(null)
  const { tool, measured } = state

  if (tool === 'sel') return null

  const apply = () => editor.applyScale(Number(inputRef.current?.value.trim().replace(',', '.') || Number.NaN))

  return (
    <Box
      sx={{
        position: 'absolute',
        zIndex: 1,
        top: 8,
        left: 8,
        right: 8,
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 1,
        px: 1.25,
        py: 0.75,
        borderRadius: 1.5,
        boxShadow: 2,
        bgcolor: 'background.paper',
        borderLeft: 4,
        borderColor: 'warning.main',
        fontSize: 12.5,
        fontWeight: 600,
      }}
    >
      {measured === null ? (
        <>
          <span>{t.tools[tool] && `${t.tools[tool]}: `}{t.hints[tool]}</span>
          <PanelButton onClick={() => editor.setTool('sel')}>{t.finish}</PanelButton>
        </>
      ) : (
        <>
          <span>{t.scaleQuestion}</span>
          <Box
            component="input"
            ref={inputRef}
            // mỗi lần kéo lại là 1 ô mới, con trỏ nằm sẵn trong ô
            key={measured}
            autoFocus
            inputMode="decimal"
            placeholder="mm"
            aria-label={t.scaleQuestion}
            onKeyDown={(e: React.KeyboardEvent) => {
              if (e.key === 'Enter') apply()
            }}
            sx={{
              width: 110,
              height: 28,
              px: 1,
              font: 'inherit',
              color: 'text.primary',
              bgcolor: 'background.default',
              border: 1,
              borderColor: 'divider',
              borderRadius: 1,
            }}
          />
          <PanelButton appearance="action" onClick={apply}>{t.scaleApply}</PanelButton>
          <PanelButton onClick={() => editor.setTool('cal')}>{t.scaleRedo}</PanelButton>
        </>
      )}
    </Box>
  )
}

const Bar = ({ children }: { children: ReactNode }) => (
  <Box
    sx={{
      display: 'flex',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 0.5,
      px: 1.25,
      py: 0.75,
      borderBottom: 1,
      borderColor: 'divider',
    }}
  >
    {children}
  </Box>
)

const Caption = ({ children }: { children: ReactNode }) => (
  <Box component="span" sx={{ fontSize: 12, color: 'text.secondary', mx: 0.5, whiteSpace: 'nowrap' }}>{children}</Box>
)

// Một cụm nút cùng việc, cách cụm trước bằng vạch dọc
const Section = ({ label, children }: { label?: string, children: ReactNode }) => (
  <Box
    role="group"
    aria-label={label}
    sx={{
      display: 'flex',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 0.5,
      '& + &': { borderLeft: 1, borderColor: 'divider', ml: 0.5, pl: 1 },
    }}
  >
    {label && <Caption>{label}</Caption>}
    {children}
  </Box>
)

const Group = ({ label, children }: { label: string, children: ReactNode }) => (
  <Box role="group" aria-label={label} sx={{ display: 'flex', gap: 0.4 }}>{children}</Box>
)

const Overlay = ({ children }: { children: ReactNode }) => (
  <Box
    sx={{
      position: 'absolute',
      right: 8,
      bottom: 8,
      maxWidth: 'calc(100% - 16px)',
      display: 'flex',
      flexWrap: 'wrap',
      justifyContent: 'flex-end',
      alignItems: 'center',
      gap: 0.4,
      p: 0.5,
      borderRadius: 1.5,
      boxShadow: 2,
      bgcolor: 'background.paper',
    }}
  >
    {children}
  </Box>
)

function Toggle({ on, done, title, icon, disabled, onClick, children }: {
  on: boolean
  done?: boolean
  title?: string
  icon?: ReactNode
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <PanelButton
      aria-pressed={on}
      appearance={on ? 'action' : 'default'}
      title={title}
      icon={icon}
      disabled={disabled}
      onClick={onClick}
      sx={{ '& .MuiButton-startIcon': { ml: 0, mr: 0.5 }, '& .MuiButton-startIcon > svg': { fontSize: 16 } }}
    >
      {children}
      {done && <Box component="span" sx={{ ml: 0.5, color: 'success.main' }}>✓</Box>}
    </PanelButton>
  )
}

function FileButton({ label, accept, onFile }: { label: string, accept: string, onFile: (file: File) => Promise<void> }) {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <>
      <PanelButton onClick={() => inputRef.current?.click()}>{label}</PanelButton>
      <input
        ref={inputRef}
        type="file"
        hidden
        accept={accept}
        onChange={(e) => {
          const file = e.target.files?.[0]
          // chọn lại đúng file đó vẫn nhận
          e.target.value = ''
          if (file) void onFile(file)
        }}
      />
    </>
  )
}
