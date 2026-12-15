import {
  AltRouteRounded,
  AppsRounded,
  AssignmentTurnedInRounded,
  CallSplitRounded,
  CategoryRounded,
  CheckCircleOutlineRounded,
  ChecklistRounded,
  CloudUploadRounded,
  FactCheckRounded,
  HandshakeRounded,
  MergeTypeRounded,
  StorageRounded,
  SwapHorizRounded,
  SyncAltRounded,
  ArrowForwardRounded,
  BadgeOutlined,
  CodeRounded,
  ErrorOutlineRounded,
  GppMaybeOutlined,
  GridViewRounded,
  HourglassTopRounded,
  InfoOutlined,
  Inventory2Outlined,
  LocalShippingRounded,
  MenuOpenRounded,
  MoveToInboxRounded,
  OutboxRounded,
  PendingActionsRounded,
  PrintOutlined,
  QrCodeScannerRounded,
  SearchRounded,
  SwapVertRounded,
  TouchAppRounded,
  WarehouseOutlined,
  WarningAmberRounded,
} from '@mui/icons-material'
import {
  Box,
  ButtonBase,
  Chip,
  InputAdornment,
  Stack,
  TextField,
  Typography,
  useTheme,
} from '@mui/material'
import { alpha, type Theme } from '@mui/material/styles'
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'

import { AppButton } from '../../components/common/AppButton'
import { GlassPanel } from '../../components/common/GlassPanel'
import { PageHeader } from '../../components/common/PageHeader'
import { PageShell } from '../../components/common/PageShell'
import { PcTrainingNav } from '../../components/training/PcTrainingNav'
import { PcTrainingSection } from '../../components/training/PcTrainingSection'
import {
  hfBoxLifecycle,
  hfFlows,
  hfNotes,
  hfShelfRules,
  hfStockOverview,
  hfTables,
  hfWarehouseCompare,
  type HfFlow,
  type HfWarehouse,
} from '../../data/training/hfStockProcess'

interface HfStockProcessPageProps {
  mode: 'light' | 'dark'
  onToggleMode: () => void
}

// ---------------------------------------------------------------------------
// Màu: mỗi luồng / kho một màu (light, dark)
// ---------------------------------------------------------------------------

type AccentKey = HfFlow['id']

const ACCENTS: Record<AccentKey, [string, string]> = {
  mto: ['#2563eb', '#60a5fa'],
  'mts-in': ['#059669', '#34d399'],
  'mts-out': ['#d97706', '#fbbf24'],
  side: ['#7c3aed', '#a78bfa'],
}

const accent = (theme: Theme, key: AccentKey) => ACCENTS[key][theme.palette.mode === 'dark' ? 1 : 0]

const WAREHOUSE_ACCENT: Record<HfWarehouse, AccentKey | null> = {
  MTO: 'mto',
  MTS: 'mts-in',
  'MTS→MTO': 'side',
  '—': null,
}

const FLOW_ICONS: Record<AccentKey, ReactNode> = {
  mto: <WarehouseOutlined />,
  'mts-in': <MoveToInboxRounded />,
  'mts-out': <OutboxRounded />,
  side: <AltRouteRounded />,
}

const PRINCIPLE_ICONS = [<BadgeOutlined key="login" />, <QrCodeScannerRounded key="scan" />, <PrintOutlined key="print" />]

const LIFECYCLE_ICONS = [
  <PrintOutlined key="print" />,
  <HourglassTopRounded key="wait" />,
  <GridViewRounded key="shelf" />,
  <TouchAppRounded key="pick" />,
  <PendingActionsRounded key="hold" />,
  <LocalShippingRounded key="issued" />,
]

const MONO = 'ui-monospace, SFMono-Regular, Consolas, monospace'

