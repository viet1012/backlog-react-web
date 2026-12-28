import {
  Box,
  Checkbox,
  FormControlLabel,
  Slider,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material'
import { useRef, useState, type ReactNode } from 'react'

import { useI18n } from '../../../i18n/useI18n'
import { PanelButton } from '../MachineInfo'
import { codeFontFamily } from '../machineLocatorColors'
import type { EditorState, FactoryEditor } from './FactoryEditor'
import { AddAreaDialog, ConfirmDialog } from './Factory3DDialogs'
import { Choice, ColorField, FieldRow, NumberCommit, SelectField, TextCommit } from './fields'
import { ItemCrop } from './ItemCrop'
import { isPresetKey } from './presets'
import { areaLabel, duplicateCodes, itemRect, needsReview, overlappingPairs, searchItems } from './project'
import type { DisplayOptions, Facing, Kind, PlanItem, Project, Selection, WallKind } from './types'
import { useFactory3DMessages, useNumberFormat } from './useFactory3DMessages'

export type SideTab = 'item' | 'list' | 'display'

interface PanelProps {
  editor: FactoryEditor
  state: EditorState
  project: Project
  canEdit: boolean
}

interface Factory3DSidePanelProps extends PanelProps {
  tab: SideTab
  canExport: boolean
  onTab: (tab: SideTab) => void
}

export function Factory3DSidePanel({ tab, canExport, onTab, ...props }: Factory3DSidePanelProps) {
  const t = useFactory3DMessages()

  return (
    <>
      <Tabs
        value={tab}
        onChange={(_, v: SideTab) => onTab(v)}
        variant="fullWidth"
        sx={{
          flexShrink: 0,
          minHeight: 36,
          borderBottom: 1,
          borderColor: 'divider',
          '& .MuiTab-root': { minHeight: 36, fontSize: 12.5, fontWeight: 700, textTransform: 'none' },
        }}
      >
        <Tab value="item" label={t.tabItem} />
        <Tab value="list" label={t.tabList} />
        <Tab value="display" label={t.tabDisplay} />
      </Tabs>

      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: 1.75, py: 1.25 }}>
        {tab === 'item' && <SelectionPanel {...props} />}
        {tab === 'list' && <ListPanel {...props} canExport={canExport} />}
        {tab === 'display' && <DisplayPanel {...props} />}
      </Box>
    </>
  )
}

// =========================================================
// PHẦN CHUNG
// =========================================================

const Title = ({ children }: { children: ReactNode }) => (
  <Typography component="h3" sx={{ fontSize: 14, fontWeight: 700, mb: 0.5 }}>{children}</Typography>
)

const Section = ({ children }: { children: ReactNode }) => (
  <Typography component="h4" sx={{ fontSize: 13, fontWeight: 700, mt: 2, mb: 0.5 }}>{children}</Typography>
)

const Note = ({ children, color = 'text.secondary' }: { children: ReactNode, color?: string }) => (
  <Typography sx={{ fontSize: 12.5, color, my: 0.5 }}>{children}</Typography>
)

const Actions = ({ children }: { children: ReactNode }) => (
  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.6, my: 1.25 }}>{children}</Box>
)

const areaOptions = (p: Project) =>
  Object.fromEntries(Object.keys(p.areas).map((a) => [a, areaLabel(a)]))

function useFacingOptions(): (readonly [Facing, string])[] {
  const t = useFactory3DMessages()
  return (['N', 'S', 'W', 'E'] as const).map((f) => [f, t.facings[f]] as const)
}

// =========================================================
// TAB THIẾT BỊ
// =========================================================

function SelectionPanel(props: PanelProps) {
  const { state, project } = props
  const [first] = state.sel

  if (!first) return <OverviewPanel {...props} />
  if (state.sel.length > 1) return <MultiPanel {...props} />

  const it = first.t === 'items' ? project.items[first.i] : undefined

  return it
    ? <ItemPanel key={it.id} {...props} it={it} />
    : <ObjectPanel key={`${first.t}${first.i}`} {...props} target={first} />
}

