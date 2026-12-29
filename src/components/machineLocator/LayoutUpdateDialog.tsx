import {
  Box,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
} from '@mui/material'
import { useState } from 'react'

import { useI18n } from '../../i18n/useI18n'
import type { LayoutData, Polygon, RawBox } from '../../types/machineLocator'
import {
  canApplyRow,
  type LayoutChangeType,
  type LayoutUpdatePlan,
  type LayoutUpdateRow,
} from '../../utils/machineLocatorLayoutUpdate'
import { outlinePath, rectPath } from '../../utils/machineLocatorGeometry'
import { AppButton } from '../common/AppButton'
import { codeFontFamily } from './machineLocatorColors'

interface LayoutUpdateDialogProps {
  plan: LayoutUpdatePlan
  layoutName: string
  image: string
  crop: LayoutData['crop']
  canDelete: boolean
  saving: boolean
  onApply: (rows: LayoutUpdateRow[]) => void
  onClose: () => void
}

const TYPES: LayoutChangeType[] = ['move', 'add', 'look', 'label', 'outline', 'remove']

// Soát các máy thay đổi theo bản vẽ mới trước khi ghi lên server
export function LayoutUpdateDialog({
  plan, layoutName, image, crop, canDelete, saving, onApply, onClose,
}: LayoutUpdateDialogProps) {
  const { t } = useI18n()
  const m = t.locator.layoutUpdate
  // không có quyền xóa thì bỏ chọn sẵn các dòng bỏ máy
  const [rows, setRows] = useState(() => plan.rows.map((r) => ({ ...r, on: r.on && (canDelete || r.type !== 'remove') })))
  // thay viền thường gồm cả trăm máy: mặc định chỉ hiện ô chọn chung
  const [showOutlines, setShowOutlines] = useState(false)
  const chosen = rows.filter(canApplyRow).length

  const change = (id: string, changes: Partial<LayoutUpdateRow>) =>
    setRows((all) => all.map((r) => (r.id === id ? { ...r, ...changes } : r)))

  return (
    <Dialog open onClose={saving ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontSize: 16, fontWeight: 700 }}>{m.title(layoutName)}</DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{m.intro}</Typography>

        {TYPES.map((type) => {
          // script không đọc được chữ trên bản vẽ: người dùng gõ / kiểm tra mã
          const typed = type === 'look' || type === 'label'
          const list = rows.filter((r) => r.type === type)
          if (!list.length) return null

          const picked = list.filter((r) => r.on).length

          return (
            <Box key={type} component="section">
              <Typography component="h3" sx={{ fontSize: 14, fontWeight: 700 }}>
                {m.section[type]} ({list.length})
              </Typography>
              <Typography sx={{ fontSize: 12.5, color: 'text.secondary', mb: 1 }}>
                {type === 'remove' && !canDelete ? m.noDelete : m.hint[type]}
              </Typography>
              {type === 'outline' && (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                  <Box component="label" sx={{ display: 'flex', alignItems: 'center', fontSize: 13, cursor: 'pointer' }}>
                    <Checkbox
                      size="small"
                      checked={picked === list.length}
                      indeterminate={picked > 0 && picked < list.length}
                      onChange={(e) => setRows((all) => all.map((r) => (r.type === type ? { ...r, on: e.target.checked } : r)))}
                    />
                    {m.selectAll} ({picked}/{list.length})
                  </Box>
                  <AppButton onClick={() => setShowOutlines((v) => !v)}>{showOutlines ? m.hideEach : m.showEach}</AppButton>
                </Box>
              )}
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 1 }}>
                {(type !== 'outline' || showOutlines) && list.map((r) => (
                  <Box
                    key={r.id}
                    sx={{ border: 1, borderColor: r.on ? 'primary.main' : 'divider', borderRadius: 1.5, overflow: 'hidden', contentVisibility: 'auto', containIntrinsicSize: 'auto 172px' }}
                  >
                    <Crop image={image} crop={crop} at={r.at} outline={r.box?.p} gone={type === 'remove'} zoom={type === 'label' ? 2.4 : 1.5} />
                    <Box sx={{ display: 'flex', alignItems: 'center', px: 0.5, minHeight: 40 }}>
                      <Checkbox
                        size="small"
                        checked={typed ? canApplyRow(r) : r.on}
                        disabled={(type === 'remove' && !canDelete) || (typed && !r.code)}
                        slotProps={{ input: { 'aria-label': r.oldCode || r.code || m.codeLabel } }}
                        onChange={(e) => change(r.id, { on: e.target.checked })}
                      />
                      {type === 'label' && (
                        <Box component="b" sx={{ fontFamily: codeFontFamily, fontSize: 13, mr: 0.75, whiteSpace: 'nowrap' }}>
                          {r.oldCode} →
                        </Box>
                      )}
                      {typed ? (
                        <TextField
                          size="small"
                          value={r.code}
                          placeholder="A-1234"
                          error={!!r.code && r.on && !canApplyRow(r)}
                          slotProps={{ htmlInput: { 'aria-label': m.codeLabel, style: { padding: '4px 8px', fontSize: 13 } } }}
                          onChange={(e) => change(r.id, { code: e.target.value, on: !!e.target.value })}
                        />
                      ) : (
                        <Box sx={{ minWidth: 0 }}>
                          <Box component="b" sx={{ fontFamily: codeFontFamily, fontSize: 13 }}>{r.code}</Box>
                          {r.other && (
                            <Box sx={{ fontSize: 11.5, color: 'text.secondary' }}>
                              {(type === 'add' ? m.fromLayout : m.toLayout)(layoutLabel(r.other))}
                            </Box>
                          )}
                          {r.edited && <Box sx={{ fontSize: 11.5, color: 'warning.main' }}>{m.edited}</Box>}
                        </Box>
                      )}
                    </Box>
                  </Box>
                ))}
              </Box>
            </Box>
          )
        })}

        {plan.unchecked.length > 0 && (
          <Typography sx={{ fontSize: 12.5, color: 'warning.main' }}>{m.unchecked(plan.unchecked.join(', '))}</Typography>
        )}
      </DialogContent>
      <DialogActions>
        <AppButton onClick={onClose} disabled={saving}>{t.common.cancel}</AppButton>
        <AppButton appearance="action" loading={saving} disabled={!chosen} onClick={() => onApply(rows)}>
          {m.apply(chosen)}
        </AppButton>
      </DialogActions>
    </Dialog>
  )
}