function Eyebrow({ children, color }: { children: ReactNode; color?: string }) {
  return (
    <Typography sx={{ color: color ?? 'text.disabled', fontSize: 10.5, fontWeight: 900, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
      {children}
    </Typography>
  )
}

function IconTile({ color, children, size = 36 }: { color: string; children: ReactNode; size?: number }) {
  return (
    <Box
      sx={{
        flexShrink: 0,
        width: size,
        height: size,
        borderRadius: size > 32 ? 2 : 1.5,
        display: 'grid',
        placeItems: 'center',
        color,
        bgcolor: alpha(color, 0.12),
        border: `1px solid ${alpha(color, 0.22)}`,
        '& svg': { fontSize: size * 0.55 },
      }}
    >
      {children}
    </Box>
  )
}

// ---------------------------------------------------------------------------
// Section: dùng chung PcTrainingSection để tiêu đề / mô tả / khoảng cách khớp trang PC Training
// ---------------------------------------------------------------------------

function Section({ id, number, title, hint, children }: { id: string; number: string; title: string; hint?: string; children: ReactNode }) {
  return <PcTrainingSection id={id} number={number} title={title} description={hint}>{children}</PcTrainingSection>
}

const NAV_ITEMS = [
  { id: 'flows', label: 'Quy trình' },
  { id: 'compare', label: 'MTO vs MTS' },
  { id: 'box-lifecycle', label: 'Vòng đời box' },
  { id: 'rules', label: 'Quy tắc & lưu ý' },
  { id: 'tables', label: 'Bảng dữ liệu' },
] as const

// ---------------------------------------------------------------------------
// MTO vs MTS
// ---------------------------------------------------------------------------

function CompareSection() {
  const theme = useTheme()
  const mto = accent(theme, 'mto')
  const mts = accent(theme, 'mts-in')
  const cell = { borderTop: 1, borderColor: 'divider', px: 1.25, py: 0.7 }

  return (
    <Section id="compare" number="02" title="MTO vs MTS" hint="Hai kho dùng chung app nhưng quản lý tồn theo hai cách khác nhau.">
      <GlassPanel sx={{ overflow: 'hidden' }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '110px 1fr 1fr', md: '160px 1fr 1fr' } }}>
          <Box />
          {[
            { color: mto, icon: <WarehouseOutlined />, title: 'Kho MTO', sub: 'kệ cố định theo mã' },
            { color: mts, icon: <Inventory2Outlined />, title: 'Kho MTS', sub: 'theo Box ID · FIFO' },
          ].map((h) => (
            <Stack key={h.title} direction="row" sx={{ px: 1.25, py: 0.6, gap: 0.75, alignItems: 'center', bgcolor: alpha(h.color, 0.08), borderTop: `3px solid ${h.color}` }}>
              <Box sx={{ color: h.color, display: 'flex', '& svg': { fontSize: 18 } }}>{h.icon}</Box>
              <Typography sx={{ fontSize: 14, fontWeight: 900, color: h.color }}>{h.title}</Typography>
              <Typography color="text.secondary" sx={{ fontSize: 11.5 }}>{h.sub}</Typography>
            </Stack>
          ))}

          {hfWarehouseCompare.map((row) => (
            <Box key={row.label} sx={{ display: 'contents' }}>
              <Typography sx={{ ...cell, fontSize: 12.5, fontWeight: 800, color: 'text.secondary' }}>{row.label}</Typography>
              <Typography sx={{ ...cell, fontSize: 13.5, bgcolor: alpha(mto, 0.03) }}>{row.mto}</Typography>
              <Typography sx={{ ...cell, fontSize: 13.5, bgcolor: alpha(mts, 0.03) }}>{row.mts}</Typography>
            </Box>
          ))}

          {/* Nguyên tắc chung: 1 dòng trải 2 cột */}
          <Typography sx={{ ...cell, fontSize: 12.5, fontWeight: 800, color: 'text.secondary' }}>Chung cho cả 2 kho</Typography>
          <Box sx={{ ...cell, gridColumn: '2 / 4', display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'repeat(3, 1fr)' }, gap: { xs: 0.6, lg: 1.5 } }}>
            {hfStockOverview.principles.map((p, i) => (
              <Stack key={p.title} direction="row" sx={{ gap: 0.75, alignItems: 'flex-start' }}>
                <Box sx={{ color: 'primary.main', display: 'flex', mt: 0.15, '& svg': { fontSize: 16 } }}>{PRINCIPLE_ICONS[i]}</Box>
                <Typography sx={{ fontSize: 13, lineHeight: 1.45 }}>
                  <b>{p.title}:</b> <Box component="span" sx={{ color: 'text.secondary' }}>{p.text}</Box>
                </Typography>
              </Stack>
            ))}
          </Box>
        </Box>
      </GlassPanel>
    </Section>
  )
}

// ---------------------------------------------------------------------------
// Vòng đời box MTS
// ---------------------------------------------------------------------------

function BoxLifecycleSection() {
  const theme = useTheme()
  const green = accent(theme, 'mts-in')
  const gray = theme.palette.text.disabled
  const n = hfBoxLifecycle.length

  return (
    <Section id="box-lifecycle" number="03" title="Vòng đời 1 box MTS" hint="Tính vào tồn ngay khi in tem — chỉ bị trừ tồn ở Step 2 xuất kho.">
      <GlassPanel sx={{ p: 1.25, overflowX: 'auto' }}>
        <Box sx={{ minWidth: 820, display: 'grid', gridTemplateColumns: `repeat(${n}, 1fr)`, rowGap: 0.75 }}>
          {hfBoxLifecycle.map((s, i) => {
            const last = i === n - 1
            const c = last ? accent(theme, 'mts-out') : green
            return (
              <Box key={s.label} sx={{ position: 'relative', pr: 1 }}>
                {i < n - 1 && (
                  <Box sx={{ position: 'absolute', top: 15, left: 34, right: 4, height: 2, borderRadius: 1, bgcolor: alpha(green, 0.25), zIndex: 0 }} />
                )}
                <Box
                  sx={{
                    position: 'relative',
                    flexShrink: 0,
                    width: 30,
                    height: 30,
                    borderRadius: '50%',
                    display: 'grid',
                    placeItems: 'center',
                    color: last ? '#fff' : c,
                    bgcolor: last ? c : theme.palette.background.paper,
                    border: `2px solid ${alpha(c, last ? 1 : 0.5)}`,
                    '& svg': { fontSize: 16 },
                  }}
                >
                  {LIFECYCLE_ICONS[i]}
                </Box>
                <Typography sx={{ mt: 0.5, fontSize: 13, fontWeight: 850, lineHeight: 1.2 }}>{s.label}</Typography>
                <Typography color="text.secondary" sx={{ fontSize: 11.5, lineHeight: 1.3 }}>{s.detail}</Typography>
              </Box>
            )
          })}

          <Box sx={{ gridColumn: `1 / ${n}`, mr: 1, py: 0.2, borderRadius: 99, textAlign: 'center', bgcolor: alpha(green, 0.1), border: `1px dashed ${alpha(green, 0.45)}` }}>
            <Typography sx={{ fontSize: 11.5, fontWeight: 800, color: green }}>Đang nằm trong tồn MTS (F2_MTS_ShelfActualStock)</Typography>
          </Box>
          <Box sx={{ gridColumn: `${n} / ${n + 1}`, py: 0.2, borderRadius: 99, textAlign: 'center', bgcolor: alpha(gray, 0.08), border: `1px dashed ${alpha(gray, 0.4)}` }}>
            <Typography color="text.secondary" sx={{ fontSize: 11.5, fontWeight: 800 }}>Đã trừ tồn</Typography>
          </Box>
        </Box>
      </GlassPanel>
    </Section>
  )
}