function OverviewPanel({ editor, project, canEdit }: PanelProps) {
  const t = useFactory3DMessages()
  const n = useNumberFormat()
  const [addingArea, setAddingArea] = useState(false)

  const review = project.items.filter(needsReview).length
  const perArea = new Map<string, number>()
  for (const i of project.items) perArea.set(i.a, (perArea.get(i.a) ?? 0) + 1)

  return (
    <>
      <Title>{project.name}</Title>

      <Box sx={{ display: 'flex', gap: 3, my: 1 }}>
        <Stat value={n(project.items.filter((i) => i.c).length, 0)} label={t.codedCount} />
        <Stat value={n(review, 0)} label={t.reviewCount} color={review ? 'warning.main' : 'success.main'} />
      </Box>

      <Note>{t.summary(n(project.w), n(project.h), project.items.length, project.cols.length, project.people.length)}</Note>
      <Note>{t.clickHint}{canEdit ? ` ${t.dragHint}` : ''}</Note>

      {canEdit && review > 0 && (
        <Actions>
          <PanelButton appearance="action" onClick={editor.startCodes}>{t.typeMissingCodes}</PanelButton>
        </Actions>
      )}

      <Section>{t.byArea}</Section>
      {Object.entries(project.areas).map(([area, color]) => (
        <Box
          key={area}
          sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.5, borderBottom: 1, borderColor: 'divider', fontSize: 12.5 }}
        >
          <ColorField
            value={color}
            label={t.areaColor(areaLabel(area))}
            disabled={!canEdit}
            onCommit={(v) => editor.commit((p) => { p.areas[area] = v })}
          />
          <Box component="span" sx={{ flex: 1 }}>{areaLabel(area)}</Box>
          <Box component="span" sx={{ fontVariantNumeric: 'tabular-nums' }}>{perArea.get(area) ?? 0}</Box>
        </Box>
      ))}

      {canEdit && (
        <Actions>
          <PanelButton onClick={() => setAddingArea(true)}>{t.addArea}</PanelButton>
        </Actions>
      )}
      {addingArea && (
        <AddAreaDialog onAdd={(area) => editor.addArea(area, false)} onClose={() => setAddingArea(false)} />
      )}
    </>
  )
}

const Stat = ({ value, label, color }: { value: string, label: string, color?: string }) => (
  <Box>
    <Typography sx={{ fontSize: 24, fontWeight: 700, lineHeight: 1.15, color, fontVariantNumeric: 'tabular-nums' }}>
      {value}
    </Typography>
    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{label}</Typography>
  </Box>
)

function MultiPanel({ editor, state, project, canEdit }: PanelProps) {
  const t = useFactory3DMessages()
  const facings = useFacingOptions()

  return (
    <>
      <Title>{t.selectedCount(state.sel.length)}</Title>

      {canEdit && state.sel.some((s) => s.t === 'items') && (
        <>
          <FieldRow label={t.kind}>
            <SelectField<Kind>
              value=""
              emptyLabel={t.keep}
              options={t.kinds}
              label={t.kind}
              onChange={(k) => editor.updateSelected({ k })}
            />
          </FieldRow>
          <FieldRow label={t.area}>
            <SelectField
              value=""
              emptyLabel={t.keep}
              options={areaOptions(project)}
              label={t.area}
              onChange={(a) => editor.updateSelected({ a })}
            />
          </FieldRow>
          <FieldRow label={t.facing}>
            <Choice value="" options={facings} label={t.facing} onChange={(f) => editor.updateSelected({ f })} />
          </FieldRow>
        </>
      )}

      {canEdit && (
        <Actions>
          <PanelButton appearance="destructive" onClick={editor.removeSelected}>{t.removeAll}</PanelButton>
        </Actions>
      )}
    </>
  )
}

