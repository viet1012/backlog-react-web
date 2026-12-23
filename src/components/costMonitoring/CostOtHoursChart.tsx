import { Alert, Box, Button, Skeleton, Stack, Typography, useTheme } from '@mui/material'
import { alpha } from '@mui/material/styles'
import dayjs from 'dayjs'
import { useMemo } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  DefaultZIndexes,
  LabelList,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { TooltipContentProps } from 'recharts'
import { useCostOtHours } from '../../hooks/useCostMonitoring'
import { useI18n } from '../../i18n/useI18n'
import type { CostDiv, CostOtHoursDay } from '../../types/costMonitoring'
import { ResponsiveContainer } from '../common/StableResponsiveContainer'
import { OT_AXIS_WIDTH, OT_HOURS_COLOR, TABULAR_NUMS } from './costChartConfig'
import { formatNum, niceScale, stepDigits } from './costDetailUtils'
import { CostOtPanel, CostOtPanelTitle } from './CostOtPanel'

interface CostOtHoursChartProps {
  // "2026-12"
  month: string
  div: CostDiv
  // nút ↻ của trang
  refreshKey: number
  // ngày nghỉ ("YYYY-MM-DD") – chỉ ghi chú trong tooltip
  nonWorkingDays: string[]
  // dùng chung ngày đang chọn với chart chi theo ngày phía trên
  selectedDate: string | null
  onSelectDate: (date: string | null) => void
  // cùng syncId với chart tiền → rê chuột 1 ngày hiện cả tiền và giờ
  syncId: string
}

interface HourPoint {
  date: string
  label: string
  // giờ như nguồn; null = chưa có số
  hours: number | null
  // nghìn giờ (Kh) – cùng kiểu số với K$
  kh: number | null
}

// đủ mọi ngày trong tháng; ngày chưa có số để trống
function buildMonth(month: string, days: CostOtHoursDay[]): HourPoint[] {
  const base = dayjs(`${month.replace('.', '-')}-01`)
  const byDate = new Map(days.map((d) => [d.date, d.hours]))

  return Array.from({ length: base.daysInMonth() }, (_, i) => {
    const day = base.add(i, 'day')
    const date = day.format('YYYY-MM-DD')
    const hours = byDate.get(date) ?? null
    return { date, label: day.format('DD'), hours, kh: hours == null ? null : hours / 1000 }
  })
}

