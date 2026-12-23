import AddRoundedIcon from '@mui/icons-material/AddRounded'
import CheckRoundedIcon from '@mui/icons-material/CheckRounded'
import CloseRoundedIcon from '@mui/icons-material/CloseRounded'
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded'
import KeyboardArrowRightRoundedIcon from '@mui/icons-material/KeyboardArrowRightRounded'
import MoreVertRoundedIcon from '@mui/icons-material/MoreVertRounded'
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded'
import ReplayRoundedIcon from '@mui/icons-material/ReplayRounded'
import StopRoundedIcon from '@mui/icons-material/StopRounded'
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  LinearProgress,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material'
import { alpha, keyframes, type Theme } from '@mui/material/styles'
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined'
import FileUploadOutlinedIcon from '@mui/icons-material/FileUploadOutlined'
import RestartAltRoundedIcon from '@mui/icons-material/RestartAltRounded'
import ClearAllRoundedIcon from '@mui/icons-material/ClearAllRounded'
import PlaylistAddRoundedIcon from '@mui/icons-material/PlaylistAddRounded'
import { Fragment, memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, MouseEvent } from 'react'
import { SIMU_WEEK_OPTIONS } from '../costMonitoring/costChartConfig'
import { MascotMarkdown } from '../mascot/MascotMarkdown'
import { errorDetail, notify } from '../common/notify'
import { ASSISTANT_SCREENS, getScreenNameByKey } from '../mascot/mascotMessages'
import {
  MAX_PER_MINUTE,
  parseSuiteFile,
  useAiTestSuite,
  type AiTestProgress,
} from '../../hooks/useAiTestSuite'
import {
  DEFAULT_TEST_SCREEN_KEY,
  type AiTestCase,
  type AiTestMode,
  type AiTestRun,
  type AiTestVerdict,
} from '../../types/aiTestSuite'
import { uiTokens } from '../../theme/uiTokens'
import { loadPreference, savePreference } from '../../utils/uiPreferences'
import type { Messages } from '../../i18n/i18nContext'
import { useI18n } from '../../i18n/useI18n'
import { AiTestCaseDialog } from './AiTestCaseDialog'
import { TABULAR_NUMS, formatDateTime, formatSec } from './aiLogsUtils'
import { formatCaseNumbers, parseCaseNumbers } from './aiTestSelection'
import { BUILTIN_SUITES, CUSTOM_SUITE_ID, suiteOf } from './aiTestSuiteRegistry'
import {
  drawerLabel,
  engineOf,
  groupCases,
  isCostScreen,
  isOverLimit,
  resolveMonthVars,
  type AiTestEngineKey,
} from './aiTestUtils'

// lineHeight chung cho mọi cột → STT, câu hỏi, kỳ vọng, kết quả thẳng hàng dòng đầu
const cellSx = { ...TABULAR_NUMS, fontSize: 12.5, lineHeight: '20px', py: 0.75, px: 1, verticalAlign: 'top' } as const
const headSx = { ...cellSx, fontWeight: 700, whiteSpace: 'nowrap', bgcolor: 'background.paper' } as const
const COLS = 6

type Labels = Messages['aiLogs']['tests']

// thứ tự nút lọc theo nguồn trả lời
const ENGINE_KEYS: readonly AiTestEngineKey[] = ['claude', 'local', 'template', 'unknown']
const ENGINE_TONES = { claude: 'secondary', local: 'info', template: null } as const

const MODES: readonly AiTestMode[] = ['auto', 'local']

// theme MuiChip ép nền trắng → chip tự set màu, tránh chữ trắng trên nền trắng
function engineChipSx(tone: 'secondary' | 'info' | null) {
  return (theme: Theme) => {
    const color = tone ? theme.palette[tone].main : theme.palette.text.secondary
    return {
      height: 18,
      fontSize: 10.5,
      color,
      bgcolor: alpha(color, 0.1),
      borderColor: alpha(color, 0.3),
    }
  }
}

// nút nhỏ trong dòng: bỏ viền / nền của theme (3 nút × vài trăm dòng rất rối), margin âm để không đội chiều cao dòng
const rowButtonSx = {
  width: 28,
  height: 28,
  my: -0.5,
  border: 0,
  bgcolor: 'transparent',
  color: 'text.secondary',
  '&:hover': { bgcolor: 'action.hover', color: 'text.primary' },
} as const

// tab màn hình đang chọn – nhớ qua các lần mở trang
const PREF_SCREEN_TAB = 'ai-logs:tests:screen'

function loadScreenTab(): string | null {
  const stored = loadPreference(PREF_SCREEN_TAB)
  return typeof stored === 'string' ? stored : null
}

// bộ test đang chọn của từng màn hình – { [screenKey]: suiteId | 'all' }
const PREF_SUITE_TAB = 'ai-logs:tests:suite'
const ALL_SUITES = 'all'

function loadSuiteTabs(): Record<string, string> {
  const stored = loadPreference(PREF_SUITE_TAB)
  return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored as Record<string, string> : {}
}

// =========================================================
// Hàng tab dạng pill (màn hình / bộ test) – nhẹ hơn tab chính của trang
// =========================================================

const pulse = keyframes`
  0% { box-shadow: 0 0 0 0 currentColor; opacity: 1; }
  70% { box-shadow: 0 0 0 5px transparent; opacity: 0.6; }
  100% { box-shadow: 0 0 0 0 transparent; opacity: 1; }
`

interface PillTabItem {
  value: string
  label: string
  total: number
  pass: number
  fail: number
}

function countStats(list: AiTestCase[], runs: Record<string, AiTestRun>) {
  return {
    total: list.length,
    pass: list.filter((c) => runs[c.id]?.verdict === 'pass').length,
    fail: list.filter((c) => runs[c.id]?.verdict === 'fail').length,
  }
}

