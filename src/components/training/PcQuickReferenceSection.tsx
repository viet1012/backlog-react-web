import { SearchRounded } from '@mui/icons-material'
import { Box, Chip, InputAdornment, Stack, TextField, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import { useMemo, useState, type ReactNode } from 'react'
import {
  pcCodePrefixes,
  pcDateFormats,
  pcMiscCodes,
  pcPrintComments,
  pcResultColors,
  pcShipByRules,
  pcStockOutProcess,
} from '../../data/training/pcQuickReference'
import type { PcReferenceRow } from '../../types/pcTraining'
import { GlassPanel } from '../common/GlassPanel'
import { PcTrainingSection } from './PcTrainingSection'

function ReferenceCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <GlassPanel sx={{ p: 1.35 }}>
      <Typography color="primary.main" sx={{ mb: 0.6, fontSize: 11.5, fontWeight: 900, letterSpacing: '0.08em' }}>{title}</Typography>
      {children}
    </GlassPanel>
  )
}

function ReferenceRows({ rows, keyWidth = 120 }: { rows: PcReferenceRow[]; keyWidth?: number }) {
  return (
    <Box>
      {rows.map((row) => (
        <Box key={row.key} sx={{ py: 0.5, borderTop: '1px solid', borderColor: 'divider', display: 'grid', gridTemplateColumns: `${keyWidth}px 1fr`, gap: 1 }}>
          <Typography sx={{ fontSize: 13, fontWeight: 800 }}>{row.key}</Typography>
          <Typography color="text.secondary" sx={{ fontSize: 13, lineHeight: 1.45 }}>
            {row.value}
            {row.note && <Box component="span" sx={{ display: 'block', color: 'text.disabled', fontSize: 11.5 }}>{row.note}</Box>}
          </Typography>
        </Box>
      ))}
    </Box>
  )
}

export function PcQuickReferenceSection() {
  const [query, setQuery] = useState('')

  const matches = useMemo(() => {
    const text = query.trim().toLowerCase()
    if (!text) return pcCodePrefixes
    // Allow pasting a full number (e.g. 520003997698) and match it against prefix patterns like 52*.
    const digits = text.replace(/\D/g, '')
    return pcCodePrefixes.filter((item) => {
      const patterns = item.prefix.split(',').map((part) => part.trim().toLowerCase())
      const prefixMatch = patterns.some((pattern) => {
        const base = pattern.replace('*', '')
        if (!pattern.endsWith('*') || !base) return false
        return /^\d+$/.test(base)
          ? digits.length > 0 && digits.startsWith(base)
          : text.startsWith(base)
      })
      return prefixMatch
        || item.prefix.toLowerCase().includes(text)
        || item.meaning.toLowerCase().includes(text)
    })
  }, [query])

  return (
    <PcTrainingSection id="quick-reference" number="07" title="Tra cứu nhanh" description="Tiền tố mã, Print comment, mã màu kết quả và các con số cần nhớ — tổng hợp từ toàn bộ tài liệu.">
      <GlassPanel sx={{ p: 1.35 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 1, alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
          <Box>
            <Typography color="primary.main" sx={{ fontSize: 11.5, fontWeight: 900, letterSpacing: '0.08em' }}>SỐ NÀY LÀ GÌ?</Typography>
            <Typography color="text.secondary" sx={{ mt: 0.2, fontSize: 13 }}>Dán một số đơn hàng / mã vật liệu (VD 520003997698, M0012636) để biết loại mã.</Typography>
          </Box>
          <TextField
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="VD: 4104632525, H0068182, 101*"
            size="small"
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRounded sx={{ fontSize: 18 }} /></InputAdornment> } }}
            sx={{ width: { xs: '100%', sm: 320 } }}
          />
        </Stack>
        <Box sx={{ mt: 1, display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' }, gap: 0.6 }}>
          {matches.map((item) => (
            <Box
              key={item.prefix}
              sx={(theme) => ({ p: 1, borderRadius: 1, bgcolor: alpha(theme.palette.primary.main, query ? 0.08 : 0.03), border: 1, borderColor: 'divider' })}
            >
              <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 0.5 }}>
                <Typography sx={{ fontSize: 14, fontWeight: 900, fontFamily: 'monospace' }}>{item.prefix}</Typography>
                <Chip label={item.category} size="small" variant="outlined" />
              </Stack>
              <Typography color="text.secondary" sx={{ mt: 0.4, fontSize: 13, lineHeight: 1.45 }}>{item.meaning}</Typography>
              {item.example && <Typography color="text.disabled" sx={{ mt: 0.3, fontSize: 11.5, fontFamily: 'monospace' }}>VD: {item.example}</Typography>}
            </Box>
          ))}
        </Box>
        {matches.length === 0 && <Typography color="text.secondary" sx={{ py: 2, textAlign: 'center', fontSize: 13.5 }}>Không nhận diện được mã này trong tài liệu.</Typography>}
      </GlassPanel>

      <Box sx={{ mt: 0.8, display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'repeat(2, 1fr)' }, gap: 0.8 }}>
        <ReferenceCard title="MÀU KẾT QUẢ TOOL MALSY">
          <Stack spacing={0.6}>
            {pcResultColors.map((row) => (
              <Stack key={row.key} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                {/* theme MuiChip ép nền trắng → tự set màu theo tone */}
                <Chip
                  label={row.key}
                  size="small"
                  sx={(theme) => {
                    const color = theme.palette[row.tone].main
                    return {
                      minWidth: 76,
                      flexShrink: 0,
                      fontWeight: 800,
                      color: theme.palette.getContrastText(color),
                      bgcolor: color,
                      borderColor: color,
                    }
                  }}
                />
                <Typography color="text.secondary" sx={{ fontSize: 13, lineHeight: 1.45 }}>{row.value}</Typography>
              </Stack>
            ))}
          </Stack>
        </ReferenceCard>

        <ReferenceCard title="PRINT COMMENT (MANUFA · PRINTCOMMENTINPUT)">
          <ReferenceRows rows={pcPrintComments} />
        </ReferenceCard>

        <ReferenceCard title="FORMAT NGÀY">
          <ReferenceRows rows={pcDateFormats} keyWidth={90} />
        </ReferenceCard>

        <ReferenceCard title="SHIPBY — IT_2005 UPDATETRANSPORT">
          <ReferenceRows rows={pcShipByRules} keyWidth={70} />
        </ReferenceCard>

        <ReferenceCard title="QUY TRÌNH XUẤT KHO (K-CODE)">
          <Stack direction="row" sx={{ flexWrap: 'wrap', alignItems: 'center', gap: 0.5 }}>
            {pcStockOutProcess.map((row, index) => (
              <Stack key={row.key} direction="row" sx={{ alignItems: 'center', gap: 0.5 }}>
                <Box sx={{ px: 0.9, py: 0.5, borderRadius: 1, border: 1, borderColor: 'divider', textAlign: 'center' }}>
                  <Typography sx={{ fontSize: 13, fontWeight: 900, fontFamily: 'monospace' }}>{row.key}</Typography>
                  <Typography color="text.secondary" sx={{ fontSize: 11.5 }}>{row.value}</Typography>
                </Box>
                {index < pcStockOutProcess.length - 1 && <Typography color="text.disabled">→</Typography>}
              </Stack>
            ))}
          </Stack>
        </ReferenceCard>

        <ReferenceCard title="CODE & CON SỐ CẦN NHỚ">
          <ReferenceRows rows={pcMiscCodes} keyWidth={140} />
        </ReferenceCard>
      </Box>
    </PcTrainingSection>
  )
}
