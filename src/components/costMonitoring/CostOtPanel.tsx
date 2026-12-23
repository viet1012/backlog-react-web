import PaymentsRoundedIcon from '@mui/icons-material/PaymentsRounded'
import ScheduleRoundedIcon from '@mui/icons-material/ScheduleRounded'
import { Box, Stack, Typography, useTheme } from '@mui/material'
import { alpha, type Theme } from '@mui/material/styles'
import type { ReactNode } from 'react'
import { OT_HOURS_COLOR, TABULAR_NUMS } from './costChartConfig'

// Khung OT có 2 chart khác đơn vị: tiền (K$) và giờ. Mỗi chart 1 thẻ riêng, phân biệt bằng
// icon + số tổng kèm đơn vị → nhìn là biết đang xem tiền hay giờ.
export type OtPanelKind = 'money' | 'hours'

function toneOf(theme: Theme, kind: OtPanelKind) {
  if (kind === 'money') return theme.palette.primary.main
  return OT_HOURS_COLOR[theme.palette.mode].icon
}

export function CostOtPanel({ children }: { children: ReactNode }) {
  return (
    <Box
      sx={{
        // 2 thẻ chia đều chiều cao; màn hình thấp → giữ tối thiểu, khung ngoài cuộn
        flex: '1 0 250px',
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
        p: 1,
        border: 1,
        borderColor: 'divider',
        borderRadius: 1.5,
      }}
    >
      {children}
    </Box>
  )
}

export function CostOtPanelTitle({ kind, title, value, unit, until }: {
  kind: OtPanelKind
  title: string
  // tổng tới nay, đã định dạng; null = chưa có số
  value: string | null
  unit: string
  // "tới 21/12"
  until: string | null
}) {
  const theme = useTheme()
  const tone = toneOf(theme, kind)
  const Icon = kind === 'money' ? PaymentsRoundedIcon : ScheduleRoundedIcon

  return (
    <Stack direction="row" sx={{ alignItems: 'center', gap: 1, mr: 0.5 }}>
      <Box
        sx={{
          width: 36,
          height: 36,
          flexShrink: 0,
          display: 'grid',
          placeItems: 'center',
          borderRadius: 1.5,
          color: tone,
          bgcolor: alpha(tone, 0.14),
        }}
      >
        <Icon sx={{ fontSize: 22 }} />
      </Box>
      <Box>
        <Typography sx={{ fontSize: 12.5, fontWeight: 800, lineHeight: 1.3, whiteSpace: 'nowrap' }}>{title}</Typography>
        {value != null && (
          <Typography sx={{ ...TABULAR_NUMS, fontSize: 18, fontWeight: 800, lineHeight: 1.2, whiteSpace: 'nowrap' }}>
            {`${value} ${unit}`}
            {until && (
              <Box component="span" sx={{ ml: 0.75, fontSize: 11.5, fontWeight: 500, color: 'text.secondary' }}>
                {until}
              </Box>
            )}
          </Typography>
        )}
      </Box>
    </Stack>
  )
}
