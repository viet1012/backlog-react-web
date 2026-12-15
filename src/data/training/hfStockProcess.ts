// Quy trình HF Stock = app kho F2 MTO SYSTEM (WinForms), tóm tắt từ docs/Quy trình App Kho F2 MTO SYSTEM.pdf.
// Không đưa IP / connection string / tài khoản DB lên web.

export type HfWarehouse = 'MTO' | 'MTS' | 'MTS→MTO' | '—'

export interface HfStep {
  id: string
  title: string
  /** Tên menu trên ribbon (chữ in hoa như trong app) */
  menu?: string
  form: string
  summary: string
  actions: string[]
  /** Ràng buộc / điều kiện chặn */
  checks?: string[]
  /** Bảng được ghi */
  writes?: string[]
}

export interface HfFlow {
  id: 'mto' | 'mts-in' | 'mts-out' | 'side'
  label: string
  ribbon: string
  lead: string
  steps: HfStep[]
  /** Màn phụ đi kèm luồng (hủy, tra cứu, cập nhật SAP…) */
  extras?: { form: string; menu?: string; text: string }[]
}

export const hfStockOverview = {
  intro:
    'F2 MTO SYSTEM là app kho quản lý hai kho tách biệt: MTO (kệ cố định theo mã P***/A***) và MTS (quản lý theo từng Box ID, xuất FIFO). Gần như mọi thao tác đều bằng máy quét: quét số đơn SPC, QR box, mã kệ.',
  ribbonTabs: [
    'QUẢN LÝ MTO',
    'MTS NHẬP KHO',
    'MTS XUẤT KHO',
    'GOM HÀNG-IN TEM LẠI',
    'CHUYỂN KHO NỘI BỘ',
    'KIỂM KÊ',
    'CẬP NHẬT SAP',
    'MƯỢN HÀNG',
  ],
  warehouses: [
    {
      id: 'MTO',
      title: 'Kho MTO',
      tagline: 'Kệ cố định theo mã P*** / A***',
      points: [
        'Đi theo đơn SPC: nhận đơn từ PC → nhập kho → lên kệ → check 5 vị trí → xuất → giao xưởng.',
        'Chỉ đơn có trong F2_MTO_ShelfMaster mới được nhập kho MTO.',
        'Tồn quản lý theo mã (QtyStock).',
      ],
    },
    {
      id: 'MTS',
      title: 'Kho MTS',
      tagline: 'Quản lý theo từng Box ID, xuất FIFO',
      points: [
        'Từ 2024/07: box được tính vào tồn ngay khi in tem (nằm ở kệ tạm "Wating").',
        'Chuyển lên kệ thật bằng màn Chuyển kệ nội bộ.',
        'Xuất 2 bước: chọn box FIFO lên kệ chờ → quét box mới trừ tồn.',
      ],
    },
  ],
  principles: [
    { title: 'Đăng nhập theo màn hình', text: 'Không có login chung: mỗi màn hình tự mở FrmLogin để lấy MSNV (F2_MTO_Users). MSNV được ghi vào mọi bản ghi.' },
    { title: 'Máy quét + âm báo', text: 'Quét số đơn SPC, QR box, mã kệ; app phát âm báo OK / NG khi quét.' },
    { title: 'In tem qua hàng đợi', text: 'App ghi vào BoxList (tem box) hoặc PrinterData (tem kệ); chương trình in bên ngoài đọc các bảng này để in.' },
  ],
}

// So sánh nhanh 2 kho
export const hfWarehouseCompare = [
  { label: 'Quản lý theo', mto: 'Mã P*** / A*** trên kệ cố định', mts: 'Từng Box ID' },
  { label: 'Điều kiện nhập', mto: 'Đơn có trong F2_MTO_ShelfMaster', mts: 'Trừ Guide / Mold (mã P), freesize, đơn Special' },
  { label: 'Bắt đầu tính tồn', mto: 'Khi nhập kho mã P', mts: 'Ngay khi in tem box (kệ Wating)' },
  { label: 'Xuất kho', mto: 'Quét đơn + xác nhận kệ mã A / P', mts: '2 bước: chọn box FIFO → quét box ở kệ chờ' },
  { label: 'Bảng tồn', mto: 'F2_MTO_ShelfActualStock', mts: 'F2_MTS_ShelfActualStock' },
]