function PillTabs({
  items,
  value,
  runningValue,
  ariaLabel,
  size = 'md',
  onChange,
}: {
  items: PillTabItem[]
  value: string
  runningValue: string | null
  ariaLabel: string
  // sm: hàng tab bộ test, nằm dưới hàng tab màn hình
  size?: 'md' | 'sm'
  onChange: (value: string) => void
}) {
  const { t } = useI18n()
  const sm = size === 'sm'

  return (
    <Tabs
      value={value}
      onChange={(_, v: string) => onChange(v)}
      variant="scrollable"
      scrollButtons="auto"
      aria-label={ariaLabel}
      sx={{
        flexShrink: 0,
        minHeight: sm ? 28 : 32,
        '& .MuiTabs-indicator': { display: 'none' },
        // MUI v9: container của tab là .MuiTabs-list (không còn .MuiTabs-flexContainer)
        '& .MuiTabs-list': { gap: sm ? 0.5 : 0.75, alignItems: 'center', height: sm ? 28 : 32 },
        '& .MuiTabs-scrollButtons': { width: 28 },
      }}
    >
      {items.map(({ value: itemValue, label, total, pass, fail }) => (
        <Tab
          key={itemValue}
          value={itemValue}
          // tên tab + ý nghĩa con số cho trình đọc màn hình (tooltip chỉ hiện khi hover)
          aria-label={`${label} – ${t.aiLogs.screenTabs.countTooltip(total, pass, fail)}`}
          label={(
            <Tooltip describeChild title={t.aiLogs.screenTabs.countTooltip(total, pass, fail)}>
              <Stack direction="row" component="span" sx={{ alignItems: 'center', gap: 0.75 }}>
                {runningValue === itemValue && (
                  <Box
                    component="span"
                    sx={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      bgcolor: 'warning.main',
                      color: 'warning.main',
                      animation: `${pulse} 1.4s ease-out infinite`,
                    }}
                  />
                )}
                <span>{label}</span>
                <Box
                  component="span"
                  sx={(theme) => ({
                    ...TABULAR_NUMS,
                    minWidth: 18,
                    px: 0.625,
                    borderRadius: 999,
                    fontSize: 10.5,
                    fontWeight: 700,
                    lineHeight: '16px',
                    textAlign: 'center',
                    bgcolor: alpha(theme.palette.text.primary, 0.08),
                    color: 'text.secondary',
                  })}
                >
                  {total}
                </Box>
              </Stack>
            </Tooltip>
          )}
          sx={(theme) => ({
            // đồng bộ với tab màn hình ở tab Logs (AiLogsPage)
            minHeight: sm ? 22 : 26,
            minWidth: 0,
            py: sm ? 0 : 0.25,
            px: sm ? 1 : 1.25,
            borderRadius: 999,
            border: 1,
            borderColor: 'divider',
            // bộ test: viền nét đứt để phân biệt cấp với tab màn hình
            borderStyle: sm ? 'dashed' : 'solid',
            textTransform: 'none',
            fontSize: sm ? 12 : 12.5,
            fontWeight: 600,
            color: 'text.secondary',
            transition: 'background-color 120ms, border-color 120ms',
            '&:hover': { bgcolor: 'action.hover' },
            '&.Mui-selected': {
              borderStyle: 'solid',
              color: 'primary.main',
              borderColor: alpha(theme.palette.primary.main, 0.45),
              bgcolor: alpha(theme.palette.primary.main, 0.1),
            },
            '&.Mui-focusVisible': {
              outline: `2px solid ${theme.palette.primary.main}`,
              outlineOffset: 1,
            },
          })}
        />
      ))}
    </Tabs>
  )
}

// =========================================================
// Màn hình chưa có câu test
// =========================================================

function EmptyScreen({ name, onAdd }: { name: string; onAdd: () => void }) {
  const { t } = useI18n()
  return (
    <Stack sx={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 1.5, py: 6, px: 2, textAlign: 'center' }}>
      <PlaylistAddRoundedIcon sx={{ fontSize: 40, color: 'text.disabled' }} />
      <Typography sx={{ fontSize: 13.5, color: 'text.secondary' }}>
        {t.aiLogs.screenTabs.emptyScreen(name)}
      </Typography>
      <Button
        size="small"
        variant="contained"
        startIcon={<AddRoundedIcon />}
        onClick={onAdd}
        sx={{ textTransform: 'none' }}
      >
        {t.aiLogs.screenTabs.addFirstCase}
      </Button>
    </Stack>
  )
}

// =========================================================
// Đếm ngược thời gian đợi (giãn nhịp / 429 / 503)
// =========================================================

function useSecondsLeft(until: number | null) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (until == null) return
    const timer = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(timer)
  }, [until])

  return until == null ? 0 : Math.max(0, Math.ceil((until - now) / 1000))
}

function waitText(progress: AiTestProgress, seconds: number, labels: Labels) {
  if (!progress.wait) return null
  return labels.wait[progress.wait.reason](seconds)
}

// =========================================================
// Ô kết quả: chưa chạy / đang chạy / chờ / OK / lỗi + thời gian
// =========================================================

function RunningStatus({ progress, labels }: { progress: AiTestProgress; labels: Labels }) {
  const seconds = useSecondsLeft(progress.wait?.until ?? null)
  const waiting = waitText(progress, seconds, labels)

  return (
    <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75 }}>
      <CircularProgress size={14} color={waiting ? 'warning' : 'primary'} />
      <Typography sx={{ ...TABULAR_NUMS, fontSize: 12, color: waiting ? 'warning.main' : 'text.primary' }}>
        {waiting ?? labels.status.running}
        {progress.attempt > 0 && ` · ${labels.retry(progress.attempt)}`}
      </Typography>
    </Stack>
  )
}

function RunStatus({
  testCase,
  run,
  state,
  progress,
  labels,
}: {
  testCase: AiTestCase
  run: AiTestRun | undefined
  state: 'running' | 'queued' | null
  progress: AiTestProgress | null
  labels: Labels
}) {
  if (state === 'running' && progress) {
    return <RunningStatus progress={progress} labels={labels} />
  }
  if (state === 'queued') {
    return <Typography sx={{ fontSize: 12, lineHeight: '20px', color: 'text.secondary' }}>{labels.status.queued}</Typography>
  }
  if (!run) {
    return <Typography sx={{ fontSize: 12, lineHeight: '20px', color: 'text.disabled' }}>{labels.status.notRun}</Typography>
  }

  const over = isOverLimit(testCase, run)

  return (
    <Stack sx={{ gap: 0.5, alignItems: 'flex-start' }}>
      <Chip
        size="small"
        label={run.ok ? labels.status.ok : run.errorCode ?? labels.status.error}
        color={run.ok ? 'success' : 'error'}
        variant="outlined"
        title={run.errorMessage ?? undefined}
        sx={{ height: 20, fontSize: 11, fontWeight: 700 }}
      />
      <Typography
        sx={{
          ...TABULAR_NUMS,
          fontSize: 12,
          fontWeight: over ? 800 : 500,
          color: over ? 'error.main' : 'text.secondary',
        }}
      >
        {`${formatSec(run.ms, 1)} s`}
        {over && testCase.maxSec != null && ` · ${labels.overLimit(testCase.maxSec)}`}
      </Typography>
      {run.answeredBy && (
        <Chip
          size="small"
          label={labels.engine.names[run.answeredBy.engine]}
          title={[run.answeredBy.model, run.answeredBy.fallback && labels.engine.fallback].filter(Boolean).join(' · ') || undefined}
          sx={engineChipSx(ENGINE_TONES[run.answeredBy.engine])}
        />
      )}
      {run.answeredBy?.fallback && (
        <Typography sx={{ fontSize: 11, color: 'warning.main' }}>{labels.engine.fallback}</Typography>
      )}
    </Stack>
  )
}

