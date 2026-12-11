import { Box, Stack, Typography, useTheme } from '@mui/material'
import { alpha } from '@mui/material/styles'
import dayjs from 'dayjs'
import { useMemo } from 'react'
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ResponsiveContainer } from '../common/StableResponsiveContainer'
import type { TooltipContentProps } from 'recharts'
import type { CostDetailDailyRow } from '../../types/costMonitoring'
import { TABULAR_NUMS, seriesColorOf } from './costChartConfig'
import { formatNum } from './costDetailUtils'
import { useI18n } from '../../i18n/useI18n'

interface CostDetailDailyChartProps {
  rows: CostDetailDailyRow[]
  // "2026.12" – để trải trục X đủ cả tháng
  month?: string
  fcTgt: number | null
  fluctTgt: number | null
  abnormalDays: Set<string>
  selectedDate: string | null
  onSelectDate: (date: string | null) => void
  // chiều cao vùng vẽ (px)
  height?: number
  // gợi ý nhỏ bên phải legend (vd "Bấm cột để lọc giao dịch")
  hint?: string
  // tiêu đề nằm cùng dòng legend (tiết kiệm chiều cao)
  title?: string
}

const ABNORMAL_COLOR = '#F59E0B'
// số khoảng chia trên 0 – 2 trục cùng số khoảng để lưới khớp nhau
const TICK_INTERVALS = 4

// bước chia "tròn" (1, 1.5, 2, 2.5, 3, 4, 5, 6, 8 × 10^n) đủ phủ raw
function niceStep(raw: number): number {
  if (!(raw > 0)) return 1
  const p = 10 ** Math.floor(Math.log10(raw))
  const n = raw / p
  const m = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((c) => n <= c) ?? 10
  return m * p
}

// thang chia đều: [min, max] + ticks; below = số khoảng dưới 0
function niceScale(maxRaw: number, below: number) {
  const step = niceStep(maxRaw / TICK_INTERVALS)
  const ticks = Array.from({ length: TICK_INTERVALS + below + 1 }, (_, i) => (i - below) * step)
  return { step, domain: [ticks[0], ticks[ticks.length - 1]] as [number, number], ticks }
}

interface DayPoint extends Omit<CostDetailDailyRow, 'date'> {
  date: string
  label: string
  // target chi trong ngày = Fluct (cả tháng, tại ngày đó) / số ngày trong tháng (null = không có Fluct)
  dayTarget: number | null
}

// Trải đủ các ngày trong tháng: ngày chưa có dữ liệu để trống (cột / line không vẽ).
// Ngày tương lai dùng Fluct mới nhất để vẽ target cả tháng.
function buildFullMonth(
  rows: CostDetailDailyRow[],
  month: string | undefined,
  fluctTgt: number | null,
): DayPoint[] {
  const base = month
    ? dayjs(`${month.replace('.', '-')}-01`)
    : rows[0]
      ? dayjs(rows[0].date).startOf('month')
      : null
  if (!base || !base.isValid()) {
    return rows.map((r) => ({ ...r, label: dayjs(r.date).format('D'), dayTarget: null }))
  }

  const byDate = new Map(rows.map((r) => [r.date, r]))
  const days = base.daysInMonth()
  return Array.from({ length: days }, (_, i) => {
    const d = base.add(i, 'day')
    const date = d.format('YYYY-MM-DD')
    const r = byDate.get(date)
    const fluct = r?.fluct ?? fluctTgt
    const dayTarget = fluct != null ? Math.round((fluct / days) * 10) / 10 : null
    return {
      date,
      label: d.format('DD'),
      daily: r?.daily ?? null,
      cumulative: r?.cumulative ?? null,
      ratioPct: r?.ratioPct ?? null,
      fluct: r?.fluct ?? null,
      diff: r?.diff ?? null,
      dayTarget,
    }
  })
}

