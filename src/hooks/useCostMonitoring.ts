import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type {
  CostDetailResponse,
  CostDetailTarget,
  CostDetailTransactionPage,
  CostDiv,
  CostPlWeeksResponse,
  CostSimuWeek,
} from '../types/costMonitoring'
import {
  getCostMonitoringChart,
  getCostMonitoringDetail,
  getCostTransactionFacets,
  getCostTransactionsPage,
  getCostMonitoringMonths,
  getCostMonitoringPlWeeks,
  getCostOtHours,
  toApiMonth,
  type CostTxFacetColumn,
  type CostTxFacets,
  type CostTxServerQuery,
} from '../services/costMonitoringService'
import dayjs from 'dayjs'
import { getMessages } from '../i18n/i18nContext'
import { clearQueryCache, readQueryCache } from '../utils/queryCache'
import { isQueryInFlight, prefetchQuery, useCachedQuery } from './useCachedQuery'

const EMPTY_MONTHS: string[] = []


function toErrorMessage(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback
}


// ---------- detail 1 khung – cache theo phiên (useCachedQuery) ----------
// Quay lại khung vừa xem → hiện ngay; còn mới (< 2 phút) thì không gọi lại API.
const DETAIL_CACHE_PREFIX = 'costDetail|'
const DETAIL_FRESH_MS = 2 * 60_000

function detailKey(month: string, target: CostDetailTarget, simuWeek: CostSimuWeek, dataVersion: number) {
  return `${DETAIL_CACHE_PREFIX}${month}|${target.div}|${target.chart}|${simuWeek}|v${dataVersion}`
}

function loadDetail(
  month: string,
  target: CostDetailTarget,
  simuWeek: CostSimuWeek,
  signal: AbortSignal,
  force: boolean,
) {
  return getCostMonitoringDetail(
    toApiMonth(month),
    target,
    simuWeek,
    { date: null, page: 0, size: COST_TX_DEFAULT_PAGE_SIZE },
    signal,
    force,
  )
}

// Trang giao dịch đầu (cả kỳ) tải riêng sau KPI / chart: truy vấn này chậm nhất, không để cả khung chờ nó.
// null = không cần tải (OT / chưa có Actual, hoặc BE cũ đã trả kèm trong /detail).
// Không phụ thuộc tuần PL Simu → đổi tuần dùng lại cache.
function txKey(detail: CostDetailResponse | null, dataVersion: number) {
  if (!detail?.asOfDate || detail.transactions) return null
  return `${DETAIL_CACHE_PREFIX}tx|${detail.div}|${detail.chart}|${detail.asOfDate}|v${dataVersion}`
}

// Server treo → báo lỗi + nút Thử lại thay vì chờ mãi (useCachedQuery không tự hủy request)
const TX_TIMEOUT_MS = 60_000

async function loadFirstTransactions(detail: CostDetailResponse, signal: AbortSignal, force = false) {
  const to = detail.asOfDate!
  const timeout = AbortSignal.timeout(TX_TIMEOUT_MS)

  try {
    return await getCostTransactionsPage(
      detail,
      { from: `${to.slice(0, 7)}-01`, to, q: '', sort: null, filters: {} },
      0,
      COST_TX_DEFAULT_PAGE_SIZE,
      AbortSignal.any([signal, timeout]),
      force,
    )
  } catch (err) {
    if (timeout.aborted) throw new Error(getMessages().costDetail.tx.timeout(TX_TIMEOUT_MS / 1000), { cause: err })
    throw err
  }
}

// Actual − tổng bảng giao dịch, 2 chữ số – cùng cách tính với BE khi trả kèm trong /detail
function withAllocation(page: CostDetailTransactionPage, actMtd: number | null): CostDetailTransactionPage {
  if (actMtd == null || page.totalAmountK == null) return page
  return { ...page, allocationK: Math.round((actMtd - page.totalAmountK) * 100) / 100 }
}

/** Tải trước detail 1 khung vào cache (rê chuột lên chart / ô chọn khung): KPI / chart, rồi bảng giao dịch */
export function prefetchCostDetail(
  month: string | null,
  target: CostDetailTarget,
  simuWeek: CostSimuWeek,
  dataVersion = 0,
) {
  if (!month) return

  // Đang có request detail chạy (khung đang mở hoặc prefetch trước) → không bắn thêm.
  // Trước đây lướt chuột qua 9 chart bắn ~9 request cùng lúc → request của khung
  // thật sự mở phải xếp hàng sau (trình duyệt ~6 kết nối / server, BE xử lý nặng).
  if (isQueryInFlight(DETAIL_CACHE_PREFIX)) return

  const key = detailKey(month, target, simuWeek, dataVersion)

  const prefetchTransactions = () => {
    const detail = readQueryCache<CostDetailResponse>(key)?.data ?? null
    const nextKey = txKey(detail, dataVersion)
    if (!detail || !nextKey || isQueryInFlight(DETAIL_CACHE_PREFIX)) return
    prefetchQuery(nextKey, (signal) => loadFirstTransactions(detail, signal), DETAIL_FRESH_MS)
  }

  const pending = prefetchQuery(
    key,
    (signal) => loadDetail(month, target, simuWeek, signal, false),
    DETAIL_FRESH_MS,
  )

  if (pending) void pending.then(prefetchTransactions)
  else prefetchTransactions()
}