// =========================================================
// Dòng mở rộng: câu trả lời, tool đã gọi, ghi chú
// =========================================================

function RunDetail({
  run,
  question,
  labels,
  onNote,
}: {
  run: AiTestRun
  // câu đang hiện trên dòng – khác câu đã gửi (đổi tháng, sửa câu) thì ghi rõ câu đã gửi
  question: string
  labels: Labels
  onNote: (note: string) => void
}) {
  return (
    <Stack direction={{ xs: 'column', md: 'row' }} sx={{ gap: 2, py: 1.5, px: 1 }}>
      <Box sx={{ flex: 2, minWidth: 0 }}>
        <Typography sx={{ fontSize: 11, fontWeight: 700, color: 'text.secondary', mb: 0.5 }}>
          {[
            labels.answer,
            run.answeredBy && labels.engine.names[run.answeredBy.engine],
            run.answeredBy?.model,
            `${labels.ranAt} ${formatDateTime(run.at)}`,
            run.month && `${labels.month.toLowerCase()} ${run.month}`,
          ].filter(Boolean).join(' · ')}
        </Typography>

        {run.history && run.history.length > 0 && (
          <Box
            sx={{
              mb: 0.75,
              p: 1,
              border: 1,
              borderStyle: 'dashed',
              borderColor: 'divider',
              borderRadius: 1,
              fontSize: 12,
              color: 'text.secondary',
              maxHeight: 180,
              overflowY: 'auto',
            }}
          >
            {run.history.map((turn, i) => (turn.role === 'user' ? (
              <Typography key={i} sx={{ fontSize: 12, fontWeight: 700, mt: i > 0 ? 1 : 0 }}>
                {labels.previousTurn(turn.content)}
              </Typography>
            ) : (
              <MascotMarkdown key={i}>{turn.content}</MascotMarkdown>
            )))}
          </Box>
        )}

        {run.question && run.question !== question && (
          <Typography sx={{ fontSize: 12, color: 'warning.main', mb: 0.5 }}>
            {labels.askedQuestion(run.question)}
          </Typography>
        )}
        <Box
          sx={{
            p: 1.25,
            border: 1,
            borderColor: 'divider',
            borderRadius: 1,
            bgcolor: 'background.default',
            fontSize: 13,
            maxHeight: 420,
            overflowY: 'auto',
          }}
        >
          {run.answer ? (
            <MascotMarkdown>{run.answer}</MascotMarkdown>
          ) : (
            <Typography sx={{ fontSize: 12.5, color: 'error.main' }}>
              {`${run.errorCode ?? ''} ${run.errorMessage ?? ''}`.trim() || labels.status.error}
            </Typography>
          )}
        </Box>
      </Box>

      <Stack sx={{ flex: 1, minWidth: 220, gap: 1.5 }}>
        <Box>
          <Typography sx={{ fontSize: 11, fontWeight: 700, color: 'text.secondary', mb: 0.5 }}>
            {labels.sources}
          </Typography>
          {run.sources.length === 0 ? (
            <Typography sx={{ fontSize: 12, color: 'text.disabled' }}>{labels.noSources}</Typography>
          ) : (
            <Stack direction="row" sx={{ gap: 0.5, flexWrap: 'wrap' }}>
              {run.sources.map((s) => (
                <Chip
                  key={`${s.tool}|${s.div ?? ''}|${s.cost ?? ''}|${s.month ?? ''}`}
                  size="small"
                  label={[s.tool, s.div, s.cost, s.month].filter(Boolean).join(' · ')}
                  sx={{ height: 20, fontSize: 11 }}
                />
              ))}
            </Stack>
          )}
        </Box>

        <TextField
          size="small"
          label={labels.note}
          placeholder={labels.notePlaceholder}
          value={run.note}
          onChange={(e) => onNote(e.target.value)}
          multiline
          minRows={3}
        />
      </Stack>
    </Stack>
  )
}

// =========================================================
// Thanh tiến độ + lý do đang đợi
// =========================================================

function RunProgress({ progress, labels }: { progress: AiTestProgress; labels: Labels }) {
  const seconds = useSecondsLeft(progress.wait?.until ?? null)
  const waiting = waitText(progress, seconds, labels)

  return (
    <Box sx={{ flexShrink: 0 }}>
      <LinearProgress
        variant="determinate"
        color={waiting ? 'warning' : 'primary'}
        value={(progress.done / Math.max(progress.total, 1)) * 100}
      />
      <Typography sx={{ ...TABULAR_NUMS, fontSize: 11.5, color: 'text.secondary', mt: 0.5 }}>
        {labels.progress(progress.done + 1, progress.total)}
        {waiting && ` · ${waiting}`}
      </Typography>
    </Box>
  )
}

// =========================================================
// Nút lọc theo nguồn trả lời – cùng kiểu với hàng tab pill
// =========================================================

function EngineFilterChip({
  label,
  count,
  active,
  title,
  onClick,
}: {
  label: string
  count: number
  active: boolean
  title?: string
  onClick: () => void
}) {
  return (
    <Chip
      size="small"
      label={`${label} ${count}`}
      aria-pressed={active}
      title={title}
      onClick={onClick}
      sx={(theme) => {
        const primary = theme.palette.primary.main
        return {
          ...TABULAR_NUMS,
          height: 24,
          borderRadius: 999,
          color: active ? 'primary.main' : 'text.secondary',
          bgcolor: active ? alpha(primary, 0.1) : 'transparent',
          borderColor: active ? alpha(primary, 0.45) : 'divider',
          '&:hover, &.MuiChip-clickable:hover': {
            bgcolor: active ? alpha(primary, 0.16) : 'action.hover',
          },
        }
      }}
    />
  )
}

// =========================================================
// 1 số liệu tổng hợp – chữ thường, không dùng chip để khỏi nhầm với nút lọc bên cạnh
// =========================================================

function SummaryStat({ label, tone }: { label: string; tone?: 'success' | 'error' | 'warning' }) {
  return (
    <Stack direction="row" component="span" sx={{ alignItems: 'center', gap: 0.625, whiteSpace: 'nowrap' }}>
      {tone && <Box component="span" sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: `${tone}.main` }} />}
      <Typography
        component="span"
        sx={{ ...TABULAR_NUMS, fontSize: 12, fontWeight: 600, color: tone ? `${tone}.main` : 'text.secondary' }}
      >
        {label}
      </Typography>
    </Stack>
  )
}

// =========================================================
// Chọn câu cần chạy: ô tích + ô nhập số câu
// =========================================================

