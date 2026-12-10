import type { PcCodePrefix, PcReferenceRow } from '../../types/pcTraining'

export const pcCodePrefixes: PcCodePrefix[] = [
  { prefix: 'LOT', meaning: 'Số LOT SPC/khách hàng. Một LOT chỉ tạo một và chỉ một 41*.', category: 'Đơn hàng', example: '250628-677747, STLN023887NB' },
  { prefix: '41*', meaning: 'Số SAP (VBELN) — đơn hàng gia công.', category: 'Đơn hàng', example: '4104632525' },
  { prefix: '42*', meaning: 'Số SAP (VBELN) — đơn hàng bù Nocom, tạo từ 41* bằng VA01 Create with Reference.', category: 'Đơn hàng' },
  { prefix: '101*', meaning: 'Số PIER (PIER_AUFNR). Một 41* tạo một 101*; PC có thể tạo thêm 101* cho trường hợp bù.', category: 'Đơn hàng', example: '101006871069' },
  { prefix: '52*', meaning: 'Số Manufa (AUFNR). Một 101* tạo một hoặc nhiều 52* khi vượt MaxLot.', category: 'Đơn hàng', example: '520003997698' },
  { prefix: '72*', meaning: 'Số Manufa (AUFNR) — đơn xưởng báo bù.', category: 'Đơn hàng' },
  { prefix: '62*, 82*', meaning: 'Số Manufa xuất hiện trong AUFNR; tài liệu chưa định nghĩa riêng.', category: 'Đơn hàng' },
  { prefix: 'P*, PS*', meaning: 'Mã sản phẩm (MATNR / PHCD / Material).', category: 'Vật liệu / sản phẩm', example: 'P1813845' },
  { prefix: 'H*', meaning: 'Mã bán thành phẩm HF; xuất kho mã H* là cây hàng hoàn chỉnh đã lắp Part.', category: 'Vật liệu / sản phẩm', example: 'H0068182' },
  { prefix: 'M*', meaning: 'Mã vật liệu gia công. Một PO chỉ có một mã M*.', category: 'Vật liệu / sản phẩm', example: 'M0012636' },
  { prefix: 'A*', meaning: 'Tồn kho vật liệu (nhóm Inventory).', category: 'Vật liệu / sản phẩm' },
  { prefix: 'T*', meaning: 'Tồn kho Tool (nhóm Inventory).', category: 'Vật liệu / sản phẩm' },
  { prefix: 'K*', meaning: 'Mã code công đoạn (PROCESS_CODE).', category: 'Quy trình', example: 'K99073 From Stock' },
]

export const pcPrintComments: PcReferenceRow[] = [
  { key: 'Print comment 1', value: 'Tên (thường là tên blank).' },
  { key: 'Print comment 2', value: 'Comment của PC: máy gia công, xuất kho, bù…', note: 'Không có dấu.' },
  { key: 'Print comment 3', value: 'Ngày issue.', note: 'yyyymmdd · tương đồng IssueD.' },
  { key: 'Print comment 4', value: 'ID MNF của blank MTO.' },
  { key: 'Print comment 5', value: 'Ngày hứa với khách hàng.', note: 'yyyymmdd · tương đồng PromiseD.' },
  { key: 'Print comment 6', value: 'Ngày xưởng phải hoàn thành, tính theo LT sản xuất.', note: 'yyyymmdd.' },
]

export const pcResultColors: Array<PcReferenceRow & { tone: 'success' | 'warning' | 'error' }> = [
  { key: 'Xanh', value: 'Tạo / cập nhật đơn hàng thành công.', tone: 'success' },
  { key: 'Vàng', value: 'Cảnh báo (ngày quá khứ, ngày kết thúc rơi vào Chủ nhật/ngày lễ) — vẫn tạo được đơn.', tone: 'warning' },
  { key: 'Hồng / Đỏ', value: 'Lỗi — không tạo được đơn, phải kiểm tra lại dữ liệu (ví dụ trong tài liệu: sai format ngày CAUFVD-GLTRP).', tone: 'error' },
]

export const pcDateFormats: PcReferenceRow[] = [
  { key: 'yyyymmdd', value: 'Print comment 3/5/6, input tool Malsy CO01/CO08, ShippingDate_Change.', note: 'VD: 20250818' },
  { key: 'yyyy.mm.dd', value: 'Start / End trên SAP CO08 khi tạo PIER bù Nocom.', note: 'VD: 2025.08.18' },
]

export const pcStockOutProcess: PcReferenceRow[] = [
  { key: 'K99073', value: 'From Stock' },
  { key: 'K*', value: 'Quy trình gia công / lắp ráp (nếu có)' },
  { key: 'K99103', value: 'Inspection' },
  { key: 'K99282', value: 'Packing' },
  { key: 'K99472', value: 'Final' },
]

export const pcShipByRules: PcReferenceRow[] = [
  { key: 'OCEAN', value: 'Đường biển (SEA).', note: 'Kết quả thành công: Updated record.' },
  { key: 'AIR', value: 'Đường hàng không.', note: 'Kết quả thành công: Updated record.' },
  { key: 'EXP', value: 'Express — đường hàng không.', note: 'OCEAN → EXP phải đổi AIR trước. Tài liệu ghi kết quả “D column is not correct!”.' },
]

export const pcMiscCodes: PcReferenceRow[] = [
  { key: 'Plant 612K', value: 'Nhà máy KVH.' },
  { key: 'ItCa ZAN / ZLN', value: 'ZAN: đơn bình thường · ZLN: Nocom.' },
  { key: 'PRCTR', value: '614100 Press · 614200 Mold · 614600 Guide (PG) · 614700 Guide (MG).' },
  { key: 'PRODH', value: 'PR: Press · MO: Mold · PG, MG: Guide.' },
  { key: 'Customer Code', value: 'MTS: 999999999 · MTO: 0142, SPCK, SPCP.' },
  { key: 'ProductionD', value: 'Lead time tiêu chuẩn 7 ngày kể từ IssueD; dòng hàng đặc biệt có LT khác.' },
  { key: 'TEXT_CA', value: 'Hàng size 13, 16 gia công máy Upsetter 2 (Press) phải là số chẵn.' },
  { key: 'Deadstock', value: 'HF tồn 2 năm, RM tồn 3 năm.' },
  { key: 'PrintCommentInput', value: 'Tối đa 150 số MNF mỗi lần.' },
  { key: 'Update Process_GS1', value: 'Tối đa 18 công đoạn; vượt quá thì bổ sung trên Process BOM Edit.' },
]