// Đổi khung liên tục (phím mũi tên) → chỉ gọi API cho khung dừng lại ≥ delay ms.
// Lần đổi đầu (mở khung, bấm 1 lần) và khung đã có cache thì đổi ngay, không chờ.
// (useCachedQuery không hủy request nên phải chặn từ đầu.)
function useSettledKey(key: string | null, delay = 250) {
  const [settled, setSettled] = useState(key)
  const lastChange = useRef(0)
  const immediate = key === null || readQueryCache(key) !== undefined

  useEffect(() => {
    if (immediate || key === settled) return
    const now = Date.now()
    const rapid = now - lastChange.current < delay
    lastChange.current = now
    const timer = window.setTimeout(() => setSettled(key), rapid ? delay : 0)
    return () => window.clearTimeout(timer)
  }, [key, settled, immediate, delay])

  return immediate ? key : settled
}

export function useCostMonitoringDetail(
  // dạng "2026.10"
  month: string | null,
  target: CostDetailTarget | null,
  simuWeek: CostSimuWeek,
  refreshKey = 0,
  // đang xem chi tiết; đóng thì không tải
  open = true,
  // tăng khi dữ liệu nguồn đổi (nạp OT) → key mới, tải lại (không gửi refresh=true)
  dataVersion = 0,
) {
  // Chỉ nút ↻ bấm lúc đang xem chi tiết mới gửi refresh=true cho detail.
  // Bấm ↻ lúc đóng: chart đã refresh → bỏ cache detail, lần mở sau tải thường.
  const [seenRefresh, setSeenRefresh] = useState(refreshKey)
  const [detailRefresh, setDetailRefresh] = useState(0)
  if (seenRefresh !== refreshKey) {
    setSeenRefresh(refreshKey)
    if (open) setDetailRefresh((n) => n + 1)
    else clearQueryCache(DETAIL_CACHE_PREFIX)
  }

  const wantedKey = open && month && target ? detailKey(month, target, simuWeek, dataVersion) : null
  const key = useSettledKey(wantedKey)

  const query = useCachedQuery<CostDetailResponse>(
    key,
    (signal, force) => loadDetail(month!, target!, simuWeek, signal, force),
    {
      refreshKey: detailRefresh,
      freshMs: DETAIL_FRESH_MS,
      fallbackError: () => getMessages().costDetail.loadFailed,
    },
  )

  // dữ liệu của khung khác (đang tải / đang chờ khung mới) → không hiện để tránh nhầm số
  const waiting = key !== wantedKey
  const detail = query.stale || waiting ? null : query.data

  // ---------- bảng giao dịch: tải sau, KPI / chart không phải chờ ----------
  const wantedTxKey = txKey(detail, dataVersion)
  const settledTxKey = useSettledKey(wantedTxKey)
  // đang chờ đổi khung → không giữ key cũ (loader đọc `detail` của khung hiện tại)
  const txReady = wantedTxKey !== null && settledTxKey === wantedTxKey
  const tx = useCachedQuery<CostDetailTransactionPage>(
    txReady ? wantedTxKey : null,
    (signal, force) => loadFirstTransactions(detail!, signal, force),
    {
      refreshKey: detailRefresh,
      freshMs: DETAIL_FRESH_MS,
      fallbackError: () => getMessages().costDetail.loadFailed,
    },
  )
  const transactions = txReady && !tx.stale ? tx.data : null

  // giữ nguyên object khi chỉ KPI tải lại ngầm → bảng không nhảy về trang đầu
  const actMtd = detail?.kpi.actMtd ?? null
  const firstPage = useMemo(
    () => (transactions ? withAllocation(transactions, actMtd) : null),
    [transactions, actMtd],
  )
  const data = useMemo<CostDetailResponse | null>(
    () => (detail && firstPage ? { ...detail, transactions: firstPage } : detail),
    [detail, firstPage],
  )

  return {
    data,
    // bấm ↻: mờ cả khung tới khi bảng cũng mới; lần đầu thì chỉ bảng hiện skeleton
    loading: query.loading || waiting || (transactions !== null && tx.loading),
    error: waiting ? null : query.error,
    // lỗi riêng của bảng giao dịch (KPI / chart vẫn hiện)
    transactionsError: txReady ? tx.error : null,
  }
}


