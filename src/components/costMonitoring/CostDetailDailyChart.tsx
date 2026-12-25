import CloseFullscreenRoundedIcon from '@mui/icons-material/CloseFullscreenRounded'
import OpenInFullRoundedIcon from '@mui/icons-material/OpenInFullRounded'
import { Box, ButtonBase, IconButton, Stack, Tooltip as MuiTooltip, Typography, useTheme } from '@mui/material'
import { alpha } from '@mui/material/styles'
import dayjs from 'dayjs'
import { useMemo, useState, type ReactNode } from 'react'
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ResponsiveContainer } from '../common/StableResponsiveContainer'
import type { TooltipContentProps } from 'recharts'
import type { CostDetailDailyRow, CostDetailPace } from '../../types/costMonitoring'
import { OT_AXIS_WIDTH, TABULAR_NUMS, seriesColorOf } from './costChartConfig'
import { TICK_INTERVALS, formatNum, niceScale, niceStep, ratioTerm } from './costDetailUtils'
import { CostChartHelp, type CostHelpItem } from './CostChartHelp'
import { useI18n } from '../../i18n/useI18n'

interface CostDetailDailyChartProps {
  rows: CostDetailDailyRow[]
  // "2026.12" – để trải trục X đủ cả tháng
  month?: string
  // ngày nghỉ ("YYYY-MM-DD", WD_Office = 0): target ngày = 0, FC+Inven chia cho các ngày còn lại
  nonWorkingDays?: string[]
  // target theo ngày làm việc do BE tính (null = BE cũ → FE tự tính từ nonWorkingDays)
  pace?: CostDetailPace | null
  // Act MTD (KPI) – dòng số "FC+Inven MTD · Act MTD · Act / FC+Inven MTD" trên chart
  actMtd?: number | null
  fcTgt: number | null
  fluctTgt: number | null
  // Ratio Sale&Inven mới nhất, % – chỉ để hiện công thức FC × (1 + Ratio) trong popover "?"
  ratioPct?: number | null
  abnormalDays: Set<string>
  selectedDate: string | null
  onSelectDate: (date: string | null) => void
  // chiều cao vùng vẽ (px); 'fill' = giãn hết khung cha (khung cha là flex column)
  height?: number | 'fill'
  // có → ghi đơn vị trên số của 2 trục (vd "K$"), dùng khi đặt cạnh chart khác đơn vị
  axisUnit?: string
  // rê chuột cùng ngày với chart khác có cùng syncId
  syncId?: string
  // gợi ý nhỏ bên phải legend (vd "Bấm cột để lọc giao dịch")
  hint?: string
  // tiêu đề nằm cùng dòng legend (tiết kiệm chiều cao)
  title?: ReactNode
  // có → nút phóng to / thu nhỏ cạnh tiêu đề (mở rộng cả khung chi tiết)
  onZoom?: () => void
  zoomed?: boolean
}

const ABNORMAL_COLOR = '#F59E0B'

// Lớp vẽ của đường target ngày: trên cột (Recharts bar = 300), dưới các đường lũy kế (line = 400)
const TARGET_LINE_Z = 350

// thành phần bật / tắt được qua legend
type SeriesKey = 'daily' | 'under' | 'over' | 'target' | 'cum' | 'fc' | 'fluct'
const NO_DAYS: string[] = []

interface DayPoint extends Omit<CostDetailDailyRow, 'date'> {
  date: string
  label: string
  // ngày nghỉ (F2_Working_Date.WD_Office = 0)
  nonWorking: boolean
  // target chi trong ngày = FC+Inven / số ngày làm việc; ngày nghỉ = 0 (null = không có FC+Inven)
  dayTarget: number | null
  // dayTarget để vẽ vùng xám: chặn ở 0 (ngày nghỉ Ratio giảm có thể âm – số thật vẫn ở tooltip)
  dayTargetArea: number | null
  // FC / FC+Inven lũy kế theo ngày làm việc (giống chart Cost By Day của Morning Report)
  fcCum: number | null
  fluctCum: number | null
}