// ---------------------------------------------------------------------------
// Quy trình theo luồng
// ---------------------------------------------------------------------------

// Icon riêng cho từng bước (theo id trong data)
const STEP_ICONS: Record<string, ReactNode> = {
  'mto-receive': <AssignmentTurnedInRounded />,
  'mto-in': <MoveToInboxRounded />,
  'mto-shelf': <GridViewRounded />,
  'mto-check5': <FactCheckRounded />,
  'mto-out': <OutboxRounded />,
  'mto-out-mts': <SyncAltRounded />,
  'mto-fac': <LocalShippingRounded />,
  'mts-classify': <CategoryRounded />,
  'mts-print': <PrintOutlined />,
  'mts-split': <CallSplitRounded />,
  'mts-trans-shelf': <SwapHorizRounded />,
  'mts-sap-in': <CloudUploadRounded />,
  'out-select': <TouchAppRounded />,
  'out-wait-shelf': <HourglassTopRounded />,
  'out-issue': <LocalShippingRounded />,
  'out-sap': <CloudUploadRounded />,
  combine: <MergeTypeRounded />,
  'trans-mto': <SwapVertRounded />,
  inventory: <ChecklistRounded />,
  reprint: <PrintOutlined />,
  borrow: <HandshakeRounded />,
}

const stepIcon = (id: string) => STEP_ICONS[id] ?? <QrCodeScannerRounded />

// Màu đậm hơn 1 nấc cho gradient (thẻ luồng đang chọn)
const deepen = (hex: string) => `color-mix(in srgb, ${hex} 78%, #000)`

function FlowPicker({ value, onChange }: { value: AccentKey; onChange: (id: AccentKey) => void }) {
  const theme = useTheme()
  return (
    <Box role="tablist" aria-label="Chọn luồng" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', lg: 'repeat(4, 1fr)' }, gap: 1 }}>
      {hfFlows.map((f) => {
        const c = accent(theme, f.id)
        const active = f.id === value
        return (
          <ButtonBase
            key={f.id}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(f.id)}
            sx={{
              position: 'relative',
              overflow: 'hidden',
              px: 1.1,
              py: 0.75,
              gap: 1,
              justifyContent: 'flex-start',
              textAlign: 'left',
              borderRadius: 2,
              color: active ? '#fff' : 'text.primary',
              border: `1px solid ${active ? 'transparent' : alpha(c, 0.28)}`,
              background: active
                ? `linear-gradient(135deg, ${c}, ${deepen(c)})`
                : `linear-gradient(135deg, ${alpha(c, 0.1)}, ${alpha(theme.palette.background.paper, 0.7)} 70%)`,
              boxShadow: active ? `0 6px 16px ${alpha(c, 0.3)}` : 'none',
              transition: 'box-shadow 180ms ease, border-color 180ms ease',
              '&:hover': { borderColor: active ? 'transparent' : c, boxShadow: `0 6px 16px ${alpha(c, active ? 0.34 : 0.14)}` },
              '&:focus-visible': { outline: `2px solid ${c}`, outlineOffset: 2 },
              // icon mờ lớn ở góc
              '& .flow-watermark': { position: 'absolute', right: -6, bottom: -14, opacity: active ? 0.2 : 0.08, color: active ? '#fff' : c, '& svg': { fontSize: 56 } },
            }}
          >
            <Box className="flow-watermark">{FLOW_ICONS[f.id]}</Box>
            <Box
              sx={{
                flexShrink: 0,
                width: 32,
                height: 32,
                borderRadius: 1.5,
                display: 'grid',
                placeItems: 'center',
                color: active ? '#fff' : c,
                bgcolor: active ? alpha('#fff', 0.2) : alpha(c, 0.14),
                border: `1px solid ${active ? alpha('#fff', 0.35) : alpha(c, 0.25)}`,
                '& svg': { fontSize: 18 },
              }}
            >
              {FLOW_ICONS[f.id]}
            </Box>
            <Box sx={{ minWidth: 0, position: 'relative' }}>
              <Typography sx={{ fontSize: 14, fontWeight: 900, lineHeight: 1.2 }}>{f.label}</Typography>
              <Typography sx={{ fontSize: 11.5, fontWeight: 700, color: active ? alpha('#fff', 0.85) : 'text.secondary' }}>
                {f.steps.length} bước · {f.ribbon.split(' · ')[0]}
              </Typography>
            </Box>
          </ButtonBase>
        )
      })}
    </Box>
  )
}

