export type CostDiv = 'PR' | 'MO' | 'Guide'

export type CostChartType = 'OT' | 'T&SL' | 'RM'

export interface CostChartPoint {
    date: string
    plMtd: number | null
    actMtd: number | null
    estMtd: number | null
    fluctTgt: number | null
}

// Trạng thái chính do BE tính (CostChartForecastDto.status):
//   OVER        Actual > Fluct (đã vượt thực tế)
//   WILL_EXCEED chưa vượt, estimateEom > Fluct (dự báo vượt)
//   WITHIN      chưa vượt, estimateEom ≤ Fluct
//   NO_DATA     thiếu Actual / Fluct
// Tháng đã kết thúc: OVER | WITHIN theo Actual, mọi field dự báo = null.
export type CostForecastStatus = 'OVER' | 'WILL_EXCEED' | 'WITHIN' | 'NO_DATA'

// Khớp record CostChartForecastDto (backlog-be). K$; FE chỉ hiển thị, không tự tính.
export interface CostChartForecast {
    status: CostForecastStatus | null
    // Actual / Fluct × 100 (chưa làm tròn)
    actualPctOfFluct: number | null
    // Dự báo CHÍNH: PL Estimate; không có PL → Actual + Fluct / N × (N − D)
    estimateBase: 'PL' | 'Fluct' | null
    estimateEom: number | null
    // estimateEom − Fluct (dương = vượt)
    estimateOver: number | null
    estimateOverFc: number | null
    estimatePctOfFluct: number | null
    estimateOverPct: number | null
    // Dự báo PHỤ theo tốc độ chi hiện tại – chỉ tham khảo
    projectedEom: number | null
    projectedOver: number | null
    projectedOverFc: number | null
    projectedPctOfFluct: number | null
    projectedOverPct: number | null
}

export interface CostChart {
    div: CostDiv
    chart: CostChartType
    fcTgt: number | null
    plTgt: number | null
    bp: number | null
    actMtdLatest: number | null
    estMonthEnd: number | null
    points: CostChartPoint[]
    // chỉ có trong GET /chart; null = BE không gửi
    forecast: CostChartForecast | null
}

export interface CostMonitoringChartResponse {
    month: string
    simuWeek: string | null
    unit: 'K$'
    charts: CostChart[]
}

// GET /api/cost-monitoring/pl-weeks?month=yyyy-MM
export interface CostPlWeeksResponse {
    month: string
    // tuần Simu có số trong tháng, tăng dần; rỗng = chưa có PL simulation
    weeks: Exclude<CostSimuWeek, ''>[]
    // tuần "Mới nhất (tự động)" đang dùng; null nếu weeks rỗng
    latestWeek: Exclude<CostSimuWeek, ''> | null
    // true: các khung dùng tuần khác nhau (khung thiếu số tuần mới nhất lấy tuần cũ hơn)
    latestMixed: boolean
}

// =========================================================
// DETAIL 1 khung – GET /api/cost-monitoring/detail
//   ?div=PR&chart=T%26SL&month=yyyy-MM[&simuWeek=][&date=yyyy-MM-dd][&page=0][&size=50]
// Khớp record CostDetailResponse (backlog-be). Số K$ làm tròn 1 chữ số.
// =========================================================

export interface CostDetailKpi {
    // FC TGT
    fc: number | null
    // Fluct mới nhất (nhãn cuối đường chart)
    fluct: number | null
    // Ratio Sale&Inven mới nhất của bộ phận, % (Fluct = FC × (1 + Ratio))
    ratioPct: number | null
    // null = chưa có actual (vd tháng chưa nạp OT)
    actMtd: number | null
    estimateEom: number | null
    // Actual / Fluct × 100
    pctOfFluct: number | null
    // K$/ngày
    currentRate: number | null
    projectedEom: number | null
    // projectedEom − Fluct (dương = dự báo vượt)
    projectedOver: number | null
    // projectedEom − FC
    projectedOverFc: number | null
    status: 'OVER' | 'OK' | null
}

export interface CostDetailDailyRow {
    // "2026-11-05"
    date: string
    // chi trong ngày (âm = trả hàng / điều chỉnh)
    daily: number | null
    // Actual lũy kế
    cumulative: number | null
    // Ratio của bộ phận ngày đó, % (null = không có trong F2_Working_Date)
    ratioPct: number | null
    // Fluct tại ngày đó
    fluct: number | null
    // cumulative − fluct
    diff: number | null
}

// 1 dòng xuất kho (CostTool / CostRm)
export interface CostDetailTransaction {
    date: string | null
    code: string | null
    name: string | null
    category: string | null
    qty: number | null
    qtyUnit: string | null
    unitPrice: number | null
    // $ như bảng nguồn
    amount: number | null
    // amount / 1000
    amountK: number | null
    costCenter: string | null
    costCenterName: string | null
    machine: string | null
    // dòng thuộc 1 cặp xuất / trả kho; null = không có. BE ghép mỗi dòng trả với 1 dòng xuất
    // (cùng mã + cost center, lần xuất gần nhất trước ngày trả, ưu tiên cùng máy) và xếp dòng trả
    // ngay dưới dòng xuất, theo tiền ròng của cặp.
    returns: CostDetailTransactionReturns | null
    // dòng chi phí chung (F2 / HT2 / HT-G, chỉ T&SL): tỷ lệ bộ phận chịu 0..1, thành tiền đã nhân tỷ lệ,
    // SL / đơn giá như nguồn; null = dòng trực tiếp
    share: number | null
}

