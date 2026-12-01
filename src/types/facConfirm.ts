export interface FacConfirmRow {
    ferth: string | null

    productGrp: string | null

    aufnr: string

    zglobalCode: string | null

    pname: string | null

    issueD: string | null
    exportD: string | null

    cusId: string | null
    shipBy: string | null

    mtoId: string | null
    prtAddcmt2: string | null

    currentProcess: string | null

    finalQty: number | null

    // =====================================================
    // HEAT
    // =====================================================

    // DB F2_Backlog_Main.WaitingDays
    //
    // 5 = DC53
    // 2 = TD
    // 7 = Molypden
    waitingDays: number | null

    hasHeatProcess: boolean

    isDC53: boolean

    isTD: boolean

    isMolypden: boolean

    // Ví dụ:
    // DC53 chờ 5 ngày
    // TD chờ 2 ngày
    // Molypden chờ 7 ngày
    // Không có Heat
    note: string | null

    // =====================================================
    // PROCESS TIMES
    // =====================================================

    toDrill: string | null
    toHeat: string | null

    heatStart: string | null
    heatFinish: string | null

    toPk: string | null
}


export interface FacConfirmPageResponse {
    content: FacConfirmRow[]

    page: number
    size: number

    totalElements: number
    totalPages: number

    first: boolean
    last: boolean
}


export type FacConfirmProcessGroup =
    | 'Fine'
    | 'Heat'
    | 'Rough'


export type FacConfirmClassify =
    | 'Sale'
    | 'Stock'


// =========================================================
// HEAT TYPE
// =========================================================

export type FacConfirmHeatType =
    | 'All'
    | 'Normal'
    | 'DC53'
    | 'TD'
    | 'Molypden'


export interface FacConfirmDataScope {
    div: string

    expD: string

    procGrp: FacConfirmProcessGroup

    classify?: FacConfirmClassify

    heatType: FacConfirmHeatType
}


export interface FacConfirmProcessGroupSummary {
    processGroup: FacConfirmProcessGroup

    requiredOrderCount: number
    requiredTotalQty: number

    confirmedOrderCount: number
    confirmedTotalQty: number
}


export interface FacConfirmFilterItem {
    field: string

    operator: string

    value?: string

    values?: string[]
}


export interface FacConfirmProcessGroupRequest {
    div: string

    expD: string

    classify?: FacConfirmClassify

    heatType: FacConfirmHeatType

    filters: FacConfirmFilterItem[]

    logicOperator: 'and' | 'or'
}


export interface FacConfirmSearchRequest
    extends FacConfirmDataScope {

    page: number
    size: number

    filters: FacConfirmFilterItem[]

    logicOperator: 'and' | 'or'

    search?: string
}


export interface FacConfirmExcelExportRequest
    extends FacConfirmDataScope {

    search: string

    filters: FacConfirmFilterItem[]

    logicOperator: 'and' | 'or'

    sort?: string | null

    columns: string[]
}


export interface FacConfirmFilterOptionsRequest
    extends FacConfirmDataScope {

    field: string

    search?: string

    filters: FacConfirmFilterItem[]

    logicOperator: 'and' | 'or'

    page?: number
    size?: number
}


// =========================================================
// EDITABLE FIELD
// =========================================================

export type FacConfirmEditableField =
    | 'toDrill'
    | 'toHeat'
    | 'heatStart'
    | 'heatFinish'
    | 'toPk'


// =========================================================
// HEAT FIELD
//
// Dùng cho warning trước khi sửa
// Heat Start / Heat Finish
// =========================================================

export type FacConfirmHeatEditableField =
    | 'heatStart'
    | 'heatFinish'


// =========================================================
// BACKEND PROCESS NAME
// =========================================================

export type FacConfirmBackendProcessName =
    | 'To Drill'
    | 'To Heat'
    | 'Heat Start'
    | 'Heat Finish'
    | 'To Packing'


// =========================================================
// PROCESS TIME CHANGE
// =========================================================

export interface FacConfirmProcessTimeChange {
    aufnr: string

    field: FacConfirmEditableField

    value: string | null
}


// =========================================================
// SAVE REQUEST
// =========================================================

export interface FacConfirmProcessTimeRequest {
    // Người sửa: BE ưu tiên token; employeeId được service gắn thêm khi gửi (chuyển tiếp)

    // Công đoạn đang chọn khi sửa.
    // Backend kiểm tra quyền sửa field theo công đoạn này.
    procGrp: FacConfirmProcessGroup

    changes: FacConfirmProcessTimeChange[]
}


// =========================================================
// SAVE RESPONSE
// =========================================================

// Khớp FacConfirmController.saveProcessTimes (backlog-be)
export interface FacConfirmProcessTimeResponse {
    updated: number

    clientIp: string

    machineName: string
}


// =========================================================
// CONFIRMED PROCESS
// =========================================================

export interface FacConfirmConfirmedProcess {
    aufnr: string

    processGrp: FacConfirmBackendProcessName

    // Công đoạn đã xác nhận ô này (vd To CLG từ Rough).
    // Dữ liệu cũ có thể không có. Hiện FE không dùng để tô màu.
    ownerProcess?: FacConfirmProcessGroup | null

    confirmFnTime: string | null

    updater?: string | null

    updatedAt?: string | null
}


// =========================================================
// DAILY SUMMARY
//
// need ĐÃ gồm done => còn chờ = max(0, need - done).
// dateBy = CONFIRM: done có thể > need (không tính %).
// =========================================================

export type FacConfirmDailySaleType =
    | 'ALL'
    | 'SALE'
    | 'STOCK'


export type FacConfirmDailyDateBy =
    | 'EXPORT'
    | 'CONFIRM'


export interface FacConfirmDailyCount {
    needPo: number
    needPcs: number

    donePo: number
    donePcs: number
}


export interface FacConfirmDailyStageCounts {
    rough: FacConfirmDailyCount
    heat: FacConfirmDailyCount
    fine: FacConfirmDailyCount
}


export interface FacConfirmDailySummaryDay
    extends FacConfirmDailyStageCounts {

    // yyyy-MM-dd
    date: string
}


export interface FacConfirmDailySummaryRequest {
    division: string

    // yyyy-MM-dd, tối đa 92 ngày
    from: string
    to: string

    saleType: FacConfirmDailySaleType

    heatType: FacConfirmHeatType

    dateBy: FacConfirmDailyDateBy
}


export interface FacConfirmDailySummaryResponse {
    from: string
    to: string

    dateBy: FacConfirmDailyDateBy

    days: FacConfirmDailySummaryDay[]

    total: FacConfirmDailyStageCounts
}