// Giờ OT theo ngày của bộ phận (view HR) – nằm dưới "Chi tiết theo ngày" của khung OT.
// Đơn vị giờ nên tách chart riêng, không ghép thêm trục vào chart K$.
export function CostOtHoursChart({
  month,
  div,
  refreshKey,
  nonWorkingDays,
  selectedDate,
  onSelectDate,
  syncId,
}: CostOtHoursChartProps) {
  const { t } = useI18n()
  const theme = useTheme()
  const dark = theme.palette.mode === 'dark'
  const labels = t.costDetail.otHours

  const { data, loading, error, retry } = useCostOtHours(month, div, refreshKey)
  const points = useMemo(() => buildMonth(month, data?.days ?? []), [month, data])

  const color = OT_HOURS_COLOR[theme.palette.mode]

  // chừa ~12% phía trên như chart tiền
  const maxKh = Math.max(0, ...points.map((p) => p.kh ?? 0))
  const scale = niceScale(maxKh * 1.12)
  const axisDigits = stepDigits(scale.step)
  // bộ phận ít giờ (MOLD, GUIDE < 0.5 Kh/ngày): 1 số lẻ thì mọi cột đều ghi giống nhau → 2 số lẻ
  const dayDigits = maxKh >= 0.5 ? 1 : 2

  // nguồn chỉ có một phần tháng → nói rõ để không hiểu tổng là cả tháng
  const partialFrom = data?.firstDate && dayjs(data.firstDate).date() > 1
    ? dayjs(data.firstDate).format('DD/MM')
    : null

  const renderBarLabel = (props: { x?: unknown; y?: unknown; width?: unknown; height?: unknown; value?: unknown }) => {
    const value = typeof props.value === 'number' ? props.value : null
    // 0 giờ vẫn ghi số để không nhầm với ngày chưa có dữ liệu
    if (value == null) return null
    const y = Number(props.y)
    // cột đủ cao → số nằm trong đầu cột, thấp → nằm trên cột
    const inside = Number(props.height) >= 18
    return (
      <text
        x={Number(props.x) + Number(props.width) / 2}
        y={inside ? y + 11 : y - 4}
        textAnchor="middle"
        fontSize={10}
        fontWeight={700}
        fill={inside ? color.barText : theme.palette.text.secondary}
        style={TABULAR_NUMS}
      >
        {formatNum(value, dayDigits)}
      </text>
    )
  }

  const renderTooltip = ({ active, payload }: TooltipContentProps) => {
    const point = active ? (payload?.[0]?.payload as HourPoint | undefined) : undefined
    if (!point || point.hours == null) return null

    return (
      <Box
        sx={{
          px: 1,
          py: 0.75,
          borderRadius: 1.5,
          border: `1px solid ${theme.palette.divider}`,
          bgcolor: 'background.paper',
          boxShadow: theme.shadows[3],
        }}
      >
        <Typography sx={{ fontSize: 11.5, fontWeight: 700 }}>
          {dayjs(point.date).format('DD/MM/YYYY')}
          {nonWorkingDays.includes(point.date) && (
            <Box component="span" sx={{ fontWeight: 500, color: 'text.secondary' }}>
              {` · ${t.costDetail.chart.nonWorking}`}
            </Box>
          )}
        </Typography>
        <Typography sx={{ ...TABULAR_NUMS, fontSize: 11.5 }}>
          {`${labels.day}: `}
          <b>{`${formatNum(point.hours / 1000, 2)} ${labels.unit}`}</b>
          {` (${labels.exact(formatNum(point.hours))})`}
        </Typography>
      </Box>
    )
  }

  const axisTick = { fontSize: 11, fill: theme.palette.text.secondary, style: TABULAR_NUMS }

  return (
    <CostOtPanel>
      <Stack direction="row" sx={{ flexWrap: 'wrap', alignItems: 'center', columnGap: 1.25, rowGap: 0.25, mb: 0.25 }}>
        <CostOtPanelTitle
          kind="hours"
          title={labels.title}
          value={data?.totalHours != null ? formatNum(data.totalHours / 1000) : null}
          unit={labels.unit}
          until={data?.lastDate ? labels.until(dayjs(data.lastDate).format('DD/MM')) : null}
        />
        {partialFrom && (
          <Typography sx={{ fontSize: 11, color: 'text.secondary', fontStyle: 'italic' }}>
            {labels.partial(partialFrom)}
          </Typography>
        )}
        {data?.avgHours != null && (
          <Typography
            title={labels.avgHint}
            sx={{ ...TABULAR_NUMS, ml: 'auto', fontSize: 11.5, color: 'text.secondary', whiteSpace: 'nowrap' }}
          >
            {`${labels.avg} `}
            <Box component="b" sx={{ color: 'text.primary' }}>{`${formatNum(data.avgHours / 1000, 2)} ${labels.unit}`}</Box>
          </Typography>
        )}
      </Stack>

      {error && (
        <Alert
          severity="error"
          action={<Button color="inherit" size="small" onClick={retry}>{t.common.retry}</Button>}
          sx={{ py: 0, mb: 0.5 }}
        >
          {`${labels.loadFailed} (${error})`}
        </Alert>
      )}

      {!data && loading && <Skeleton variant="rounded" sx={{ flex: 1, minHeight: 120 }} />}

      {data && data.days.length === 0 && (
        <Box
          sx={{
            flex: 1,
            minHeight: 56,
            display: 'grid',
            placeItems: 'center',
            border: 1,
            borderStyle: 'dashed',
            borderColor: 'divider',
            borderRadius: 1.5,
          }}
        >
          <Typography color="text.secondary" sx={{ fontSize: 12.5 }}>{labels.empty}</Typography>
        </Box>
      )}

      {data && data.days.length > 0 && (
        <Box sx={{ flex: 1, minHeight: 0, position: 'relative', opacity: loading ? 0.6 : 1, transition: 'opacity 120ms' }}>
          <Box sx={{ position: 'absolute', inset: 0 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={points}
              syncId={syncId}
              margin={{ top: 14, right: OT_AXIS_WIDTH, bottom: 0, left: 0 }}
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
              <YAxis
                width={OT_AXIS_WIDTH}
                domain={scale.domain}
                ticks={scale.ticks}
                interval={0}
                tickFormatter={(v: number) => `${formatNum(v, axisDigits)}\u00A0${labels.unit}`}
                tick={axisTick}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                content={renderTooltip}
                isAnimationActive={false}
                cursor={{ fill: alpha(theme.palette.text.primary, 0.05) }}
              />
              <Bar
                dataKey="kh"
                maxBarSize={36}
                radius={[2, 2, 0, 0]}
                isAnimationActive={false}
                cursor="pointer"
                onClick={(entry) => {
                  const point = entry.payload as HourPoint | undefined
                  if (point) onSelectDate(point.date === selectedDate ? null : point.date)
                }}
              >
                {points.map((p) => (
                  <Cell
                    key={p.date}
                    fill={color.bar}
                    fillOpacity={selectedDate && selectedDate !== p.date ? 0.35 : 1}
                    stroke={selectedDate === p.date ? theme.palette.text.primary : undefined}
                    strokeWidth={selectedDate === p.date ? 1.5 : 0}
                  />
                ))}
                <LabelList dataKey="kh" content={renderBarLabel} />
              </Bar>
              {/* trung bình: nằm sau cột (không gạch qua số trên cột), nhãn ở lề phải */}
              {data.avgHours != null && (
                <ReferenceLine
                  y={data.avgHours / 1000}
                  stroke={theme.palette.text.secondary}
                  strokeDasharray="5 3"
                  zIndex={DefaultZIndexes.area}
                  label={{
                    value: labels.avgShort(formatNum(data.avgHours / 1000, dayDigits)),
                    position: 'right',
                    fontSize: 10,
                    fontWeight: 700,
                    fill: theme.palette.text.secondary,
                  }}
                />
              )}
            </BarChart>
          </ResponsiveContainer>
          </Box>
        </Box>
      )}
    </CostOtPanel>
  )
}
