import type { PcAgreementTraining } from '../../types/pcTraining'

export const pcAgreementTraining: PcAgreementTraining = {
  overview: 'Agreement là hợp đồng PC soạn khi cần gửi hàng thay thế, nhận lại hàng NG, thanh toán bù tiền hàng NG hoặc gửi hàng mẫu cho khách hàng. Hợp đồng phải được khách hàng ký, đóng mộc đỏ và bàn giao bản gốc cho Logistics.',
  types: [
    {
      id: 'nocom',
      name: 'Hợp đồng Nocom',
      purpose: 'Gửi lại sản phẩm tốt cho khách hàng, thay thế hàng NG đã gói defect trước đó.',
      requiresDisposalCertificate: true,
      notes: ['Đính kèm Certificate of Disposal khi gửi hợp đồng cho khách hàng và trình sếp SPC ký.'],
    },
    {
      id: 'returned-goods',
      name: 'Hợp đồng Returned Goods',
      purpose: 'Gửi sản phẩm tốt thay thế hàng NG đã gửi trước đó; đồng thời khách gửi lại số hàng NG về SPC.',
      requiresDisposalCertificate: false,
      notes: ['Thường xử lý cho các vụ Claim để điều tra nguyên nhân.'],
    },
    {
      id: 'credit-note',
      name: 'Hợp đồng Credit Note',
      purpose: 'Thanh toán tiền hàng tương ứng với số tiền của hàng NG đã gói defect và xuất cho khách hàng.',
      requiresDisposalCertificate: true,
      notes: ['Đính kèm Certificate of Disposal khi gửi hợp đồng cho khách hàng và trình sếp SPC ký.'],
    },
    {
      id: 'sample-goods',
      name: 'Hợp đồng Sample Goods',
      purpose: 'Gửi hàng mẫu SPC đã sản xuất cho khách hàng.',
      requiresDisposalCertificate: false,
      notes: [],
    },
  ],
  workflow: [
    {
      step: 1,
      title: 'Soạn thông tin đơn hàng cần làm hợp đồng',
      tool: 'Check Data (PO_WIP, SALE)',
      actions: [
        'Lấy số LOT, check PO_WIP để lấy thông tin đơn hàng cần làm hợp đồng.',
        'Tìm invoice có chứa LOT hàng trong mail của Logistics, hoặc check SALE trong tool Check Data.',
        'Tìm mẫu hợp đồng tương ứng trong thư mục Agreement hoặc mail của PC có tiêu đề “Agreement…”.',
      ],
      tips: ['Chọn hợp đồng cũ cùng Customer để không phải cập nhật lại địa chỉ khách hàng.'],
    },
    {
      step: 2,
      title: 'Soạn Certificate of Disposal (nếu có)',
      condition: 'Chỉ áp dụng cho Nocom và Credit Note.',
      actions: [
        'Kiểm tra địa chỉ của SPC và khách hàng.',
        'Cập nhật nội dung đơn hàng NG yêu cầu khách hủy hàng.',
        'Kiểm tra người đại diện của khách hàng.',
      ],
    },
    {
      step: 3,
      title: 'Soạn thảo hợp đồng',
      actions: [
        'Chỉnh sửa tên hợp đồng và ngày xuất.',
        'Kiểm tra người đại diện và địa chỉ của SPC và khách hàng.',
        'Cập nhật nội dung đơn hàng.',
        'Cập nhật ngày hết hạn hợp đồng và ngày xuất hàng (nếu có).',
      ],
      tips: ['Tên hợp đồng: No.PR2-SPC-<Cus> <Ngày làm hợp đồng>-<Số điều chỉnh>. Số điều chỉnh chỉ thêm khi đã có hợp đồng trùng Customer và ngày.'],
    },
    {
      step: 4,
      title: 'Gửi hợp đồng cho khách',
      actions: ['Gửi hợp đồng cho khách hàng trước ít nhất 4 ngày so với ngày xuất hàng.'],
    },
    {
      step: 5,
      title: 'Trình ký và gửi bản gốc cho Logistics',
      actions: ['Trình ký hợp đồng.', 'Gửi bản gốc hợp đồng cho Logistics.'],
      warnings: ['Hợp đồng bắt buộc phải có chữ ký và mộc đỏ của công ty khách hàng.'],
    },
  ],
  namingExample: 'Ví dụ trong tài liệu: hợp đồng Nocom SSH 14-July.',
  importantRules: [
    'Nocom và Credit Note bắt buộc đính kèm Certificate of Disposal.',
    'Gửi hợp đồng cho khách trước ít nhất 4 ngày xuất hàng.',
    'Hợp đồng phải có chữ ký và mộc đỏ của công ty khách hàng trước khi gửi bản gốc cho Logistics.',
    'Ưu tiên dùng lại hợp đồng cũ cùng Customer để tránh sai địa chỉ và người đại diện.',
  ],
  sourceSlides: '58–62',
}
