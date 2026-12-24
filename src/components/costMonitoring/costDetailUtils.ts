import type { CostDetailDailyRow } from '../../types/costMonitoring'

export type DailySortKey = keyof CostDetailDailyRow
export type SortDir = 'asc' | 'desc'

// số ngày có chi tối thiểu để thống kê "bất thường" có nghĩa
const MIN_SPEND_DAYS = 5
// ngày chi > trung bình + k·độ lệch chuẩn (chỉ tính các ngày có chi) → bất thường
const SIGMA_K = 2

// Trả tập ngày ("YYYY-MM-DD") chi cao bất thường
export function findAbnormalDays(rows: CostDetailDailyRow[]): Set<string> {
  const spend = rows.flatMap((r) => (r.daily != null && r.daily > 0 ? [{ date: r.date, amount: r.daily }] : []))

  if (spend.length < MIN_SPEND_DAYS) return new Set()

  const mean = spend.reduce((sum, r) => sum + r.amount, 0) / spend.length
  const variance = spend.reduce((sum, r) => sum + (r.amount - mean) ** 2, 0) / spend.length
  const threshold = mean + SIGMA_K * Math.sqrt(variance)

  return new Set(spend.filter((r) => r.amount > threshold).map((r) => r.date))
}

// null luôn nằm cuối, bất kể chiều sort
export function sortDaily(rows: CostDetailDailyRow[], key: DailySortKey, dir: SortDir) {
  const sign = dir === 'asc' ? 1 : -1

  return [...rows].sort((a, b) => {
    const va = a[key]
    const vb = b[key]

    if (va == null && vb == null) return 0
    if (va == null) return 1
    if (vb == null) return -1
    if (typeof va === 'string' && typeof vb === 'string') return va.localeCompare(vb) * sign
    return ((va as number) - (vb as number)) * sign
  })
}

export function formatNum(value: number | null | undefined, digits = 1) {
  return value == null ? '–' : value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

// số khoảng chia trên 0 – 2 trục cùng số khoảng để lưới khớp nhau
export const TICK_INTERVALS = 4

// bước chia "tròn" (1, 1.5, 2, 2.5, 3, 4, 5, 6, 8 × 10^n) đủ phủ raw
export function niceStep(raw: number): number {
  if (!(raw > 0)) return 1
  const p = 10 ** Math.floor(Math.log10(raw))
  const n = raw / p
  const m = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((c) => n <= c) ?? 10
  return m * p
}

// thang chia đều: [min, max] + ticks; below = số khoảng dưới 0
export function niceScale(maxRaw: number, below = 0) {
  const step = niceStep(maxRaw / TICK_INTERVALS)
  const ticks = Array.from({ length: TICK_INTERVALS + below + 1 }, (_, i) => (i - below) * step)
  return { step, domain: [ticks[0], ticks[ticks.length - 1]] as [number, number], ticks }
}

// số lẻ ít nhất để ghi đúng bước chia (0.2 → 1, 0.05 → 2, 0.015 → 3)
export function stepDigits(step: number): number {
  for (let digits = 0; digits < 3; digits++) {
    const scaled = step * 10 ** digits
    if (Math.abs(scaled - Math.round(scaled)) < 1e-6) return digits
  }
  return 3
}

// Ratio % → vế "± x%" trong FC × (1 ± Ratio): -14.1 → "− 14.1%", 5 → "+ 5.0%"
export function ratioTerm(ratioPct: number): string {
  return `${ratioPct < 0 ? '−' : '+'} ${formatNum(Math.abs(ratioPct))}%`
}

// +1.2 / -0.5 – dùng cho chênh lệch
export function formatSigned(value: number | null | undefined, digits = 1) {
  if (value == null) return '–'
  return `${value > 0 ? '+' : ''}${formatNum(value, digits)}`
}

export function formatPct(value: number | null | undefined, digits = 0) {
  return value == null ? '–' : `${value.toFixed(digits)}%`
}

// Ratio Sale&Inven: +5.3% / -1.2%
export function formatSignedPct(value: number | null | undefined, digits = 1) {
  return value == null ? '–' : `${value > 0 ? '+' : ''}${value.toFixed(digits)}%`
}

// Giá trị được áp dụng khi bấm "Áp dụng" trong dropdown lọc cột.
//   thường: mọi giá trị tick sẵn; đang gõ tìm → chỉ giữ giá trị khớp còn tick (giống Excel)
//   pick (cột nhiều giá trị – mã / tên): chưa tick sẵn; giữ mọi giá trị đã tick kể cả ngoài kết quả tìm,
//   chưa tick gì mà đang gõ tìm → mọi kết quả khớp
export function chosenFilterValues(
  draft: ReadonlySet<string>,
  matches: string[],
  searching: boolean,
  pick: boolean,
): Set<string> {
  if (pick) return new Set(draft.size > 0 || !searching ? draft : matches)
  return new Set(searching ? matches.filter((value) => draft.has(value)) : draft)
}