function StepList({ flow, stepIndex, onSelect, color }: { flow: HfFlow; stepIndex: number; onSelect: (id: string) => void; color: string }) {
  const theme = useTheme()
  return (
    <Box role="tablist" aria-orientation="vertical" aria-label={`Các bước ${flow.label}`}>
      {flow.steps.map((s, i) => {
        const active = i === stepIndex
        const done = i < stepIndex
        const last = i === flow.steps.length - 1
        return (
          <ButtonBase
            key={s.id}
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(s.id)}
            sx={{
              width: '100%',
              position: 'relative',
              display: 'flex',
              justifyContent: 'flex-start',
              alignItems: 'center',
              gap: 1,
              px: 1,
              pt: 0.6,
              pb: last ? 0.6 : 0.9,
              textAlign: 'left',
              borderRadius: 2,
              bgcolor: active ? theme.palette.background.paper : 'transparent',
              boxShadow: active ? `0 6px 18px ${alpha(color, 0.18)}, inset 3px 0 0 ${color}` : 'none',
              transition: 'background-color 140ms ease, box-shadow 140ms ease',
              '&:hover': { bgcolor: active ? theme.palette.background.paper : alpha(color, 0.06) },
              '&:focus-visible': { outline: `2px solid ${color}`, outlineOffset: -2 },
            }}
          >
            {!last && (
              <Box sx={{ position: 'absolute', left: 'calc(8px + 11px)', top: 30, bottom: -5, width: 2, borderRadius: 1, bgcolor: done ? color : alpha(color, 0.2) }} />
            )}
            <Box
              sx={{
                position: 'relative',
                flexShrink: 0,
                width: 24,
                height: 24,
                borderRadius: '50%',
                display: 'grid',
                placeItems: 'center',
                fontSize: 11.5,
                fontWeight: 900,
                color: active || done ? '#fff' : color,
                bgcolor: active ? color : done ? alpha(color, 0.75) : theme.palette.background.paper,
                border: `2px solid ${active || done ? color : alpha(color, 0.35)}`,
                boxShadow: active ? `0 0 0 3px ${alpha(color, 0.2)}` : 'none',
                '& svg': { fontSize: 14 },
              }}
            >
              {active ? stepIcon(s.id) : i + 1}
            </Box>
            {/* Mô tả ngắn đã có ở header panel chi tiết → danh sách chỉ hiện tên bước */}
            <Typography sx={{ minWidth: 0, fontSize: 13.5, fontWeight: active ? 900 : 700, color: active ? color : 'text.primary', lineHeight: 1.3 }}>{s.title}</Typography>
          </ButtonBase>
        )
      })}
    </Box>
  )
}

// Sơ đồ nhỏ: Menu → Form → Bảng được ghi
function PipeNode({ icon, label, color, tinted, children }: { icon: ReactNode; label: string; color: string; tinted?: boolean; children: ReactNode }) {
  const theme = useTheme()
  return (
    <Box
      sx={{
        minWidth: 0,
        px: 1,
        py: 0.7,
        borderRadius: 1.5,
        border: `1px solid ${alpha(color, tinted ? 0.35 : 0.18)}`,
        bgcolor: tinted ? alpha(color, 0.07) : alpha(theme.palette.background.paper, 0.8),
      }}
    >
      <Stack direction="row" spacing={0.6} sx={{ alignItems: 'center', color, '& svg': { fontSize: 16 } }}>
        {icon}
        <Eyebrow color="inherit">{label}</Eyebrow>
      </Stack>
      <Box sx={{ mt: 0.3 }}>{children}</Box>
    </Box>
  )
}

function PipeArrow({ color }: { color: string }) {
  return (
    <Box sx={{ display: 'grid', placeItems: 'center', color: alpha(color, 0.7) }}>
      <ArrowForwardRounded sx={{ fontSize: 18, transform: { xs: 'rotate(90deg)', md: 'none' } }} />
    </Box>
  )
}