function ItemPanel({ editor, state, project, canEdit, it }: PanelProps & { it: PlanItem }) {
  const t = useFactory3DMessages()
  const facings = useFacingOptions()
  const [addingArea, setAddingArea] = useState(false)
  const codeRow = useRef<HTMLDivElement>(null)

  const { codes } = state
  const typing = codes && codes.ids[codes.at] === it.id ? codes : null
  const duplicated = duplicateCodes(project.items).has(it.c)

  const edit = (change: (i: PlanItem) => void) => editor.updateItem(it.id, change)
  // cờ "chưa chắc" hết khi mã đã đọc rõ (không còn dấu ?)
  const setCode = (c: string) => edit((i) => {
    i.c = c
    if (c && !c.includes('?')) i.u = false
  })
  const typedCode = () => codeRow.current?.querySelector('input')?.value.trim() ?? it.c

  return (
    <>
      <Title>{typing ? t.codeProgress(typing.at + 1, typing.ids.length) : it.c || t.kinds[it.k]}</Title>
      {typing && <Note>{t.codeProgressHint}</Note>}

      {state.imageReady && project.img && <ItemCrop editor={editor} rect={itemRect(it)} />}

      <Box ref={codeRow}>
        <FieldRow label={t.code}>
          <TextCommit
            value={it.c}
            label={t.code}
            placeholder="A-1234"
            disabled={!canEdit}
            autoFocus={!!typing}
            // đang gõ lần lượt thì chỉ ghi khi bấm "Lưu và tiếp" / Enter
            onCommit={typing ? () => undefined : setCode}
            onEnter={typing ? (v) => editor.saveCode(it.id, v) : undefined}
          />
        </FieldRow>
      </Box>
      {duplicated && <Note color="error.main">{t.duplicateCode}</Note>}

      <FieldRow label={t.kind}>
        <SelectField<Kind> value={it.k} options={t.kinds} label={t.kind} disabled={!canEdit} onChange={(k) => edit((i) => { i.k = k })} />
      </FieldRow>
      <FieldRow label={t.model}>
        <TextCommit value={it.model} label={t.model} disabled={!canEdit} onCommit={(v) => edit((i) => { i.model = v })} />
      </FieldRow>
      <FieldRow label={t.area}>
        <SelectField
          value={it.a}
          options={areaOptions(project)}
          label={t.area}
          disabled={!canEdit}
          onChange={(a) => editor.updateSelected({ a })}
        />
        {canEdit && <PanelButton aria-label={t.addArea} title={t.addArea} onClick={() => setAddingArea(true)}>+</PanelButton>}
      </FieldRow>
      <FieldRow label={t.facing}>
        <Choice value={it.f} options={facings} label={t.facing} disabled={!canEdit} onChange={(f) => edit((i) => { i.f = f })} />
      </FieldRow>

      {typing ? (
        <Actions>
          <PanelButton appearance="action" onClick={() => editor.saveCode(it.id, typedCode())}>{t.saveNext}</PanelButton>
          <PanelButton onClick={editor.nextCode}>{t.skip}</PanelButton>
          <PanelButton appearance="destructive" onClick={() => editor.rejectMachine(it.id)}>{t.notMachine}</PanelButton>
          <PanelButton onClick={editor.stopCodes}>{t.exit}</PanelButton>
        </Actions>
      ) : (
        <>
          <FieldRow label={t.size}>
            <NumberCommit value={it.x1 - it.x0} label={t.size} disabled={!canEdit} onCommit={(v) => edit((i) => { i.x1 = i.x0 + Math.max(0.2, v) })} />
            ×
            <NumberCommit value={it.y1 - it.y0} label={t.size} disabled={!canEdit} onCommit={(v) => edit((i) => { i.y1 = i.y0 + Math.max(0.2, v) })} />
          </FieldRow>
          <FieldRow label={t.position}>
            <NumberCommit value={it.x0} label={t.position} disabled={!canEdit} onCommit={(v) => edit((i) => { i.x1 += v - i.x0; i.x0 = v })} />
            <NumberCommit value={it.y0} label={t.position} disabled={!canEdit} onCommit={(v) => edit((i) => { i.y1 += v - i.y0; i.y0 = v })} />
          </FieldRow>
          <Check checked={it.u} label={t.uncertain} disabled={!canEdit} onChange={(u) => edit((i) => { i.u = u })} />
          <Actions>
            <PanelButton onClick={() => editor.goTo(it)}>{t.zoomTo}</PanelButton>
            {canEdit && <PanelButton onClick={editor.duplicateSelected}>{t.duplicate}</PanelButton>}
            {canEdit && <PanelButton appearance="destructive" onClick={editor.removeSelected}>{t.remove}</PanelButton>}
          </Actions>
        </>
      )}

      {addingArea && (
        <AddAreaDialog onAdd={(area) => editor.addArea(area, true)} onClose={() => setAddingArea(false)} />
      )}
    </>
  )
}

