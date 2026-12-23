import dayjs from 'dayjs'
import { COST_COLUMNS, COST_ROWS } from '../costMonitoring/costChartConfig'
import { DEFAULT_TEST_SCREEN_KEY, type AiTestCase, type AiTestRun } from '../../types/aiTestSuite'
import type { AssistantEngine } from '../../services/assistantService'
import type { CostChartType, CostDiv } from '../../types/costMonitoring'

// drawer (div/cost) và simuWeek chỉ có ý nghĩa ở màn hình Cost Monitoring
export function isCostScreen(screenKey: string) {
  return screenKey === DEFAULT_TEST_SCREEN_KEY
}

type CaseLike = Partial<AiTestCase> & Pick<AiTestCase, 'id' | 'question' | 'expected'>

// chỉ kiểm tra trường bắt buộc; trường thiếu (screenKey, group…) do normalizeCase bù
export function isCaseLike(value: unknown): value is CaseLike {
  const c = value as Partial<AiTestCase> | null
  return typeof c === 'object' && c !== null
    && typeof c.id === 'string'
    && typeof c.question === 'string'
    && typeof c.expected === 'string'
}

// dữ liệu cũ / file JSON chưa có screenKey → thuộc Cost Monitoring
export function normalizeCase(c: CaseLike): AiTestCase {
  const { previous: rawPrevious, ...rest } = c
  const previous = Array.isArray(rawPrevious)
    ? rawPrevious.filter((q): q is string => typeof q === 'string' && q.trim() !== '')
    : []
  return {
    ...rest,
    ...(previous.length > 0 ? { previous } : {}),
    screenKey: typeof c.screenKey === 'string' && c.screenKey.trim() ? c.screenKey : DEFAULT_TEST_SCREEN_KEY,
    group: c.group ?? '',
    drawer: c.drawer ?? null,
    maxSec: c.maxSec ?? null,
    suite: typeof c.suite === 'string' && c.suite ? c.suite : undefined,
  }
}

// Biến tháng trong câu hỏi / kỳ vọng, tính theo tháng đang chọn, cộng trừ được số tháng (vd {{month-1}}):
//   {{month}} = 2026-12 · {{m}} = 12 · {{mm}} = 12 (luôn 2 chữ số) · {{lastDay}} = ngày cuối tháng
const MONTH_VAR = /\{\{(month|mm|m|lastDay)([+-]\d{1,2})?\}\}/g

export function resolveMonthVars(text: string, month: string) {
  if (!text.includes('{{')) return text
  const selected = dayjs(`${month}-01`)
  const base = month && selected.isValid() ? selected : dayjs().startOf('month')
  return text.replace(MONTH_VAR, (_, name: string, offset?: string) => {
    const d = base.add(Number(offset ?? 0), 'month')
    if (name === 'lastDay') return String(d.daysInMonth())
    return d.format(name === 'month' ? 'YYYY-MM' : name === 'mm' ? 'MM' : 'M')
  })
}

// drawer lưu dạng "div|cost" trong ô select; '' = không mở drawer
export const DRAWER_OPTIONS = COST_ROWS.flatMap((row) =>
  COST_COLUMNS.map((cost) => ({ value: `${row.div}|${cost}`, label: `${row.label} ${cost}` })),
)

export function drawerValue(drawer: AiTestCase['drawer']) {
  return drawer ? `${drawer.div}|${drawer.cost}` : ''
}

export function parseDrawer(value: string): AiTestCase['drawer'] {
  if (!value) return null
  const [div, cost] = value.split('|')
  return { div: div as CostDiv, cost: cost as CostChartType }
}

export function drawerLabel(drawer: AiTestCase['drawer']) {
  if (!drawer) return null
  const value = drawerValue(drawer)
  return DRAWER_OPTIONS.find((o) => o.value === value)?.label ?? value
}

export function isOverLimit(testCase: AiTestCase, run: AiTestRun | undefined) {
  return run != null && testCase.maxSec != null && run.ms > testCase.maxSec * 1000
}

// unknown: chưa chạy nên chưa biết câu do ai trả lời
export type AiTestEngineKey = AssistantEngine | 'unknown'

// Câu do ai trả lời ở chế độ đang xem. Chưa chạy ở chế độ này → suy từ chế độ kia khi chắc chắn:
// template không phụ thuộc chế độ; cần LLM mà chế độ là "chỉ LM Studio" → LM Studio
export function engineOf(
  run: AiTestRun | undefined,
  otherRun: AiTestRun | undefined,
  localMode: boolean,
): AiTestEngineKey {
  if (run?.answeredBy) return run.answeredBy.engine
  const other = otherRun?.answeredBy?.engine
  if (other === 'template') return 'template'
  return other && localMode ? 'local' : 'unknown'
}

// giữ thứ tự xuất hiện đầu tiên của từng nhóm
export function groupCases(cases: AiTestCase[]) {
  const groups = new Map<string, AiTestCase[]>()
  for (const c of cases) {
    const list = groups.get(c.group)
    if (list) list.push(c)
    else groups.set(c.group, [c])
  }
  return [...groups.entries()].map(([group, items]) => ({ group, items }))
}