// checkbox gốc của trình duyệt: MUI Checkbox (ripple + 2 icon) × vài trăm dòng rất nặng
function SelectBox({
  checked,
  indeterminate = false,
  label,
  onChange,
}: {
  checked: boolean
  indeterminate?: boolean
  label: string
  onChange: (checked: boolean) => void
}) {
  return (
    <Box
      component="input"
      type="checkbox"
      ref={(el: HTMLInputElement | null) => {
        if (el) el.indeterminate = indeterminate
      }}
      checked={checked}
      aria-label={label}
      title={label}
      // không mở / đóng chi tiết của dòng
      onClick={(e: MouseEvent) => e.stopPropagation()}
      onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.checked)}
      // sx không tự đổi accentColor sang màu theme → lấy trực tiếp
      sx={{ width: 15, height: 15, m: 0, flexShrink: 0, cursor: 'pointer', accentColor: (theme) => theme.palette.primary.main }}
    />
  )
}

// Hai chiều: gõ số → chọn câu; tích ô trong bảng → số hiện ở đây (copy lại được)
function CaseNumbersField({
  selected,
  available,
  labels,
  onChange,
}: {
  selected: number[]
  available: number[]
  labels: Labels
  onChange: (numbers: number[]) => void
}) {
  // null = không gõ → hiện danh sách đang chọn
  const [draft, setDraft] = useState<string | null>(null)

  return (
    <Tooltip placement="top" title={labels.select.numbersHelp}>
      <TextField
        size="small"
        label={labels.select.numbers}
        placeholder="1, 8, 10-15"
        value={draft ?? formatCaseNumbers(selected)}
        onChange={(e) => {
          setDraft(e.target.value)
          onChange(parseCaseNumbers(e.target.value, available).numbers)
        }}
        onBlur={() => {
          if (draft === null) return
          const { invalid } = parseCaseNumbers(draft, available)
          if (invalid.length > 0) {
            notify.warning(labels.select.notFound(invalid.join(', ')), { key: 'ai-tests-select' })
          }
          setDraft(null)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLElement).blur()
        }}
        sx={{ width: 210 }}
        slotProps={{ inputLabel: { shrink: true } }}
      />
    </Tooltip>
  )
}

// =========================================================
// 1 dòng câu test – memo: lúc đang chạy / chấm điểm chỉ dòng liên quan vẽ lại
// (bộ test vài trăm câu → vẽ lại cả bảng mỗi lần tiến độ đổi làm trang giật)
// Không dùng MUI Tooltip trong dòng (5 tooltip × vài trăm dòng rất nặng) → title gốc của trình duyệt
// =========================================================

interface CaseRowActions {
  select: (id: string, selected: boolean) => void
  toggle: (id: string) => void
  run: (id: string) => void
  edit: (testCase: AiTestCase) => void
  remove: (testCase: AiTestCase) => void
  verdict: (id: string, verdict: AiTestVerdict | null) => void
  note: (id: string, note: string) => void
}

const CaseRow = memo(function CaseRow({
  testCase,
  index,
  run,
  state,
  progress,
  month,
  selected,
  open: openProp,
  running,
  labels,
  actions,
}: {
  testCase: AiTestCase
  index: number
  run: AiTestRun | undefined
  state: 'running' | 'queued' | null
  progress: AiTestProgress | null
  // tháng đang chọn – thay biến {{month}}… trong câu hỏi / kỳ vọng
  month: string
  selected: boolean
  open: boolean
  running: boolean
  labels: Labels
  actions: CaseRowActions
}) {
  const open = openProp && run != null
  const drawer = drawerLabel(testCase.drawer)
  const question = resolveMonthVars(testCase.question, month)
  const previous = testCase.previous?.map((q) => resolveMonthVars(q, month)) ?? []

  return (
    <>
      <TableRow
        hover
        onClick={() => run && actions.toggle(testCase.id)}
        sx={(theme) => ({
          cursor: run ? 'pointer' : 'default',
          '& > td': { borderBottom: open ? 0 : undefined },
          ...(run?.verdict === 'fail' && { bgcolor: alpha(theme.palette.error.main, 0.04) }),
        })}
      >
        <TableCell sx={{ ...cellSx, color: 'text.secondary' }}>
          <Stack direction="row" sx={{ alignItems: 'center' }}>
            <SelectBox
              checked={selected}
              label={labels.select.one(index)}
              onChange={(checked) => actions.select(testCase.id, checked)}
            />
            {run ? (
              open
                ? <KeyboardArrowDownRoundedIcon sx={{ fontSize: 16 }} />
                : <KeyboardArrowRightRoundedIcon sx={{ fontSize: 16 }} />
            ) : <Box sx={{ width: 16 }} />}
            {index}
          </Stack>
        </TableCell>

        <TableCell sx={cellSx}>
          {/* câu nối tiếp: các câu được hỏi trước, gửi kèm câu trả lời */}
          {previous.map((q, i) => (
            <Typography key={i} sx={{ fontSize: 12, lineHeight: '18px', color: 'text.secondary' }}>
              {labels.previousTurn(q)}
            </Typography>
          ))}
          <Typography sx={{ fontSize: 13, lineHeight: '20px', fontWeight: 600 }}>{question}</Typography>
          {(drawer || testCase.maxSec != null) && (
            <Stack direction="row" sx={{ gap: 0.5, mt: 0.5, flexWrap: 'wrap' }}>
              {drawer && (
                <Chip
                  size="small"
                  color="info"
                  variant="outlined"
                  label={labels.table.drawerChip(drawer)}
                  sx={{ height: 18, fontSize: 10.5 }}
                />
              )}
              {testCase.maxSec != null && (
                <Chip
                  size="small"
                  variant="outlined"
                  label={labels.table.maxSecChip(testCase.maxSec)}
                  sx={{ height: 18, fontSize: 10.5 }}
                />
              )}
            </Stack>
          )}
        </TableCell>

        <TableCell sx={{ ...cellSx, color: 'text.secondary', whiteSpace: 'pre-wrap' }}>
          {resolveMonthVars(testCase.expected, month) || '–'}
        </TableCell>

        <TableCell sx={cellSx}>
          <RunStatus testCase={testCase} run={run} state={state} progress={progress} labels={labels} />
        </TableCell>

        <TableCell sx={cellSx} onClick={(e) => e.stopPropagation()}>
          <ToggleButtonGroup
            size="small"
            exclusive
            disabled={!run}
            value={run?.verdict ?? null}
            sx={{ my: -0.25 }}
            onChange={(_, v: AiTestVerdict | null) => actions.verdict(testCase.id, v)}
          >
            <ToggleButton value="pass" color="success" sx={{ p: 0.25 }} aria-label={labels.pass} title={labels.pass}>
              <CheckRoundedIcon sx={{ fontSize: 18 }} />
            </ToggleButton>
            <ToggleButton value="fail" color="error" sx={{ p: 0.25 }} aria-label={labels.fail} title={labels.fail}>
              <CloseRoundedIcon sx={{ fontSize: 18 }} />
            </ToggleButton>
          </ToggleButtonGroup>
        </TableCell>

        <TableCell sx={{ ...cellSx, whiteSpace: 'nowrap' }} align="right" onClick={(e) => e.stopPropagation()}>
          <IconButton
            size="small"
            disabled={running}
            onClick={() => actions.run(testCase.id)}
            aria-label={labels.run}
            title={labels.run}
            sx={rowButtonSx}
          >
            <PlayArrowRoundedIcon fontSize="small" />
          </IconButton>
          <IconButton
            size="small"
            onClick={() => actions.edit(testCase)}
            aria-label={labels.edit}
            title={labels.edit}
            sx={rowButtonSx}
          >
            <EditOutlinedIcon fontSize="small" />
          </IconButton>
          <IconButton
            size="small"
            disabled={state !== null}
            onClick={() => actions.remove(testCase)}
            aria-label={labels.delete}
            title={labels.delete}
            sx={{ ...rowButtonSx, '&:hover': { bgcolor: 'action.hover', color: 'error.main' } }}
          >
            <DeleteOutlineRoundedIcon fontSize="small" />
          </IconButton>
        </TableCell>
      </TableRow>

      {/* chi tiết chỉ dựng khi mở (trước đây mỗi câu đã chạy luôn có 1 dòng Collapse ẩn) */}
      {open && run && (
        <TableRow>
          <TableCell colSpan={COLS} sx={{ p: 0 }}>
            <RunDetail run={run} question={question} labels={labels} onNote={(note) => actions.note(testCase.id, note)} />
          </TableCell>
        </TableRow>
      )}
    </>
  )
})