function StepDetail({ flow, stepIndex, color, onSelect }: { flow: HfFlow; stepIndex: number; color: string; onSelect: (id: string) => void }) {
  const theme = useTheme()
  const step = flow.steps[stepIndex]
  const prev = flow.steps[stepIndex - 1]
  const next = flow.steps[stepIndex + 1]
  const warn = theme.palette.warning.main
  const ok = theme.palette.success.main

  return (
    <Box aria-live="polite" sx={{ display: 'flex', flexDirection: 'column', minHeight: '100%' }}>
      {/* Header: gradient + icon bước + tiến độ */}
      <Box
        sx={{
          position: 'relative',
          overflow: 'hidden',
          px: { xs: 1.25, md: 1.5 },
          py: 1,
          background: `linear-gradient(120deg, ${alpha(color, 0.18)}, ${alpha(color, 0.04)} 60%, transparent)`,
          borderBottom: `1px solid ${alpha(color, 0.18)}`,
        }}
      >
        <Box sx={{ position: 'absolute', right: 16, top: -10, color, opacity: 0.08, '& svg': { fontSize: 96 }, pointerEvents: 'none' }}>
          {stepIcon(step.id)}
        </Box>
        <Stack direction="row" sx={{ position: 'relative', alignItems: 'center', gap: 1.25 }}>
          <Box
            sx={{
              flexShrink: 0,
              width: 40,
              height: 40,
              borderRadius: 2,
              display: 'grid',
              placeItems: 'center',
              color: '#fff',
              background: `linear-gradient(135deg, ${color}, ${deepen(color)})`,
              boxShadow: `0 6px 14px ${alpha(color, 0.3)}`,
              '& svg': { fontSize: 22 },
            }}
          >
            {stepIcon(step.id)}
          </Box>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Stack direction="row" sx={{ alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}>
              <Typography component="h3" sx={{ fontSize: 18, fontWeight: 900, lineHeight: 1.25 }}>{step.title}</Typography>
              <Typography sx={{ fontSize: 11.5, fontWeight: 900, letterSpacing: '0.08em', color }}>BƯỚC {stepIndex + 1}/{flow.steps.length}</Typography>
            </Stack>
            <Typography color="text.secondary" sx={{ fontSize: 13.5 }}>{step.summary}</Typography>
          </Box>
        </Stack>
        <Stack direction="row" spacing={0.5} sx={{ position: 'relative', mt: 0.9 }}>
          {flow.steps.map((s, i) => (
            <Box
              key={s.id}
              component="button"
              type="button"
              aria-label={`Đến bước ${i + 1}: ${s.title}`}
              onClick={() => onSelect(s.id)}
              sx={{
                flex: 1,
                height: 4,
                p: 0,
                border: 0,
                cursor: 'pointer',
                borderRadius: 99,
                bgcolor: i <= stepIndex ? color : alpha(color, 0.18),
                transition: 'background-color 200ms ease',
                '&:hover': { bgcolor: i <= stepIndex ? color : alpha(color, 0.35) },
              }}
            />
          ))}
        </Stack>
      </Box>

      <Box sx={{ px: { xs: 1.25, md: 1.5 }, py: 1.25, display: 'flex', flexDirection: 'column', gap: 1.25, flex: 1 }}>
        {/* Menu → Form → Bảng */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: step.writes ? 'minmax(0,1fr) 28px minmax(0,1fr) 28px minmax(0,1.3fr)' : 'minmax(0,1fr) 28px minmax(0,1fr)' }, gap: { xs: 0.5, md: 0 }, alignItems: 'stretch' }}>
          <PipeNode icon={<MenuOpenRounded />} label="Menu trên app" color={color}>
            <Typography sx={{ fontSize: 13.5, fontWeight: 800 }}>{step.menu ?? '—'}</Typography>
          </PipeNode>
          <PipeArrow color={color} />
          <PipeNode icon={<CodeRounded />} label="Màn hình (form)" color={color}>
            <Typography sx={{ fontSize: 13, fontWeight: 700, fontFamily: MONO, wordBreak: 'break-word' }}>{step.form}</Typography>
          </PipeNode>
          {step.writes && (
            <>
              <PipeArrow color={color} />
              <PipeNode icon={<StorageRounded />} label="Ghi vào bảng" color={color} tinted>
                <Stack spacing={0.4}>
                  {step.writes.map((w) => (
                    <Typography key={w} sx={{ fontSize: 12.5, fontFamily: MONO, lineHeight: 1.45, wordBreak: 'break-word' }}>{w}</Typography>
                  ))}
                </Stack>
              </PipeNode>
            </>
          )}
        </Box>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.1fr) minmax(0, 1fr)' }, gap: 1.5 }}>
          {/* Thao tác: timeline */}
          <Box>
            <Stack direction="row" spacing={0.6} sx={{ alignItems: 'center', color, mb: 0.6 }}>
              <QrCodeScannerRounded sx={{ fontSize: 17 }} />
              <Eyebrow color="inherit">Thao tác</Eyebrow>
            </Stack>
            {step.actions.map((a, i) => {
              const last = i === step.actions.length - 1
              return (
                // gap thay cho spacing: spacing đẩy margin vào phần tử thứ 2 trở đi, đường nối (absolute) cũng bị tính là 1 phần tử → số tròn lệch
                <Stack key={a} direction="row" sx={{ position: 'relative', alignItems: 'flex-start', gap: 1, pb: last ? 0 : 0.75 }}>
                  {!last && <Box sx={{ position: 'absolute', left: 10, top: 24, bottom: 2, width: 2, borderRadius: 1, bgcolor: alpha(color, 0.2) }} />}
                  <Box sx={{ position: 'relative', flexShrink: 0, width: 22, height: 22, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 900, color: '#fff', bgcolor: color }}>
                    {i + 1}
                  </Box>
                  <Typography sx={{ fontSize: 13.5, lineHeight: 1.5, pt: 0.1 }}>{a}</Typography>
                </Stack>
              )
            })}
          </Box>

          {/* Kiểm tra / chặn */}
          {step.checks ? (
            <Box sx={{ px: 1.1, py: 0.9, borderRadius: 2, alignSelf: 'start', background: `linear-gradient(135deg, ${alpha(warn, 0.12)}, ${alpha(warn, 0.03)})`, border: `1px solid ${alpha(warn, 0.3)}` }}>
              <Stack direction="row" spacing={0.7} sx={{ alignItems: 'center' }}>
                <Box sx={{ width: 22, height: 22, borderRadius: 1, display: 'grid', placeItems: 'center', color: '#fff', bgcolor: warn, '& svg': { fontSize: 16 } }}>
                  <GppMaybeOutlined />
                </Box>
                <Typography sx={{ fontSize: 13.5, fontWeight: 900 }}>Hệ thống kiểm tra / chặn</Typography>
                <Box sx={{ ml: 'auto !important', px: 0.8, borderRadius: 99, fontSize: 11.5, fontWeight: 900, color: warn, bgcolor: alpha(warn, 0.15) }}>{step.checks.length}</Box>
              </Stack>
              <Stack spacing={0.5} sx={{ mt: 0.6 }}>
                {step.checks.map((c) => (
                  <Stack key={c} direction="row" spacing={0.8} sx={{ alignItems: 'flex-start' }}>
                    <WarningAmberRounded sx={{ flexShrink: 0, mt: 0.2, fontSize: 15, color: warn }} />
                    <Typography sx={{ fontSize: 13.5, lineHeight: 1.5 }}>{c}</Typography>
                  </Stack>
                ))}
              </Stack>
            </Box>
          ) : (
            <Stack direction="row" spacing={1} sx={{ px: 1.1, py: 0.8, borderRadius: 2, alignSelf: 'start', alignItems: 'center', bgcolor: alpha(ok, 0.07), border: `1px dashed ${alpha(ok, 0.35)}` }}>
              <CheckCircleOutlineRounded sx={{ color: ok, fontSize: 20 }} />
              <Typography color="text.secondary" sx={{ fontSize: 13.5 }}>Bước này không có điều kiện chặn riêng — quét và xác nhận là xong.</Typography>
            </Stack>
          )}
        </Box>

        <Stack direction="row" spacing={1} sx={{ mt: 'auto', pt: 0.9, borderTop: 1, borderColor: 'divider', justifyContent: 'space-between' }}>
          <AppButton compact disabled={!prev} onClick={() => prev && onSelect(prev.id)}>
            ← {prev ? prev.title : 'Bước trước'}
          </AppButton>
          <AppButton compact appearance={next ? 'action' : 'default'} disabled={!next} onClick={() => next && onSelect(next.id)}>
            {next ? next.title : 'Bước tiếp'} →
          </AppButton>
        </Stack>
      </Box>
    </Box>
  )
}