// ---------- giờ OT theo ngày của 1 bộ phận (chart dưới "Chi tiết theo ngày" của khung OT) ----------
export function useCostOtHours(
  // "2026.12" hoặc "2026-12"
  month: string,
  div: CostDiv,
  refreshKey = 0,
) {
  // nút "Thử lại" khi lỗi
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  const apiMonth = toApiMonth(month)
  const query = useCachedQuery(
    `cost:ot-hours:${apiMonth}|${div}`,
    (signal) => getCostOtHours(apiMonth, div, signal),
    {
      refreshKey: refreshKey + attempt,
      freshMs: DETAIL_FRESH_MS,
      fallbackError: () => getMessages().costDetail.otHours.loadFailed,
    },
  )

  // số của bộ phận / tháng khác → không hiện để tránh nhầm
  return { data: query.stale ? null : query.data, loading: query.loading, error: query.error, retry }
}


// số dòng / trang mặc định (= tối đa BE cho phép); luôn gửi size lên BE nên không phụ thuộc mặc định của BE
export const COST_TX_DEFAULT_PAGE_SIZE = 200

// ---------- trang giao dịch (BE: tìm / lọc / sắp xếp / phân trang – /detail/transactions) ----------
// query null = mặc định (không tìm / lọc / sắp xếp, trang đầu, số dòng mặc định) → dùng luôn initial
// (trang đầu đi kèm /detail), không gọi API.
// Đổi query: giữ trang đang hiện (FE làm mờ) trong lúc tải; request cũ bị hủy.
interface FetchState<T> {
  data: T | null
  loading: boolean
  error: string | null
}

export function useCostTransactionsPage(
  target: CostDetailTarget,
  query: CostTxServerQuery | null,
  page: number,
  size: number,
  initial: CostDetailTransactionPage,
) {
  const [state, setState] = useState<FetchState<CostDetailTransactionPage>>({ data: null, loading: false, error: null })
  // nút "Thử lại" khi lỗi: tăng để chạy lại request
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  // query là object mới mỗi render → so theo nội dung
  const key = query ? JSON.stringify([target.div, target.chart, query, page, size]) : null

  useEffect(() => {
    if (key === null || query === null) return

    const controller = new AbortController()

    // oxlint-disable-next-line react/set-state-in-effect
    setState((prev) => ({ ...prev, loading: true, error: null }))

    getCostTransactionsPage(target, query, page, size, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ data, loading: false, error: null })
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setState((prev) => ({ ...prev, loading: false, error: toErrorMessage(err, getMessages().costDetail.loadFailed) }))
        }
      })

    return () => controller.abort()
    // key gói đủ target / query / page / size; initial đổi (refresh) → tải lại trang đang xem
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key, initial, attempt])

  if (query === null) {
    return { data: initial, loading: false, error: null, retry }
  }

  return { data: state.data ?? initial, loading: state.loading, error: state.error, retry }
}


// ---------- giá trị dropdown lọc 1 cột (BE: /detail/transactions/facets) ----------
// column null = dropdown đang đóng → không gọi API
export function useCostTransactionFacets(
  target: CostDetailTarget,
  query: CostTxServerQuery,
  column: CostTxFacetColumn | null,
) {
  const [state, setState] = useState<FetchState<CostTxFacets> & { key: string | null }>(
    { key: null, data: null, loading: false, error: null },
  )

  const key = column ? JSON.stringify([target.div, target.chart, column, { ...query, sort: null }]) : null

  useEffect(() => {
    if (key === null || column === null) return

    const controller = new AbortController()

    // oxlint-disable-next-line react/set-state-in-effect
    setState({ key, data: null, loading: true, error: null })

    getCostTransactionFacets(target, query, column, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ key, data, loading: false, error: null })
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setState({ key, data: null, loading: false, error: toErrorMessage(err, getMessages().costDetail.loadFailed) })
        }
      })

    return () => controller.abort()
    // key gói đủ target / query / column
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return state.key === key ? state : { key, data: null, loading: key !== null, error: null }
}


