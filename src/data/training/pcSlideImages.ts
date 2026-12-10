// Ảnh minh họa = slide gốc của "Tài liệu đào tạo - KVH PC Final.pptx" (xuất bằng PowerPoint, lưu ở public/training/pc).
// Chú thích lấy từ tiêu đề trên chính slide. Slide bìa / mục lục chương không xuất.
// Cập nhật tài liệu / thêm-bớt slide ở dưới → chạy `npm run export:pc-slides` (scripts/pc-training/export-slides.ps1)
// để xuất lại slide-NN.webp (1280px) + slide-NN-thumb.webp (400px); file của slide đã bỏ sẽ bị xóa.

export interface PcSlideImage {
  slide: number
  caption: string
}

const base = `${import.meta.env.BASE_URL}training/pc`
const pad = (slide: number) => String(slide).padStart(2, '0')

export const slideImageUrl = (slide: number) => `${base}/slide-${pad(slide)}.webp`
export const slideThumbUrl = (slide: number) => `${base}/slide-${pad(slide)}-thumb.webp`

export const pcSlideImages: Record<string, PcSlideImage[]> = {
  foundations: [
    { slide: 4, caption: 'Thuật ngữ cơ bản: BP, FC, Master…' },
    { slide: 5, caption: 'Thuật ngữ cơ bản: Capacity, Output…' },
    { slide: 6, caption: 'Flow diagram: LOT → 41* → 101* → 52*' },
    { slide: 7, caption: 'Mr.ReFINE! — giao diện đăng nhập, up đơn hàng' },
    { slide: 8, caption: 'SAP — Enterprise Resource Planning' },
    { slide: 9, caption: 'Hệ thống Manufa — mục đích, danh sách chức năng' },
    { slide: 10, caption: 'Manufa 1 · Manufacturing Instructions Print' },
    { slide: 11, caption: 'Manufa 2 · Split/Merge Instructions' },
    { slide: 12, caption: 'Manufa 3 · Process BOM Edit' },
    { slide: 13, caption: 'Manufa 4 · PrintCommentInput' },
    { slide: 14, caption: 'Manufa 5 · Master Change Name' },
    { slide: 15, caption: 'Manufa 6 · Convert Order Name to SPC Name' },
    { slide: 16, caption: 'Manufa 7 · Daily Report' },
    { slide: 17, caption: 'Phần mềm SQL / Access' },
    { slide: 18, caption: 'Phần mềm Excel' },
  ],
  'pc-tools': [
    { slide: 20, caption: 'Check data — mục đích, các dataset' },
    { slide: 21, caption: 'Check data PO_WIP' },
    { slide: 22, caption: 'Check data SALE' },
    { slide: 23, caption: 'Check data BOM' },
    { slide: 24, caption: 'Check data SEND_ORDER' },
    { slide: 25, caption: 'Check data PRODUCT' },
    { slide: 26, caption: 'Malsy_CO08 — tạo đơn Finish Good' },
    { slide: 27, caption: 'MALSY_CO01 — tạo đơn Half Finish' },
    { slide: 28, caption: 'bi_macro_ShippingDate_Change — đổi ExportD' },
    { slide: 29, caption: 'IT_2005 UpdateTransport — đổi ShipBy' },
    { slide: 30, caption: 'Malsy ChangeComponents — đổi BOM' },
    { slide: 31, caption: 'Đổi quy trình của đơn hàng' },
  ],
  'upload-orders': [
    { slide: 33, caption: 'Quy trình đơn hàng Auto và Manual' },
    { slide: 34, caption: 'Customer nhóm Auto / Manual' },
    { slide: 35, caption: 'Manual 1–2 · Nhận email, chọn format' },
    { slide: 36, caption: 'Manual 3 · Convert Order Name To SPC Name' },
    { slide: 37, caption: 'Manual · Upload & kiểm tra trên Mr.ReFINE!' },
  ],
  'issue-orders': [
    { slide: 39, caption: 'PO Planning 1 · Worksheet Input' },
    { slide: 40, caption: 'PO Planning 3 · Worksheet Sale Date + SAP' },
    { slide: 41, caption: 'PO Planning 4 · Worksheet Change M + Tool' },
  ],
  'export-list': [
    { slide: 43, caption: 'Export List — định nghĩa, mục đích' },
    { slide: 44, caption: 'Tool Export List — flow' },
    { slide: 45, caption: 'Tool Export List — thao tác (1)' },
    { slide: 46, caption: 'Tool Export List — thao tác (2)' },
  ],
  'stock-replacement': [
    { slide: 48, caption: 'Tách đơn, vừa xuất kho vừa gia công (1)' },
    { slide: 49, caption: 'Tách đơn, vừa xuất kho vừa gia công (2)' },
    { slide: 50, caption: 'Quy trình xuất kho K99073 → K*' },
    { slide: 51, caption: 'Nhập kho' },
    { slide: 52, caption: 'Worksheet PO_Bu · Combine 520' },
    { slide: 53, caption: 'Worksheet Cancel 720 · Up Comment 520' },
    { slide: 54, caption: 'Worksheet Process XK · BOM XK' },
    { slide: 55, caption: 'Process BOM Edit · PrintCommentInput' },
    { slide: 56, caption: 'Bù Nocom 1 · Tạo số SAP 42* (VA01)' },
    { slide: 57, caption: 'Bù Nocom 2 · Tạo số PIER 101* (CO08)' },
  ],
  agreement: [
    { slide: 59, caption: 'Phân loại hợp đồng' },
    { slide: 60, caption: 'B1–B2 · Lấy thông tin đơn, tìm invoice' },
    { slide: 61, caption: '3 · Soạn thảo hợp đồng' },
    { slide: 62, caption: '4 · Gửi hợp đồng cho khách' },
  ],
  'master-data': [
    { slide: 64, caption: '1 · PC gửi tên hàng, bản vẽ cho TE' },
    { slide: 65, caption: 'Đăng ký master — Master Change Name (MTS/MTO)' },
    { slide: 66, caption: 'Soạn file 8 worksheet gửi Master / IT' },
    { slide: 67, caption: 'Đăng ký master — BOM, PROCESS' },
    { slide: 68, caption: 'Đăng ký master — MATNR, MAKTX…' },
    { slide: 69, caption: 'Revise master' },
  ],
}