// Vòng đời 1 box MTS (nhập → xuất)
export const hfBoxLifecycle = [
  { label: 'In tem box', detail: 'Tính vào tồn ngay' },
  { label: 'Kệ Wating', detail: 'Kệ tạm sau khi in' },
  { label: 'Kệ thật', detail: 'Chuyển kệ nội bộ' },
  { label: 'Chọn xuất', detail: 'Step 1 · WaitSatus = N' },
  { label: 'Kệ chờ xuất', detail: 'Chưa trừ tồn' },
  { label: 'Issued', detail: 'Step 2 · WaitSatus = F, trừ tồn' },
]

export const hfFlows: HfFlow[] = [
  {
    id: 'mto',
    label: 'Kho MTO',
    ribbon: 'QUẢN LÝ MTO',
    lead: 'Nhận đơn từ PC → nhập kho mã P → bỏ hàng lên kệ → kiểm tra 5 vị trí → xuất kho → giao xưởng.',
    steps: [
      {
        id: 'mto-receive',
        title: 'Nhận đơn từ PC',
        menu: 'XÁC NHẬN ĐƠN HÀNG TỪ PC',
        form: 'frmdeliveryorder',
        summary: 'Kho xác nhận đã nhận đơn SPC mà PC chuyển sang.',
        actions: ['Quét số đơn SPC.', 'App lấy PITEM, số lượng và tồn MTS hiện có.'],
        checks: ['Chặn quét trùng.'],
        writes: ['F2_MTO_OrderDelivery (Notes = To PCSTOCK)'],
      },
      {
        id: 'mto-in',
        title: 'Nhập kho mã P',
        menu: 'NHẬP KHO MÃ P***',
        form: 'frmnhapkho',
        summary: 'Nhập hàng mã P vào kho MTO và in tem kệ.',
        actions: ['Quét đơn.', 'In tem kệ.'],
        checks: [
          'Đơn không có trong ShelfMaster = đơn thường → không cho nhập.',
          'Đơn đã nhập → báo trùng.',
        ],
        writes: ['F2_MTO_InOutStock (StatusWork = IN)', 'F2_MTO_ShelfActualStock (+QtyStock)', 'PrinterData (tem kệ)'],
      },
      {
        id: 'mto-shelf',
        title: 'Bỏ hàng lên kệ',
        menu: 'KIỂM TRA THÔNG TIN HÀNG TRÊN KỆ',
        form: 'FrmKeHang',
        summary: 'Đối chiếu kệ trong master rồi đặt hàng lên kệ.',
        actions: ['Quét đơn, tên hàng hoặc mã A.', 'App đối chiếu kệ trong master.', 'In tem kệ.'],
        writes: ['F2_MTO_ShelfTemp', 'PrinterData (tem kệ)'],
      },
      {
        id: 'mto-check5',
        title: 'Check 5 step',
        form: 'frmcheck5step',
        summary: 'Kiểm tra 5 vị trí trên cùng một kệ.',
        actions: ['Quét lần lượt: (1) mã kệ → (2) mã A → (3) mã P → (4) hàng A → (5) hàng P.', 'Có thể bỏ qua từng vị trí.'],
        checks: ['Vị trí 2–5 phải cùng kệ với vị trí 1.', 'Kệ đã kiểm trước đó sẽ có cảnh báo.'],
        writes: ['F2_MTO_HistoryCheckShelf'],
      },
      {
        id: 'mto-out',
        title: 'Xuất kho',
        menu: 'XUẤT KHO',
        form: 'frmxuatkho',
        summary: 'Xuất hàng MTO theo đơn, trừ tồn theo mã.',
        actions: [
          'Quét đơn.',
          'Quét xác nhận kệ của mã A và mã P.',
          'Thiếu hàng → app ghi yêu cầu và gửi email báo PC issue đơn mới; có thể đổi Blank (change Blank).',
        ],
        checks: [
          'Phải là đơn MTO (ProductData_Temp), nếu không → chặn.',
          'Đơn đã xuất trước đó → hỏi xác nhận.',
          'Xuất vượt PO → báo Oshaka.',
          'Kệ quét phải trùng kệ chính trong master.',
        ],
        writes: ['F2_MTO_InOutStock (OUT)', 'F2_MTO_ShelfActualStock (−QtyStock)', 'F2_MTO_RequestIssue (khi thiếu hàng)'],
      },
      {
        id: 'mto-out-mts',
        title: 'Xuất MTS cho đơn MTO',
        menu: 'XUẤT KHO MTS (tab Quản lý MTO)',
        form: 'FrmXuatKho_MTSOnShelfMTO',
        summary: 'Giống bước Xuất kho nhưng lấy hàng MTS cho đơn MTO.',
        actions: ['Thao tác như bước Xuất kho.'],
        writes: ['Như bước Xuất kho, ghi thêm Typestock và CheckSap'],
      },
      {
        id: 'mto-fac',
        title: 'Giao hàng cho xưởng',
        form: 'FrmFactoryDelivery',
        summary: 'Xác nhận đã giao hàng cho xưởng.',
        actions: ['Quét đơn.'],
        writes: ['F2_MTO_OrderDelivery (Notes = To FAC)'],
      },
    ],
    extras: [
      { form: 'frmcancelnhapxuat', menu: 'HỦY XUẤT-NHẬP MÃ P***', text: 'Quét ShelfDocument → đặt Del_Flag = \'D\' và hoàn tồn ngược lại.' },
      { form: 'frmTonKho', menu: 'KIỂM TRA TỒN KHO', text: 'Xem tồn theo tên hàng (mã P và mã A).' },
      { form: 'FrmCheckOrders', menu: 'CHI TIẾT TRẠNG THÁI ĐƠN HÀNG', text: 'Theo dõi chi tiết đơn, ghép dữ liệu MANUFA, ProductionControl và QC Kaosha.' },
    ],
  },
  {
    id: 'mts-in',
    label: 'MTS nhập kho',
    ribbon: 'MTS NHẬP KHO',
    lead: 'Từ 2024/07, hàng MTS được tính vào tồn ngay khi in tem: box nằm ở kệ "Wating", sau đó mới chuyển lên kệ thật.',
    steps: [
      {
        id: 'mts-classify',
        title: 'Phân loại box list',
        menu: 'PHÂN LOẠI BOX LIST',
        form: 'FrmMTSPhanLoai',
        summary: 'Gom đơn vào các box chờ trước khi in tem.',
        actions: [
          'Quét đơn, gán vào box chờ.',
          'Xác nhận box đầy (FullFlag = 1), lấy hàng khỏi kệ chờ (Status = Finished).',
          'Khóa F2_MTS_BoxKey khi đã in đủ box list chờ đưa lên kệ.',
        ],
        checks: ['Mỗi box chờ chỉ chứa 1 PID; bỏ nhầm box → báo lỗi.'],
        writes: ['F2_MTS_BoxWait', 'F2_MTS_BoxWait_MasterKey', 'F2_MTS_BoxKey'],
      },
      {
        id: 'mts-print',
        title: 'In tem và lên kệ MTS',
        menu: 'IN TEM VÀ LÊN KỆ MTS',
        form: 'MTSInTemVaTaoListKe',
        summary: 'In tem box; box được tính tồn ngay tại kệ Wating.',
        actions: [
          'Quét QR đơn → app kiểm tra loại hàng.',
          'Map mã qua F2_MTO_MASTER_COMBINE, gắn nhãn [SBS] / [HF] vào Remark.',
          'In tem box.',
        ],
        checks: [
          'Guide / Mold không nhập mã P.',
          'Hàng freesize (F2_MTS_MASTER_FREESIZE) không nhập kho.',
          'Báo khi là đơn Special hoặc đơn không nhập kho.',
          'Tổng số lượng không được vượt PO.',
          'Mỗi box không vượt giới hạn kg (tính từ BRGEW trong MANUFA_F_PD_GRB_PART).',
        ],
        writes: ['F2_MTS_BoxShelfControl (CheckShelf = Y, StatusWork = IN, ShelfID = Wating)', 'F2_MTS_ShelfActualStock', 'BoxList (tem box)'],
      },
      {
        id: 'mts-split',
        title: 'Tách box',
        menu: 'TÁCH BOX',
        form: 'MTSInTemVaTaoListKe_Tachbox',
        summary: 'Tách 1 box thành nhiều box mới.',
        actions: ['Xóa box cũ, tạo các box mới ở kệ Wating.'],
        writes: ['F2_MTS_OutputStock_History'],
      },
      {
        id: 'mts-trans-shelf',
        title: 'Chuyển kệ nội bộ',
        menu: 'CHUYỂN KỆ NỘI BỘ',
        form: 'FrmTransShelf',
        summary: 'Đưa box từ kệ Wating lên kệ thật đúng nhóm hàng.',
        actions: ['Danh sách hiển thị các box đang ở Wating.', 'Quét BoxID rồi quét kệ đích.'],
        checks: ['Kệ đích phải đúng nhóm hàng theo PRODH (xem bảng "Kệ theo nhóm hàng").'],
        writes: ['F2_MTS_ShelfActualStock (ShelfID)', 'F2_MTS_BoxShelfControl (ShelfID)'],
      },
      {
        id: 'mts-sap-in',
        title: 'Cập nhật SAP',
        menu: 'LẤY DỮ LIỆU NHẬP KHO',
        form: 'FrmGetDataImport',
        summary: 'Đồng bộ nhập kho sang SAP (thủ công).',
        actions: ['Lấy các dòng CheckSAP = \'N\'.', 'Nhập SAP thủ công.', 'Bấm cập nhật thành Y.'],
        writes: ['CheckSAP: N → Y'],
      },
    ],
    extras: [
      { form: 'frmNhapKhoVaLenKeMTS', menu: 'NHẬP KHO MTS', text: 'Quét box list rồi quét kệ (CheckShelf N → Y). Vẫn còn trên menu nhưng có vẻ là luồng cũ, đã thay bằng "In tem và lên kệ" + "Chuyển kệ nội bộ".' },
    ],
  },
  {
    id: 'mts-out',
    label: 'MTS xuất kho',
    ribbon: 'MTS XUẤT KHO',
    lead: 'Xuất MTS chia hai bước: Step 1 chọn box theo FIFO và đưa lên kệ chờ (chưa trừ tồn); Step 2 quét box ở kệ chờ mới trừ tồn, ghi lịch sử Issued và giao xưởng.',
    steps: [
      {
        id: 'out-select',
        title: 'Step 1 · Chọn box',
        menu: 'XUẤT KHO MTS (STEP 1) · XUẤT KHO HÀNG BỘ MTS',
        form: 'FrmXuatKhoMTS (hàng lẻ) · FrmExportSetMTSStepA (hàng bộ)',
        summary: 'Chọn box theo FIFO, xác nhận bằng QR box, cấp ID xuất kho.',
        actions: [
          'Quét đơn SPC → hiển thị tồn của mã theo từng box.',
          'Chọn box, nhập số lượng xuất.',
          'Quét QR box xác nhận → cấp ID xuất kho.',
        ],
        checks: [
          'Bắt buộc chọn box có ngày cũ nhất (FIFO theo Firsttime); box đã chọn không được chọn lại.',
          'Tổng xuất ≤ PO và ≤ số lượng trong box.',
          'Limit Qty: tồn còn lại < Limit Qty thì hỏi xác nhận; PO có RODENK = 110 bỏ qua kiểm tra này.',
          'Không xuất lẫn SBS Old và SBS New cho cùng PO (hàng bộ: cùng PO + PartID).',
          'Taper Pin (MJP): dữ liệu không đồng nhất → trả sheet PC.',
        ],
        writes: ['F2_MTS_OutputStock_Wait (WaitSatus = N)'],
      },
      {
        id: 'out-wait-shelf',
        title: 'Đặt box lên kệ chờ',
        form: 'frmShelfWaiting',
        summary: 'Gắn box đã chọn với kệ chờ xuất.',
        actions: ['Quét kệ chờ → quét box.'],
        writes: ['F2_MTS_OutputStock_ShelfWait (BoxIDConfirm)'],
      },
      {
        id: 'out-issue',
        title: 'Step 2 · Xuất thật',
        menu: 'XUẤT KHO HÀNG BỘ MTS (STEP 2)',
        form: 'FrmExportSetMTSStepB (FrmXuatKhoMTS02 cho hàng lẻ – nút đang ẩn)',
        summary: 'Quét box ở kệ chờ → trừ tồn, ghi Issued, giao xưởng.',
        actions: [
          'Quét đơn → hiển thị các box đang chờ (WaitSatus = N) của đơn.',
          'Quét từng box → WaitSatus = F, trừ Qty tồn, ghi lịch sử Issued.',
          'Box còn dư: xóa box cũ, tạo box mới với số còn lại, in tem mới.',
          'Giải phóng kệ chờ, ghi giao xưởng.',
        ],
        checks: ['Cảnh báo ARAKEN (riêng StepB): tổng trong khung 2 giờ > 100 pcs → cảnh báo, > 110 pcs → hạn chế.'],
        writes: [
          'F2_MTS_ShelfActualStock (−Qty)',
          'F2_MTS_OutputStock_History (Noted = Issued)',
          'F2_MTS_DeliveryToFactory',
          'F2_MTO_OrderDelivery (TO FAC)',
          'F2_MTO_PrintLabel',
        ],
      },
      {
        id: 'out-sap',
        title: 'Cập nhật SAP',
        menu: 'LẤY DỮ LIỆU XUẤT KHO',
        form: 'FrmGetDataExport',
        summary: 'Đồng bộ xuất kho sang SAP (thủ công).',
        actions: ['Lấy History Issued có CheckSAP = \'N\'.', 'Nhập SAP thủ công.', 'Cập nhật thành Y.'],
        writes: ['CheckSAP: N → Y'],
      },
    ],
    extras: [
      { form: 'FrmCancelXuatkho', menu: 'Cancel 262', text: 'Tìm theo PO đã xuất → in tem và đưa box trở lại F2_MTS_ShelfActualStock; mỗi dòng chỉ in được một lần.' },
    ],
  },
  {
    id: 'side',
    label: 'Luồng phụ',
    ribbon: 'GOM HÀNG · CHUYỂN KHO · KIỂM KÊ · MƯỢN HÀNG',
    lead: 'Ngoài nhập / xuất chính, app có các luồng phụ đều làm việc trên tồn MTS theo box.',
    steps: [
      {
        id: 'combine',
        title: 'Gom hàng',
        menu: 'DANH SÁCH GOM HÀNG · GOM HÀNG',
        form: 'frmFindCombine → frmCombine',
        summary: 'Gộp nhiều box lẻ cùng mã thành 1 box.',
        actions: [
          'frmFindCombine: chọn các box lẻ cùng ProductID và cùng Remark → lưu MTS_ListCombineSelect.',
          'Quét từng box đã chọn → ghi OutputStock_Wait + History.',
          'frmCombine: quét các box cần gộp (StatusStock = Combine) → xác nhận: xóa box cũ, tạo 1 box mới, in tem.',
          'Có thao tác hủy gom (trả về Issused).',
        ],
        checks: ['Các box phải cùng mã và không vượt giới hạn kg.'],
        writes: ['MTS_ListCombineSelect', 'F2_MTS_OutputStock_Wait', 'F2_MTS_OutputStock_History', 'BoxList'],
      },
      {
        id: 'trans-mto',
        title: 'Chuyển kho MTS → MTO',
        menu: 'CHUYỂN KHO NỘI BỘ',
        form: 'FrmTransMTO → FrmTransMTOSelect → FrmTransOutShelf → FrmTransToStock → FrmConfirmMTOStock',
        summary: 'Bổ sung tồn kho MTO từ tồn MTS.',
        actions: [
          'CHUYỂN KHO MTO: số cần chuyển = MinUse − tồn MTO, giới hạn bởi tồn MTS (master F2_MTO_TRANS_STOCK, theo nhóm PR / MO…).',
          'CHỌN BOX CHUYỂN: chọn box MTS.',
          'LẤY HÀNG RA KHỎI KỆ: quét box → OutputStock_Wait, đánh dấu đã lấy.',
          'XUẤT CHUYỂN KHO: nhập số lượng → trừ tồn MTS, ghi History, in tem.',
          'XÁC NHẬN NHẬP KHO MTO: quét QR rồi quét kệ MTO → cộng tồn MTO, CheckStock = Y.',
        ],
        writes: [
          'F2_MTOConfirmTransStock',
          'F2_MTO_TransferConfirm_Select',
          'F2_MTS_OutputStock_Wait',
          'F2_MTOTransToStockHistory',
          'F2_MTO_ShelfActualStock (+QtyStock)',
        ],
      },
      {
        id: 'inventory',
        title: 'Kiểm kê',
        menu: 'KIỂM KÊ · XÁC NHẬN IN TEM',
        form: 'FrmKiemKe → FrmKiemKePrint',
        summary: 'Đếm thực tế theo box, sửa tồn cho box lệch.',
        actions: [
          'FrmKiemKe: lọc box theo kệ và độ tuổi hàng (1 tuần → 6 tháng) → quét box, nhập số lượng thực tế.',
          'Không khớp → lưu NG.',
          'FrmKiemKePrint: quét box NG → xác nhận → xóa box cũ, tạo box mới với số thực tế, ghi History, in tem.',
        ],
        writes: ['F2_MTS_InventoryStatus', 'F2_MTS_OutputStock_History', 'BoxList'],
      },
      {
        id: 'reprint',
        title: 'In lại tem',
        menu: 'IN LẠI TEM BOXID · IN LẠI TEM MTS · IN LẠI TEM SBS',
        form: 'FrmRePrintBoxID · FrmRePrintMTS · FrmPrintStampSBS',
        summary: 'In lại tem khi tem hỏng / mất.',
        actions: [
          'IN LẠI TEM BOXID: in lại theo BoxID.',
          'IN LẠI TEM MTS: in lại theo F2_MTO_PrintLabel.',
          'IN LẠI TEM SBS: đổi ProductID theo master combine, in tem.',
        ],
        writes: ['F2_MTO_PrintHistory_Stock (tem SBS)', 'BoxList'],
      },
      {
        id: 'borrow',
        title: 'Mượn – trả (đang phát triển)',
        menu: 'MƯỢN HÀNG',
        form: 'FrmBorrow',
        summary: 'Hai chế độ: Mượn-Trả (kệ MUON-QA) và Ứng trước (kệ MUON-FAC).',
        actions: [
          'Bước 1: nhập tên hàng → chọn box theo FIFO + MSNV người mượn + mục đích + hạn trả.',
          'Bước 2: tách box, chuyển số mượn sang kệ mượn; khi trả thì số trả lại về Wating.',
          'Cảnh báo box mượn quá hạn chưa trả.',
        ],
        checks: [
          'Hạn trả ≥ hôm nay.',
          'Bảng F2_MTS_BorrowHistory chưa bật → hiện chỉ chạy chế độ xem trước, chưa ghi DB.',
        ],
      },
    ],
  },
]