function FlowBody({ flow }: { flow: HfFlow }) {
  const theme = useTheme()
  const color = accent(theme, flow.id)
  const [selectedId, setSelectedId] = useState(flow.steps[0].id)
  const stepIndex = Math.max(0, flow.steps.findIndex((s) => s.id === selectedId))

  return (
    <>
      <GlassPanel
        sx={{
          mt: 0.75,
          overflow: 'hidden',
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '260px minmax(0, 1fr)' },
          borderTop: `3px solid ${color}`,
          boxShadow: `0 14px 36px ${alpha(color, 0.1)}`,
        }}
      >
        <Box sx={{ p: 1, borderRight: { md: 1 }, borderBottom: { xs: 1, md: 0 }, borderColor: 'divider', background: `linear-gradient(180deg, ${alpha(color, 0.09)}, ${alpha(color, 0.02)})` }}>
          <Box sx={{ px: 1, pt: 0.25, pb: 0.75 }}>
            <Eyebrow color={color}>Tab ribbon · {flow.ribbon}</Eyebrow>
            <Typography color="text.secondary" sx={{ mt: 0.25, fontSize: 12.5, lineHeight: 1.45 }}>{flow.lead}</Typography>
          </Box>
          <StepList flow={flow} stepIndex={stepIndex} onSelect={setSelectedId} color={color} />
        </Box>
        <StepDetail flow={flow} stepIndex={stepIndex} color={color} onSelect={setSelectedId} />
      </GlassPanel>

      {flow.extras && (
        <Box sx={{ mt: 0.75, display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(auto-fit, minmax(280px, 1fr))' }, gap: 0.75 }}>
          {flow.extras.map((x) => (
            <GlassPanel key={x.form} sx={{ px: 1.1, py: 0.8, display: 'flex', gap: 1, alignItems: 'flex-start', background: `linear-gradient(135deg, ${alpha(color, 0.07)}, transparent 60%)` }}>
              <IconTile color={color} size={26}><AppsRounded /></IconTile>
              <Box sx={{ minWidth: 0 }}>
                <Stack direction="row" sx={{ alignItems: 'baseline', gap: 0.75, flexWrap: 'wrap' }}>
                  <Typography sx={{ fontSize: 13.5, fontWeight: 850 }}>{x.menu ?? x.form}</Typography>
                  {x.menu && <Typography color="text.disabled" sx={{ fontSize: 11.5, fontFamily: MONO }}>{x.form}</Typography>}
                </Stack>
                <Typography color="text.secondary" sx={{ mt: 0.2, fontSize: 13, lineHeight: 1.45 }}>{x.text}</Typography>
              </Box>
            </GlassPanel>
          ))}
        </Box>
      )}
    </>
  )
}

function FlowSection() {
  const [flowId, setFlowId] = useState<AccentKey>('mto')
  const flow = hfFlows.find((f) => f.id === flowId) ?? hfFlows[0]

  return (
    <Section id="flows" number="01" title="Quy trình từng bước" hint="Chọn luồng → bấm từng bước bên trái để xem thao tác, điều kiện chặn và bảng được ghi.">
      <FlowPicker value={flowId} onChange={setFlowId} />
      {/* key: đổi luồng thì về bước đầu */}
      <FlowBody key={flow.id} flow={flow} />
    </Section>
  )
}

// ---------------------------------------------------------------------------
// Kệ theo nhóm hàng + Lưu ý
// ---------------------------------------------------------------------------

function RulesAndNotesSection() {
  const theme = useTheme()
  const green = accent(theme, 'mts-in')
  return (
    <Section id="rules" number="04" title="Quy tắc & lưu ý" hint="Kệ đích khi Chuyển kệ nội bộ (theo PRODH) và những điểm dễ nhầm khi vận hành.">
      <GlassPanel sx={{ overflow: 'hidden', display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 0.75fr) minmax(0, 1.25fr)' } }}>
        <Box sx={{ p: 1.25, borderRight: { lg: 1 }, borderBottom: { xs: 1, lg: 0 }, borderColor: 'divider' }}>
          <Stack direction="row" sx={{ alignItems: 'center', gap: 0.6, color: green, mb: 0.6 }}>
            <GridViewRounded sx={{ fontSize: 16 }} />
            <Eyebrow color="inherit">Kệ theo nhóm hàng · quét sai kệ sẽ bị chặn</Eyebrow>
          </Stack>
          <Stack spacing={0.4}>
            {hfShelfRules.map((r) => (
              <Stack key={r.group} direction="row" sx={{ alignItems: 'center', gap: 0.75, px: 1, py: 0.4, borderRadius: 1.25, bgcolor: 'action.hover' }}>
                <Typography sx={{ flex: 1, fontSize: 13, fontWeight: 750 }}>{r.group}</Typography>
                <ArrowForwardRounded sx={{ fontSize: 14, color: 'text.disabled' }} />
                <Box sx={{ minWidth: 84, textAlign: 'center', px: 0.75, py: 0.15, borderRadius: 1, fontSize: 12.5, fontWeight: 900, color: green, bgcolor: alpha(green, 0.12) }}>
                  Kệ {r.shelf}
                </Box>
              </Stack>
            ))}
          </Stack>
        </Box>

        <Stack sx={{ p: 1.25, gap: 0.75 }}>
          {hfNotes.map((n) => {
            const c = n.tone === 'warning' ? theme.palette.warning.main : theme.palette.info.main
            return (
              <Stack key={n.title} direction="row" sx={{ gap: 0.75, alignItems: 'flex-start' }}>
                <Box sx={{ color: c, display: 'flex', mt: 0.15 }}>{n.tone === 'warning' ? <ErrorOutlineRounded sx={{ fontSize: 17 }} /> : <InfoOutlined sx={{ fontSize: 17 }} />}</Box>
                <Typography sx={{ fontSize: 13, lineHeight: 1.5 }}>
                  <b>{n.title}:</b> <Box component="span" sx={{ color: 'text.secondary' }}>{n.text}</Box>
                </Typography>
              </Stack>
            )
          })}
        </Stack>
      </GlassPanel>
    </Section>
  )
}

// ---------------------------------------------------------------------------
// Bảng dữ liệu
// ---------------------------------------------------------------------------

const WAREHOUSE_FILTERS: (HfWarehouse | 'ALL')[] = ['ALL', 'MTO', 'MTS', 'MTS→MTO']

function WarehouseBadge({ value }: { value: HfWarehouse }) {
  const theme = useTheme()
  const key = WAREHOUSE_ACCENT[value]
  const c = key ? accent(theme, key) : theme.palette.text.secondary
  return (
    <Box component="span" sx={{ display: 'inline-block', px: 0.8, py: 0.2, borderRadius: 1, fontSize: 11.5, fontWeight: 900, whiteSpace: 'nowrap', color: c, bgcolor: alpha(c, 0.12) }}>
      {value}
    </Box>
  )
}

function TablesSection() {
  const theme = useTheme()
  const [query, setQuery] = useState('')
  const [warehouse, setWarehouse] = useState<HfWarehouse | 'ALL'>('ALL')

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return hfTables.filter((t) =>
      (warehouse === 'ALL' || t.warehouse === warehouse)
      && (!q || `${t.name} ${t.role} ${t.writtenBy}`.toLowerCase().includes(q)))
  }, [query, warehouse])

  return (
    <Section id="tables" number="05" title="Bảng dữ liệu chính" hint="Các bảng app ghi và màn hình ghi chính — dùng khi cần tra dữ liệu kho.">
      <GlassPanel sx={{ overflow: 'hidden' }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ px: 1.25, py: 0.75, alignItems: { sm: 'center' }, borderBottom: 1, borderColor: 'divider' }}>
          <TextField
            size="small"
            placeholder="Tìm bảng, vai trò, màn hình…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            sx={{ minWidth: { sm: 300 } }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> } }}
          />
          <Stack direction="row" sx={{ gap: 0.5, flexWrap: 'wrap' }}>
            {WAREHOUSE_FILTERS.map((w) => {
              // Theme ghi đè nền của mọi Chip (dashboardTheme MuiChip.root) → color="primary" ra chữ trắng trên nền sáng: tô màu bằng sx
              const key = w === 'ALL' ? null : WAREHOUSE_ACCENT[w]
              const c = key ? accent(theme, key) : theme.palette.primary.main
              const active = w === warehouse
              const count = w === 'ALL' ? hfTables.length : hfTables.filter((t) => t.warehouse === w).length
              return (
                <Chip
                  key={w}
                  size="small"
                  label={`${w === 'ALL' ? 'Tất cả' : w} (${count})`}
                  aria-pressed={active}
                  onClick={() => setWarehouse(w)}
                  sx={{
                    fontWeight: 800,
                    color: active ? '#fff' : c,
                    bgcolor: active ? c : alpha(c, 0.08),
                    borderColor: active ? c : alpha(c, 0.3),
                    '&.MuiChip-clickable:hover': { bgcolor: active ? c : alpha(c, 0.16) },
                  }}
                />
              )
            })}
          </Stack>
        </Stack>

        <Box sx={{ overflowX: 'auto' }}>
          <Box
            component="table"
            sx={{
              width: '100%',
              minWidth: 760,
              borderCollapse: 'collapse',
              '& th, & td': { textAlign: 'left', px: 1.25, py: 0.55, fontSize: 13, verticalAlign: 'top' },
              '& th': { py: 0.5, fontSize: 11.5, fontWeight: 900, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'text.secondary', bgcolor: 'action.hover' },
              '& tbody tr': { borderTop: 1, borderColor: 'divider', transition: 'background-color 120ms' },
              '& tbody tr:hover': { bgcolor: alpha(theme.palette.primary.main, 0.04) },
            }}
          >
            <thead>
              <tr>
                <th>Bảng</th>
                <th>Kho</th>
                <th>Vai trò</th>
                <th>Màn hình ghi chính</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.name}>
                  <Box component="td" sx={{ fontFamily: MONO, fontWeight: 700, fontSize: '13px !important', whiteSpace: 'nowrap' }}>{t.name}</Box>
                  <td><WarehouseBadge value={t.warehouse} /></td>
                  <td>{t.role}</td>
                  <Box component="td" sx={{ color: 'text.secondary' }}>{t.writtenBy}</Box>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <Box component="td" colSpan={4} sx={{ textAlign: 'center !important', color: 'text.secondary', py: '24px !important' }}>Không có bảng phù hợp.</Box>
                </tr>
              )}
            </tbody>
          </Box>
        </Box>
      </GlassPanel>
      <Typography color="text.disabled" sx={{ mt: 0.5, fontSize: 11.5 }}>
        Nguồn: “Quy trình App Kho F2 MTO SYSTEM” — tổng hợp từ source code app kho; thao tác thực tế theo hướng dẫn tại kho.
      </Typography>
    </Section>
  )
}