// Trải đủ các ngày trong tháng: ngày chưa có dữ liệu để trống (cột / line actual không vẽ).
// Target lấy từ BE (pace.days); BE cũ chưa có pace → tự chia FC / FC+Inven theo ngày làm việc.
function buildFullMonth(
  rows: CostDetailDailyRow[],
  month: string | undefined,
  fcTgt: number | null,
  fluctTgt: number | null,
  nonWorkingDays: string[],
  pace: CostDetailPace | null,
): DayPoint[] {
  const base = month
    ? dayjs(`${month.replace('.', '-')}-01`)
    : rows[0]
      ? dayjs(rows[0].date).startOf('month')
      : null
  if (!base || !base.isValid()) {
    return rows.map((r) => ({
      ...r, label: dayjs(r.date).format('D'), nonWorking: false, dayTarget: null, dayTargetArea: null, fcCum: null, fluctCum: null,
    }))
  }

  const byDate = new Map(rows.map((r) => [r.date, r]))
  const paceByDate = new Map((pace?.days ?? []).map((p) => [p.date, p]))
  const days = base.daysInMonth()
  const monthKey = base.format('YYYY-MM')
  const off = new Set(nonWorkingDays.filter((d) => d.startsWith(monthKey)))
  const workingDays = Math.max(1, days - off.size)
  let workingSoFar = 0

  const points: DayPoint[] = Array.from({ length: days }, (_, i) => {
    const d = base.add(i, 'day')
    const date = d.format('YYYY-MM-DD')
    const r = byDate.get(date)
    const p = paceByDate.get(date)
    const nonWorking = p ? !p.working : off.has(date)
    if (!nonWorking) workingSoFar += 1
    const share = (total: number | null) => (total == null ? null : (total * workingSoFar) / workingDays)
    const dayTarget = p ? p.dayTarget : fluctTgt == null ? null : nonWorking ? 0 : fluctTgt / workingDays
    return {
      nonWorking,
      date,
      label: d.format('DD'),
      daily: r?.daily ?? null,
      cumulative: r?.cumulative ?? null,
      ratioPct: r?.ratioPct ?? null,
      fluct: r?.fluct ?? null,
      diff: r?.diff ?? null,
      dayTarget,
      dayTargetArea: dayTarget == null ? null : Math.max(0, dayTarget),
      fcCum: p ? p.fcCum : share(fcTgt),
      fluctCum: p ? p.fluctCum : share(fluctTgt),
    }
  })
  // Giữ đủ ngày trên trục X giống sheet MO_Asakai: ngày nghỉ (WD_Office = 0) target = 0
  // → vùng target tụt xuống thành "hố", đường FC / FC+Inven lũy kế đi ngang
  return points
}