// Kệ đích khi Chuyển kệ nội bộ (FrmTransShelf), theo PRODH
export const hfShelfRules = [
  { group: 'FG', shelf: 'FG' },
  { group: 'PG / MG', shelf: 'GU' },
  { group: 'FA..99', shelf: 'MO' },
  { group: 'FA..48', shelf: 'PR' },
  { group: 'Nhóm ghi trong Remark (trừ SBS / HF)', shelf: 'Theo Remark' },
]

export interface HfTable {
  name: string
  warehouse: HfWarehouse
  role: string
  writtenBy: string
}

export const hfTables: HfTable[] = [
  { name: 'F2_MTO_ShelfMaster', warehouse: 'MTO', role: 'Master kệ: mã P / A → ShelfID', writtenBy: '(chỉ đọc)' },
  { name: 'F2_MTO_ShelfActualStock', warehouse: 'MTO', role: 'Tồn theo mã (QtyStock)', writtenBy: 'Nhập kho, Xuất kho, Hủy, Xác nhận nhập kho MTO' },
  { name: 'F2_MTO_InOutStock', warehouse: 'MTO', role: 'Lịch sử nhập / xuất (IN / OUT, Del_Flag)', writtenBy: 'Nhập kho, Xuất kho, Hủy' },
  { name: 'F2_MTO_OrderDelivery', warehouse: 'MTO', role: 'Xác nhận đơn (To PCSTOCK, To FAC)', writtenBy: 'Xác nhận đơn từ PC, Giao xưởng, Xuất bộ Step 2' },
  { name: 'F2_MTO_RequestIssue', warehouse: 'MTO', role: 'Yêu cầu PC issue khi thiếu hàng', writtenBy: 'Xuất kho' },
  { name: 'F2_MTS_BoxShelfControl', warehouse: 'MTS', role: 'Box list đã in (nhập kho), cờ CheckSAP', writtenBy: 'In tem và lên kệ, Tách box, Kiểm kê' },
  { name: 'F2_MTS_ShelfActualStock', warehouse: 'MTS', role: 'Tồn theo box (IDBlock, ShelfID, Qty, Remark, Firsttime)', writtenBy: 'Hầu hết màn MTS' },
  { name: 'F2_MTS_OutputStock_Wait', warehouse: 'MTS', role: 'Box đã chọn xuất, chờ lấy (N → F)', writtenBy: 'Step 1, Gom hàng, Chuyển kho' },
  { name: 'F2_MTS_OutputStock_ShelfWait', warehouse: 'MTS', role: 'Kệ chờ xuất và box đang nằm trên đó', writtenBy: 'Kệ chờ, Step 2' },
  { name: 'F2_MTS_OutputStock_History', warehouse: 'MTS', role: 'Lịch sử xuất (Issued, Combine…), cờ CheckSAP', writtenBy: 'Step 2, Gom hàng, Kiểm kê, Chuyển kho' },
  { name: 'F2_MTS_InventoryStatus', warehouse: 'MTS', role: 'Kết quả kiểm kê và NG', writtenBy: 'Kiểm kê' },
  { name: 'F2_MTOConfirmTransStock', warehouse: 'MTS→MTO', role: 'Kế hoạch chuyển kho', writtenBy: 'Chuyển kho MTO' },
  { name: 'BoxList / PrinterData', warehouse: '—', role: 'Hàng đợi in tem box / tem kệ', writtenBy: 'Mọi màn có in tem' },
]

export const hfNotes = [
  { tone: 'warning' as const, title: 'Kệ "Wating"', text: 'Tên kệ viết sai chính tả nhưng là khóa dùng ở nhiều màn hình. Khi tìm / lọc box chờ lên kệ hãy dùng đúng "Wating"; nếu đổi phải đổi đồng loạt cả app và dữ liệu.' },
  { tone: 'warning' as const, title: 'SAP cập nhật thủ công', text: 'Nhập kho (CheckSAP ở BoxShelfControl) và xuất kho (History Issued) chỉ sang SAP khi người dùng nhập SAP rồi bấm cập nhật N → Y. Dòng còn N = chưa vào SAP.' },
  { tone: 'info' as const, title: 'Menu không dùng', text: '"NHẬP KHO MÃ A***" và "HỦY XUẤT-NHẬP MÃ A***" chưa có xử lý; "XUẤT KHO MTS (STEP 2)" (FrmXuatKhoMTS02) đang ẩn; "NHẬP KHO MTS" là luồng cũ.' },
  { tone: 'info' as const, title: 'Mượn hàng chưa ghi DB', text: 'Màn MƯỢN HÀNG đang phát triển, chỉ chạy chế độ xem trước.' },
]