// Số của cặp: dòng xuất + các dòng trả ghép vào nó (cả kỳ, không theo bộ lọc của bảng).
// Dòng trả không ghép được (xuất từ kỳ trước): issuedQty = 0
export interface CostDetailTransactionReturns {
    issuedQty: number | null
    returnedQty: number | null
    issuedK: number | null
    returnedK: number | null
    // còn dùng = xuất − trả (K$)
    netK: number | null
    fullyReturned: boolean
}

export interface CostDetailTransactionPage {
    from: string | null
    to: string | null
    // 0-based
    page: number
    size: number
    totalElements: number
    totalPages: number
    // tổng mọi dòng thỏa bộ lọc (không chỉ trang hiện tại), K$
    totalAmountK: number | null
    // actMtd − tổng bảng (bình thường chỉ lệch làm tròn); null khi lọc theo ngày
    allocationK: number | null
    items: CostDetailTransaction[]
}

export interface CostDetailResponse {
    month: string
    div: CostDiv
    chart: CostChartType
    simuWeek: string | null
    unit: string
    daysInMonth: number
    // ngày có actual mới nhất; null = chưa có actual
    asOfDate: string | null
    monthClosed: boolean
    kpi: CostDetailKpi
    daily: CostDetailDailyRow[]
    // null = chưa tải (KPI / chart hiện trước, bảng tải riêng – useCostMonitoringDetail)
    transactions: CostDetailTransactionPage | null
    // ngày nhà máy nghỉ cả tháng ("YYYY-MM-DD"); rỗng = coi mọi ngày là ngày làm việc
    nonWorkingDays: string[]
    // target phân bổ theo ngày làm việc (BE); null = BE cũ chưa trả
    pace: CostDetailPace | null
}

// FC / FC+Inven chia đều cho ngày làm việc (giống chart "Cost By Day" của Morning Report)
export interface CostDetailPace {
    workingDays: number
    // số ngày làm việc từ ngày 1 tới asOfDate
    workingDaysElapsed: number
    // target tới asOfDate = FC / FC+Inven × elapsed / workingDays
    fcMtd: number | null
    fluctMtd: number | null
    // Act MTD / fluctMtd × 100
    actVsFluctMtdPct: number | null
    // đủ mọi ngày trong tháng
    days: CostDetailPaceDay[]
}

export interface CostDetailPaceDay {
    date: string
    working: boolean
    // FC+Inven / workingDays; ngày nghỉ = 0
    dayTarget: number | null
    // lũy kế tới hết ngày đó
    fcCum: number | null
    fluctCum: number | null
}

// tham số lọc / phân trang giao dịch (server-side)
export interface CostDetailTxQuery {
    // "YYYY-MM-DD"; null = cả kỳ
    date: string | null
    page: number
    size: number
}

export interface CostDetailTarget {
    div: CostDiv
    chart: CostChartType
}

// =========================================================
// NẠP ACTUAL OT – /api/cost-monitoring/ot/* (K$)
// PG, MG gộp vào div Guide
// =========================================================

export type OtSubDiv = 'PR' | 'MO' | 'PG' | 'MG'

export const OT_SUB_DIVS: readonly OtSubDiv[] = ['PR', 'MO', 'PG', 'MG']

export interface CostOtImportSummary {
    // "2026-11"
    month: string
    subDiv: OtSubDiv
    div: CostDiv
    // "PressCOGS" ...
    sheet: string
    days: number
    // yyyy-MM-dd
    firstDate: string | null
    lastDate: string | null
    totalK: number | null
}

export interface CostOtImportResult {
    // tên file hoặc "share:<tên file>"
    source: string
    dryRun: boolean
    // ISO LocalDateTime
    importedAt: string | null
    // dryRun → 0
    rowsWritten: number
    summaries: CostOtImportSummary[]
    warnings: string[]
}

export interface CostOtStatusRow {
    subDiv: OtSubDiv
    div: CostDiv
    days: number
    lastDate: string | null
    totalK: number | null
    loadedAt: string | null
    source: string | null
}

export interface CostOtStatusResponse {
    month: string
    unit: string
    shareImportEnabled: boolean
    rows: CostOtStatusRow[]
}

// GET /api/cost-monitoring/ot/hours?div=PR&month=yyyy-MM – giờ OT theo ngày (view HR),
// độc lập với Actual OT (K$) nạp từ Excel
export interface CostOtHoursResponse {
    // ngày đầu / cuối có số; null = tháng này không có số.
    // firstDate sau ngày 1 → nguồn chỉ có một phần tháng
    firstDate: string | null
    lastDate: string | null
    totalHours: number | null
    // trung bình các ngày có OT > 0
    avgHours: number | null
    days: CostOtHoursDay[]
}

export interface CostOtHoursDay {
    date: string
    hours: number
}

// '' = Latest (không gửi simuWeek)
export type CostSimuWeek =
    | ''
    | 'Simu_W1'
    | 'Simu_W2'
    | 'Simu_W3'
    | 'Simu_W4'
    | 'Simu_W5'