// Cột = chi trong ngày (trục trái), line = lũy kế actual / FC / FC+Inven (trục phải) – giống sheet MO_Asakai
export function CostDetailDailyChart({
  rows,
  month,
  nonWorkingDays = NO_DAYS,
  pace = null,
  actMtd = null,
  fcTgt,
  fluctTgt,
  ratioPct = null,
  abnormalDays,
  selectedDate,
  onSelectDate,
  height = 190,
  axisUnit,
  syncId,
  hint,
  title,
  onZoom,
  zoomed = false,
}: CostDetailDailyChartProps) {
  const { t } = useI18n()
  const theme = useTheme()
  const dark = theme.palette.mode === 'dark'

  const barColor = dark ? '#93C5FD' : '#9DC3E6'
  const overColor = dark ? '#F87171' : '#EF4444'
  const underColor = dark ? '#4ADE80' : '#22C55E'
  const targetColor = dark ? '#CBD5E1' : '#64748B'
  const lineColor = seriesColorOf('actMtd', dark)
  const fcColor = seriesColorOf('fcTgt', dark)
  const fluctColor = seriesColorOf('fluctTgt', dark)

  const data = useMemo(
    () => buildFullMonth(rows, month, fcTgt, fluctTgt, nonWorkingDays, pace),
    [rows, month, fcTgt, fluctTgt, nonWorkingDays, pace],
  )
  const fill = height === 'fill'
  // dấu cách không ngắt: Recharts xuống dòng nhãn trục ở dấu cách thường
  const unitSuffix = axisUnit ? `\u00A0${axisUnit}` : ''
  const axisWidth = axisUnit ? OT_AXIS_WIDTH : 44
  const hasTarget = data.some((r) => r.dayTarget != null)

  // loại cột: so với target ngày (không có target → 1 loại chung)
  const barKindOf = (r: DayPoint): SeriesKey => {
    if (r.daily == null || r.dayTarget == null) return 'daily'
    return r.daily > r.dayTarget ? 'over' : 'under'
  }

  const colorOf = (r: DayPoint) => {
    const kind = barKindOf(r)
    return kind === 'over' ? overColor : kind === 'under' ? underColor : barColor
  }

  // Bấm mục legend → ẩn / hiện phần tương ứng (thang trục giữ nguyên để chart không nhảy)
  const [hidden, setHidden] = useState<ReadonlySet<SeriesKey>>(() => new Set())
  const toggle = (key: SeriesKey) =>
    setHidden((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  const shown = (key: SeriesKey) => !hidden.has(key)
  const barShown = (r: DayPoint) => shown(barKindOf(r))

  // trục trái (chi trong ngày): chừa ~12% phía trên cho nhãn số; có ngày âm (trả hàng) thì mở xuống dưới 0
  const dayMaxRaw = Math.max(0, ...data.map((r) => Math.max(r.daily ?? 0, r.dayTarget ?? 0))) * 1.12
  // target âm (Ratio giảm vào ngày nghỉ) không mở trục – vùng xám chặn ở 0 như Excel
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

  const renderBarLabel = (props: { x?: unknown; y?: unknown; width?: unknown; height?: unknown; value?: unknown; index?: number }) => {
    const value = typeof props.value === 'number' ? props.value : null
    if (value == null || value === 0) return null
    const point = props.index != null ? data[props.index] : undefined
    if (point && !barShown(point)) return null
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

  // Nhãn cuối đường lũy kế FC / FC+Inven (ngày cuối tháng = giá trị cả tháng): đường cao hơn → nhãn phía trên,
  // thấp hơn → phía dưới (2 đường sát nhau không đè chữ); viền màu nền để đọc được khi nằm trên cột
  const fcAbove = fcTgt != null && (fluctTgt == null || fcTgt >= fluctTgt)
  const lastIndex = data.length - 1
  const targetEndLabel = (name: string, color: string, above: boolean) =>
    (props: { x?: unknown; y?: unknown; value?: unknown; index?: number }) => {
      if (props.index !== lastIndex || typeof props.value !== 'number') return null
      return (
        <text
          x={Number(props.x) - 4}
          y={Number(props.y) + (above ? -7 : 14)}
          textAnchor="end"
          fontSize={10}
          fontWeight={700}
          fill={color}
          stroke={theme.palette.background.paper}
          strokeWidth={3}
          paintOrder="stroke"
          style={TABULAR_NUMS}
        >
          {`${name} ${formatNum(props.value)}`}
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
    if (!row || (row.daily == null && row.cumulative == null && row.dayTarget == null && row.fluctCum == null)) return null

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
          {dayjs(row.date).format('DD/MM/YYYY')}
          {row.nonWorking && (
            <Box component="span" sx={{ fontWeight: 500, color: 'text.secondary' }}>
              {` · ${t.costDetail.chart.nonWorking}`}
            </Box>
          )}
        </Typography>

        {[
          ...(row.daily != null ? [{ label: t.costDetail.chart.daily, value: row.daily, color: colorOf(row) }] : []),
          ...(row.dayTarget != null
            ? [{ label: t.costDetail.chart.dayTarget, value: row.dayTarget, color: theme.palette.text.secondary }]
            : []),
          ...(row.cumulative != null ? [{ label: t.costDetail.chart.cumulative, value: row.cumulative, color: lineColor }] : []),
          ...(row.fluctCum != null ? [{ label: t.costDetail.chart.fluctCum, value: row.fluctCum, color: fluctColor }] : []),
          ...(row.fcCum != null ? [{ label: t.costDetail.chart.fcCum, value: row.fcCum, color: fcColor }] : []),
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

  const legend: { key: SeriesKey; label: string; color: string; kind: 'bar' | 'area' | 'line' | 'dash' }[] = [
    ...(hasTarget
      ? [
          { key: 'under' as const, label: t.costDetail.chart.underTarget, color: underColor, kind: 'bar' as const },
          { key: 'over' as const, label: t.costDetail.chart.overTarget, color: overColor, kind: 'bar' as const },
          { key: 'target' as const, label: t.costDetail.chart.dayTarget, color: targetColor, kind: 'area' as const },
        ]
      : [{ key: 'daily' as const, label: `${t.costDetail.chart.daily} (${t.costDetail.chart.leftAxis})`, color: barColor, kind: 'bar' as const }]),
    { key: 'cum', label: `${t.costDetail.chart.cumulative} (${t.costDetail.chart.rightAxis})`, color: lineColor, kind: 'line' },
    ...(fcTgt != null ? [{ key: 'fc' as const, label: t.costDetail.chart.fcCum, color: fcColor, kind: 'dash' as const }] : []),
    ...(fluctTgt != null ? [{ key: 'fluct' as const, label: t.costDetail.chart.fluctCum, color: fluctColor, kind: 'line' as const }] : []),
  ]

  // Popover "?" – cách tính từng thành phần, kèm số thật của khung đang xem
  const help = t.costDetail.help
  const workingDays = pace?.workingDays ?? data.filter((r) => !r.nonWorking).length
  // Nhịp chuẩn cả tháng: FC+Inven mới nhất / số ngày làm việc
  const standardPerDay = hasTarget && fluctTgt != null && workingDays > 0 ? fluctTgt / workingDays : null
  // TGT/ngày các ngày còn lại (giống BE pace): (FC+Inven − Act MTD) ÷ ngày làm việc còn lại → chi đúng mức này thì
  // cuối tháng chạm đúng FC+Inven (cuối đường FC+Inven lũy kế). Chưa có actual / hết ngày → nhịp chuẩn.
  const remainingDays = pace
    ? Math.max(0, pace.workingDays - pace.workingDaysElapsed)
    : data.slice(lastCumIndex + 1).filter((r) => !r.nonWorking).length
  const remainingBudget = hasTarget && fluctTgt != null && actMtd != null && lastCumIndex >= 0 && remainingDays > 0
    ? fluctTgt - actMtd
    : null
  const perDay = remainingBudget != null ? Math.max(0, remainingBudget) / remainingDays : standardPerDay
  // thấp hơn nhịp chuẩn = đã chi lố, phải chi chậm lại → đỏ
  const perDayBehind = remainingBudget != null && perDay != null && standardPerDay != null && perDay < standardPerDay
  const lastCum = lastCumIndex >= 0 ? data[lastCumIndex].cumulative : null

  // Target tới ngày có actual mới nhất (MTD) – BE tính; BE cũ → lấy điểm lũy kế tại ngày đó
  const asOfPoint = lastCumIndex >= 0 ? data[lastCumIndex] : null
  const elapsedDays = pace?.workingDaysElapsed
    ?? (asOfPoint ? data.slice(0, lastCumIndex + 1).filter((r) => !r.nonWorking).length : 0)
  const fcMtd = pace ? pace.fcMtd : asOfPoint?.fcCum ?? null
  const fluctMtd = pace ? pace.fluctMtd : asOfPoint?.fluctCum ?? null
  const mtdPct = pace?.actVsFluctMtdPct
    ?? (actMtd != null && fluctMtd != null && fluctMtd > 0 ? (actMtd / fluctMtd) * 100 : null)
  const mtdOver = mtdPct != null && mtdPct > 100

  // Nhãn "Target ngày x K$/ngày" trong vùng xám giống chú thích "Daily TGT" của Excel: đặt ở ngày làm việc
  // giữa đoạn còn trống (sau ngày có actual cuối), tránh đè lên cột; tháng đã đủ dữ liệu → không vẽ
  const targetLabelIndex = (() => {
    if (perDay == null) return -1
    const start = lastCumIndex + 2
    if (data.length - start < 5) return -1
    const mid = start + Math.floor((data.length - start) / 2)
    const isFlat = (i: number) => data[i] && !data[i].nonWorking
      && (!data[i - 1] || !data[i - 1].nonWorking) && (!data[i + 1] || !data[i + 1].nonWorking)
    for (let k = 0; k < data.length; k++) {
      for (const i of [mid - k, mid + k]) {
        if (i >= start && i < data.length && isFlat(i)) return i
      }
    }
    return -1
  })()
  const renderTargetLabel = (props: { x?: unknown; y?: unknown; index?: number }) => {
    if (props.index !== targetLabelIndex || perDay == null) return null
    return (
      <text
        x={Number(props.x)}
        y={Number(props.y) - 6}
        textAnchor="middle"
        fontSize={10.5}
        fontWeight={700}
        fill={theme.palette.text.secondary}
        stroke={theme.palette.background.paper}
        strokeWidth={3}
        paintOrder="stroke"
        style={TABULAR_NUMS}
      >
        {t.costDetail.chart.dayTargetValue(formatNum(perDay, 2))}
      </text>
    )
  }
  // Số bấm được trong dòng công thức của popover "?" → giải thích số đó lấy từ đâu
  const term = help.term
  const asOfDate = asOfPoint ? dayjs(asOfPoint.date).format('DD/MM') : '—'
  const fluctText = fluctTgt != null ? formatNum(fluctTgt) : ''
  const fcText = fcTgt != null ? formatNum(fcTgt) : ''
  const fluctExplain = fluctTgt == null
    ? ''
    : fcTgt != null && ratioPct != null
      ? term.fluctFrom(fluctText, fcText, ratioTerm(ratioPct))
      : term.fluct(fluctText)
  const remainingList = data.slice(lastCumIndex + 1).filter((r) => !r.nonWorking).map((r) => dayjs(r.date).format('D'))
  const remainingExplain = remainingList.length === remainingDays
    ? term.remainingList(remainingDays, asOfDate, remainingList.join(', '))
    : term.remaining(remainingDays, asOfDate)
  const offDays = data.filter((r) => r.nonWorking).length
  const fluctMtdExplain = fluctMtd == null
    ? ''
    : asOfPoint?.fluct != null
      ? term.fluctMtdFrom(formatNum(fluctMtd), formatNum(asOfPoint.fluct, 2), asOfDate, elapsedDays, workingDays)
      : term.fluctMtd(formatNum(fluctMtd), asOfDate)

  const helpItems: CostHelpItem[] = [
    {
      key: 'bars',
      name: help.bars,
      desc: help.barsDesc,
      swatch: { kind: 'bars', colors: hasTarget ? [underColor, overColor] : [barColor, barColor] },
    },
  ]
  if (hasTarget && fluctTgt != null && perDay != null) {
    helpItems.push({
      key: 'target',
      name: help.dayTarget,
      desc: help.dayTargetDesc,
      calc: remainingBudget != null && actMtd != null
        ? help.allowCalc(formatNum(fluctTgt), formatNum(actMtd), remainingDays, formatNum(perDay, 2))
        : help.dayTargetCalc(formatNum(fluctTgt), workingDays, formatNum(perDay, 2)),
      terms: remainingBudget != null && actMtd != null
        ? [
            { text: fluctText, explain: fluctExplain },
            { text: formatNum(actMtd), explain: term.act(formatNum(actMtd), asOfDate) },
            { text: String(remainingDays), explain: remainingExplain },
            {
              text: formatNum(perDay, 2),
              explain: remainingBudget > 0
                ? term.perDayLeft(formatNum(perDay, 2), remainingDays, formatNum(actMtd), formatNum(actMtd + perDay * remainingDays))
                : term.perDayNone(formatNum(actMtd), fluctText),
            },
          ]
        : [
            { text: fluctText, explain: fluctExplain },
            { text: String(workingDays), explain: term.workingDays(workingDays, data.length, offDays) },
            { text: formatNum(perDay, 2), explain: term.perDayStandard(formatNum(perDay, 2)) },
          ],
      swatch: { kind: 'area', color: theme.palette.text.secondary },
    })
  }
  helpItems.push({
    key: 'cum',
    name: help.cumulative,
    desc: help.cumulativeDesc,
    calc: lastCum != null ? help.now(formatNum(lastCum)) : null,
    terms: lastCum != null ? [{ text: formatNum(lastCum), explain: term.act(formatNum(lastCum), asOfDate) }] : undefined,
    swatch: { kind: 'line', color: lineColor },
  })
  if (fcTgt != null) {
    helpItems.push({
      key: 'fc',
      name: help.fcCum,
      desc: help.fcCumDesc,
      calc: fcMtd != null ? help.mtdCalc(elapsedDays, formatNum(fcMtd), formatNum(fcTgt)) : help.now(formatNum(fcTgt)),
      terms: [
        ...(fcMtd != null
          ? [
              { text: String(elapsedDays), explain: term.elapsed(elapsedDays, asOfDate) },
              { text: formatNum(fcMtd), explain: term.fcMtd(formatNum(fcMtd), fcText, elapsedDays, workingDays) },
            ]
          : []),
        { text: fcText, explain: term.fc(fcText) },
      ],
      swatch: { kind: 'line', color: fcColor, dash: '5 3' },
    })
  }
  if (fluctTgt != null) {
    helpItems.push({
      key: 'fluct',
      name: help.fluctCum,
      desc: help.fluctCumDesc,
      calc: fcTgt != null && ratioPct != null
        ? help.fluctCalc(formatNum(fcTgt), ratioTerm(ratioPct), formatNum(fluctTgt))
        : help.now(formatNum(fluctTgt)),
      terms: fcTgt != null && ratioPct != null
        ? [
            { text: fcText, explain: term.fc(fcText) },
            { text: ratioTerm(ratioPct), explain: term.ratio(`${formatNum(ratioPct)}%`) },
            { text: fluctText, explain: term.fluct(fluctText) },
          ]
        : [{ text: fluctText, explain: fluctExplain }],
      swatch: { kind: 'line', color: fluctColor },
    })
  }
  if (fluctMtd != null) {
    helpItems.push({
      key: 'ratio',
      name: help.ratio,
      desc: help.ratioDesc,
      calc: mtdPct != null && actMtd != null
        ? help.ratioCalc(formatNum(actMtd), formatNum(fluctMtd), formatNum(mtdPct))
        : help.mtdCalc(elapsedDays, formatNum(fluctMtd), formatNum(fluctTgt)),
      terms: mtdPct != null && actMtd != null
        ? [
            { text: formatNum(actMtd), explain: term.act(formatNum(actMtd), asOfDate) },
            { text: formatNum(fluctMtd), explain: fluctMtdExplain },
            { text: formatNum(mtdPct), explain: term.pct(formatNum(mtdPct), formatNum(actMtd), formatNum(fluctMtd)) },
          ]
        : [
            { text: String(elapsedDays), explain: term.elapsed(elapsedDays, asOfDate) },
            { text: formatNum(fluctMtd), explain: fluctMtdExplain },
            { text: fluctText, explain: fluctExplain },
          ],
      swatch: { kind: 'bars', colors: [underColor, overColor] },
    })
  }

  return (
    <Box sx={fill ? { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' } : undefined}>
      {/* header: tiêu đề + legend + số MTD (wrap) · nút phóng to cố định góc phải */}
      <Stack direction="row" sx={{ alignItems: 'flex-start', gap: 1, mb: 0.25 }}>
      <Stack direction="row" sx={{ flex: 1, minWidth: 0, flexWrap: 'wrap', alignItems: 'center', columnGap: 1.25, rowGap: 0.25 }}>
        {title && (
          <Stack direction="row" sx={{ alignItems: 'center', gap: 0.25, mr: 0.5 }}>
            {typeof title === 'string'
              ? <Typography sx={{ fontSize: 12.5, fontWeight: 800, whiteSpace: 'nowrap' }}>{title}</Typography>
              : title}
            <CostChartHelp
              title={help.dailyTitle}
              label={help.button}
              text={help.buttonText}
              items={helpItems}
              footer={help.footer}
              termHint={help.termHint}
              termTitle={help.termTitle}
            />
          </Stack>
        )}
        {legend.map((item) => (
          <ButtonBase
            key={item.key}
            onClick={() => toggle(item.key)}
            aria-pressed={shown(item.key)}
            title={shown(item.key) ? t.costDetail.chart.legendHide : t.costDetail.chart.legendShow}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 0.5,
              px: 0.5,
              mx: -0.5,
              borderRadius: 1,
              opacity: shown(item.key) ? 1 : 0.4,
              transition: 'opacity 120ms',
              '&:hover': { bgcolor: 'action.hover' },
              '&.Mui-focusVisible': { outline: `2px solid ${theme.palette.primary.main}` },
            }}
          >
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
            <Typography
              sx={{
                fontSize: 11.5,
                color: 'text.secondary',
                textDecoration: shown(item.key) ? 'none' : 'line-through',
              }}
            >
              {item.label}
            </Typography>
          </ButtonBase>
        ))}
        {/* Số tới nay (MTD), giống header chart Cost By Day: target tới nay · actual · Act / FC+Inven MTD
            (pace.actVsFluctMtdPct – khác "Ratio" điều chỉnh target ở khung bên trái). Mỗi mục nowrap, cả dải wrap. */}
        <Stack direction="row" sx={{ ml: 'auto', alignItems: 'center', columnGap: 1.25, flexWrap: 'wrap' }}>
          {perDay != null && (
            <Typography
              title={remainingBudget != null ? t.costDetail.chart.allowHint : undefined}
              sx={{ fontSize: 11.5, color: 'text.secondary', whiteSpace: 'nowrap', ...TABULAR_NUMS }}
            >
              {`${t.costDetail.chart.perDay} `}
              <Box component="span" sx={{ fontWeight: 800, color: perDayBehind ? overColor : 'text.primary' }}>
                {formatNum(perDay, 2)}
              </Box>
              {remainingBudget != null && remainingBudget <= 0 && ` (${t.costDetail.chart.allowNone})`}
            </Typography>
          )}
          {fluctMtd != null && (
            <Typography sx={{ fontSize: 11.5, color: 'text.secondary', whiteSpace: 'nowrap', ...TABULAR_NUMS }}>
              {`${t.costDetail.chart.fluctMtd} `}
              <Box component="span" sx={{ fontWeight: 700, color: fluctColor }}>{formatNum(fluctMtd)}</Box>
            </Typography>
          )}
          {actMtd != null && (
            <Typography sx={{ fontSize: 11.5, color: 'text.secondary', whiteSpace: 'nowrap', ...TABULAR_NUMS }}>
              {`${t.costDetail.chart.actMtd} `}
              <Box component="span" sx={{ fontWeight: 700, color: lineColor }}>{formatNum(actMtd)}</Box>
            </Typography>
          )}
          {mtdPct != null && (
            <Typography
              title={t.costDetail.chart.ratioHint}
              sx={{ fontSize: 11.5, color: 'text.secondary', whiteSpace: 'nowrap', ...TABULAR_NUMS }}
            >
              {`${t.costDetail.chart.ratio} `}
              <Box component="span" sx={{ fontWeight: 800, color: mtdOver ? overColor : underColor }}>
                {`${formatNum(mtdPct)}%`}
              </Box>
            </Typography>
          )}
          {hint && (
            <Typography sx={{ fontSize: 11, color: 'text.disabled', fontStyle: 'italic' }}>
              {hint}
            </Typography>
          )}
        </Stack>
      </Stack>
      {onZoom && (
        <MuiTooltip title={zoomed ? t.costDetail.chart.unzoom : t.costDetail.chart.zoom} arrow>
          <IconButton
            size="small"
            aria-label={zoomed ? t.costDetail.chart.unzoom : t.costDetail.chart.zoom}
            onClick={(e) => {
              // vùng chart bấm được (lọc ngày) → không để click lan ra
              e.stopPropagation()
              onZoom()
            }}
            sx={(theme) => ({
              flexShrink: 0,
              p: 0.4,
              borderRadius: '50%',
              color: 'primary.main',
              bgcolor: alpha(theme.palette.primary.main, 0.1),
              '&:hover': { bgcolor: alpha(theme.palette.primary.main, 0.2) },
            })}
          >
            {zoomed
              ? <CloseFullscreenRoundedIcon sx={{ fontSize: 15 }} />
              : <OpenInFullRoundedIcon sx={{ fontSize: 15 }} />}
          </IconButton>
        </MuiTooltip>
      )}
      </Stack>

      <Box sx={fill ? { flex: 1, minHeight: 0, position: 'relative' } : { height }}>
        <Box sx={fill ? { position: 'absolute', inset: 0 } : { height: '100%' }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            syncId={syncId}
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
              width={axisWidth}
              domain={dayScale.domain}
              ticks={dayScale.ticks}
              interval={0}
              tickFormatter={(v: number) => `${formatNum(v, Number.isInteger(dayScale.step) ? 0 : 1)}${unitSuffix}`}
              tick={axisTick}
              tickLine={false}
              axisLine={false}
            />

            {/* Trục phải: lũy kế (line) + FC / Fluct (đường ngang) – cùng thang để so trực tiếp */}
            <YAxis
              yAxisId="cum"
              orientation="right"
              width={axisWidth}
              domain={cumScale.domain}
              ticks={cumScale.ticks}
              interval={0}
              // phần dưới 0 chỉ để khớp lưới với trục trái
              tickFormatter={(v: number) => (v < 0 ? '' : `${v.toFixed(0)}${unitSuffix}`)}
              tick={axisTick}
              tickLine={false}
              axisLine={false}
            />

            <Tooltip
              content={renderTooltip}
              isAnimationActive={false}
              cursor={{ fill: alpha(theme.palette.text.primary, 0.05) }}
            />

            {/* Target chi trong ngày (Fluct / số ngày) – vùng xám mờ phía sau cột; đường nét đứt vẽ riêng, trước cột */}
            {hasTarget && (
              <Area
                yAxisId="day"
                type="linear"
                dataKey="dayTargetArea"
                stroke="none"
                fill={alpha(theme.palette.text.primary, dark ? 0.08 : 0.06)}
                dot={false}
                activeDot={false}
                isAnimationActive={false}
                hide={!shown('target')}
              >
                {shown('target') && <LabelList dataKey="dayTargetArea" content={renderTargetLabel} />}
              </Area>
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
                // cột đang ẩn (tắt ở legend) không bấm được
                if (!point || point.daily == null || !barShown(point)) return
                onSelectDate(point.date === selectedDate ? null : point.date)
              }}
            >
              {data.map((r) => {
                const visible = barShown(r)
                return (
                  <Cell
                    key={r.date}
                    fill={colorOf(r)}
                    fillOpacity={!visible ? 0 : selectedDate && selectedDate !== r.date ? 0.35 : 0.9}
                    stroke={
                      !visible
                        ? undefined
                        : selectedDate === r.date
                          ? theme.palette.text.primary
                          : abnormalDays.has(r.date)
                            ? ABNORMAL_COLOR
                            : undefined
                    }
                    strokeWidth={visible && (selectedDate === r.date || abnormalDays.has(r.date)) ? 1.5 : 0}
                    cursor={visible ? 'pointer' : 'default'}
                  />
                )
              })}
              <LabelList dataKey="daily" content={renderBarLabel} />
            </Bar>

            {/* Đường target ngày nằm trước cột: viền màu nền bên dưới để nét đứt đọc được trên cột đỏ / xanh.
                Không nhận chuột để vẫn bấm được cột phía sau */}
            {hasTarget && (
              <Line
                yAxisId="day"
                type="linear"
                dataKey="dayTargetArea"
                zIndex={TARGET_LINE_Z}
                stroke={theme.palette.background.paper}
                strokeWidth={3.5}
                strokeOpacity={0.85}
                dot={false}
                activeDot={false}
                isAnimationActive={false}
                pointerEvents="none"
                hide={!shown('target')}
              />
            )}
            {hasTarget && (
              <Line
                yAxisId="day"
                type="linear"
                dataKey="dayTargetArea"
                zIndex={TARGET_LINE_Z}
                stroke={targetColor}
                strokeWidth={1.5}
                strokeDasharray="3 3"
                dot={false}
                activeDot={false}
                isAnimationActive={false}
                pointerEvents="none"
                hide={!shown('target')}
              />
            )}

            {/* FC / FC+Inven lũy kế theo ngày làm việc (ngày nghỉ đi ngang); vẽ trước để actual nằm trên */}
            {fcTgt != null && (
              <Line
                yAxisId="cum"
                type="linear"
                dataKey="fcCum"
                stroke={fcColor}
                strokeWidth={1.5}
                strokeDasharray="6 4"
                dot={false}
                activeDot={false}
                isAnimationActive={false}
                hide={!shown('fc')}
              >
                <LabelList dataKey="fcCum" content={targetEndLabel('FC', fcColor, fcAbove)} />
              </Line>
            )}

            {fluctTgt != null && (
              <Line
                yAxisId="cum"
                type="linear"
                dataKey="fluctCum"
                stroke={fluctColor}
                strokeWidth={1.75}
                dot={false}
                activeDot={{ r: 3 }}
                isAnimationActive={false}
                hide={!shown('fluct')}
              >
                <LabelList dataKey="fluctCum" content={targetEndLabel('FC+Inven', fluctColor, !fcAbove)} />
              </Line>
            )}

            <Line
              yAxisId="cum"
              type="linear"
              dataKey="cumulative"
              stroke={lineColor}
              strokeWidth={2.5}
              dot={{ r: 2.5, strokeWidth: 0, fill: lineColor }}
              activeDot={{ r: 4 }}
              isAnimationActive={false}
              hide={!shown('cum')}
            >
              <LabelList dataKey="cumulative" content={renderCumLabel} />
            </Line>
          </ComposedChart>
        </ResponsiveContainer>
        </Box>
      </Box>
    </Box>
  )
}
