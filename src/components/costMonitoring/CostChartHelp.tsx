import { Box, ButtonBase, IconButton, Popover, Stack, Tooltip, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import HelpOutlineRoundedIcon from '@mui/icons-material/HelpOutlineRounded'
import { useState, type MouseEvent } from 'react'
import { TABULAR_NUMS } from './costChartConfig'

// Ký hiệu nhỏ khớp với cách vẽ trên chart
export type CostHelpSwatch =
  | { kind: 'bars'; colors: readonly string[] }
  | { kind: 'area'; color: string }
  | { kind: 'line'; color: string; dash?: string }

// 1 số trong dòng công thức bấm được: text phải xuất hiện y hệt trong calc; explain hỗ trợ **đậm**
export interface CostHelpTerm {
  text: string
  explain: string
}

export interface CostHelpItem {
  key: string
  name: string
  desc: string
  // công thức với số thật của khung đang xem (vd "161.2 ÷ 27 ngày làm việc = 5.97 K$/ngày")
  calc?: string | null
  // các số trong calc bấm được để xem số đó ra sao – liệt kê theo thứ tự xuất hiện trong calc
  terms?: CostHelpTerm[]
  swatch: CostHelpSwatch
}

interface CostChartHelpProps {
  title: string
  // tooltip + aria-label của nút
  label: string
  // chữ cạnh icon (vd "Cách tính") – có thì nút thành dạng viên thuốc, không có thì icon tròn
  text?: string
  items: CostHelpItem[]
  // dòng ghi chú cuối popover
  footer?: string
  // dòng gợi ý dưới tiêu đề khi có số bấm được (vd "Bấm số gạch chân để xem ra sao")
  termHint?: string
  // tooltip của số bấm được
  termTitle?: string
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

interface CalcSegment {
  text: string
  // thuộc phần kết quả (sau dấu "=" cuối cùng)
  result: boolean
  // index trong terms (null = chữ thường)
  term: number | null
}

// Cắt calc thành các đoạn: số bấm được (tìm lần lượt theo thứ tự terms) + chữ thường, tách tại đầu phần kết quả
function segmentsOf(calc: string, terms: CostHelpTerm[]): CalcSegment[] {
  const resultStart = calc.lastIndexOf('=') + 1
  const marks: { start: number; end: number; term: number }[] = []
  let from = 0
  terms.forEach((term, index) => {
    const start = term.text ? calc.indexOf(term.text, from) : -1
    if (start < 0) return
    marks.push({ start, end: start + term.text.length, term: index })
    from = start + term.text.length
  })

  const segments: CalcSegment[] = []
  const pushPlain = (start: number, end: number) => {
    const cuts = [start, ...(resultStart > start && resultStart < end ? [resultStart] : []), end]
    for (let i = 0; i < cuts.length - 1; i++) {
      if (cuts[i] < cuts[i + 1]) {
        segments.push({ text: calc.slice(cuts[i], cuts[i + 1]), result: cuts[i] >= resultStart, term: null })
      }
    }
  }
  let cursor = 0
  for (const mark of marks) {
    pushPlain(cursor, mark.start)
    segments.push({ text: calc.slice(mark.start, mark.end), result: mark.start >= resultStart, term: mark.term })
    cursor = mark.end
  }
  pushPlain(cursor, calc.length)
  return segments
}

// Dòng số thật: phần sau dấu "=" cuối cùng (kết quả) in đậm + màu của đường.
// Số có trong terms gạch chân chấm, bấm → hiện ngay bên dưới số đó lấy từ đâu / tính ra sao.
function Calc({ calc, terms = [], accent, termTitle }: { calc: string; terms?: CostHelpTerm[]; accent: string | null; termTitle?: string }) {
  const [active, setActive] = useState<number | null>(null)
  const segments = segmentsOf(calc, terms)
  const explain = active != null ? terms[active]?.explain : undefined

  return (
    <Box>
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
        {segments.map((seg, i) => {
          const style = seg.result ? { fontWeight: 800, fontSize: 12.5, color: accent ?? 'text.primary' } : {}
          if (seg.term == null) {
            return seg.result ? <Box key={i} component="span" sx={style}>{seg.text}</Box> : seg.text
          }
          const index = seg.term
          const on = active === index
          return (
            <Box
              key={i}
              component="button"
              type="button"
              title={termTitle}
              aria-expanded={on}
              onClick={() => setActive(on ? null : index)}
              sx={(theme) => ({
                font: 'inherit',
                color: 'inherit',
                ...style,
                p: 0,
                px: '1px',
                m: 0,
                border: 0,
                borderRadius: 0.5,
                cursor: 'pointer',
                bgcolor: on ? alpha(accent ?? theme.palette.primary.main, 0.22) : 'transparent',
                textDecoration: 'underline dotted',
                textUnderlineOffset: '3px',
                textDecorationColor: alpha(theme.palette.text.primary, 0.45),
                '&:hover': { bgcolor: alpha(accent ?? theme.palette.primary.main, 0.14) },
                '&:focus-visible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 1 },
              })}
            >
              {seg.text}
            </Box>
          )
        })}
      </Typography>

      {explain && (
        <Typography
          sx={(theme) => ({
            mt: 0.5,
            px: 1,
            py: 0.5,
            fontSize: 11.5,
            lineHeight: 1.45,
            color: 'text.secondary',
            borderRadius: 1,
            border: `1px dashed ${alpha(accent ?? theme.palette.text.primary, 0.4)}`,
            ...TABULAR_NUMS,
          })}
        >
          <Emphasized text={explain} />
        </Typography>
      )}
    </Box>
  )
}

// Nút "?" cạnh tiêu đề chart: bấm mở popover giải thích từng đường / cột được tính thế nào
export function CostChartHelp({ title, label, text, items, footer, termHint, termTitle }: CostChartHelpProps) {
  const hasTerms = items.some((item) => item.calc && item.terms?.length)
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)

  const open = (e: MouseEvent<HTMLElement>) => {
    // nút nằm trong vùng chart có thể bấm được (lọc ngày) → không để click lan ra ngoài
    e.stopPropagation()
    setAnchor(e.currentTarget)
  }

  return (
    <>
      <Tooltip title={label} arrow>
        {text ? (
          // dạng "viên thuốc" icon + chữ: dễ thấy hơn icon trơn, không viền
          <ButtonBase
            aria-label={label}
            aria-haspopup="dialog"
            onClick={open}
            sx={(theme) => ({
              gap: 0.4,
              pl: 0.6,
              pr: 0.9,
              height: 22,
              borderRadius: 999,
              fontSize: 11.5,
              fontWeight: 700,
              whiteSpace: 'nowrap',
              color: 'primary.main',
              bgcolor: alpha(theme.palette.primary.main, anchor ? 0.2 : 0.1),
              transition: theme.transitions.create('background-color'),
              '&:hover': { bgcolor: alpha(theme.palette.primary.main, 0.2) },
              '&:focus-visible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 1 },
            })}
          >
            <HelpOutlineRoundedIcon sx={{ fontSize: 15 }} />
            {text}
          </ButtonBase>
        ) : (
          <IconButton
            size="small"
            aria-label={label}
            aria-haspopup="dialog"
            onClick={open}
            sx={(theme) => ({
              p: 0.3,
              borderRadius: '50%',
              color: 'primary.main',
              bgcolor: alpha(theme.palette.primary.main, anchor ? 0.2 : 0.1),
              '&:hover': { bgcolor: alpha(theme.palette.primary.main, 0.2) },
            })}
          >
            <HelpOutlineRoundedIcon sx={{ fontSize: 16 }} />
          </IconButton>
        )}
      </Tooltip>

      <Popover
        open={anchor != null}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{ paper: { sx: { width: 380, maxWidth: 'calc(100vw - 32px)', p: 1.5, borderRadius: 2 } } }}
      >
        <Typography sx={{ fontSize: 13, fontWeight: 800, mb: hasTerms && termHint ? 0.25 : 1 }}>{title}</Typography>
        {hasTerms && termHint && (
          <Typography sx={{ fontSize: 11.5, color: 'text.secondary', mb: 1 }}>{termHint}</Typography>
        )}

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
                {item.calc && (
                  <Calc calc={item.calc} terms={item.terms} accent={accentOf(item.swatch)} termTitle={termTitle} />
                )}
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