// =========================================================
// PANEL
// =========================================================

export function AiTestSuitePanel() {
  const { t } = useI18n()
  const labels = t.aiLogs.tests
  const suite = useAiTestSuite()
  const { cases, runs, otherRuns, progress } = suite
  const localMode = suite.config.mode === 'local'

  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const [dialog, setDialog] = useState<{ open: boolean; initial: AiTestCase | null }>({ open: false, initial: null })
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null)
  // câu từ file JSON mới (src/data/aiTestSuites) được tự nạp lúc mở tab → báo 1 lần
  // key: StrictMode chạy effect 2 lần → toast thay thế, không nhân đôi
  const autoAddedText = [
    suite.autoAdded > 0 && labels.suites.autoAdded(suite.autoAdded),
    suite.autoUpdated > 0 && labels.suites.autoUpdated(suite.autoUpdated),
    suite.autoRemoved > 0 && labels.suites.autoRemoved(suite.autoRemoved),
  ].filter(Boolean).join('. ')
  const autoAddedTextRef = useRef(autoAddedText)
  useEffect(() => {
    if (autoAddedTextRef.current) notify.success(autoAddedTextRef.current, { key: 'ai-tests-auto-added' })
  }, [])
  const fileInput = useRef<HTMLInputElement>(null)

  // ---- tab theo màn hình: màn hình đã khai báo + screenKey lạ có trong bộ test ----
  const screenStats = useMemo<PillTabItem[]>(() => {
    const keys = [...new Set([...ASSISTANT_SCREENS.map((s) => s.screenKey), ...cases.map((c) => c.screenKey)])]
    return keys.map((key) => ({
      value: key,
      label: getScreenNameByKey(key, t),
      ...countStats(cases.filter((c) => c.screenKey === key), runs),
    }))
  }, [cases, runs, t])

  const [storedScreen, setStoredScreen] = useState(loadScreenTab)
  // tab đã lưu không còn (màn hình bị gỡ / xóa hết câu của screenKey lạ) → tab đầu tiên (suy ra khi render)
  const screenKey = screenStats.find((s) => s.value === storedScreen)?.value
    ?? screenStats[0]?.value
    ?? DEFAULT_TEST_SCREEN_KEY
  const costScreen = isCostScreen(screenKey)

  function selectScreen(key: string) {
    setStoredScreen(key)
    savePreference(PREF_SCREEN_TAB, key)
  }

  // màn hình của câu đang chạy → chấm nhấp nháy trên tab
  const runningScreenKey = progress?.currentId
    ? cases.find((c) => c.id === progress.currentId)?.screenKey ?? null
    : null

  const allScreenCases = useMemo(() => cases.filter((c) => c.screenKey === screenKey), [cases, screenKey])

  // ---- tab bộ test trong màn hình: mỗi file JSON (src/data/aiTestSuites/<screenKey>) + "Tự thêm" ----
  const suiteStats = useMemo<PillTabItem[]>(() => {
    const bySuite = new Map<string, AiTestCase[]>()
    for (const c of allScreenCases) {
      const id = suiteOf(c)
      const list = bySuite.get(id)
      if (list) list.push(c)
      else bySuite.set(id, [c])
    }
    const items: PillTabItem[] = BUILTIN_SUITES
      .filter((s) => bySuite.has(s.id))
      .map((s) => ({ value: s.id, label: s.title ?? labels.suites.core, ...countStats(bySuite.get(s.id) ?? [], runs) }))
    const custom = bySuite.get(CUSTOM_SUITE_ID)
    if (custom) items.push({ value: CUSTOM_SUITE_ID, label: labels.suites.custom, ...countStats(custom, runs) })
    // chỉ 1 bộ thì không cần hàng tab con
    if (items.length < 2) return []
    return [{ value: ALL_SUITES, label: labels.suites.all, ...countStats(allScreenCases, runs) }, ...items]
  }, [allScreenCases, runs, labels])

  const [storedSuites, setStoredSuites] = useState(loadSuiteTabs)
  // bộ đã lưu không còn (file JSON bị gỡ / xóa hết câu) → "Tất cả"
  const suiteKey = suiteStats.find((s) => s.value === storedSuites[screenKey])?.value ?? ALL_SUITES

  function selectSuite(id: string) {
    const next = { ...storedSuites, [screenKey]: id }
    setStoredSuites(next)
    savePreference(PREF_SUITE_TAB, next)
  }

  // bộ của câu đang chạy (cùng màn hình) → chấm nhấp nháy trên tab bộ test
  const runningCase = progress?.currentId ? cases.find((c) => c.id === progress.currentId) : undefined
  const runningSuite = runningCase && runningCase.screenKey === screenKey ? suiteOf(runningCase) : null

  const suiteCases = useMemo(
    () => (suiteKey === ALL_SUITES ? allScreenCases : allScreenCases.filter((c) => suiteOf(c) === suiteKey)),
    [allScreenCases, suiteKey],
  )

  // ---- lọc theo nguồn trả lời (Claude / LM Studio / có sẵn / chưa rõ); null = không lọc ----
  const [engineFilter, setEngineFilter] = useState<AiTestEngineKey | null>(null)
  const engineById = useMemo(
    () => new Map(suiteCases.map((c) => [c.id, engineOf(runs[c.id], otherRuns[c.id], localMode)])),
    [suiteCases, runs, otherRuns, localMode],
  )
  const engineCounts = useMemo(() => {
    const counts: Record<AiTestEngineKey, number> = { claude: 0, local: 0, template: 0, unknown: 0 }
    for (const key of engineById.values()) counts[key]++
    return counts
  }, [engineById])

  // câu đang hiển thị = màn hình + bộ test + nguồn đang chọn; Chạy / Chạy lại / tổng hợp đều theo danh sách này
  const screenCases = useMemo(
    () => (engineFilter === null ? suiteCases : suiteCases.filter((c) => engineById.get(c.id) === engineFilter)),
    [suiteCases, engineFilter, engineById],
  )
  // số thứ tự trong bộ test (tránh indexOf từng dòng – O(n²)); lọc theo nguồn không đánh số lại → chọn câu theo số luôn đúng
  const indexById = useMemo(() => new Map(suiteCases.map((c, i) => [c.id, i + 1])), [suiteCases])

  // ---- câu được chọn để chạy (id); chuyển tab / lọc vẫn nhớ, nhưng chỉ câu đang hiện mới được tính và chạy ----
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set())
  const selectedCases = useMemo(() => screenCases.filter((c) => selectedIds.has(c.id)), [screenCases, selectedIds])
  const grouped = useMemo(
    () => groupCases(screenCases).map((g) => ({
      ...g,
      selectedCount: g.items.filter((c) => selectedIds.has(c.id)).length,
    })),
    [screenCases, selectedIds],
  )

  function selectCases(list: AiTestCase[], selected: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      for (const c of list) {
        if (selected) next.add(c.id)
        else next.delete(c.id)
      }
      return next
    })
  }

  // thay lựa chọn của các câu đang hiện bằng danh sách số vừa gõ
  function selectNumbers(numbers: number[]) {
    const picked = new Set(numbers)
    setSelectedIds((prev) => {
      const next = new Set(prev)
      for (const c of screenCases) {
        if (picked.has(indexById.get(c.id) ?? 0)) next.add(c.id)
        else next.delete(c.id)
      }
      return next
    })
  }

  // handler ổn định cho CaseRow (memo) – đọc bản suite mới nhất qua ref
  const suiteRef = useRef(suite)
  useLayoutEffect(() => {
    suiteRef.current = suite
  })
  const rowActions = useMemo<CaseRowActions>(() => ({
    select: (id, selected) => setSelectedIds((prev) => {
      const next = new Set(prev)
      if (selected) next.add(id)
      else next.delete(id)
      return next
    }),
    toggle: (id) => setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    }),
    run: (id) => void suiteRef.current.run([id]),
    edit: (testCase) => setDialog({ open: true, initial: testCase }),
    remove: (testCase) => {
      const question = resolveMonthVars(testCase.question, suiteRef.current.config.month)
      if (window.confirm(labels.deleteConfirm(question))) suiteRef.current.deleteCase(testCase.id)
    },
    verdict: (id, verdict) => suiteRef.current.setVerdict(id, verdict),
    note: (id, note) => suiteRef.current.setNote(id, note),
  }), [labels])
  // gợi ý ô "Nhóm" trong dialog theo màn hình đang chọn ở dialog
  const groupsByScreen = useMemo(() => {
    const map: Record<string, string[]> = {}
    for (const c of cases) {
      if (!c.group) continue
      const list = (map[c.screenKey] ??= [])
      if (!list.includes(c.group)) list.push(c.group)
    }
    return map
  }, [cases])

  const summary = useMemo(() => {
    const ran = screenCases.map((c) => runs[c.id]).filter((r): r is AiTestRun => r != null)
    const timed = ran.filter((r) => r.ok)
    return {
      total: screenCases.length,
      ran: ran.length,
      pass: ran.filter((r) => r.verdict === 'pass').length,
      fail: ran.filter((r) => r.verdict === 'fail').length,
      unrated: ran.filter((r) => r.verdict == null).length,
      errors: ran.filter((r) => !r.ok).length,
      slow: screenCases.filter((c) => isOverLimit(c, runs[c.id])).length,
      avgMs: timed.length ? timed.reduce((s, r) => s + r.ms, 0) / timed.length : null,
    }
  }, [screenCases, runs])

  // chưa chạy / lỗi / Không đạt / vượt thời gian – chỉ trong màn hình đang chọn
  const retryIds = screenCases
    .filter((c) => {
      const r = runs[c.id]
      return !r || !r.ok || r.verdict === 'fail' || isOverLimit(c, r)
    })
    .map((c) => c.id)

  function rowState(id: string): 'running' | 'queued' | null {
    if (progress?.currentId === id) return 'running'
    if (progress?.queued.includes(id)) return 'queued'
    return null
  }

  async function handleImport(file: File) {
    try {
      const next = parseSuiteFile(await file.text())
      suite.importState(next)
      notify.success(labels.imported(next.cases.length))
    } catch (err) {
      notify.error(labels.importFailed, { detail: errorDetail(err) })
    }
  }

  function closeMenuThen(action: () => void) {
    setMenuAnchor(null)
    action()
  }

  return (
    <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: uiTokens.page.gap }}>
      <PillTabs
        items={screenStats}
        value={screenKey}
        runningValue={runningScreenKey}
        ariaLabel={t.aiLogs.screenTabs.ariaLabel}
        onChange={selectScreen}
      />

      {suiteStats.length > 0 && (
        <PillTabs
          size="sm"
          items={suiteStats}
          value={suiteKey}
          runningValue={runningSuite}
          ariaLabel={labels.suites.ariaLabel}
          onChange={selectSuite}
        />
      )}

      {/* thanh công cụ – pt chừa chỗ cho label nổi của ô outlined (wrapper overflow: auto cắt mất) */}
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1, flexWrap: 'wrap', flexShrink: 0, pt: 1 }}>
        <TextField
          size="small"
          type="month"
          label={labels.month}
          value={suite.config.month}
          onChange={(e) => suite.setConfig({ ...suite.config, month: e.target.value })}
          disabled={suite.running}
          sx={{ width: 160 }}
          slotProps={{ inputLabel: { shrink: true } }}
        />

        {/* simuWeek chỉ có ở Cost Monitoring */}
        {costScreen && (
          <TextField
            select
            size="small"
            label={labels.simuWeek}
            value={suite.config.simuWeek}
            onChange={(e) => suite.setConfig({ ...suite.config, simuWeek: e.target.value })}
            disabled={suite.running}
            sx={{ width: 170 }}
            // '' = "Mới nhất": vẫn hiện chữ + label nổi như các ô bên cạnh
            slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
          >
            {SIMU_WEEK_OPTIONS.map((o) => (
              <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>
            ))}
          </TextField>
        )}

        {/* giải thích nằm trong từng lựa chọn, không dùng Tooltip: tooltip đè lên menu đang mở */}
        <TextField
          select
          size="small"
          label={labels.engine.mode}
          value={suite.config.mode}
          onChange={(e) => {
            suite.setConfig({ ...suite.config, mode: e.target.value as AiTestMode })
            // nguồn trả lời khác nhau giữa 2 chế độ (vd không có Claude ở "chỉ LM Studio") → bỏ lọc cũ
            setEngineFilter(null)
          }}
          disabled={suite.running}
          sx={{ width: 230 }}
          slotProps={{ select: { renderValue: (mode) => labels.engine.modes[mode as AiTestMode] } }}
        >
          {MODES.map((mode) => (
            <MenuItem key={mode} value={mode}>
              <ListItemText
                primary={labels.engine.modes[mode]}
                secondary={`${labels.engine.modeHints[mode]} ${labels.engine.modeNote}`}
                sx={{ my: 0.25, maxWidth: 340 }}
                slotProps={{
                  primary: { sx: { fontSize: 13, fontWeight: 600 } },
                  secondary: { sx: { fontSize: 11.5, whiteSpace: 'normal' } },
                }}
              />
            </MenuItem>
          ))}
        </TextField>

        {/* top: không che hàng lọc ngay bên dưới */}
        <Tooltip placement="top" title={labels.perMinuteHelp(MAX_PER_MINUTE)}>
          <TextField
            size="small"
            type="number"
            label={labels.perMinute}
            value={suite.config.perMinute}
            onChange={(e) => suite.setConfig({ ...suite.config, perMinute: Number(e.target.value) })}
            disabled={suite.running}
            sx={{ width: 120 }}
            slotProps={{ htmlInput: { min: 1, max: MAX_PER_MINUTE, step: 1 } }}
          />
        </Tooltip>

        <CaseNumbersField
          selected={selectedCases.map((c) => indexById.get(c.id) ?? 0)}
          available={screenCases.map((c) => indexById.get(c.id) ?? 0)}
          labels={labels}
          onChange={selectNumbers}
        />

        {suite.running ? (
          <Button
            size="small"
            variant="contained"
            color="error"
            startIcon={<StopRoundedIcon />}
            onClick={suite.stop}
            sx={{ textTransform: 'none' }}
          >
            {labels.stop}
          </Button>
        ) : (
          <>
            {/* có câu được chọn → đây là nút chính, "Chạy tất cả" lùi thành nút phụ */}
            {selectedCases.length > 0 && (
              <Button
                size="small"
                variant="contained"
                startIcon={<PlayArrowRoundedIcon />}
                onClick={() => void suite.run(selectedCases.map((c) => c.id))}
                sx={{ textTransform: 'none' }}
              >
                {labels.runSelected(selectedCases.length)}
              </Button>
            )}
            <Button
              size="small"
              variant={selectedCases.length > 0 ? 'outlined' : 'contained'}
              startIcon={<PlayArrowRoundedIcon />}
              disabled={screenCases.length === 0}
              onClick={() => void suite.run(screenCases.map((c) => c.id))}
              sx={{ textTransform: 'none' }}
            >
              {labels.runAll(screenCases.length)}
            </Button>
            <Button
              size="small"
              variant="outlined"
              startIcon={<ReplayRoundedIcon />}
              disabled={retryIds.length === 0}
              onClick={() => void suite.run(retryIds)}
              sx={{ textTransform: 'none' }}
            >
              {labels.runRetry(retryIds.length)}
            </Button>
          </>
        )}

        <Box sx={{ flex: 1 }} />

        <Button
          size="small"
          variant="outlined"
          startIcon={<AddRoundedIcon />}
          onClick={() => setDialog({ open: true, initial: null })}
          sx={{ textTransform: 'none' }}
        >
          {labels.add}
        </Button>

        <IconButton size="small" onClick={(e) => setMenuAnchor(e.currentTarget)} aria-label={labels.more}>
          <MoreVertRoundedIcon fontSize="small" />
        </IconButton>

        <Menu anchorEl={menuAnchor} open={menuAnchor !== null} onClose={() => setMenuAnchor(null)}>
          <MenuItem onClick={() => closeMenuThen(() => fileInput.current?.click())} disabled={suite.running}>
            <ListItemIcon><FileUploadOutlinedIcon fontSize="small" /></ListItemIcon>
            <ListItemText>{labels.import}</ListItemText>
          </MenuItem>
          <MenuItem onClick={() => closeMenuThen(() => suite.exportSuite(false))}>
            <ListItemIcon><FileDownloadOutlinedIcon fontSize="small" /></ListItemIcon>
            <ListItemText>{labels.export}</ListItemText>
          </MenuItem>
          <MenuItem onClick={() => closeMenuThen(() => suite.exportSuite(true))}>
            <ListItemIcon><FileDownloadOutlinedIcon fontSize="small" /></ListItemIcon>
            <ListItemText>{labels.exportWithRuns}</ListItemText>
          </MenuItem>
          <Divider />
          <MenuItem
            onClick={() => closeMenuThen(() => {
              const added = suite.mergeDefaults()
              notify.success(labels.mergedDefaults(added))
            })}
          >
            <ListItemIcon><PlaylistAddRoundedIcon fontSize="small" /></ListItemIcon>
            <ListItemText>{labels.mergeDefaults}</ListItemText>
          </MenuItem>
          <MenuItem
            disabled={suite.running}
            onClick={() => closeMenuThen(() => {
              if (window.confirm(labels.clearRunsConfirm)) suite.clearRuns()
            })}
          >
            <ListItemIcon><ClearAllRoundedIcon fontSize="small" /></ListItemIcon>
            <ListItemText>{labels.clearRuns}</ListItemText>
          </MenuItem>
          <MenuItem
            disabled={suite.running}
            onClick={() => closeMenuThen(() => {
              if (window.confirm(labels.resetConfirm)) suite.resetToDefaults()
            })}
          >
            <ListItemIcon><RestartAltRoundedIcon fontSize="small" /></ListItemIcon>
            <ListItemText>{labels.resetDefaults}</ListItemText>
          </MenuItem>
        </Menu>

        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void handleImport(file)
          }}
        />
      </Stack>

      {/* 1 hàng: lọc theo nguồn trả lời (bấm lại để bỏ lọc) | tổng hợp | ghi chú lưu trữ */}
      <Stack direction="row" sx={{ alignItems: 'center', columnGap: 2, rowGap: 0.75, flexWrap: 'wrap', flexShrink: 0 }}>
        <Stack
          direction="row"
          role="group"
          aria-label={labels.engine.filter}
          sx={{ alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}
        >
          <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{labels.engine.filter}</Typography>
          <EngineFilterChip
            label={labels.suites.all}
            count={suiteCases.length}
            active={engineFilter === null}
            onClick={() => setEngineFilter(null)}
          />
          {ENGINE_KEYS.filter((key) => engineCounts[key] > 0 || engineFilter === key).map((key) => (
            <EngineFilterChip
              key={key}
              label={labels.engine.names[key]}
              count={engineCounts[key]}
              active={engineFilter === key}
              title={key === 'unknown' ? labels.engine.unknownHelp : undefined}
              onClick={() => setEngineFilter(engineFilter === key ? null : key)}
            />
          ))}
        </Stack>

        <Divider orientation="vertical" flexItem sx={{ my: 0.5, display: { xs: 'none', md: 'block' } }} />

        <Stack direction="row" sx={{ alignItems: 'center', columnGap: 1.75, rowGap: 0.5, flexWrap: 'wrap' }}>
          <SummaryStat label={labels.summary.ran(summary.ran, summary.total)} />
          <SummaryStat tone="success" label={labels.summary.pass(summary.pass)} />
          <SummaryStat tone="error" label={labels.summary.fail(summary.fail)} />
          <SummaryStat label={labels.summary.unrated(summary.unrated)} />
          {summary.errors > 0 && <SummaryStat tone="error" label={labels.summary.errors(summary.errors)} />}
          {summary.slow > 0 && <SummaryStat tone="warning" label={labels.summary.slow(summary.slow)} />}
          {summary.avgMs != null && <SummaryStat label={`${labels.summary.avg}: ${formatSec(summary.avgMs, 1)} s`} />}
        </Stack>

        {/* thiếu chỗ thì cắt bằng … (di chuột xem đủ) thay vì đẩy xuống hàng riêng */}
        <Typography
          noWrap
          title={labels.storageNote}
          sx={{ flex: '1 1 160px', minWidth: 0, textAlign: 'right', fontSize: 11.5, color: 'text.secondary' }}
        >
          {labels.storageNote}
        </Typography>
      </Stack>

      {progress && <RunProgress progress={progress} labels={labels} />}

      {/* bảng */}
      <Box
        sx={{
          flex: 1,
          minHeight: 260,
          display: 'flex',
          flexDirection: 'column',
          border: 1,
          borderColor: 'divider',
          borderRadius: 1.5,
          bgcolor: 'background.paper',
          overflow: 'hidden',
        }}
      >
        {screenCases.length === 0 && suiteCases.length > 0 ? (
          <Typography sx={{ m: 'auto', p: 3, fontSize: 13.5, color: 'text.secondary' }}>
            {labels.engine.emptyFilter}
          </Typography>
        ) : screenCases.length === 0 ? (
          <EmptyScreen
            name={getScreenNameByKey(screenKey, t)}
            onAdd={() => setDialog({ open: true, initial: null })}
          />
        ) : (
          <TableContainer sx={{ flex: 1, minHeight: 0 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ ...headSx, width: 60 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', height: 20 }}>
                      <SelectBox
                        checked={selectedCases.length === screenCases.length}
                        indeterminate={selectedCases.length > 0 && selectedCases.length < screenCases.length}
                        label={labels.select.all}
                        onChange={(checked) => selectCases(screenCases, checked)}
                      />
                    </Box>
                  </TableCell>
                  <TableCell sx={{ ...headSx, width: '28%' }}>{labels.table.question}</TableCell>
                  <TableCell sx={headSx}>{labels.table.expected}</TableCell>
                  <TableCell sx={{ ...headSx, width: 140 }}>{labels.table.result}</TableCell>
                  <TableCell sx={{ ...headSx, width: 96 }}>{labels.table.verdict}</TableCell>
                  <TableCell sx={{ ...headSx, width: 112 }} align="right">{labels.table.actions}</TableCell>
                </TableRow>
              </TableHead>

              <TableBody>
                {grouped.map(({ group, items, selectedCount }) => (
                  <Fragment key={group || '__none'}>
                    {group && (
                      <TableRow>
                        <TableCell
                          colSpan={COLS}
                          sx={(theme) => ({
                            ...cellSx,
                            fontWeight: 800,
                            bgcolor: alpha(theme.palette.primary.main, 0.06),
                          })}
                        >
                          <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
                            <SelectBox
                              checked={selectedCount === items.length}
                              indeterminate={selectedCount > 0 && selectedCount < items.length}
                              label={labels.select.group(group)}
                              onChange={(checked) => selectCases(items, checked)}
                            />
                            <span>{group}</span>
                            <Typography component="span" sx={{ ...TABULAR_NUMS, fontSize: 11.5, fontWeight: 600, color: 'text.secondary' }}>
                              {`(${items.length})`}
                            </Typography>
                            <Box sx={{ flex: 1 }} />
                            <Tooltip title={labels.runGroup(items.length)}>
                              <span>
                                <Button
                                  size="small"
                                  startIcon={<PlayArrowRoundedIcon sx={{ fontSize: 16 }} />}
                                  disabled={suite.running}
                                  onClick={() => void suite.run(items.map((c) => c.id))}
                                  aria-label={`${labels.runGroup(items.length)} – ${group}`}
                                  sx={{ textTransform: 'none', fontSize: 12, py: 0, minHeight: 24 }}
                                >
                                  {labels.run}
                                </Button>
                              </span>
                            </Tooltip>
                          </Stack>
                        </TableCell>
                      </TableRow>
                    )}

                    {items.map((testCase) => (
                      <CaseRow
                        key={testCase.id}
                        testCase={testCase}
                        index={indexById.get(testCase.id) ?? 0}
                        run={runs[testCase.id]}
                        state={rowState(testCase.id)}
                        // chỉ dòng đang chạy nhận progress → các dòng khác không vẽ lại khi tiến độ đổi
                        progress={progress?.currentId === testCase.id ? progress : null}
                        month={suite.config.month}
                        selected={selectedIds.has(testCase.id)}
                        open={expanded.has(testCase.id)}
                        running={suite.running}
                        labels={labels}
                        actions={rowActions}
                      />
                    ))}
                  </Fragment>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Box>

      <AiTestCaseDialog
        open={dialog.open}
        initial={dialog.initial}
        defaultScreenKey={screenKey}
        // thêm câu khi đang ở 1 bộ dựng sẵn → câu thuộc bộ đó; "Tất cả" / "Tự thêm" → Tự thêm
        defaultSuite={suiteKey === ALL_SUITES || suiteKey === CUSTOM_SUITE_ID ? undefined : suiteKey}
        groupsByScreen={groupsByScreen}
        onClose={() => setDialog((d) => ({ ...d, open: false }))}
        onSave={(testCase) => {
          suite.saveCase(testCase)
          setDialog((d) => ({ ...d, open: false }))
          // lưu sang màn hình khác → chuyển tab để thấy ngay câu vừa lưu
          if (testCase.screenKey !== screenKey) selectScreen(testCase.screenKey)
        }}
      />
    </Box>
  )
}