// ---------------------------------------------------------------------------

export function HfStockProcessPage({ mode, onToggleMode }: HfStockProcessPageProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [activeSection, setActiveSection] = useState<string>(NAV_ITEMS[0].id)
  const navigateTo = useCallback((id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), [])

  return (
    <PageShell>
      <PageHeader
        title="HF Stock"
        subtitle="Quy trình App Kho F2 MTO SYSTEM · MTO / MTS"
        mode={mode}
        onToggleMode={onToggleMode}
      />

      <Box sx={{ position: 'relative', flex: 1, minHeight: 0 }}>
        {/* Khung cuộn, chiều rộng, khoảng cách giữa section: giống hệt PcTrainingPage */}
        <Box ref={scrollRef} sx={{ position: 'absolute', inset: 0, overflowY: 'auto', overflowX: 'hidden', scrollBehavior: 'smooth', pr: { xs: 0.25, md: 0.75 } }}>
          <Box sx={{ width: '100%', maxWidth: 1440, mx: 'auto', pb: 4 }}>
            {/* Dùng lại thanh điều hướng của PC Training: cùng font / màu / nút lên đầu trang */}
            <PcTrainingNav
              items={NAV_ITEMS}
              ariaLabel="HF Stock sections"
              scrollRef={scrollRef}
              activeId={activeSection}
              onActiveIdChange={setActiveSection}
              onNavigate={navigateTo}
            />
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: { xs: 2, md: 2.5 } }}>
              <FlowSection />
              <CompareSection />
              <BoxLifecycleSection />
              <RulesAndNotesSection />
              <TablesSection />
            </Box>
          </Box>
        </Box>
      </Box>
    </PageShell>
  )
}