// factory-a-f1 -> Fac A
const layoutLabel = (id: string) => id.replace(/^factory-([a-z]).*$/i, (_, k: string) => `Fac ${k.toUpperCase()}`)

const VIEW_W = 190
const VIEW_H = 130

interface CropProps {
  image: string
  crop: LayoutData['crop']
  at: RawBox
  // viền sẽ ghi; không có thì vẽ khung chữ nhật
  outline?: Polygon[] | null
  gone: boolean
  // vùng nhìn rộng gấp mấy lần khung (đổi mã cần thấy cả chữ ghi cạnh máy)
  zoom: number
}

// Mảnh bản vẽ quanh khung, khung nằm giữa
function Crop({ image, crop, at, outline, gone, zoom }: CropProps) {
  const scale = Math.min(VIEW_W / (at[2] * zoom), VIEW_H / (at[3] * zoom))
  const left = VIEW_W / 2 - (at[0] + at[2] / 2 - crop[0]) * scale
  const top = VIEW_H / 2 - (at[1] + at[3] / 2 - crop[1]) * scale

  return (
    <Box sx={{ position: 'relative', height: VIEW_H, overflow: 'hidden', bgcolor: '#fff', borderBottom: 1, borderColor: 'divider' }}>
      <Box sx={{ position: 'absolute', left: '50%', ml: `${-VIEW_W / 2}px`, width: VIEW_W, height: VIEW_H }}>
        <Box
          component="img"
          src={image}
          alt=""
          sx={{ position: 'absolute', maxWidth: 'none' }}
          style={{ left, top, width: crop[2] * scale, height: crop[3] * scale }}
        />
        <Box
          component="svg"
          viewBox={`${crop[0] - left / scale} ${crop[1] - top / scale} ${VIEW_W / scale} ${VIEW_H / scale}`}
          sx={{
            position: 'absolute',
            inset: 0,
            width: VIEW_W,
            height: VIEW_H,
            fill: 'none',
            stroke: (theme) => (gone ? theme.palette.error.main : theme.palette.primary.main),
          }}
        >
          <path
            d={outline?.length ? outlinePath(outline) : rectPath({ x: at[0], y: at[1], w: at[2], h: at[3] })}
            strokeWidth={2}
            strokeDasharray={gone ? '6 4' : undefined}
            vectorEffect="non-scaling-stroke"
          />
        </Box>
      </Box>
    </Box>
  )
}