// Chữ trên sàn, tường, khu vực, cột, người
function ObjectPanel({ editor, project, canEdit, target }: PanelProps & { target: Selection }) {
  const t = useFactory3DMessages()
  const n = useNumberFormat()
  const { t: layer, i } = target

  let title = ''
  let body: ReactNode = null

  if (layer === 'texts') {
    const text = project.texts[i]
    if (!text) return null
    title = t.floorText
    body = (
      <>
        <FieldRow label={t.textContent}>
          <TextCommit value={text.t} label={t.textContent} disabled={!canEdit} onCommit={(v) => editor.commit((p) => { p.texts[i].t = v })} />
        </FieldRow>
        <FieldRow label={t.textSize}>
          <NumberCommit value={text.s} label={t.textSize} disabled={!canEdit} onCommit={(v) => editor.commit((p) => { p.texts[i].s = Math.max(0.1, v) })} />
        </FieldRow>
        <FieldRow label={t.textAngle}>
          <NumberCommit value={text.r} label={t.textAngle} disabled={!canEdit} onCommit={(v) => editor.commit((p) => { p.texts[i].r = v })} />
        </FieldRow>
      </>
    )
  } else if (layer === 'walls') {
    const wall = project.walls[i]
    if (!wall) return null
    title = t.wall
    body = (
      <>
        <FieldRow label={t.wallKind}>
          <SelectField<WallKind> value={wall[4]} options={t.wallKinds} label={t.wallKind} disabled={!canEdit} onChange={(k) => editor.commit((p) => { p.walls[i][4] = k })} />
        </FieldRow>
        <Note>{t.wallLength(n(Math.hypot(wall[2] - wall[0], wall[3] - wall[1]), 2))}</Note>
      </>
    )
  } else if (layer === 'zones') {
    const zone = project.zones[i]
    if (!zone) return null
    const w = zone[2] - zone[0]
    const h = zone[3] - zone[1]
    title = t.zone
    body = <Note>{t.zoneSize(n(w, 2), n(h, 2), n(w * h))}</Note>
  } else {
    title = layer === 'cols' ? t.column : t.person
  }

  return (
    <>
      <Title>{title}</Title>
      {body}
      {canEdit && (
        <Actions>
          <PanelButton appearance="destructive" onClick={editor.removeSelected}>{t.remove}</PanelButton>
        </Actions>
      )}
    </>
  )
}

const Check = ({ checked, label, disabled, onChange }: {
  checked: boolean
  label: string
  disabled?: boolean
  onChange: (checked: boolean) => void
}) => (
  <FormControlLabel
    sx={{ display: 'flex', mr: 0, '& .MuiFormControlLabel-label': { fontSize: 12.5 }, '& .MuiCheckbox-root': { p: 0.5 } }}
    control={<Checkbox size="small" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />}
    label={label}
  />
)

// =========================================================
// TAB DANH SÁCH
// =========================================================

