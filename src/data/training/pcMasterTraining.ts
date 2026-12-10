import type { PcMasterTraining } from '../../types/pcTraining'

export const pcMasterTraining: PcMasterTraining = {
  overview: 'Khi có hàng mới, PC phối hợp với TE để có tên SPC, trọng lượng và bản vẽ chính thức; sau đó chọn vật liệu, Kcode quy trình và đăng ký Master. Tùy trường hợp, PC tự cập nhật trên Manufa hoặc soạn file 8 worksheet gửi bộ phận Master và IT xử lý.',
  intake: [
    {
      step: 1,
      title: 'PC gửi thông tin cho TE',
      owner: 'PC',
      actions: ['Gửi tên hàng và bản vẽ khách hàng cho bộ phận TE.'],
      checks: ['Yêu cầu TE cung cấp: tên SPC gia công (một số customer như Dayton, PCS), trọng lượng, bản vẽ chính thức.'],
    },
    {
      step: 2,
      title: 'TE kiểm tra và cung cấp thông tin',
      owner: 'TE',
      actions: ['TE kiểm tra và phản hồi tên SPC, trọng lượng, bản vẽ chính thức.'],
    },
    {
      step: 3,
      title: 'PC chọn mã vật liệu và Kcode quy trình',
      owner: 'PC',
      actions: [
        'Dùng Check Data để xem Product, BOM, Process của đơn hàng tương đồng.',
        'Vật liệu: dựa vào bản vẽ TE cung cấp để chọn vật liệu phù hợp.',
        'Quy trình: dựa vào thông tin TE cung cấp và quy trình của đơn hàng tương đồng.',
      ],
    },
  ],
  registrationModes: [
    {
      id: 'manufa',
      title: 'PC tự cập nhật trên Manufa',
      description: 'Dùng chức năng Master Change Name để cập nhật Order Name / SPC Name.',
      steps: [
        'Chọn MTS hoặc MTO, Plant 612K.',
        'MTS chưa có Master: dùng Export Data Filter Excel để lấy format file.',
        'MTO: Paste Order Name vào app Change Name → Change → Download.',
        'Chọn MTS/MTO → Browser → Upload → kiểm tra kết quả.',
      ],
      notes: ['Customer Code — MTS: 999999999; MTO: 0142, SPCK, SPCP.'],
    },
    {
      id: 'it-file',
      title: 'Gửi bộ phận Master và IT xử lý',
      description: 'PC soạn file theo tên SPC Name đã convert, cập nhật đúng format IT cung cấp (8 worksheet).',
      steps: [
        'Điền các worksheet theo thứ tự 1 → 8.',
        'Chỉ điền các ô cần PC nhập; ô cố định hoặc để trống không cần thay đổi.',
        'Gửi file cho bộ phận Master và IT.',
      ],
      notes: ['File hướng dẫn chỉ hiển thị các ô PC cần điền khi đăng ký.'],
    },
  ],
  worksheets: [
    {
      id: 'grb-product',
      name: '1. GRB_PRODUCT_01',
      purpose: 'Thông tin sản phẩm cơ bản.',
      fields: [
        { name: 'MATNR', meaning: 'Mã P*, PS*, H* (đối với hàng special).' },
        { name: 'MAKTX', meaning: 'Tên hàng.' },
        { name: 'MATKL', meaning: 'Mã code bắt buộc theo nhóm hàng.', note: 'VD: Bush Blank – 020; Punch Blank – 010.' },
        { name: 'PRODH', meaning: 'Mã code bắt buộc theo nhóm hàng.', note: 'VD: Bush Blank – PR 5; Punch Blank – PR 2.' },
        { name: 'BRGEW, NTGEW', meaning: 'Trọng lượng tiêu chuẩn của 1 pcs thành phẩm.' },
        { name: 'FERTH', meaning: 'Nhóm hàng.' },
        { name: 'NORMT', meaning: 'Tên hàng cho QA làm hệ thống đo.' },
        { name: 'PRCTR', meaning: 'Code tính lợi nhuận theo từng phân xưởng sản xuất.', note: '614100 Press · 614200 Mold · 614600 Guide (PG) · 614700 Guide (MG).' },
        { name: 'BSTMI', meaning: 'MinLot.' },
        { name: 'BSTMA = MANUFA_LOTQTY', meaning: 'MaxLot.' },
        { name: 'TEXT_CA, TEXT_CS', meaning: 'Điều kiện cắt dư, cộng thêm số lượng cho đơn hàng gốc.' },
      ],
      example: 'P2238891 · SDB20-30-0.5 · 020 · PR 5 · 54.45 · Bush Blank · SDB · 614100 · MinLot 20 · MaxLot 50 · Upsetter2 · Head Annealing',
    },
    {
      id: 'bom-term',
      name: '2. M_REPITM_BOM_TERM_01',
      purpose: 'Liên kết sản phẩm với BOM.',
      fields: [
        { name: 'INNER_CODE', meaning: 'Tên sản phẩm.' },
        { name: 'BOM_ID_YES', meaning: 'Tên BOM của sản phẩm.', note: 'Dạng BOM-<tên sản phẩm>.' },
      ],
      example: 'SDB20-30-0.5 → BOM-SDB20-30-0.5',
    },
    {
      id: 'bom',
      name: '3. M_REPITM_BOM_01',
      purpose: 'Đăng ký BOM.',
      fields: [
        { name: 'BOM_ID', meaning: 'Tên BOM.' },
        { name: 'MAKTX_YES', meaning: 'Tên loại vật liệu đã được PU đăng ký.' },
        { name: 'MATNR_YES', meaning: 'Mã vật liệu đã đăng ký.', note: 'Chọn loại vật liệu theo bản vẽ TE cung cấp.' },
        { name: 'AMOUNT_YES', meaning: 'Số lượng vật liệu cần cho 1 pcs.' },
      ],
      example: 'BOM-SDB20-30-0.5 · STEEL D2(SKD11_GRIND) (0/+0.05)20.1X3000 · M0012010 · 34',
    },
    {
      id: 'proc-term',
      name: '4. M_REPITM_PROC_TERM_01',
      purpose: 'Liên kết sản phẩm với quy trình.',
      fields: [
        { name: 'INNER_CODE', meaning: 'Tên sản phẩm.' },
        { name: 'PROCESS_ID_YES', meaning: 'Tên quy trình áp dụng.' },
      ],
      example: 'SDB20-30-0.5 → MTS_PR_B_NC-BL-Drill_3_250304',
    },
    {
      id: 'repitm-process',
      name: '5. M_REPITM_PROCESS_01',
      purpose: 'Các bước GR của quy trình.',
      fields: [
        { name: 'PROCESS_ID', meaning: 'Tên quy trình.' },
        { name: 'GR, RETURN_YES', meaning: 'Thứ tự bước (10, 20, 30…).' },
      ],
      example: 'MTS_PR_B_NC-BL-Drill_3_250304 · GR 10 → 90',
    },
    {
      id: 'process',
      name: '6. M_PROCESS_01',
      purpose: 'Đăng ký Process — mã và tên từng công đoạn.',
      fields: [
        { name: 'PROCESS_CODE', meaning: 'Mã code từng công đoạn gia công (K*).' },
        { name: 'PROCESS_PRIORITY', meaning: 'Thứ tự công đoạn (10, 20, 30…).' },
        { name: 'PROCESS_NAME', meaning: 'Tên công đoạn gia công.' },
        { name: 'HT, MT, WAITING', meaning: 'Chưa được tài liệu giải thích — điền theo mẫu IT.' },
      ],
      example: 'K99041 Cutting → K99473 Cutting Out → K99484 NC Lathe_B-L_Dril → K99081 H.T. (Vaccume) → K99005 Annealing → K99024 CLG → K99103 Inspection → K99282 Packing → K99472 Final',
    },
    {
      id: 'dtm-model',
      name: '7. DTM_MODEL',
      purpose: 'Thông tin model và trọng lượng.',
      fields: [
        { name: 'MATNR, MAKTX', meaning: 'Mã và tên sản phẩm.' },
        { name: 'BRGEW, NTGEW', meaning: 'Trọng lượng tiêu chuẩn.' },
        { name: 'AESZN', meaning: 'Chưa được tài liệu giải thích — điền theo mẫu IT (ví dụ 50).' },
      ],
      example: 'P2238891 · SDB20-30-0.5 · 54.45 · 54.45 · 50',
    },
    {
      id: 'weight-price',
      name: '8. M_WAIGHT_PRICE',
      purpose: 'Đăng ký Price.',
      fields: [
        { name: 'INNER_CODE', meaning: 'Tên sản phẩm.' },
        { name: 'UNIT_PRICE', meaning: 'Giá bán 1 pcs sản phẩm.', note: 'Do cấp trên cung cấp.' },
      ],
      example: 'SDB20-30-0.5 · 1.88',
    },
  ],
  revise: {
    description: 'Revise Master khi PC cần thay đổi BOM, Process của Master đã đăng ký.',
    notes: ['Điền các thông tin cần revise theo đúng format do IT cung cấp.'],
  },
  importantRules: [
    'Luôn chờ TE xác nhận tên SPC, trọng lượng và bản vẽ chính thức trước khi đăng ký.',
    'Tham chiếu Product/BOM/Process của hàng tương đồng bằng Check Data.',
    'Dùng đúng format 8 worksheet do IT cung cấp, theo SPC Name đã convert.',
    'UNIT_PRICE do cấp trên cung cấp; PC không tự đặt giá.',
  ],
  todoSourceConfirmation: [
    'Ý nghĩa cột HT, MT, WAITING và AESZN chưa được tài liệu giải thích.',
    'Danh sách đầy đủ các trường cần điền khi Revise Master chỉ có trong ảnh slide 69.',
  ],
  sourceSlides: '63–69',
}
