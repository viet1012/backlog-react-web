import { Box, Checkbox, Typography } from '@mui/material'

import { PanelButton } from '../MachineInfo'
import { codeFontFamily } from '../machineLocatorColors'
import { ItemCrop } from './ItemCrop'
import type { FactoryEditor, SyncState } from './FactoryEditor'
import type { SyncRow } from './locatorSync'
import { useFactory3DMessages, useNumberFormat } from './useFactory3DMessages'

interface Factory3DSyncPanelProps {
  editor: FactoryEditor
  sync: SyncState
  imageReady: boolean
}

// Danh sách đề xuất lấy từ Machine Locator, thay cho khung bên phải tới khi áp dụng hoặc hủy
export function Factory3DSyncPanel({ editor, sync, imageReady }: Factory3DSyncPanelProps) {
  const t = useFactory3DMessages()
  const chosen = sync.rows.filter((r) => r.on).length

  return (
    <>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: 1.75, py: 1.25 }}>
        <Typography component="h3" sx={{ fontSize: 14, fontWeight: 700 }}>{t.syncTitle(sync.source)}</Typography>
        <Typography sx={{ fontSize: 12.5, color: 'text.secondary', my: 0.5 }}>{t.syncHint}</Typography>

        {(['code', 'move', 'add'] as const).map((kind) => (
          <SyncSection key={kind} kind={kind} editor={editor} sync={sync} imageReady={imageReady} />
        ))}

        {sync.onlyIn3d.length > 0 && (
          <Typography sx={{ fontSize: 12.5, color: 'text.secondary', mt: 2 }}>
            {t.syncOnlyIn3d(sync.onlyIn3d.join(', '))}
          </Typography>
        )}
      </Box>

      <Box sx={{ display: 'flex', gap: 0.6, px: 1.75, py: 1, borderTop: 1, borderColor: 'divider' }}>
        <PanelButton appearance="action" disabled={!chosen} onClick={editor.applySync}>{t.syncApply(chosen)}</PanelButton>
        <PanelButton onClick={editor.cancelSync}>{t.cancel}</PanelButton>
      </Box>
    </>
  )
}

function SyncSection({ kind, editor, sync, imageReady }: Factory3DSyncPanelProps & { kind: SyncRow['kind'] }) {
  const t = useFactory3DMessages()
  const n = useNumberFormat()
  const rows = sync.rows.filter((r) => r.kind === kind)
  const on = rows.filter((r) => r.on).length

  if (!rows.length) return null

  return (
    <Box component="section" sx={{ mt: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', borderBottom: 1, borderColor: 'divider' }}>
        <Checkbox
          size="small"
          sx={{ p: 0.5 }}
          checked={on === rows.length}
          indeterminate={on > 0 && on < rows.length}
          slotProps={{ input: { 'aria-label': t.syncSection[kind] } }}
          onChange={(e) => editor.toggleSync(rows.map((r) => r.id), e.target.checked)}
        />
        <Typography component="h4" sx={{ fontSize: 13, fontWeight: 700 }}>
          {t.syncSection[kind]} ({on}/{rows.length})
        </Typography>
      </Box>
      <Typography sx={{ fontSize: 12, color: 'text.secondary', my: 0.5 }}>{t.syncSectionHint[kind]}</Typography>

      {rows.map((row) => {
        const active = sync.active === row.id
        const conflict = kind === 'code' && !!row.oldCode && !row.oldCode.includes('?') && !row.on

        return (
          <Box key={row.id} sx={{ borderBottom: 1, borderColor: 'divider', bgcolor: active ? 'action.selected' : undefined }}>
            <Box sx={{ display: 'flex', alignItems: 'center' }}>
              <Checkbox
                size="small"
                sx={{ p: 0.5 }}
                checked={row.on}
                slotProps={{ input: { 'aria-label': row.code } }}
                onChange={(e) => editor.toggleSync([row.id], e.target.checked)}
              />
              <Box
                component="button"
                type="button"
                aria-expanded={active}
                onClick={() => editor.showSyncRow(row.id)}
                sx={{
                  flex: 1,
                  minWidth: 0,
                  p: 0.5,
                  border: 0,
                  bgcolor: 'transparent',
                  color: 'text.primary',
                  font: 'inherit',
                  fontSize: 12.5,
                  textAlign: 'left',
                  cursor: 'pointer',
                  '& b': { fontFamily: codeFontFamily },
                  '&:hover b, &:focus-visible b': { textDecoration: 'underline' },
                }}
              >
                {kind === 'code' && <>{row.oldCode || t.noCode} → </>}
                <b>{row.code}</b>
                {kind === 'move' && ` ${row.gap < 0.1 ? t.syncTouching : t.syncGap(n(row.gap))}`}
                {row.uncertain && ` (${t.syncUncertain})`}
                {conflict && <Box component="span" sx={{ color: 'warning.main' }}> {t.syncConflict}</Box>}
              </Box>
            </Box>
            {active && imageReady && (
              <Box sx={{ px: 0.5, pb: 0.5 }}>
                <ItemCrop editor={editor} rect={row.rect} />
              </Box>
            )}
          </Box>
        )
      })}
    </Box>
  )
}
