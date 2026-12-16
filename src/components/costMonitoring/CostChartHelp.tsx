import { Box, IconButton, Popover, Stack, Tooltip, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import HelpOutlineRoundedIcon from '@mui/icons-material/HelpOutlineRounded'
import { useState, type MouseEvent } from 'react'
import { TABULAR_NUMS } from './costChartConfig'

// Ký hiệu nhỏ khớp với cách vẽ trên chart
export type CostHelpSwatch =
  | { kind: 'bars'; colors: readonly string[] }
  | { kind: 'area'; color: string }
  | { kind: 'line'; color: string; dash?: string }

export interface CostHelpItem {
  key: string
  name: string
  desc: string
  // công thức với số thật của khung đang xem (vd "161.2 ÷ 27 ngày làm việc = 5.97 K$/ngày")
  calc?: string | null
  swatch: CostHelpSwatch
}

interface CostChartHelpProps {
  title: string
  // tooltip + aria-label của nút
  label: string
  items: CostHelpItem[]
  // dòng ghi chú cuối popover
  footer?: string
}

function Swatch({ swatch }: { swatch: CostHelpSwatch }) {
  if (swatch.kind === 'bars') {
    return (
      <Stack direction="row" sx={{ gap: '2px', alignItems: 'flex-end', height: 12 }}>
        {swatch.colors.map((c, i) => (
          <Box key={c} sx={{ width: 6, height: i % 2 ? 12 : 8, borderRadius: '1px', bgcolor: c }} />
        ))}
      </Stack>
    )
  }

  if (swatch.kind === 'area') {
    return (
      <Box
        sx={{
          width: 18,
          height: 10,
          borderRadius: 0.5,
          bgcolor: alpha(swatch.color, 0.18),
          borderTop: `1.5px dashed ${swatch.color}`,
        }}
      />
    )
  }

  return (
    <Box component="svg" width={18} height={8} sx={{ display: 'block' }}>
      <line x1={0} y1={4} x2={18} y2={4} stroke={swatch.color} strokeWidth={2} strokeDasharray={swatch.dash} />
    </Box>
  )
}

// Màu nhấn của 1 mục = màu đường trên chart; cột / vùng nhiều màu → null (dùng màu chữ chính)
function accentOf(swatch: CostHelpSwatch): string | null {
  return swatch.kind === 'line' ? swatch.color : null
}

// "**cụm chữ**" trong mô tả → in đậm, màu chữ chính (chỗ cần nhìn); phần còn lại chữ phụ
function Emphasized({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
        part.startsWith('**') && part.endsWith('**')
          ? <Box key={i} component="strong" sx={{ fontWeight: 700, color: 'text.primary' }}>{part.slice(2, -2)}</Box>
          : part,
      )}
    </>
  )
}

// Dòng số thật: phần sau dấu "=" cuối cùng (kết quả) in đậm + màu của đường
function Calc({ calc, accent }: { calc: string; accent: string | null }) {
  const cut = calc.lastIndexOf('=')
  const head = cut >= 0 ? calc.slice(0, cut + 1) : ''
  const result = cut >= 0 ? calc.slice(cut + 1) : calc
  return (
    <Typography
      component="div"
      sx={(theme) => ({
        mt: 0.5,
        pl: 0.75,
        pr: 1,
        py: 0.35,
        display: 'inline-block',
        fontSize: 12,
        fontWeight: 500,
        borderRadius: 1,
        borderLeft: `3px solid ${accent ?? theme.palette.text.secondary}`,
        bgcolor: alpha(accent ?? theme.palette.text.primary, theme.palette.mode === 'dark' ? 0.16 : 0.07),
        ...TABULAR_NUMS,
      })}
    >
      {head}
      <Box component="span" sx={{ fontWeight: 800, fontSize: 12.5, color: accent ?? 'text.primary' }}>{result}</Box>
    </Typography>
  )
}

// Nút "?" cạnh tiêu đề chart: bấm mở popover giải thích từng đường / cột được tính thế nào
export function CostChartHelp({ title, label, items, footer }: CostChartHelpProps) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)

  const open = (e: MouseEvent<HTMLElement>) => {
    // nút nằm trong vùng chart có thể bấm được (lọc ngày) → không để click lan ra ngoài
    e.stopPropagation()
    setAnchor(e.currentTarget)
  }

  return (
    <>
      <Tooltip title={label} arrow>
        <IconButton
          size="small"
          aria-label={label}
          aria-haspopup="dialog"
          onClick={open}
          sx={{ p: 0.25, color: anchor ? 'primary.main' : 'text.secondary' }}
        >
          <HelpOutlineRoundedIcon sx={{ fontSize: 16 }} />
        </IconButton>
      </Tooltip>

      <Popover
        open={anchor != null}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{ paper: { sx: { width: 380, maxWidth: 'calc(100vw - 32px)', p: 1.5, borderRadius: 2 } } }}
      >
        <Typography sx={{ fontSize: 13, fontWeight: 800, mb: 1 }}>{title}</Typography>

        <Stack sx={{ gap: 1.25 }}>
          {items.map((item) => (
            <Box key={item.key} sx={{ display: 'grid', gridTemplateColumns: '24px minmax(0, 1fr)', columnGap: 1 }}>
              <Box sx={{ pt: '4px', display: 'flex', justifyContent: 'center' }}>
                <Swatch swatch={item.swatch} />
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontSize: 12.5, fontWeight: 700, lineHeight: 1.4 }}>{item.name}</Typography>
                <Typography sx={{ fontSize: 12, color: 'text.secondary', lineHeight: 1.45 }}>
                  <Emphasized text={item.desc} />
                </Typography>
                {item.calc && <Calc calc={item.calc} accent={accentOf(item.swatch)} />}
              </Box>
            </Box>
          ))}
        </Stack>

        {footer && (
          <Typography sx={{ mt: 1.25, pt: 1, borderTop: 1, borderColor: 'divider', fontSize: 11.5, color: 'text.secondary' }}>
            {footer}
          </Typography>
        )}
      </Popover>
    </>
  )
}