// Cột = chi trong ngày (trục phải), line = lũy kế (trục trái) + 2 đường ngang FC / Fluct
export function CostDetailDailyChart({
  rows,
  month,
  fcTgt,
  fluctTgt,
  abnormalDays,
  selectedDate,
  onSelectDate,
  height = 190,
  hint,
  title,
}: CostDetailDailyChartProps) {
  const { t } = useI18n()
  const theme = useTheme()
  const dark = theme.palette.mode === 'dark'

  const barColor = dark ? '#93C5FD' : '#9DC3E6'
  const overColor = dark ? '#F87171' : '#EF4444'
  const underColor = dark ? '#4ADE80' : '#22C55E'
  const targetColor = dark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.28)'
  const lineColor = seriesColorOf('actMtd', dark)
  const fcColor = seriesColorOf('fcTgt', dark)
  const fluctColor = seriesColorOf('fluctTgt', dark)

  const data = useMemo(() => buildFullMonth(rows, month, fluctTgt), [rows, month, fluctTgt])
  const hasTarget = data.some((r) => r.dayTarget != null)

  const colorOf = (r: DayPoint) => {
    if (r.daily == null) return barColor
    if (r.dayTarget == null) return barColor
    return r.daily > r.dayTarget ? overColor : underColor
  }

  // trục trái (chi trong ngày): chừa ~12% phía trên cho nhãn số; có ngày âm (trả hàng) thì mở xuống dưới 0
  const dayMaxRaw = Math.max(0, ...data.map((r) => Math.max(r.daily ?? 0, r.dayTarget ?? 0))) * 1.12
  const dayMinRaw = Math.min(0, ...rows.map((r) => r.daily ?? 0))
  const dayStep = niceStep(dayMaxRaw / TICK_INTERVALS)
  const below = dayMinRaw < 0 ? Math.ceil(-dayMinRaw / dayStep) : 0
  const dayScale = niceScale(dayMaxRaw, below)

  // trục phải (lũy kế) phải đủ cao để thấy cả FC / Fluct; cùng số khoảng với trục trái
  const cumScale = niceScale(
    Math.max(0, fcTgt ?? 0, fluctTgt ?? 0, ...rows.map((r) => r.cumulative ?? 0)) * 1.05,
    below,
  )

  const lastCumIndex = data.reduce((last, r, i) => (r.cumulative != null ? i : last), -1)

  const renderBarLabel = (props: { x?: unknown; y?: unknown; width?: unknown; height?: unknown; value?: unknown }) => {
    const value = typeof props.value === 'number' ? props.value : null
    if (value == null || value === 0) return null
    const x = Number(props.x) + Number(props.width) / 2
    const y = Number(props.y)
    const h = Number(props.height)
    // cột đủ cao → số nằm trong đầu cột (chữ trắng), thấp → nằm trên cột
    const inside = value > 0 && h >= 18
    return (
      <text
        x={x}
        y={inside ? y + 11 : value > 0 ? y - 4 : y + h + 11}
        textAnchor="middle"
        fontSize={10}
        fontWeight={700}
        fill={inside ? '#fff' : theme.palette.text.secondary}
        style={TABULAR_NUMS}
      >
        {value.toFixed(1)}
      </text>
    )
  }

  // Nhãn đường ngang FC / FC+Inven ở mép phải: đường cao hơn → nhãn phía trên, thấp hơn → phía dưới
  // (2 đường sát nhau không bị đè chữ); viền màu nền để đọc được khi nằm trên vùng target / cột
  const fcAbove = fcTgt != null && (fluctTgt == null || fcTgt >= fluctTgt)
  const refLabel = (text: string, color: string, above: boolean) => (props: { viewBox?: unknown }) => {
    const box = props.viewBox as { x?: number; y?: number; width?: number } | undefined
    if (!box) return null
    return (
      <text
        x={(box.x ?? 0) + (box.width ?? 0) - 4}
        y={(box.y ?? 0) + (above ? -4 : 11)}
        textAnchor="end"
        fontSize={10}
        fontWeight={700}
        fill={color}
        stroke={theme.palette.background.paper}
        strokeWidth={3}
        paintOrder="stroke"
        style={TABULAR_NUMS}
      >
        {text}
      </text>
    )
  }

  const renderCumLabel = (props: { x?: unknown; y?: unknown; value?: unknown; index?: number }) => {
    if (props.index !== lastCumIndex || typeof props.value !== 'number') return null
    // ngang bên phải điểm cuối (ô ngày kế tiếp còn trống → không dính cột / số của cột);
    // ngày cuối tháng thì đặt bên trái, phía trên. Viền màu nền để tách khỏi line / cột.
    const atMonthEnd = lastCumIndex === data.length - 1
    return (
      <text
        x={Number(props.x) + (atMonthEnd ? -8 : 8)}
        y={Number(props.y) + (atMonthEnd ? -8 : 4)}
        textAnchor={atMonthEnd ? 'end' : 'start'}
        fontSize={10.5}
        fontWeight={800}
        fill={lineColor}
        stroke={theme.palette.background.paper}
        strokeWidth={3}
        paintOrder="stroke"
        style={TABULAR_NUMS}
      >
        {formatNum(props.value)}
      </text>
    )
  }

  const axisTick = { fontSize: 11, fill: theme.palette.text.secondary, style: TABULAR_NUMS }

  const renderTooltip = ({ active, payload }: TooltipContentProps) => {
    const row = active ? (payload?.[0]?.payload as DayPoint | undefined) : undefined
    if (!row || (row.daily == null && row.cumulative == null)) return null

    return (
      <Box
        sx={{
          px: 1,
          py: 0.75,
          borderRadius: 1.5,
          border: `1px solid ${theme.palette.divider}`,
          bgcolor: 'background.paper',
          boxShadow: theme.shadows[3],
          fontSize: 11.5,
        }}
      >
        <Typography sx={{ fontSize: 11.5, fontWeight: 700, mb: 0.25 }}>
          {dayjs(row.date).format('D-MMM-YYYY')}
        </Typography>

        {[
          { label: t.costDetail.chart.daily, value: row.daily, color: colorOf(row) },
          ...(row.dayTarget != null
            ? [{ label: t.costDetail.chart.dayTarget, value: row.dayTarget, color: theme.palette.text.secondary }]
            : []),
          { label: t.costDetail.chart.cumulative, value: row.cumulative, color: lineColor },
          { label: t.costDetail.daily.fluct, value: row.fluct, color: fluctColor },
        ].map((item) => (
          <Box key={item.label} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
            <Box component="span" sx={{ color: item.color, fontWeight: 600 }}>{item.label}</Box>
            <Box component="span" sx={TABULAR_NUMS}>{`${formatNum(item.value)} K$`}</Box>
          </Box>
        ))}

        {abnormalDays.has(row.date) && (
          <Typography sx={{ fontSize: 11, mt: 0.25, color: ABNORMAL_COLOR, fontWeight: 700 }}>
            ⚠ {t.costDetail.daily.abnormal}
          </Typography>
        )}
      </Box>
    )
  }

  const legend = [
    ...(hasTarget
      ? [
          { label: t.costDetail.chart.underTarget, color: underColor, kind: 'bar' as const },
          { label: t.costDetail.chart.overTarget, color: overColor, kind: 'bar' as const },
          { label: t.costDetail.chart.dayTarget, color: targetColor, kind: 'area' as const },
        ]
      : [{ label: `${t.costDetail.chart.daily} (${t.costDetail.chart.leftAxis})`, color: barColor, kind: 'bar' as const }]),
    { label: `${t.costDetail.chart.cumulative} (${t.costDetail.chart.rightAxis})`, color: lineColor, kind: 'line' as const },
    ...(fcTgt != null ? [{ label: t.costDetail.chart.fc, color: fcColor, kind: 'dash' as const }] : []),
    ...(fluctTgt != null ? [{ label: t.costDetail.chart.fluct, color: fluctColor, kind: 'dash' as const }] : []),
  ]

  return (
    <Box>
      <Stack direction="row" sx={{ flexWrap: 'wrap', alignItems: 'center', columnGap: 1.25, rowGap: 0.25, mb: 0.25 }}>
        {title && (
          <Typography sx={{ fontSize: 12.5, fontWeight: 800, mr: 0.5, whiteSpace: 'nowrap' }}>{title}</Typography>
        )}
        {legend.map((item) => (
          <Stack key={item.label} direction="row" sx={{ alignItems: 'center', gap: 0.5 }}>
            {item.kind === 'bar' ? (
              <Box sx={{ width: 10, height: 10, borderRadius: 0.5, bgcolor: item.color }} />
            ) : item.kind === 'area' ? (
              <Box sx={{ width: 12, height: 10, borderRadius: 0.5, bgcolor: alpha(theme.palette.text.primary, 0.1), borderTop: `1.5px dashed ${item.color}` }} />
            ) : (
              <Box component="svg" width={14} height={8}>
                <line
                  x1={0}
                  y1={4}
                  x2={14}
                  y2={4}
                  stroke={item.color}
                  strokeWidth={2}
                  strokeDasharray={item.kind === 'dash' ? '4 2' : undefined}
                />
              </Box>
            )}
            <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>{item.label}</Typography>
          </Stack>
        ))}
        {hint && (
          <Typography sx={{ ml: 'auto', fontSize: 11, color: 'text.disabled', fontStyle: 'italic' }}>
            {hint}
          </Typography>
        )}
      </Stack>

      <Box sx={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            margin={{ top: 14, right: 0, bottom: 0, left: 0 }}
            barCategoryGap="10%"
          >
            <CartesianGrid vertical={false} stroke={dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'} />

            <XAxis
              dataKey="label"
              interval={0}
              height={22}
              tick={{ ...axisTick, fontSize: 10 }}
              tickLine={false}
              axisLine={{ stroke: theme.palette.divider }}
            />

            {/* Trục trái: chi trong ngày (cột) */}
            <YAxis
              yAxisId="day"
              orientation="left"
              width={44}
              domain={dayScale.domain}
              ticks={dayScale.ticks}
              interval={0}
              tickFormatter={(v: number) => formatNum(v, Number.isInteger(dayScale.step) ? 0 : 1)}
              tick={axisTick}
              tickLine={false}
              axisLine={false}
            />

            {/* Trục phải: lũy kế (line) + FC / Fluct (đường ngang) – cùng thang để so trực tiếp */}
            <YAxis
              yAxisId="cum"
              orientation="right"
              width={44}
              domain={cumScale.domain}
              ticks={cumScale.ticks}
              interval={0}
              // phần dưới 0 chỉ để khớp lưới với trục trái
              tickFormatter={(v: number) => (v < 0 ? '' : v.toFixed(0))}
              tick={axisTick}
              tickLine={false}
              axisLine={false}
            />

            <Tooltip
              content={renderTooltip}
              isAnimationActive={false}
              cursor={{ fill: alpha(theme.palette.text.primary, 0.05) }}
            />

            {/* Target chi trong ngày (Fluct / số ngày) – vùng xám mờ phía sau cột */}
            {hasTarget && (
              <Area
                yAxisId="day"
                type="linear"
                dataKey="dayTarget"
                stroke={targetColor}
                strokeWidth={1.25}
                strokeDasharray="3 3"
                fill={alpha(theme.palette.text.primary, dark ? 0.08 : 0.06)}
                dot={false}
                activeDot={false}
                isAnimationActive={false}
              />
            )}

            <Bar
              yAxisId="day"
              dataKey="daily"
              maxBarSize={36}
              radius={[2, 2, 0, 0]}
              isAnimationActive={false}
              cursor="pointer"
              onClick={(entry) => {
                const point = entry.payload as DayPoint | undefined
                if (!point || point.daily == null) return
                onSelectDate(point.date === selectedDate ? null : point.date)
              }}
            >
              {data.map((r) => (
                <Cell
                  key={r.date}
                  fill={colorOf(r)}
                  fillOpacity={selectedDate && selectedDate !== r.date ? 0.35 : 0.9}
                  stroke={
                    selectedDate === r.date
                      ? theme.palette.text.primary
                      : abnormalDays.has(r.date)
                        ? ABNORMAL_COLOR
                        : undefined
                  }
                  strokeWidth={selectedDate === r.date || abnormalDays.has(r.date) ? 1.5 : 0}
                />
              ))}
              <LabelList dataKey="daily" content={renderBarLabel} />
            </Bar>

            <Line
              yAxisId="cum"
              type="linear"
              dataKey="cumulative"
              stroke={lineColor}
              strokeWidth={2.5}
              dot={{ r: 2.5, strokeWidth: 0, fill: lineColor }}
              activeDot={{ r: 4 }}
              isAnimationActive={false}
            >
              <LabelList dataKey="cumulative" content={renderCumLabel} />
            </Line>

            {fcTgt != null && (
              <ReferenceLine
                yAxisId="cum"
                y={fcTgt}
                stroke={fcColor}
                strokeDasharray="8 4"
                strokeWidth={1.25}
                label={refLabel(`FC ${formatNum(fcTgt)}`, fcColor, fcAbove)}
              />
            )}

            {fluctTgt != null && (
              <ReferenceLine
                yAxisId="cum"
                y={fluctTgt}
                stroke={fluctColor}
                strokeDasharray="4 3"
                strokeWidth={1.25}
                label={refLabel(`FC+Inven ${formatNum(fluctTgt)}`, fluctColor, !fcAbove)}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </Box>
    </Box>
  )
}
