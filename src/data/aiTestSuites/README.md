# Bộ test trợ lý AI (tab AI Logs → Bộ test)

Mỗi file JSON trong thư mục này = 1 **bộ test**, hiện thành 1 tab con trong tab màn hình tương ứng.

```
src/data/aiTestSuites/
  builtinHistory.json       ← nội dung cũ (hash) + câu đã gộp, xem "Sửa câu đã phát hành"
  cost-monitoring/          ← tên thư mục = screenKey (khớp ASSISTANT_SCREENS)
    ai-test-cases-open.json   câu mở, cần LLM trả lời; chấm theo từng gạch đầu dòng của "expected"
    ai-test-cases-extra.json  câu tra cứu / định tuyến
    <bộ khác>.json
  <screenKey khác>/
    ....json
```

## Thêm bộ test mới

1. Chép file JSON (định dạng "Xuất JSON" của tab Bộ test) vào thư mục của màn hình.
2. Chạy lại / build lại web. Lần mở tab Bộ test kế tiếp, các câu **chưa từng nạp** (theo `id`)
   được tự thêm vào và có tab riêng; câu người dùng đã xóa không bị thêm lại
   (dùng menu "Thêm câu mặc định còn thiếu" nếu muốn lấy lại).

## Định dạng

```json
{
  "version": 1,
  "title": "Mở rộng (lượt 4)",   // tùy chọn – tên tab; thiếu thì dùng tên file
  "order": 20,                    // tùy chọn – thứ tự tab (nhỏ trước); thiếu thì theo tên file
  "cases": [
    {
      "id": "ext-01",             // BẮT BUỘC, duy nhất trên toàn bộ các file
      "group": "11. Một ngày cụ thể",
      "question": "Hôm kia MOLD RM chi bao nhiêu?",
      "previous": ["…"],          // tùy chọn – câu nối tiếp: các câu hỏi trước, hỏi lần lượt rồi gửi kèm làm history
      "expected": "…",
      "drawer": null,             // { "div": "PR" | "MO" | "Guide", "cost": "T&SL" | "RM" | "OT" } – chỉ Cost Monitoring
      "maxSec": 3                 // null = không giới hạn
    }
  ]
}
```

- Biến tháng trong `question`, `previous`, `expected`, thay theo tháng đang chọn: `{{month}}` (2026-12), `{{m}}` (12),
  `{{mm}}` (luôn 2 chữ số), `{{lastDay}}`; cộng trừ số tháng: `{{month-1}}`, `{{m+1}}`. Không ghi tháng / ngày / số K$ cố định.
- Câu có `previous` tốn 1 request cho mỗi lượt; thời gian và điểm chỉ tính lượt cuối.
- `screenKey` của từng câu lấy theo tên thư mục (câu có `screenKey` riêng thì giữ).
- Trường `exportedAt`, `runs` (nếu có) bị bỏ qua.
- `id` trùng với file khác → câu sau bị bỏ (có cảnh báo trong console).

## Sửa câu đã phát hành

Lúc mở tab, câu dựng sẵn mà người dùng **chưa sửa** được thay bằng nội dung mới, giữ kết quả, điểm chấm và ghi chú;
câu người dùng đã sửa thì giữ nguyên (`aiTestBuiltinSync.ts`). Trình duyệt lưu hash nội dung đã nạp nên từ bản này
trở đi chỉ cần sửa JSON / `aiTestDefaults.ts`.

- `builtinHistory.json` → `hashes`: hash nội dung các bản phát hành trước 2026-12-23 (lúc trình duyệt chưa lưu hash). Không sửa tay.
- `builtinHistory.json` → `merged`: câu đã gỡ → câu giữ lại, để chuyển kết quả sang. Gỡ thêm câu trùng thì thêm vào đây.
- Không dùng lại `id` của câu đã gỡ.

## Bộ Cơ bản

- Bộ "Cơ bản" (seed-01 … seed-52) nằm trong `src/components/aiLogs/aiTestDefaults.ts`.