function ListPanel({ editor, state, project, canExport }: PanelProps & { canExport: boolean }) {
  const t = useFactory3DMessages()
  const { t: app } = useI18n()
  const [query, setQuery] = useState('')
  const [overlapAt, setOverlapAt] = useState(0)

  const rows = searchItems(project.items, query, (k) => t.kinds[k])
  const duplicates = duplicateCodes(project.items)
  const overlaps = overlappingPairs(project.items)
  const selected = new Set(state.sel.flatMap((s) => (s.t === 'items' ? [project.items[s.i]?.id] : [])))

  return (
    <>
      <TextField
        fullWidth
        size="small"
        type="search"
        value={query}
        placeholder={t.searchPlaceholder}
        autoComplete="off"
        onChange={(e) => setQuery(e.target.value)}
        slotProps={{ htmlInput: { 'aria-label': t.searchPlaceholder, 'data-shortcut': 'search', title: app.shortcuts.searchTitle } }}
        sx={{ '& .MuiInputBase-input': { fontSize: 13 } }}
      />
      <Note>{t.machineCount(rows.length)}</Note>
      {duplicates.size > 0 && <Note color="error.main">{t.duplicateList([...duplicates].join(', '))}</Note>}
      {overlaps.length > 0 && (
        <PanelButton
          sx={{ whiteSpace: 'normal', height: 'auto', minHeight: 28, py: 0.5 }}
          onClick={() => {
            editor.reveal(overlaps[overlapAt % overlaps.length])
            setOverlapAt((n) => n + 1)
          }}
        >
          {t.overlaps(overlaps.length)}
        </PanelButton>
      )}

      <Box
        component="table"
        sx={{
          width: '100%',
          my: 1,
          borderCollapse: 'collapse',
          fontSize: 12.5,
          '& th, & td': { textAlign: 'left', px: 0.5, py: 0.5, borderBottom: 1, borderColor: 'divider' },
          '& tbody tr:hover': { bgcolor: 'action.hover' },
          '& tbody tr[aria-selected=true]': { bgcolor: 'action.selected' },
        }}
      >
        <thead>
          <tr>
            <th>{t.code}</th>
            <th>{t.kind}</th>
            <th>{t.area}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((i) => (
            <tr key={i.id} aria-selected={selected.has(i.id)}>
              <td>
                <Box
                  component="button"
                  type="button"
                  onClick={() => editor.reveal([i.id])}
                  sx={{
                    p: 0,
                    border: 0,
                    bgcolor: 'transparent',
                    font: 'inherit',
                    fontFamily: codeFontFamily,
                    fontWeight: 700,
                    textAlign: 'left',
                    cursor: 'pointer',
                    color: i.u ? 'warning.main' : duplicates.has(i.c) ? 'error.main' : 'primary.main',
                    '&:hover, &:focus-visible': { textDecoration: 'underline' },
                  }}
                >
                  {i.c || t.noCode}
                </Box>
              </td>
              <td>{t.kinds[i.k]}</td>
              <td>{areaLabel(i.a)}</td>
            </tr>
          ))}
        </tbody>
      </Box>

      {canExport && <PanelButton onClick={editor.exportCsv}>{t.exportCsv}</PanelButton>}
    </>
  )
}

// =========================================================
// TAB HIỂN THỊ
// =========================================================

function DisplayPanel({ editor, state, project, canEdit }: PanelProps) {
  const t = useFactory3DMessages()
  const n = useNumberFormat()
  const [confirming, setConfirming] = useState(false)
  const preset = isPresetKey(state.key)

  const options: [keyof DisplayOptions, string][] = [
    ['labels', t.showLabels],
    ['zoneNames', t.showZoneNames],
    ['walls', t.showWalls],
    ['people', t.showPeople],
    ['trees', t.showTrees],
  ]

  return (
    <>
      <Title>{t.showIn3d}</Title>
      {options.map(([name, label]) => (
        <Check key={name} checked={state.options[name]} label={label} onChange={(on) => editor.setOption(name, on)} />
      ))}
      <Note>{t.exportKeepsDisplay}</Note>

      <FieldRow label={t.wallHeight}>
        <Slider
          key={project.wallH}
          defaultValue={project.wallH}
          min={0.6}
          max={4.5}
          step={0.1}
          size="small"
          disabled={!canEdit}
          valueLabelDisplay="auto"
          aria-label={t.wallHeight}
          onChangeCommitted={(_, v) => editor.commit((p) => { p.wallH = v as number })}
          sx={{ mx: 1 }}
        />
        <Box component="span" sx={{ fontSize: 12.5, fontVariantNumeric: 'tabular-nums' }}>{n(project.wallH)}</Box>
      </FieldRow>
      <FieldRow label={t.drawingName}>
        <TextCommit
          value={project.name}
          label={t.drawingName}
          disabled={!canEdit}
          onCommit={(v) => editor.commit((p) => { p.name = v || p.name })}
        />
      </FieldRow>

      <Section>{t.thisProject}</Section>
      <Note>{t.notLinked}</Note>
      {canEdit && (
        <>
          <Note>{t.storedHere}</Note>
          <Actions>
            <PanelButton appearance={preset ? 'default' : 'destructive'} onClick={() => setConfirming(true)}>
              {preset ? t.restore : t.deleteProject}
            </PanelButton>
          </Actions>
        </>
      )}

      {confirming && (
        <ConfirmDialog
          title={preset ? t.restoreTitle : t.deleteTitle}
          body={preset ? t.restoreBody : t.deleteBody(project.name)}
          action={preset ? t.restore : t.deleteProject}
          onConfirm={() => void editor.discardProject()}
          onClose={() => setConfirming(false)}
        />
      )}
    </>
  )
}