// Cache theo phiên (useCachedQuery): quay lại trang / tháng / tuần vừa xem => hiện ngay,
// tải lại ngầm nếu đã cũ. Nút ↻ (refreshKey) bỏ qua cache và gửi refresh=true cho chart.
export function useCostMonitoring(
  // giá trị ban đầu (vd đọc từ link ?month=&week=)
  initial: { month?: string | null, simuWeek?: CostSimuWeek } = {},
) {
  // tháng người dùng chọn (dạng "2026.10" như API /months trả về); null = mới nhất
  const [selectedMonth, setMonth] =
    useState<string | null>(initial.month ?? null)

  const [simuWeek, setSimuWeek] =
    useState<CostSimuWeek>(initial.simuWeek ?? '')

  const [refreshKey, setRefreshKey] =
    useState(0)

  const refresh =
    useCallback(() => {
      setRefreshKey(
        (value) => value + 1,
      )
    }, [])

  // dữ liệu nguồn đổi (vd vừa nạp OT; BE đã xóa cache): tải lại /chart như bình thường,
  // KHÔNG gửi refresh=true. Đổi version trong key → bỏ qua cache FE, giữ chart cũ trong lúc tải.
  const [dataVersion, setDataVersion] =
    useState(0)

  const reloadData =
    useCallback(() => {
      clearQueryCache('cost:chart:')
      setDataVersion((value) => value + 1)
    }, [])

  // ---------- months ----------
  const monthsQuery = useCachedQuery(
    'cost:months',
    (signal) => getCostMonitoringMonths(signal),
    {
      refreshKey,
      fallbackError: () => getMessages().cost.monthsLoadFailed,
    },
  )

  const months = monthsQuery.data ?? EMPTY_MONTHS

  // giữ tháng đang chọn nếu còn trong danh sách, không thì lấy mới nhất
  const month =
    selectedMonth && months.includes(selectedMonth)
      ? selectedMonth
      : months[0] ?? null

  // ---------- tuần PL simulation có số (không chặn chart; lỗi → null = chưa biết) ----------
  const plWeeksQuery = useCachedQuery(
    month ? `cost:pl-weeks:${month}` : null,
    (signal) => getCostMonitoringPlWeeks(toApiMonth(month!), signal),
    { refreshKey },
  )

  // đổi tháng → không dùng danh sách tuần của tháng cũ (tránh khóa nhầm tuần)
  const plWeeks: CostPlWeeksResponse | null =
    plWeeksQuery.stale || plWeeksQuery.error
      ? null
      : plWeeksQuery.data

  // ---------- chart ----------
  const chartKey = (value: string) => `cost:chart:${value}|${simuWeek}|${dataVersion}`

  const chartQuery = useCachedQuery(
    month ? chartKey(month) : null,
    (signal, force) => getCostMonitoringChart(
      toApiMonth(month!),
      simuWeek,
      signal,
      force,
    ),
    {
      refreshKey,
      fallbackError: () => getMessages().cost.chartLoadFailed,
    },
  )

  // ---------- tải trước chart tháng hiện tại, song song với /months ----------
  // Trước đây: chờ /months xong mới biết tháng mới nhất rồi mới gọi /chart (2 lượt nối tiếp).
  // Thường tháng mới nhất chính là tháng hiện tại => gọi luôn /chart tháng này cùng lúc với
  // /months, cùng key cache với chartQuery. /months về mà đúng tháng này thì chartQuery dùng
  // lại request đang chạy / kết quả đã có. Khác tháng thì chỉ tốn 1 request, giao diện
  // không đổi (tháng hiển thị vẫn do /months quyết định như cũ).
  // Mở từ link có ?month= thì tải trước đúng tháng đó.
  const [guessMonth] = useState(() => dayjs().format('YYYY.MM'))
  const monthsKnown = monthsQuery.data !== null || monthsQuery.error !== null
  const prefetchMonth = selectedMonth ?? guessMonth

  useCachedQuery(
    !monthsKnown ? chartKey(prefetchMonth) : null,
    (signal) => getCostMonitoringChart(toApiMonth(prefetchMonth), simuWeek, signal),
  )

  const lastUpdated = useMemo(
    () => (chartQuery.updatedAt == null ? null : new Date(chartQuery.updatedAt)),
    [chartQuery.updatedAt],
  )

  return {
    months,
    month,
    // tháng đã yêu cầu (chọn / link); có thể không còn trong danh sách tháng
    requestedMonth: selectedMonth,
    setMonth,
    simuWeek,
    setSimuWeek,
    plWeeks,
    // lỗi chart → không hiện chart của tháng / tuần khác
    data: chartQuery.error ? null : chartQuery.data,
    loading: monthsQuery.loading || chartQuery.loading,
    error: monthsQuery.error ?? chartQuery.error,
    lastUpdated,
    refresh,
    // cho drawer detail tải lại cùng nút Refresh
    refreshKey,
    reloadData,
    // cho drawer detail tải lại (không refresh=true) sau khi dữ liệu nguồn đổi
    dataVersion,
  }
}
