# KVH Production Control (backlog-react-web)

Web nội bộ quản lý sản xuất / kế hoạch của KVH: backlog đơn hàng, xác nhận công đoạn (Fac Confirm), tổng hợp ODBF, lịch xuất hàng, giám sát an toàn máy (HSE) và công cụ dựng bản đồ vị trí máy (Machine Locator).

Frontend thuần (SPA). Dữ liệu và đăng nhập đi qua backend `backlog-be` (repo riêng).

## Mục lục

- [Tổng quan chức năng](#tổng-quan-chức-năng)
- [Chi tiết từng chức năng](#chi-tiết-từng-chức-năng)
- [Công nghệ](#công-nghệ) · [Bắt đầu](#bắt-đầu) · [Cấu hình môi trường](#cấu-hình-môi-trường)
- [Đăng nhập & phân quyền](#đăng-nhập--phân-quyền) · [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Script Machine Locator](#script-machine-locator) · [Script ảnh slide PC Training](#script-ảnh-slide-pc-training) · [Build & triển khai](#build--triển-khai)
- [Lịch sử thay đổi](#lịch-sử-thay-đổi)

---

## Tổng quan chức năng

| Route | Chức năng | Role | Trạng thái |
| --- | --- | --- | --- |
| `/login` | [Đăng nhập / đăng ký](#1-đăng-nhập--đăng-ký) | — | Hoạt động |
| `/backlog` | [Backlog Details](#2-backlog-details) | PC | Hoạt động |
| `/fac-confirm` | [Delivery Confirm (Fac Confirm)](#3-delivery-confirm-fac-confirm) | PC, PRO | Hoạt động |
| `/odbf` | [ODBF Summary](#4-odbf-summary) | PC, PRO | Hoạt động |
| `/shipping-schedule` | [Shipment Fulfillment](#5-shipment-fulfillment) | PC, PRO | Chạy được, menu đang khoá |
| `/remain-po-control` | [Remain PO Control](#6-remain-po-control) | PC | Hoạt động (iframe) |
| `/monitoring/machine` | [Machine Monitoring – Safety (HSE)](#7-machine-monitoring--safety-hse) | Mọi user | Hoạt động |
| `/settings/machine-locator` | [Machine Locator](#8-machine-locator) | Xem: mọi user · Sửa: ADMIN | Hoạt động |
| `/user-home` | [User Home](#9-user-home) | Mọi user (trang mặc định sau đăng nhập) | Hoạt động |
| `/pc-training` | [PC Training](#10-pc-training) | Mọi user | Chạy được, ẩn khỏi menu |
| `/cost-monitoring` | [Cost Monitoring](#11-cost-monitoring) | Mọi user | Hoạt động |
| `/settings/admin` (cũ: `/settings/ai-logs`, tự chuyển) | [Admin](#12-ai-logs) (Trợ lý AI + Phân quyền) | ADMIN | Hoạt động |
| `/utility-evn-compare` | [Utility · EVN Compare](#13-utility--evn-compare) | ADMIN | Hoạt động |
| `/settings/pdf2cad` | [PDF → CAD](#14-pdf-to-cad) | ADMIN | Hoạt động (proxy backlog-be → server pdf2cad) |
| `/sph`, `/asakai`, `/bosb`, `/deadstock`, `/pl`, `/kpi`, `/ot`, `/packing-list`, `/export-list`, `/sales-status` | Trang giữ chỗ | — | Chưa làm |

`ADMIN` vào được mọi màn hình. Route cũ `/machine-locator` và `/machine-monitor` tự chuyển sang route mới (giữ nguyên query và `#hash`).

### Giao diện chung

- **Sidebar trái** chia nhóm PRODUCTION / PLANNING / MANAGEMENT / MONITORING / SETTING.
  - Menu tự lọc theo role của người đăng nhập.
  - Mục đang phát triển gắn nhãn *Developing*, mục chưa làm gắn nhãn *Chưa làm*; cả hai không bấm được.
  - Biểu tượng cạnh từng mục cho biết màn hình chỉ để xem (*View*) hay có nhập liệu (*Input*).
  - Sidebar thu gọn được thành dạng chỉ còn icon.
- **Chế độ sáng / tối** đổi trong menu cài đặt ở chân sidebar và được ghi nhớ.
  - Chế độ tối: control gốc của trình duyệt (lịch của ô ngày, thanh cuộn, dropdown) cũng chuyển tối.
  - Chữ màu trạng thái (trễ hạn, sắp tới hạn, chip Status của Backlog, nút trên toast) đủ tương phản ≥ 4.5:1 ở cả hai chế độ.
- **Đăng xuất** ở chân sidebar, có hộp thoại xác nhận.
- **Phím tắt** (bấm `?` hoặc menu cài đặt → *Phím tắt* để xem danh sách):
  - `/` vào ô tìm kiếm của trang (Backlog, Fac Confirm, AI Logs, Machine Monitor, Machine Locator). Trang không có ô tìm thì mở hộp tìm trang.
  - `R` làm mới dữ liệu trang, giống bấm nút ⟳. Fac Confirm còn ô sửa chưa lưu thì không làm mới, chỉ hiện cảnh báo.
  - `Ctrl+K` tìm và mở trang, `Ctrl+B` thu gọn sidebar (đã có từ trước).
  - Không chạy khi đang gõ trong ô nhập, đang thao tác trong bảng (DataGrid gõ chữ là sửa ô) hoặc đang mở hộp thoại / menu.
  - **Người dùng biết phím tắt bằng cách nào** (không cần đọc tài liệu):
    - Rê chuột lên nút ⟳: tooltip có ô phím `R`. Rê chuột lên ô tìm: gợi ý *"Bấm / để vào ô tìm nhanh"*.
    - Lần đầu vào app sau khi có phím tắt (8 giây sau khi màn chấm công cuộn lên): toast *"Mới: có phím tắt… Bấm ? để xem danh sách"*, kèm nút *Xem phím tắt*.
    - Bấm nút ⟳ bằng chuột lần thứ 2 trong phiên: toast *"Mẹo: bấm R để làm mới"*. Bấm chuột vào ô tìm lần thứ 2: *"Mẹo: bấm / …"*.
    - Mỗi mẹo hiện tối đa 1 lần cho mỗi người (nhớ theo mã nhân viên), mỗi phiên tối đa 1 mẹo. Người dùng đã tự dùng phím đó thì không nhắc.
    - Menu cài đặt ở chân sidebar có dòng *Phím tắt*.
- **Trạng thái tải / trống / lỗi** giống nhau ở mọi trang:
  - Tải dưới 300 ms thì không hiện gì.
  - Tải lần đầu hiện **skeleton** theo hình dạng nội dung (bảng, heatmap, lưới chart, thẻ KPI, bản đồ).
  - Tải lại khi đã có dữ liệu thì chỉ quay icon ⟳ trên header, dữ liệu cũ vẫn hiện.
  - Lỗi khi chưa có dữ liệu: cảnh lỗi kèm nút *Thử lại*. Lỗi khi còn dữ liệu cũ: thanh báo lỗi phía trên nội dung.
  - Không có dữ liệu: luôn có nút hành động, là *Xóa bộ lọc* khi đang lọc, còn lại là *Làm mới*.
- **Thanh bộ lọc** giống nhau ở Backlog, Fac Confirm, Shipment, AI Logs:
  - Bên phải có nhãn *"Đang lọc: N"* và nút *Xóa bộ lọc*.
  - Riêng **Fac Confirm** dùng kiểu gọn để giữ bố cục cũ (thanh này đã chật vì dải thẻ công đoạn):
    - Không lọc gì thì không hiện nút nào.
    - Đang lọc thì chỉ hiện 1 nút icon nhỏ có kèm số bộ lọc. Rê chuột vào hiện *"Xóa bộ lọc (N)"*.
  - "Đang lọc" chỉ đếm bộ lọc thu hẹp dữ liệu (ô tìm, loại hàng, trạng thái, lọc cột…). Phạm vi xem như Division, ngày xuất, công đoạn không tính và được giữ nguyên khi xóa.
  - Ô tìm chỉ lọc sau khi ngừng gõ 300–400 ms. Ô tìm tự co lại khi thanh chật.
- **Bộ lọc nằm trên URL** (Backlog, Fac Confirm, Shipment, AI Logs, EVN, Cost Monitoring), ví dụ `/fac-confirm?div=PR&expD=2026-11-19&procGrp=Rough&heat=DC53`:
  - Copy link gửi đồng nghiệp là mở đúng màn hình đang xem. Bấm F5 không mất bộ lọc.
  - Giá trị mặc định không ghi lên link cho gọn (vd Heat Type = All). Riêng Division / ngày / công đoạn (Fac Confirm) và tháng / phạm vi (EVN) luôn có trên link.
  - Lọc theo cột kiểu Excel và ô Summary của Backlog chưa đưa lên URL.
  - **Link cũ, dữ liệu không còn** (vd PO đã xoá):
    - Bảng hiện *"Không tìm thấy kết quả phù hợp"*, ghi rõ bộ lọc không khớp, kèm nút *Xóa bộ lọc*.
    - Fac Confirm có thêm nút *Về hôm nay* khi Export Date khác hôm nay.
  - **Bộ lọc sai trong link** (vd `?expD=2026-13-45`, `?div=XX`): bỏ qua giá trị đó, dùng mặc định, và hiện toast cảnh báo kèm tham số bị bỏ.
    - Khoảng ngày ngược hoặc quá dài (AI Logs, Shipment) thì lặng lẽ về khoảng mặc định.
    - Giá trị ô chọn không còn trong danh sách (vd Status cũ) vẫn hiện trong ô chọn để người dùng thấy và bỏ được.
- **Thông báo (toast)** sau khi lưu / nhập file / xuất file hiện ở giữa đáy màn hình, cùng một kiểu trên mọi trang:
  - Thành công tự đóng sau 4 giây, cảnh báo sau 6 giây, lỗi sau 8 giây. Rê chuột vào toast thì tạm dừng đếm giờ.
  - Lỗi có thêm dòng lý do từ server.
  - Xuất file hiện tiến trình *"Đang xuất… 45%"*, xong thì đổi thành *"Đã xuất <tên file>"* hoặc *"Xuất file thất bại"*.

### Lưới dữ liệu kiểu Excel (dùng ở Backlog, Fac Confirm, Shipment)

- **Menu tiêu đề cột** có *Sort A→Z / Z→A* và *Filter…*.
- **Lọc theo danh sách giá trị:** lấy từ server, có ô tìm, *(Select All)* và *(Blanks)*. Cột ngày lọc theo dạng cây năm → tháng → ngày.
- **Lọc theo điều kiện**, tuỳ kiểu cột:
  - Text: Equals, Contains, Begins With, Is Empty…
  - Number: =, ≠, >, ≥, <, ≤
  - Date: Equals / Before / After
- **Ghi nhớ cấu hình** riêng cho từng bảng trên trình duyệt: thứ tự cột, cột ẩn/hiện, độ rộng cột, số dòng mỗi trang.
- **Mật độ dòng** *gọn / vừa / thoáng* (nút *Mật độ* trên thanh công cụ của bảng). Nhớ theo **từng người đăng nhập**, nên máy dùng chung ở xưởng mỗi người giữ lựa chọn riêng.
- **Ghim cột** khi cuộn ngang (Backlog, Fac Confirm): **chỉ khi người dùng chọn**, bằng mục *Ghim cột* ở menu tiêu đề cột (vd ghim Aufnr). Mặc định không ghim gì nên thứ tự cột giữ như cũ. Cột ghim được đưa lên đầu bảng.
- **Tô màu theo hạn**, cùng một quy tắc cho mọi bảng và Backlog Summary:
  - Chưa xong mà ngày xuất là hôm nay hoặc đã qua: **đỏ**.
  - Ngày xuất trong 2 ngày tới: **cam**.
- **Số và ngày** dùng chữ số cùng độ rộng (tabular-nums). Cột số canh phải.

---

## Chi tiết từng chức năng

### 1. Đăng nhập / đăng ký

Đăng nhập bằng **mã nhân viên (MSNV) + mật khẩu**, dùng chung tài khoản S-Patrol.

- Có nút hiện/ẩn mật khẩu và cảnh báo khi đang bật **Caps Lock**.
- **Remember me**: khi bật, phiên được giữ cả sau khi đóng trình duyệt. Khi tắt, phiên mất khi đóng tab.
- Đăng nhập xong vào **Trang chủ** (`/user-home`) với mọi role. Nếu đã đăng nhập sẵn thì trang tự chuyển luôn.
- **Mở link khi chưa đăng nhập** (vd `/backlog?q=4200002732`): trang chuyển sang đăng nhập; đăng nhập xong thì quay lại đúng link đó, giữ nguyên bộ lọc và `#hash`. Nếu tài khoản không có quyền với trang đó thì về trang chủ. Chỉ nhận đường dẫn nội bộ, không chuyển hướng ra site ngoài.
- **Đăng ký**: nhập MSNV và mật khẩu hai lần. Đăng ký xong, trang quay về form đăng nhập với MSNV đã điền sẵn.
- Ảnh nền tự đổi **ngày / đêm** theo giờ máy (6h–17h là ban ngày).

API: `POST /api/production-control/auth/login`, `POST /api/production-control/auth/register`

### 2. Backlog Details

Theo dõi **trạng thái sản xuất, công đoạn hiện tại và tiến độ giao hàng** của từng PO. Màn hình chỉ để xem.

- **Bảng Backlog Summary** (đầu trang): mỗi dòng là một Status, mỗi cột là một ngày xuất. Mỗi ô ghi số PO và số Pcs.
  - Ô **tô đỏ**: PO chưa FINISHED mà ngày xuất đã tới hoặc đã qua. Quy tắc này dùng chung với bảng chi tiết (`theme/statusTones.ts`).
  - Cột **hôm nay** được làm nổi và bảng tự cuộn tới cột đó.
  - Bấm **tên Status** để lọc bảng chi tiết theo Status đó. Bấm **một ô** để lọc theo Status + ngày xuất của ô.
  - Bảng summary thu gọn được.
- **Thanh lọc** (thanh lọc dùng chung):
  - Ô tìm theo sales order / global code / product. Chỉ lọc sau khi ngừng gõ 300 ms.
  - Các dropdown Status, Division, Process, Ship By (có lựa chọn *(Blank)*) và Production Date.
  - Lựa chọn trong dropdown tự thu hẹp theo các bộ lọc khác đang áp dụng.
  - Bên phải có *"Đang lọc: N"* và nút *Xóa bộ lọc*. Nút này xóa cả ô lọc, lọc theo cột và ô Summary đang chọn.
  - Bộ lọc đang bật hiện thành **chip** ở hàng dưới; bấm × để bỏ từng chip.
- **Link chia sẻ**: `/backlog?q=…&status=…&div=…&process=…&shipBy=…&prodD=YYYY-MM-DD`. Ô trống không ghi lên link. Lọc theo cột và ô Summary chưa lên link.
- **Bảng chi tiết**: 43 cột, lọc kiểu Excel từng cột. Phân trang và sắp xếp chạy phía server (20 / 50 / 100 dòng mỗi trang).
  - Thanh công cụ có nút *Mật độ* (gọn / vừa / thoáng) và *Columns* (ẩn / hiện cột).
  - Ghim cột bằng menu tiêu đề cột → *Ghim cột*.
  - Cột **Export Date**: đỏ khi trễ hạn (hôm nay hoặc đã qua), cam khi còn ≤ 2 ngày, áp cho PO chưa FINISHED.
  - Tải lần đầu hiện skeleton. Bảng trống vì bộ lọc thì hiện *"Không tìm thấy kết quả phù hợp"*, kèm mô tả bộ lọc và nút *Xóa bộ lọc*.
- **Export Excel**: xuất đúng các cột đang hiện, theo thứ tự cột, bộ lọc và sắp xếp hiện tại. Có toast tiến trình *"Đang xuất… N%"*, xong thì báo tên file; lỗi thì hiện toast kèm lý do.
- **Refresh**: tải lại bảng và summary. Đầu trang hiện thời điểm cập nhật gần nhất.

API: `POST /api/backlogs/search`, `/summary/status`, `/filter-options`, `/export/excel`

### 3. Delivery Confirm (Fac Confirm)

Xác nhận **thời gian hoàn thành công đoạn Rough / Heat / Fine** của các PO theo ngày xuất hàng.

**Chọn dữ liệu**

- **Division**: PRESS, PRESS Retainer, MOLD, GUIDE.
- **Export Date**: mặc định là hôm nay.
- **Loại hàng**: Tất cả / Sale / Stock.
- **Heat Type**, thay đổi theo Division:
  - PRESS / PRESS Retainer: All / Normal / DC53 / TD
  - GUIDE: All / Normal / Molypden
  - MOLD: chỉ All
- **Ô tìm kiếm**: chỉ lọc sau khi ngừng gõ 300 ms.
- Division và công đoạn đang chọn được ghi nhớ cho lần sau.
- **Xóa bộ lọc** (nút icon nhỏ, chỉ hiện khi đang lọc): xóa ô tìm, loại hàng, Heat Type và lọc theo cột. Division, ngày xuất và công đoạn giữ nguyên.
- **Link chia sẻ**: `/fac-confirm?div=PR&expD=2026-11-19&procGrp=Rough[&classify=Sale][&heat=DC53][&q=…]`.
  - `div`, `expD`, `procGrp` luôn có trên link, nên người nhận mở đúng màn hình, không phụ thuộc Division họ chọn lần trước.
  - Mở link thì Division / công đoạn của link cũng được ghi nhớ như khi chọn tay.

**Thẻ công đoạn Rough / Heat / Fine**: mỗi thẻ cho thấy số PO và Pcs cần xác nhận, số đã xác nhận, % tiến độ và dấu hoàn thành. Bấm vào thẻ để chuyển công đoạn.

**Thống kê N ngày** (panel thu gọn được):

- Chọn công đoạn, đơn vị PO hoặc Pcs, khoảng 7 / 14 / 30 ngày.
- Tính theo Export Date hoặc theo ngày xác nhận.
- Hiện số tổng và ngày còn tồn nhiều nhất. Xem được dạng biểu đồ hoặc bảng.
- Bấm vào một ngày để đặt Export Date của trang về ngày đó.

**Nhập liệu trực tiếp trên bảng**

Mỗi công đoạn chỉ sửa được cột của mình:

| Công đoạn | Cột được nhập |
| --- | --- |
| Rough | To Drill, To Heat |
| Rough (hàng không qua nhiệt luyện) | To Drill, To CLG (To Heat bị khoá) |
| Heat | To CLG |
| Fine | To PK |

- **Nhấp đúp** vào ô để mở bộ chọn ngày giờ (`DD/MM/YYYY HH:mm`). **Delete / Backspace** xoá giá trị.
- **Kéo góc ô** (fill handle) để chép giá trị sang các ô liền kề, theo chiều dọc hoặc ngang.
- Màu ô:
  - Ô nhập được mang màu của công đoạn.
  - Ô chưa lưu có viền đánh dấu.
  - Ô bị khoá có nền sọc. Ô bị khoá khi dữ liệu đã có sẵn từ Backlog.
- **Kiểm tra khi nhập**:
  - Không được chọn thời điểm đã qua.
  - Hàng **DC53**: To CLG phải ≥ Heat Start + 5 ngày.
  - Hàng **TD**: To CLG phải ≥ Heat Start + 2 ngày.
- **Lưu**:
  - *Confirm Changes (n)* lưu toàn bộ, kèm MSNV người xác nhận. *Cancel Changes* huỷ toàn bộ.
  - Lưu xong hiện toast *"Đã lưu N ô"*. Lỗi nhập hoặc lỗi lưu hiện toast cảnh báo / lỗi, các thay đổi chưa lưu vẫn được giữ.
  - **Đã xác nhận thì không hoàn tác.** Muốn bỏ thay đổi thì dùng *Cancel Changes* trước khi lưu. Backend cũng không nhận giá trị rỗng và không có API xoá xác nhận.
  - Nếu đổi công đoạn khi còn thay đổi chưa lưu, trang hỏi: *Lưu ngay / Bỏ thay đổi / Ở lại*.

**Khác**

- Bảng có 18 cột lọc kiểu Excel. Thanh công cụ có nút *Mật độ* (gọn / vừa / thoáng, nhớ theo người dùng) và *Cột*. Ghim cột bằng menu tiêu đề cột.
- **Export Excel** xuất toàn bộ dữ liệu theo bộ lọc, có toast tiến trình / xong / lỗi. **Refresh** tải lại bảng và thống kê.
- Khi tải lỗi, trang có nút *Thử lại* và dữ liệu cũ vẫn giữ trên bảng.
- **Bảng trống**:
  - Đang có bộ lọc: hiện *"Không tìm thấy kết quả phù hợp"*, kèm mô tả bộ lọc và nút *Xóa bộ lọc*.
  - Không có bộ lọc: hiện *"Không có dữ liệu cần xác nhận"*.
  - Cả hai trường hợp có thêm nút **Về hôm nay** khi Export Date khác hôm nay (vd mở link cũ).
- **Hướng dẫn 12 bước** tự mở ở lần đầu vào trang. Mở lại bằng nút `?`.

API: `GET /api/fac-confirm`, `POST /api/fac-confirm/search`, `/process-groups`, `/filter-options`, `/confirmed-processes`, `GET /daily-summary`, `PATCH /process-times`, `POST /export/excel`

### 4. ODBF Summary

Theo dõi **tỷ lệ PO giao đúng hạn / trễ hạn theo nhóm sản phẩm (ProductGrp)** qua từng ngày xuất.

- Có hai ma trận cạnh nhau: **PO COUNT** (đếm theo số PO) và **QUANTITY** (tính theo số lượng).
- Mỗi ProductGrp có 3 dòng: **OK**, **Late**, **Ratio %**. Cột là ngày xuất.
- Hôm nay và 2 ngày tới được làm nổi. Giá trị 0 hiển thị là `-`.
- Cột tên nhóm được cố định khi cuộn ngang.
- Có nút Refresh và thời điểm cập nhật.
- Tải lần đầu hiện skeleton dạng bảng (thay cho spinner). Không có dữ liệu thì hiện cảnh trống kèm nút *Làm mới*; lỗi khi chưa có dữ liệu thì hiện cảnh lỗi kèm *Thử lại*.

API: `GET /api/odbf/summary`

### 5. Shipment Fulfillment

**Heatmap tỷ lệ hoàn thành giao hàng** theo khách hàng, phương thức vận chuyển và ngày xuất.

- **Khoảng ngày** (thanh lọc dùng chung): mặc định từ 6 ngày trước đến 7 ngày tới.
  - Đổi From / To rồi bấm *Apply*. Chọn ngày tự giữ From ≤ To.
  - *Xóa bộ lọc* đưa về 2 tuần mặc định (thay cho nút *14 Days* cũ). "Đang lọc: 1" khi khoảng đang áp dụng khác mặc định.
- **Link chia sẻ**: `/shipping-schedule?from=YYYY-MM-DD&to=YYYY-MM-DD` (khoảng đang áp dụng).
- **Tải / trống**: tải lần đầu hiện skeleton dạng heatmap. Không có dữ liệu thì hiện cảnh trống: đang chọn khoảng khác mặc định thì có *Xóa bộ lọc*, còn lại có *Làm mới*.
- **Mỗi dòng** là một cặp khách hàng + Ship By (badge AIR / SEA / EXPRESS / N/A).
- **Mỗi ô** ghi `%` và `Final / PO`. Rê chuột vào ô để xem PO Qty, Final Qty và Ratio.
- **Màu ô** theo tỷ lệ: từ xanh (≥ 100%) đến đỏ (< 30%).
  - Ô gạch chéo là ngày không có lô xuất.
  - Cuối tuần và hôm nay có nền riêng.
- **Xem chi tiết**: bấm tên khách hàng để xem mọi ngày, bấm một ô để xem đúng ngày đó. Chi tiết mở ra bảng toàn màn hình, cùng bộ cột với Backlog: có nút *Mật độ* và tô màu Export Date theo hạn như Backlog.

API: `GET /api/shipment-fulfillment`, `GET /api/shipment-fulfillment/detail`

### 6. Remain PO Control

Nhúng ứng dụng Remain PO Control (chạy riêng) vào khung trang bằng iframe. Theme sáng/tối hiện tại được truyền sang qua `?theme=light|dark`. Mọi tính năng bên trong do ứng dụng đó quyết định.

### 7. Machine Monitoring – Safety (HSE)

Bản đồ layout xưởng hiện **các máy còn lỗi an toàn (HSE) chưa đóng** và chi tiết từng lỗi. Màn hình chỉ để xem. Hiện chỉ có tab **Safety**; *Downtime* và *Machine Load* đang ghi *Coming soon*.

**Màu trạng thái máy**

| Màu | Ý nghĩa |
| --- | --- |
| Đỏ đậm, viền nhấp nháy | Quá hạn xử lý (chip ghi "Quá hạn N ngày") |
| Đỏ cam | Chưa xử lý |
| Đỏ cam, viền nét đứt | HSE yêu cầu làm lại |
| Vàng | Chờ HSE duyệt |
| Không tô | An toàn |

Nút `?` trên trang mở bảng chú giải màu.

**Bản đồ**

- Chọn tầng / xưởng.
- Kéo để di chuyển. Lăn chuột hoặc chụm 2 ngón để zoom. Có nút *Xem toàn bộ* và *Định vị lại*.
- Nền bản vẽ chỉnh được *Rõ / Mờ / Ẩn*. Có công tắc *Hiện máy đã an toàn*.
- Chọn máy thì bản đồ zoom tới máy và có hiệu ứng định vị.

**Panel bên phải**

- **Ô số Quá hạn / Chưa xử lý / Chờ HSE duyệt / Không gắn máy**: bấm vào ô để lọc theo nhóm đó.
- **Tìm kiếm** theo mã máy hoặc tên nhóm.
- **Danh sách máy** chia theo trạng thái. Mỗi dòng có số lỗi và mức rủi ro I–V. Danh sách và bản đồ liên động hai chiều.
- **Chi tiết lỗi**: rủi ro, ngày phát hiện, người tuần tra, PIC, hạn xử lý, nội dung, đối sách, phần khắc phục của PIC và phần xác nhận của HSE.
- **Ảnh hiện trường**: bấm vào ảnh để phóng to, dùng ← → để chuyển ảnh.
- **Lịch sử đã an toàn**: chọn khoảng *Tháng này / Tháng trước / 3 tháng / Năm nay / Tất cả / tuỳ chọn*.

**Khác**

- Dữ liệu **tự làm mới mỗi 5 phút**; có nút làm mới tay.
- **Sơ đồ tầng và danh sách tầng được giữ 10 phút**, không tải lại mỗi lần mở trang hay mỗi lần tự làm mới (chỉ dữ liệu HSE được tải lại).
  - Bấm nút *Làm mới* thì tải lại cả sơ đồ.
  - ADMIN vừa sửa ở Machine Locator thì lần tải sau lấy sơ đồ / danh sách tầng mới.
- **Chia sẻ link**: link có dạng `?tab=hse&layout=<floor>`, người nhận mở ra đúng tab và đúng tầng.
- **Esc** đóng panel chi tiết.
- **Tải / lỗi**: chưa có bản đồ thì hiện skeleton dạng bản đồ + danh sách (thay cho dòng chữ "Đang tải…"). Lỗi thì hiện cảnh lỗi chung kèm *Thử lại*. Không có tầng nào thì hiện cảnh trống kèm *Làm mới*.

API: `GET /api/machine-locator/floors`, `GET /api/machine-locator/floors/{id}`, `GET /api/machine-monitor/hse`

### 8. Machine Locator

**Tra vị trí máy trên bản vẽ layout nhà máy.** ADMIN dùng thêm được bộ công cụ dựng và chỉnh khung / đường bao từng máy rồi lưu lên server. Dữ liệu ở đây cũng là nền cho bản đồ của Machine Monitoring.

**Mọi người dùng (chỉ xem)**

- Chuyển tab layout.
- **Tìm mã máy**, Enter để chọn. Nếu máy nằm ở layout khác, trang gợi ý mở layout đó.
- **Link trực tiếp tới máy**: `/settings/machine-locator#A-1443` mở trang và chọn sẵn máy. Khi chọn máy, link trên thanh địa chỉ đổi theo để copy chia sẻ.
- **Bật/tắt hiển thị nhóm**: *Từ CAD / Đã sửa / Cần soát*.
- **Tuỳ chọn hiển thị**: *Làm mờ nền*, *Khung theo hình CAD*, *Zoom tới máy khi chọn*.

**ADMIN (chỉnh sửa)**

- **Thêm và vẽ khung**:
  - Thêm máy mới; mã máy dạng `A-1234` hoặc `L-123`.
  - Vẽ / vẽ lại khung. Một máy có thể có nhiều vị trí.
  - Kéo hoặc đổi cỡ khung.
  - Sửa đỉnh đường bao; đỉnh tự hút vào nét bản vẽ.
- **Ôm tự động**: khung tự co sát theo hình máy trên bản vẽ.
  - Kiểu ôm: theo viền kín / sát / gọn / chữ nhật.
  - Chỉnh được độ sát, bịt khe hở, nắn vuông góc, giới hạn trong khung.
  - Phần tính toán chạy nền nên không làm đơ trang.
- **Làm gọn đường bao**: có xem trước trước khi nhận.
- **Ôm hàng loạt** cho các khung chưa có đường bao:
  - Kết quả là bảng *độ tin cậy / độ dời / trạng thái*.
  - Soát lần lượt từng máy: Enter để nhận, S để bỏ qua. Cuối cùng chọn *Lưu kết quả* hoặc *Bỏ kết quả*.
- **Quản lý máy**: *Lưu / Huỷ / Đổi mã / Xoá máy / Về khung tự động / Đúng rồi* (*Đúng rồi* gỡ cờ cần soát). Có lọc *Chỉ hiện máy cần soát*.
- **Xuất / nhập dữ liệu**:
  - Xuất **CSV** (mở được bằng Excel), xuất **JSON**, tải **ảnh layout**.
  - **Nhập JSON** chỉ nhận file do trang này xuất ra. Máy không có trong file sẽ bị xoá; trang hỏi xác nhận trước khi xoá.
- **Chống mất dữ liệu**:
  - Khi đang có thay đổi chưa lưu, trang chặn các thao tác làm mất thay đổi và hỏi lại.
  - Nếu người khác đã sửa cùng layout, trang báo *"Dữ liệu đã bị người khác sửa"*, tải bản mới nhất và giữ phần đang sửa để lưu lại.

**Phím tắt chính** (bấm `?` trong trang để xem đầy đủ)

| Phím | Tác dụng |
| --- | --- |
| `?` | Mở hướng dẫn |
| `Esc` | Huỷ / thoát dần: vẽ → xem trước → chế độ fit → bỏ chọn máy |
| `F` / `Shift+F` | Ôm theo máy / ôm với "giới hạn trong khung" đảo lại |
| `G` | Làm gọn đường bao |
| `Enter` / `Esc` | Nhận / huỷ kết quả ôm hoặc làm gọn |
| Mũi tên / `Shift`+Mũi tên | Dịch khung 0,5 pt / 3 pt |
| Nhấp đúp | Thêm đỉnh |
| `Delete`, `Alt+Click`, chuột phải | Xoá đỉnh |
| `Ctrl` khi kéo đỉnh | Tắt hút / bắt dính |
| `Alt+Click` vào nét nối | Cắt hai máy dính nhau |
| `Alt` / `Shift` khi kéo | Bút loại trừ / bút bổ sung |
| `Alt` khi thả chuột | Không tự ôm lần này |
| `Ctrl+Z` / `Ctrl+Y` | Hoàn tác / làm lại |

API: `GET /api/machine-locator/floors[/{id}]`, `PUT|DELETE …/machines/{code}`, `POST …/machines/{code}/rename|confirm|revert`, `POST …/floors/{id}/bulk`

### 9. User Home

Trang chủ, là trang mặc định của **mọi tài khoản** sau khi đăng nhập.

**Việc của tôi hôm nay**: bảng LED treo giữa bảng lời chào và thẻ nhân viên (màn ≥ 1200px, không lấy thêm chiều cao nên kệ hàng giữ nguyên). Màn hẹp hơn thì thành dải ngang bên dưới. Bấm vào thẻ nào là mở thẳng trang đã lọc sẵn bằng link URL:

| Thẻ | Số liệu | Mở |
| --- | --- | --- |
| Fac Confirm chưa xác nhận (chỉ PC / PRO / ADMIN) | PO cần xác nhận hôm nay chưa xác nhận, theo Division đang dùng ở Fac Confirm, chia theo công đoạn | `/fac-confirm?div=…&expD=hôm nay&procGrp=<công đoạn còn nhiều nhất>` |
| Khung Cost đang vượt | Số khung tháng này có `forecast.status = OVER`, kèm số khung dự báo vượt. Tháng này chưa có số thì lấy tháng mới nhất | `/cost-monitoring?month=…` (chỉ 1 khung vượt: thêm `&frame=…`) |
| Máy đang cảnh báo an toàn | Máy / nhóm lỗi HSE chưa đóng trên mọi tầng, kèm số quá hạn | `/monitoring/machine?tab=hse&layout=<tầng nhiều nhất>` |

- Số > 0 sáng đỏ, = 0 sáng xanh. Lỗi tải thì hiện `--`, bấm vẫn mở trang.
- Dòng phụ bị cắt (cột hẹp) thì rê chuột vào thẻ để xem đủ.
- Góc bảng có **"Cập nhật hh:mm"**: giờ lấy số liệu cũ nhất đang hiện.
- Số liệu được cache theo phiên. Quay lại Trang chủ sau hơn 2 phút thì tải lại ngầm.

**Phần còn lại**

- **Bảng LED** treo trên xích: lời chào theo buổi, biển tên nhà máy, đồng hồ và ngày dạng LED 7 đoạn, dòng chữ chạy.
- **Thẻ nhân viên** đeo dây: avatar (cùng avatar ở sidebar), mã nhân viên, role, Nhà máy / Phòng / Bộ phận / Line / Nhóm (chỉ hiện trường có dữ liệu; màn thấp thì ẩn phần này).
- **Kệ hàng 3 tầng**: mỗi thùng hàng là 1 trang, bấm để mở. Nút **Tìm trang** trên header mở hộp tìm trang (Ctrl+K).
- **Đồ hoạ** (nút trên header, mặc định *Tự động*): kệ vẽ bằng WebGL (3D) hoặc CSS (2D) tuỳ máy. Máy chạy chưa mượt thì Tự động hạ 1 bậc (có Hoàn tác); chọn tay thì chỉ gợi ý. Máy không chạy được WebGL thì tự dùng bản 2D.
- Cảnh thả hàng lên kệ chỉ chạy ở lần đầu vào trang trong phiên. Các chuyển động (thẻ đung đưa, chữ chạy) đứng yên nếu máy bật chế độ giảm chuyển động.

### 10. PC Training

Tài liệu **đào tạo nhập môn cho nhân viên PC**, nằm ở nhóm menu **TÀI LIỆU** (`/pc-training`). Cần quyền `PC_DOCUMENT / V` (cấp ở *Admin › Phân quyền › Quản lý quyền*; ADMIN có sẵn).

- Thanh điều hướng theo mục: Overview, Flow, Basics, Systems, Roadmap, Modules, Quick ref, Terms, Self-check, Notes, Resources.
- **Order Flow** bấm từng mã (LOT, 41\*, 101\*, 52\*, 42\*) để xem ý nghĩa + ví dụ số thật.
- **Thuật ngữ cơ bản** (12 thẻ) ngay sau Order Flow; đủ 56 thuật ngữ + ô tìm ở mục Terms.
- **Roadmap**: bấm thẻ → mở đúng chủ đề bên dưới và cuộn tới.
- **Hình minh họa**: mỗi chủ đề có dải ảnh slide gốc, bấm để phóng to (← → chuyển, Esc đóng). Ảnh ở `public/training/pc/`, danh sách ở [pcSlideImages.ts](src/data/training/pcSlideImages.ts). Xuất lại: xem [Script ảnh slide PC Training](#script-ảnh-slide-pc-training).
- **Tra cứu nhanh**: dán số để biết là mã gì, Print Comment, màu kết quả Malsy, format ngày, ShipBy…
- **Tự kiểm tra**: câu hỏi trắc nghiệm theo chủ đề. **Tiến độ học** từng chủ đề lưu ở `localStorage` (`pc-training:completed-modules`).
- 8 module:
  1. Thuật ngữ & hệ thống
  2. Tool hỗ trợ PC
  3. Upload đơn hàng
  4. Issue đơn sản xuất
  5. Export List
  6. Tách/bù đơn & xử lý kho
  7. Agreement
  8. Đăng ký / revise Master
- Nội dung nằm sẵn trong `src/data/training/`, không gọi API.

### 11. Cost Monitoring

Theo dõi chi phí theo khung (xưởng × hạng mục OT / T&SL / RM) trong tháng: thực tế so với mục tiêu, kèm dự báo cuối tháng. Mục này chỉ ghi phần liên quan tới các đợt cải thiện UI; chi tiết chức năng xem hướng dẫn trong trang (nút `?`).

- **Nạp Actual OT** (ADMIN): nạp xong hiện toast *"Đã nạp N dòng OT"*, thay cho Snackbar riêng trước đây.
- **Xem chi tiết 1 khung** (bấm vào chart): chế độ focus thay cho lưới 9 chart, không còn drawer.
  - Bên trái là khung cha: bộ chọn 3×3, khối "Đã chi", chart tổng. Bên phải là chart theo ngày và bảng giao dịch.
  - Tìm, lọc cột kiểu Excel, sắp xếp, phân trang và xuất `.xlsx` đều do backend xử lý (`/detail/transactions`, `/facets`, `/export`), mỗi thao tác 1 request.
  - Phím: `←` `→` `↑` `↓` đổi khung, `Esc` về lưới 9 chart. `/` vào ô tìm giao dịch, `R` làm mới.
  - Mũi tên không đổi khung khi đang mở dropdown lọc / menu hoặc khi con trỏ đang ở trong bảng giao dịch.
  - Lỗi tải chi tiết hoặc tải trang giao dịch: thanh lỗi có nút *Thử lại*.
  - Xuất file: toast tiến trình, xong / lỗi đều báo bằng toast.
- Trang chủ có thẻ **"Khung Cost đang vượt"** đếm số khung `OVER` của tháng này. Bấm thẻ mở trang này đúng tháng đó (xem *Trạng thái trên URL*).
- **Mở trang nhanh hơn**: lần đầu vào trang, chart của tháng hiện tại được tải song song với danh sách tháng, thay vì chờ danh sách tháng xong mới tải chart.
  - Tháng hiển thị vẫn là tháng mới nhất trong danh sách, như trước.
  - Nếu tháng mới nhất khác tháng hiện tại thì chart được tải sau như cũ, chỉ tốn thêm 1 request.
- **Trạng thái trên URL**, ví dụ `/cost-monitoring?month=2026-10&week=2&frame=press-tsl`:
  - `month`: tháng đang xem. Luôn ghi lên link, nên link gửi đi vẫn mở đúng tháng đó kể cả khi đã có tháng mới hơn.
  - `week`: tuần PL simulation 1–5. Không có = *Mới nhất (tự động)*.
  - `frame`: khung đang xem chi tiết (`press-ot`, `mold-tsl`, `guide-rm`…). Không có = lưới 9 chart.
  - F5 khi đang xem chi tiết vẫn ở lại khung đó. Mở link có `month` thì chart của tháng đó được tải song song với danh sách tháng.
  - Tháng trong link không còn dữ liệu: hiện toast *"Tháng … trong link không có dữ liệu, đang xem tháng …"* rồi về tháng mới nhất. Tham số sai (vd `?frame=abc`) thì bỏ qua và báo như các trang khác.
  - Thẻ *"Khung Cost đang vượt"* ở Trang chủ mở đúng tháng đang đếm. Chỉ 1 khung vượt thì mở thẳng chi tiết khung đó.

API: `GET /api/cost-monitoring/months`, `/chart`, `/pl-weeks`, `/detail`, `/detail/transactions` (+ `/facets`, `/export`), `/ot/…`

### 12. AI Logs

Nhật ký các câu hỏi gửi trợ lý AI (chỉ ADMIN): thống kê, bảng log, chi tiết từng request, bộ test, phòng thay đồ của mascot, sơ đồ luồng AI.

- **Thanh lọc** (thanh lọc dùng chung, nằm trong header): Từ ngày → Đến ngày (tối đa 92 ngày), User, Tìm kiếm, Trạng thái, Nguồn, Chậm hơn (giây).
  - Ô ngày đã đổi từ DatePicker sang ô ngày chung như các trang khác.
  - *Xóa bộ lọc* thay cho *Đặt lại* và vẫn giữ tab màn hình đang chọn.
- **Link chia sẻ**: `/settings/admin?from=…&to=…[&user=…][&q=…][&ok=true|false][&source=all|eval][&slower=N][&screen=…]`.
  - Nguồn mặc định là `chat` nên không ghi lên link. "Tất cả nguồn" ghi là `source=all`.
  - Khoảng ngày sai trên link thì về 7 ngày gần nhất.
- **Export Excel**: toast tiến trình / xong / lỗi (thay cho Snackbar lỗi riêng).
- Bảng trống vì bộ lọc thì hiện *"Không tìm thấy kết quả phù hợp"* kèm *Xóa bộ lọc*.
- Mở tab Bộ test / Phòng thay đồ / Luồng AI lần đầu thì hiện skeleton thay cho spinner. Thông báo trong 2 tab này dùng toast chung.

API: `GET /api/admin/assistant-logs`, `/stats`, `/{rid}`, `/export`

### 13. Utility · EVN Compare

So sánh số GM (đồng hồ tổng EVN) với số đồng hồ thực tế theo ngày, gồm điện năng (MWh / kWh) và tiền (kUSD), theo tháng (chỉ ADMIN). Có tab *Import Excel* để nạp số GM. Mục này chỉ ghi phần liên quan tới các đợt cải thiện UI.

- **Link chia sẻ**: `/utility-evn-compare?month=YYYY-MM&scope=KVH&unit=MWh&view=overview[&tab=import]`. Tháng, phạm vi, đơn vị và chế độ xem luôn có trên link.
- Đổi sang tab *Import Excel* (`tab=import`) không còn xóa các tham số khác trên link.
- Phạm vi / đơn vị / chế độ xem vẫn được ghi nhớ trên máy như trước. Link mở từ ngoài sẽ ghi đè các giá trị này.

### 14. PDF to CAD

Làm lại giao diện web của tool **pdf2cad** (`D:\Viet\CAD\pdf2cad`) trong menu SETTING (chỉ ADMIN). Dữ liệu đi qua proxy `backlog-be` `/api/pdf2cad/**`, gửi `Authorization: Bearer <token>` (login trả `token` + `tokenExpiresAt`) và `X-Employee-Id`. **Hiện BE tạm tắt xác thực** (`pdf2cad.auth-required=false`): không chặn, `X-Employee-Id` chỉ dùng cho nhật ký + chủ job. Bật lại (`true`) thì BE kiểm tra token + role; phiên đăng nhập cũ / token hết hạn → banner *Đăng nhập lại*. Job chỉ người tạo mới xem / tải được. Đặt `VITE_PDF2CAD_API_BASE=mock` để chạy bằng dữ liệu mẫu trên trình duyệt, không cần BE (chip *Dữ liệu mẫu* trên header).

- **Tab Chuyển sang DXF** (`/settings/pdf2cad`): kéo thả PDF / TIFF / PNG / JPG / BMP (thả vào bất kỳ đâu trong tab), tuỳ chọn (trang, tỷ lệ, DPI, nét đậm, OCR, fit cung, xoá mộc…; được ghi nhớ trên máy), thanh tiến độ + bước đang chạy + thời gian còn lại, dừng job, tải từng DXF / tải tất cả (zip). Khung xem trước: *Bản gốc* / *DXF kết quả*, lăn chuột zoom, kéo để di chuyển, bấm đúp vừa khung, bật / tắt từng layer.
- **Dạy bot**: nút ở từng dòng kết quả → đọc bảng tham số thành mẫu nháp, tự chuyển sang tab Vẽ lại với mẫu đó.
- **Tab Vẽ lại từ mẫu** (`?tab=redraw`): trợ lý dùng mascot hiện tại (tên + trang phục theo cài đặt; kéo ngang để xoay 360°; biểu cảm đổi theo trạng thái: đang vẽ / vẽ xong / lỗi). Chọn mẫu, gõ kích thước ("No.16 L=80", "tăng L thêm 10", "Có những size nào?"…), bot hỏi lại khoá còn thiếu, cảnh báo giá trị ngoài chuẩn, trả file DXF + xem trước ngay. Bấm 1 dòng bảng tham số để chọn size đó.
- **Cấu hình**: mặc định `VITE_PDF2CAD_API_BASE` = `<VITE_API_BASE_URL>/api/pdf2cad`. Trỏ thẳng server pdf2cad (bỏ qua kiểm tra quyền, cần bật CORS bên đó): `http://<IP>:5020/api`.
- File DXF / zip / ảnh trang gốc tải bằng `fetch` kèm header (không dùng link trực tiếp) vì BE yêu cầu `X-Employee-Id`.

Việc tiếp theo:
- Bật lại xác thực (`pdf2cad.auth-required=true` ở backlog-be, đặt `AUTH_TOKEN_SECRET`) khi cần; FE đã gửi sẵn token.
- Chưa chạy thử trên trình duyệt với server pdf2cad thật (mới kiểm tra bằng dữ liệu mẫu + type-check / test).
- Cải tiến độ chính xác đọc / vẽ lại CAD: xem mục *Cải tiến độ chính xác – việc tiếp theo* trong README của pdf2cad.

API (backlog-be): `POST /api/pdf2cad/jobs`, `GET|DELETE /api/pdf2cad/jobs/{id}`, `…/files/{name}`, `…/zip`, `…/preview/{name}`, `…/pdf/{idx}/{page}.png`, `POST …/learn/{name}`, `GET /api/pdf2cad/templates`, `POST /api/pdf2cad/bot`, `GET /api/pdf2cad/health`

---

## Công nghệ

| Thành phần | Phiên bản |
| --- | --- |
| React + React Compiler | 19 |
| TypeScript | 6 |
| Vite (Rolldown) | 8 |
| MUI Material / X Data Grid / X Date Pickers | 9 |
| React Router | 7 |
| dayjs | 1.11 |
| web-vitals (đo hiệu năng, chỉ tải khi bật) | 6.2 |
| Lint | oxlint |

Yêu cầu: Node.js 22+ (đang dùng 22.20), npm 10+.

## Bắt đầu

```bash
npm install
cp .env.example .env.development.local   # sửa URL backend nếu cần
npm run dev                              # http://localhost:5173
```

| Lệnh | Mô tả |
| --- | --- |
| `npm run dev` | Dev server có HMR |
| `npm run build` | Type-check (`tsc -b`) rồi build ra `dist/` |
| `npm run preview` | Chạy thử bản build |
| `npm run lint` | oxlint |
| `npm test` | Chạy toàn bộ test (Vitest) 1 lần |
| `npm run test:watch` | Chạy test và tự chạy lại mỗi khi sửa code |
| `npm run export:pc-slides` | Xuất lại ảnh slide cho trang PC Training (cần PowerPoint + Python Pillow) |
| `npx vitest run src/theme/statusTones.test.ts` | Chỉ chạy 1 file test |
| `npx vitest run -t "deadlineTone"` | Chỉ chạy test có tên chứa chữ này |

**Trước khi commit / push**, chạy đủ 3 lệnh, cả 3 phải qua:

```bash
npm run lint
npm test
npm run build      # gồm cả type-check
```

**Đo hiệu năng trên bản build** (số đo thật, nhanh hơn bản dev):

```bash
npm run build
npm run preview    # mở http://localhost:4173/?vitals=1 rồi xem console
```

### Test

- Vitest chạy trên Node ([vitest.config.ts](vitest.config.ts)), file `src/**/*.test.ts` đặt cạnh code được test. Chỉ test logic thuần, không render giao diện.
- Đang có:
  - `hooks/useUrlFilters.test.ts`: đọc / ghi bộ lọc trên URL.
  - `costMonitoring/costUrlParams.test.ts`: tham số URL của Cost.
  - `theme/statusTones.test.ts`: quy tắc tô màu theo hạn, và **độ tương phản ≥ 4.5:1** của chữ trạng thái / chữ chính trên nền app cho cả 2 chế độ. Đổi token màu mà làm chữ khó đọc thì test báo đỏ.
  - `shortcuts/shortcutTips.test.ts`: quy tắc hiện mẹo phím tắt.
- Test có dùng `window` / `localStorage` thì giả lập bằng `vi.stubGlobal` (xem 2 file test cuối), không cần cài jsdom.
- Cài lại `vitest` bằng npm 10.9 bị lỗi `Cannot read properties of null (reading 'edgesOut')` (lỗi của npm khi xử lý peer dependency). Cách đã dùng: `npm install -D vitest@<bản> --save-exact --legacy-peer-deps`. `npm ci` / `npm install` thường vẫn chạy bình thường.

### Đo hiệu năng (web-vitals)

Chỉ ghi ra **console** của trình duyệt, không gửi đi đâu. Code ở [src/utils/webVitals.ts](src/utils/webVitals.ts).

- **Bật**:
  - `npm run dev`: luôn bật.
  - Bản build: mở link bất kỳ có `?vitals=1` một lần, ví dụ `/backlog?vitals=1`. Máy đó nhớ trong `localStorage` (key `debug:vitals`). Mở `?vitals=0` để tắt.
  - Không bật thì không tải thư viện và không gắn listener nào, nên người dùng bình thường không tốn gì.
- **Chỉ số đo**:

  | Chỉ số | Ý nghĩa | Tốt / Cần cải thiện / Kém |
  | --- | --- | --- |
  | `TTFB`, `FCP`, `LCP` | Lần tải trang đầu (mở link / F5): server trả byte đầu, vẽ chữ đầu tiên, vẽ khối lớn nhất | LCP ≤ 2.5 s / ≤ 4 s / > 4 s |
  | `INP` | Độ trễ phản hồi thao tác (bấm, gõ) lâu nhất trong phiên | ≤ 200 ms / ≤ 500 ms / > 500 ms |
  | `CLS` | Tổng mức nhảy bố cục | ≤ 0.1 / ≤ 0.25 / > 0.25 |
  | `READY:<trang>` | Từ lúc mở trang tới lúc dữ liệu chính hiện ra (quy ước nội bộ) | ≤ 1 s / ≤ 2.5 s / > 2.5 s |

  - `READY` có ở `backlog`, `fac-confirm`, `shipment`, `cost`, `machine-monitor`.
  - Nhãn `cold` = mở link / F5, tính từ lúc trình duyệt bắt đầu tải, gồm cả tải JS. Nhãn `nav` = chuyển trang trong app, tính từ lúc bấm.
  - Quay lại trang đã mở (trang được giữ sống) cũng ghi `READY`, thường chỉ vài chục ms.
  - `LCP` / `INP` / `CLS` kèm phần tử gây ra (selector), để biết cần sửa chỗ nào.
  - `INP` / `CLS` là giá trị xấu nhất **từ lúc mở app** (không reset khi chuyển trang). Chỉ in khi giá trị tăng, trang ghi kèm là trang lúc giá trị tăng.
  - Số đo ở `npm run dev` chậm hơn thực tế (chưa gộp file, React bản dev, StrictMode chạy effect 2 lần). Muốn số thật thì đo bản build: `npm run build`, `npm run preview`, mở với `?vitals=1`.
- **Xem lại**: gõ `__vitals.table()` trong console để in bảng giá trị mới nhất theo chỉ số × trang. `__vitals.entries` chứa toàn bộ (tối đa 300 dòng). `READY` cũng hiện trong tab **Performance** của DevTools (mục Timings).
- **Thêm trang**: gọi `usePageReadyMetric('<tên>', <điều kiện dữ liệu đã hiện>)` trong trang. Điều kiện chỉ bật khi tải thành công, lỗi thì không ghi.

## Cấu hình môi trường

Biến được đọc tại [src/config/api.ts](src/config/api.ts) và khai báo kiểu ở [src/vite-env.d.ts](src/vite-env.d.ts).

| Biến | Ý nghĩa | Mặc định khi không đặt |
| --- | --- | --- |
| `VITE_API_BASE_URL` | URL gốc của backend `backlog-be` | IP nội bộ trong `src/config/api.ts` |
| `VITE_HSE_IMAGE_BASE_URL` | Thư mục ảnh HSE (url = base + tên file) | IP nội bộ trong `src/config/api.ts` |

- `.env` được commit, dùng chung cho mọi môi trường.
- `.env.*.local` không commit, dùng để ghi đè trên máy cá nhân.
- Biến `VITE_*` được nhúng vào bundle phía trình duyệt, **không đặt secret vào đây**.

URL của Remain PO Control đang hard-code trong [src/pages/planning/RemainPoControlPage.tsx](src/pages/planning/RemainPoControlPage.tsx).

## Đăng nhập & phân quyền

- **Phiên đăng nhập** lưu ở `localStorage` khi chọn "ghi nhớ", ngược lại lưu ở `sessionStorage`. Key là `production_control_auth`. Xem [src/services/authService.ts](src/services/authService.ts).
- **Quay lại link sau khi đăng nhập**: `ProtectedRoute` gửi kèm link đầy đủ (`pathname + search + hash`) sang `/login`. `LoginPage` chỉ nhận đường dẫn nội bộ bắt đầu bằng `/` (chặn `//…`, URL ngoài và chính `/login`). Không có link thì về `/user-home`.
- **Role**: `ADMIN` (toàn quyền), `PC`, `PRO`, `USER`. Backend tính lại role từ dữ liệu HR mỗi lần đăng nhập.
- **Chặn route** ở frontend bằng [ProtectedRoute](src/components/auth/ProtectedRoute.tsx) và [RoleRoute](src/components/auth/RoleRoute.tsx).
- **Ẩn/hiện menu** theo `roles` khai báo trong [sidebarConfig.tsx](src/components/layout/sidebarConfig.tsx).
- **Quản lý quyền không cần SQL**: *Admin › Phân quyền › Quản lý quyền* (cần `PERMISSION / V`, sửa cần `E`; ADMIN có sẵn). Tick quyền Feature × V/C/E/D/X cho từng role, thêm/xóa dòng gán role (Assign), tra quyền thực tế của 1 MSNV. Ghi thẳng `F2_ProductionControl_RolePerm` / `_Assign` (app PCW) qua API `backlog-be` `/api/production-control/admin/permissions`. Chạy lại `sql/f2_pc_permission_seed.sql` ở BE sẽ **xóa** mọi quyền thêm qua màn này.
- **Làm phân quyền giống vậy cho site khác**: *Admin › Phân quyền › Cách hoạt động › Đăng nhập & quyền* → **Tải README** (file .md cho dev hoặc AI: prompt, SQL, code mẫu, checklist). Nội dung sinh từ [permReadme.ts](src/components/authGuide/permReadme.ts); đổi cách phân quyền thì sửa cả file này.

> Phân quyền ở frontend chỉ để điều hướng giao diện. Mọi kiểm tra quyền thật phải nằm ở backend.

## Cấu trúc thư mục

```
src/
  pages/            Mỗi route một file *Page.tsx, chia theo nhóm menu sidebar
    lazyPages.ts    Khai báo lazy-load, preload, keep-alive cho mọi trang
    auth/           LoginPage
    production/     PcTraining, Sph, Asakai, CostMonitoring
    planning/       UserHome, Backlog, RemainPoControl, SaleFollow, FacConfirm, Odbf,
                    ExportList, PackingList, Shipment, SalesStatus
    management/     Bosb, Deadstock, Pl, Kpi, Ot
    monitoring/     MachineMonitor
    settings/       MachineLocator, AiLogs, UtilityEvnCompare
  components/       UI theo tính năng (backlog, facConfirm, machineLocator, machineMonitor, shipment, odbf, training, userHome...)
    common/         Thành phần dùng chung: PageShell, PageHeader,
                    dataGrid/ (Data Grid có lọc kiểu Excel, ghim cột: gridPinContext),
                    headerActions/ (nút header), loadState/ (skeleton, tải/trống/lỗi, "không tìm thấy"),
                    notify/ (toast + notifyExport), filterBar/ (thanh bộ lọc + ô lọc)
    userHome/       Trang chủ; todayTasks/ = bảng "Việc của tôi hôm nay"
    layout/         MainLayout, LeftSidebar, cấu hình menu
    auth/           Form đăng nhập/đăng ký, guard route
  services/         Gọi API (fetch), mỗi tính năng một file
  hooks/            Hook tải dữ liệu & trạng thái (useBacklogData, useFacConfirmData, useMachineLocator...)
                    + dùng chung: useUrlFilters (bộ lọc ⇄ URL), useGridPreferences (cấu hình bảng,
                    mật độ, ghim cột), useDelayedFlag (trễ 300 ms), useDebouncedField (debounce ô nhập)
  config/           URL API, cấu hình bộ lọc, quy tắc sửa ô Fac Confirm
  types/            Kiểu dữ liệu theo tính năng
  utils/            Hàm thuần: map API, lọc, hình học & fit khung máy (chạy trong Web Worker),
                    download.ts (tải file kèm tiến trình), uiPreferences.ts (lưu cài đặt trên máy)
  theme/            Theme MUI sáng/tối, colorTokens.ts (token màu), uiTokens.ts (cỡ chữ / khoảng cách), statusTones.ts (màu theo hạn dùng chung)
  data/             Dữ liệu tĩnh: nội dung đào tạo, dữ liệu gốc Machine Locator (dùng cho script)
public/assets/machine-locator/   Ảnh layout nhà máy
scripts/machine-locator/         Script Python/Node xử lý bản vẽ layout
docs/                            Tài liệu, bản mẫu HTML, slide đào tạo
```

Quy ước:

- Gọi API đặt trong `services/`; component không gọi `fetch` trực tiếp.
- Bảng dữ liệu dùng [ReusableDataGrid](src/components/common/dataGrid/ReusableDataGrid.tsx) để có lọc cột kiểu Excel và lưu cấu hình cột.
- Chế độ sáng/tối giữ ở `App.tsx`, truyền xuống từng trang qua prop `mode` / `onToggleMode`.
- Nút trên header dùng `<HeaderAction kind="…" />` ([headerActionRegistry.tsx](src/components/common/headerActions/headerActionRegistry.tsx)). Trang chỉ chọn `kind`, không tự chọn icon hay chữ.
- **Tải / trống / lỗi** dùng [loadState/](src/components/common/loadState/), không tự viết spinner hay dòng "Đang tải…":
  - `<AsyncContent loading error hasData onRetry onClearFilters skeleton="table|heatmap|charts|kpi|map|block">` tự chọn giữa nội dung, skeleton, cảnh lỗi và cảnh trống.
  - Cần skeleton riêng lẻ thì dùng `<PageSkeleton variant="…" />`. Đã có sẵn độ trễ 300 ms (`useDelayedFlag`, `LOADING_DELAY_MS`).
  - Cảnh trống / lỗi vẽ bằng `FactoryNoRowsOverlay`. Nút mặc định của cảnh trống là `EmptyStateAction`.
  - Trống **vì bộ lọc** dùng `FilteredEmptyState` (nhận `summary`, `onClearFilters`, `extraAction`). Với `AsyncContent`, chỉ truyền `onClearFilters` / `filterSummary` khi đang có bộ lọc.
- **Phản hồi sau thao tác** dùng [notify/](src/components/common/notify/), không tự đặt `Snackbar` / `Alert` riêng trong trang:
  - `notify.success | error | warning | info(message, { detail?, action?, undo?, duration?, key? })` gọi được từ mọi nơi, cả ngoài component.
  - `key` giống nhau thì toast mới thay toast cũ thay vì chồng lên (vd lỗi nhập liên tiếp).
  - Xuất file: bọc bằng `notifyExport((onProgress) => exportXxx(..., onProgress))`. Hàm này tự hiện tiến trình / xong / lỗi và không bao giờ throw.
  - `<NotifyHost />` đã gắn một lần trong `App.tsx`.
- **Thanh bộ lọc** dùng [filterBar/](src/components/common/filterBar/), không tự dựng TextField / Select riêng:
  - `<FilterBar activeCount onClear trailing? footer? variant="panel|plain" compact?>` bọc các ô lọc. Nhóm bên phải được đẩy bằng `margin-left: auto`; không dùng khoảng trống co giãn vì nó chiếm chỗ của ô lọc co giãn.
  - `compact` dành cho thanh đã chật (Fac Confirm): giữ 1 hàng, không lọc thì không hiện gì, có lọc thì chỉ hiện 1 nút icon kèm số bộ lọc.
  - Ô lọc: `FilterSearch` / `FilterText` (có `debounceMs`), `FilterSelect` (`allOption` thêm mục *Tất cả*), `FilterDate`, `FilterDateRange` (tự giữ from ≤ to, `maxDays`). Truyền `tour` để gắn `data-tour` cho hướng dẫn.
- **Bảng DataGrid**: `useGridPreferences(key, pageSize, { defaultPinned? })` trả về cả `density` / `setDensity` (nhớ theo người dùng) và `pinnedColumns` / `togglePinnedColumn`. Truyền vào `ReusableDataGrid` qua `density`, `onDensityChange`, `pinnedColumns`, `onTogglePinnedColumn`.
  - Hiện chưa bảng nào ghim sẵn (giữ giao diện cũ). Nếu dùng `defaultPinned` thì phải là hằng số ngoài component.
  - Bảng muốn có mục *Ghim cột* phải dùng `ExcelColumnMenu`, vì mục này đọc `GridPinContext`.
  - Ghim cột tự làm bằng `position: sticky`, vì bản Community không có. Khi có cột ghim, bảng đặt `columnBufferPx` lớn để cột ghim luôn được vẽ.
  - Tô màu hạn: `deadlineCellClass(date, done)` / `deadlineTone(...)` trong [theme/statusTones.ts](src/theme/statusTones.ts). Không tự chọn màu đỏ / cam riêng.
- **Design token** – không ghi mã màu, cỡ chữ, bo góc rải rác trong component:
  - Màu: [theme/colorTokens.ts](src/theme/colorTokens.ts), mỗi chế độ sáng / tối một bộ, cùng cấu trúc.
    - `base`: palette gốc. `surface` / `surfaceBorder` / `shadow`: lớp kính panel < card = dialog < toast. `control`: ô nhập, nút icon, chip. `statusText`: chữ trạng thái. `gridBase`: DataGrid mặc định của theme. `grid`: bảng kính dùng chung (`dataGridHeaderSx`).
    - Trong `sx` dùng `theme.app.*`, ví dụ `sx={(theme) => ({ bgcolor: theme.app.surface.panel })}`. Ngoài `sx` dùng `appTokens(mode)`.
  - Cỡ chữ, khoảng cách, bo góc, chiều cao control / dòng bảng: [theme/uiTokens.ts](src/theme/uiTokens.ts). Lớp kính dùng chung: `glassPanelSx(theme)`.
  - Thứ tự ưu tiên: palette MUI (`text.secondary`, `divider`, `primary.main`…) → `theme.app.*` → thêm token mới. Đừng thêm mã màu mới vào component.
  - Không token hoá màu minh hoạ (mascot, màn đăng nhập / chấm công, kho 3D, bảng LED, bản vẽ Machine Locator / Monitor, màu nhóm menu ở `sidebarConfig`, màu trạng thái Backlog): chúng cố định theo nội dung.
  - `index.css` giữ bản sao nền / chữ của chế độ sáng (CSS không đọc được token TS). Đổi token `base` thì sửa cả ở đó.
- **Chữ màu trạng thái** (đỏ / cam / xanh lá / xanh dương) dùng `statusTextColor(theme, 'error' | 'warning' | 'success' | 'info')` trong [theme/statusTones.ts](src/theme/statusTones.ts), không dùng thẳng `palette.*.main` cho chữ:
  - `warning.main` chỉ ~2.8:1 trên nền sáng, `error.main` chỉ ~4.1:1 trên nền tối. Hàm này trả màu đạt ≥ 4.5:1.
  - Nền tô nhạt, viền, sọc màu, icon thì vẫn dùng `palette.*.main` (chỉ cần 3:1).
  - Màu tự chọn cho chữ (vd chip Status) phải có bản cho chế độ tối, xem `BACKLOG_STATUS_COLORS_DARK` trong `backlogStatus.tsx`.
- **Phím tắt** ở [common/shortcuts/](src/components/common/shortcuts/). `GlobalShortcuts` (gắn trong `MainLayout`) chỉ xử lý `?`, `/`, `r`. Trang không cần đăng ký gì:
  - `/` tìm ô `input[data-shortcut="search"]` đang hiện. `FilterSearch` tự gắn; ô tìm tự dựng thì thêm `'data-shortcut': 'search'` vào `slotProps.htmlInput`.
  - `r` bấm nút `[data-header-action="refresh"]` đang hiện. `HeaderAction` / `RefreshButton` tự gắn.
  - Trang có thay đổi chưa lưu gọi `useUnsavedChangesGuard(() => số thay đổi)` để phím `r` không làm mất dữ liệu.
  - Phím riêng của trang đặt listener trên `document` và gọi `preventDefault()`. `GlobalShortcuts` nghe trên `window` nên chạy sau và bỏ qua phím đã xử lý (vd `?` ở Machine Locator mở hướng dẫn riêng).
  - Thêm phím chung mới: sửa `GlobalShortcuts.tsx` và thêm dòng vào `ShortcutHelpDialog.tsx` (cả i18n `shortcuts.*`). Nút header có phím tắt thì khai báo `shortcut` trong `headerActionRegistry.tsx` để tooltip tự hiện ô phím.
  - Mẹo phím tắt ở `shortcutTips.ts` (localStorage `shortcut-tips:<mã NV>`). Muốn xem lại mẹo khi test thì xoá key này.
- **Chế độ tối** dựa vào `color-scheme` (`<CssBaseline enableColorScheme />`): không dùng `filter: invert()` cho icon lịch của input date, trình duyệt tự vẽ icon sáng.
- **Bộ lọc ⇄ URL** dùng [useUrlFilters](src/hooks/useUrlFilters.ts):
  - Khai báo tham số bằng `urlParam.text | oneOf | date | month | list | positiveNumber`. Có `empty` thì bằng giá trị đó sẽ không ghi lên URL; không có `empty` thì luôn ghi.
  - Khởi tạo state bằng `readUrlParams(path, params)`, rồi gọi `useUrlFilters({ path, params, values, onUrlChange })`.
  - State của trang vẫn là nguồn chính (trang được giữ sống khi chuyển trang). URL chỉ phản chiếu state (replace, không thêm lịch sử).
  - Link từ ngoài có tham số thì `onUrlChange` áp bộ lọc của link. Quay lại trang bằng sidebar (URL trống) thì giữ bộ lọc đang có và ghi lại lên URL.
  - Tham số không khai báo trên URL được giữ nguyên. Code khác muốn đổi URL của trang thì phải giữ các tham số đang có (xem `changeSection` ở trang EVN).
- **Tải file từ server** dùng [utils/download.ts](src/utils/download.ts): `readBlobWithProgress` (đọc kèm tiến trình theo `Content-Length`), `fileNameFromDisposition`, `saveBlob`. Service export nhận tham số `onProgress` và trả về tên file.
- **Giữ giao diện hiện tại**: thay đổi UI mặc định phải trông như cũ; tính năng mới chỉ thêm vào hoặc để người dùng tự bật (vd ghim cột, thanh lọc gọn ở Fac Confirm).
- Comment viết tiếng Việt.

## Script Machine Locator

Các script này chuẩn bị layout từ bản vẽ PDF. Chạy từ thư mục gốc repo:

```bash
pip install pymupdf numpy opencv-python scipy

# Render PDF thành PNG + JSON {crop, page, ppp, m}
python scripts/machine-locator/prepare_layout.py --pdf <file.pdf> --image public/assets/machine-locator/<id>.png --json src/data/machineLocator/<id>.json

# Dựng lại khung máy từ bản vẽ (mode label | snap)
python scripts/machine-locator/generate_machine_boxes.py --mode snap --pdf <file.pdf> --current src/data/machineLocator/<id>.json

# Ôm khung sát hình máy theo ảnh layout
python scripts/machine-locator/fit_frames.py <layout.png> <in.json> <out.json> [--all]

# Gộp kết quả soát khung (CSV) vào JSON
node scripts/machine-locator/merge-review.mjs [json] [csv]
```

Đặt file PDF đầu vào ở `scripts/machine-locator/input/` (thư mục này đã được gitignore). Giải thích từng tham số nằm ở docstring đầu mỗi script.

## Script ảnh slide PC Training

Ảnh minh họa của trang PC Training là slide gốc của `docs/Tài liệu đào tạo - KVH PC Final.pptx`. Khi tài liệu đổi thì xuất lại:

```bash
pip install pillow                 # 1 lần
npm run export:pc-slides           # tự tìm docs/*KVH PC Final.pptx
# hoặc chỉ định file:
powershell -NoProfile -File scripts/pc-training/export-slides.ps1 -Pptx "D:\path\to\file.pptx"
```

- Cần **Microsoft PowerPoint** trên máy: script mở file chỉ đọc qua COM và dùng `Slide.Export` (không chụp màn hình), rồi [convert_slides.py](scripts/pc-training/convert_slides.py) đổi sang WebP.
- Chỉ xuất các slide có trong [pcSlideImages.ts](src/data/training/pcSlideImages.ts) (dòng `slide: N`). Mỗi slide ra 2 file trong `public/training/pc/`: `slide-NN.webp` (1280px) và `slide-NN-thumb.webp` (400px). File của slide đã bỏ khỏi danh sách bị xóa.
- **Thêm / bớt / đổi thứ tự slide trong PPT**: sửa số slide + chú thích trong `pcSlideImages.ts` trước, rồi mới chạy lệnh. Số slide vượt quá số slide của file thì script báo lỗi.
- Slide có ảnh chụp email / màn hình hệ thống (tên, email nhân viên, mã khách, số đơn) → chỉ dùng cho web nội bộ.
- PowerShell chặn chạy script (*running scripts is disabled*) thì hỏi IT về Execution Policy.

## Build & triển khai

```bash
npm run build      # kết quả ở dist/
```

`dist/` là site tĩnh. App dùng `BrowserRouter`, nên web server phải trả `index.html` cho mọi đường dẫn không phải file tĩnh (SPA fallback). Nếu không, bấm F5 ở route con sẽ ra lỗi 404.

## Lịch sử thay đổi

### Tổng quan kế hoạch cải thiện UI

| Đợt | Commit | Đề xuất | Nội dung chính |
| --- | --- | --- | --- |
| 1 | `4712d8e` | 1 + 3 | Trạng thái tải / trống / lỗi dùng chung (skeleton, cảnh lỗi + Thử lại, cảnh trống luôn có nút). Toast dùng chung, xuất file có tiến trình. Fac Confirm báo "Đã lưu N ô", không hoàn tác. |
| 2 | `72f167f` | 2 | Thanh bộ lọc dùng chung ("Đang lọc: N", Xóa bộ lọc). Bộ lọc trên URL ở 5 trang. Đăng nhập xong quay lại đúng link. Xử lý link cũ / link sai. |
| 3 | `f15b72c` | 4 + 5 | Mật độ dòng nhớ theo người dùng, ghim cột (tự bật), tô màu hạn thống nhất, chữ số đều. Trang chủ "Việc của tôi hôm nay". Sửa thanh lọc Fac Confirm về bố cục cũ. |
| 4 | `b9bba9b` | 10 | Việc tồn: Cost tải chart song song với danh sách tháng; Machine Monitor không tải lại sơ đồ / danh sách tầng mỗi lần mở trang. |
| 5 | `758b7f6` | 6 | Dark mode / độ tương phản: control gốc của trình duyệt theo chế độ tối, chữ màu trạng thái đạt ≥ 4.5:1, chip Status của Backlog có bản màu cho chế độ tối. |
| 6 | `e5fd311` | 9 | Đo hiệu năng: Core Web Vitals (LCP, INP, CLS, FCP, TTFB) và thời gian "trang sẵn sàng" của 5 trang chính, ghi ra console khi bật (dev hoặc `?vitals=1`). |
| 7 | `f27802c` | 7 | Phím tắt: `?` bảng phím tắt, `/` vào ô tìm, `R` làm mới (chặn khi còn thay đổi chưa lưu). Thêm mục *Phím tắt* trong menu cài đặt. |
| 8 | `9e7f466` | 8 | Design token màu (`colorTokens.ts`, `theme.app`): theme MUI, kính panel, toast, bảng DataGrid đọc màu từ một chỗ. Giao diện giữ nguyên, đã so sánh theme sinh ra trước / sau: giống hệt. |

Nguyên tắc chung của mọi đợt: **mặc định giao diện như cũ**, phần mới chỉ thêm vào hoặc để người dùng tự bật.

### 2026-11-20 — Test tự động (Vitest)

- Thêm `vitest` 5.1.0 (devDependency), script `npm test` / `npm run test:watch`, `vitest.config.ts`. Chi tiết xem mục [Test](#test).
- 4 file test, 40 test, chạy khoảng 1 giây.
- **Test tìm ra 1 lỗi tương phản:** chữ đỏ (`error.main` #d32f2f) trên nền trang #eef3f8 chỉ đạt 4.46:1, dưới chuẩn 4.5:1.
  - Sửa: thêm token `statusText.error`. Chế độ sáng dùng #c62828 (= `error.dark`), chế độ tối dùng #e57373 (= `error.light`, như trước).
  - Thay đổi nhìn thấy được: chữ đỏ trạng thái ở chế độ sáng đậm hơn một chút. Áp dụng cho ô trễ hạn, Backlog Summary, nút trên toast lỗi, số âm và mức vượt ở Cost. Nền, viền, icon vẫn là `error.main`.

### 2026-11-20 — Vá lỗ hổng thư viện (npm audit)

`npm audit` báo 5 lỗ hổng (2 cao, 3 trung bình), đều ở **công cụ dev / build**, không nằm trong bundle chạy ở trình duyệt người dùng. Đã sửa bằng `npm audit fix`, không dùng `--force`, `package.json` không đổi, chỉ đổi `package-lock.json`. Sau khi sửa: 0 lỗ hổng.

| Gói | Trước → Sau | Lỗ hổng |
| --- | --- | --- |
| `vite` | 8.2.1 → 8.3.8 | Cao: dev server (`launch-editor` trên Windows, script chéo origin qua middleware, đọc file ngoài `server.fs.allow`) |
| `source-map-js` | 1.2.1 → 1.2.4 | Cao: treo event loop khi đọc source map độc |
| `minimatch` (qua `eslint` 10.14 → 10.15) | 10.2.6 → 11.0.9 | Trung bình: treo khi xử lý pattern |

- `vite` mới kéo theo `rolldown` 1.2.4 → 1.2.19. Bản này gộp các chunk dùng chung vào chunk khởi động, nên `index-*.js` lớn hơn: 509 kB → 705 kB.
  - Đã đo lại tổng JS tải lúc mở app (entry + modulepreload): khoảng 977 kB trong 21 file. Tắt tính năng gộp thì khoảng 993 kB trong 77 file.
  - Nghĩa là số byte tải lúc mở app gần như không đổi, nhưng số request giảm nhiều. Giữ mặc định.
- Đã kiểm tra: `tsc`, `oxlint`, `npm run build` đều qua. Chưa chạy thử `npm run dev` sau khi nâng.

### 2026-11-20 — Cost Monitoring: trạng thái trên URL

Trước đây F5 khi đang xem chi tiết 1 khung là về lưới 9 chart, và không gửi được link tới một khung / tháng.

| Phần | Nội dung | File |
| --- | --- | --- |
| Tham số URL | `month` (YYYY-MM, luôn ghi khi đã biết tháng), `week` (1–5), `frame` (`press-tsl`…). Dùng `useUrlFilters` như các trang khác | `costMonitoring/costUrlParams.ts` (mới), `CostMonitoringPage.tsx` |
| Khởi tạo từ link | `useCostMonitoring({ month, simuWeek })`. Có `month` trên link thì tải trước chart tháng đó song song với `/months` (trước đây chỉ tải trước tháng hiện tại) | `hooks/useCostMonitoring.ts` |
| Link cũ | Tháng không còn trong danh sách: toast báo và về tháng mới nhất (`requestedMonth` từ hook) | `CostMonitoringPage.tsx`, i18n `cost.linkMonthMissing` |
| Trang chủ | Thẻ Cost mở `?month=` của tháng đang đếm, thêm `&frame=` khi chỉ có 1 khung vượt | `userHome/todayTasks/useTodayTasks.ts` |

### 2026-11-20 — Rà lại chế độ focus của Cost Monitoring

Rà nhánh `feat/cost-monitoring-focus-view` (đã merge trước đợt 5) theo các quy ước của đợt 1–8.

| Vấn đề | Sửa | File |
| --- | --- | --- |
| Bấm mũi tên trong dropdown lọc cột / menu số dòng thì khung phía sau bị đổi, dropdown đóng mất | Mũi tên / Esc bỏ qua khi đang gõ, đang mở popup / hộp thoại. Mũi tên bỏ qua khi con trỏ trong bảng giao dịch (Esc vẫn thoát) | `CostDetailFocusView.tsx`, `CostDetailTransactionTable.tsx` (`data-cost-tx-table`) |
| Lỗi tải chi tiết / trang giao dịch chỉ có thanh đỏ, không thử lại được | Nút *Thử lại* (chi tiết: như nút ↻; trang giao dịch: gọi lại đúng trang đó) | `CostDetailFocusView.tsx`, `CostMonitoringPage.tsx`, `useCostMonitoring.ts` (`retry`) |
| Chữ đỏ / cam / xanh (`% Fluct`, vượt / dưới dự báo, số tiền âm) dùng thẳng `palette.*.main` | `statusTextColor` (đỏ ở chế độ tối và cam ở chế độ sáng giờ đủ tương phản) | `CostDetailFocusView.tsx`, `CostDetailTransactionTable.tsx` |
| Phím `/` không vào được ô tìm giao dịch | Ô tìm có `data-shortcut="search"` và gợi ý khi rê chuột | `CostDetailTransactionTable.tsx` |
| README còn mô tả drawer và xuất CSV | Cập nhật mục Cost Monitoring | `README.md` |

### 2026-11-20 — Design token

Đợt 8 (đề xuất 8). **Không đổi giao diện**: chỉ chuyển mã màu về một chỗ, giá trị giữ nguyên.

| Phần | Trước | Sau |
| --- | --- | --- |
| Theme MUI (`dashboardTheme.ts`) | ~70 mã màu ghi thẳng, nhiều giá trị lặp (nền trang ghi 3 lần, viền nút icon và chip trùng nhau…) | Đọc từ `colorTokens.ts`. Theme có thêm `theme.app` = token của chế độ hiện tại |
| Kính panel / header (`glassPanelSx`) | Ghi riêng, trùng giá trị với Card | `surface.panel`, `surfaceBorder.panel`, `shadow.surface` |
| Toast (`NotifyHost.tsx`) | Ghi riêng | `theme.app.surface.toast`, `theme.app.shadow.toast` |
| Bảng kính (`dataGridHeaderStyles.ts`) | 14 cặp màu sáng / tối khai báo đầu hàm | `grid.*` |
| Chữ cam trạng thái (`statusTones.ts`) | Hằng số riêng | `statusText.warning` |
| Lớp phủ khi đổi sáng / tối (`ThemeToggleButton.tsx`) | Ghi lại mã nền trang | `appTokens(mode).base.pageBg` |

- Kiểm chứng: script dựng theme (cả 2 chế độ) cùng `dataGridHeaderSx`, `glassPanelSx`, `statusTextColor` qua Vite SSR, ghi ra JSON trước và sau khi sửa. So sánh 2 file: **giống hệt**.
- Chưa chuyển (làm dần khi sửa tới): style riêng của sidebar (`sidebarStyles.ts`, gradient riêng), Shipment heatmap, Backlog Summary, các trang Cost / EVN / AI Logs. Màu minh hoạ thì giữ nguyên (xem quy ước).

### 2026-11-20 — Phím tắt

Đợt 7 (đề xuất 7). Chỉ thêm vào: không bấm phím thì giao diện như cũ. Thay đổi nhìn thấy duy nhất là thêm dòng *Phím tắt* trong menu cài đặt ở chân sidebar.

| Phím | Làm gì | Ghi chú |
| --- | --- | --- |
| `?` | Mở bảng phím tắt (chung + phím riêng từng trang) | Ở Machine Locator, `?` vẫn mở hướng dẫn riêng của trang như trước |
| `/` | Vào ô tìm kiếm của trang đang mở (chọn sẵn chữ cũ) | Không có ô tìm thì mở hộp tìm trang (như `Ctrl+K`) |
| `R` | Làm mới dữ liệu (bấm nút ⟳ đang hiện) | Nút đang tải / bị khóa thì bỏ qua. Fac Confirm còn ô sửa chưa lưu thì không làm mới, hiện cảnh báo |

- Không bắt phím khi đang gõ, khi focus nằm trong bảng / hộp thoại / menu, hoặc khi có hộp thoại đang mở.
- Không thêm phím chuyển trang kiểu `g` + chữ: đã có `Ctrl+K`, và Machine Locator đang dùng `g`, `f`, `s` cho việc chỉnh khung.
- Cho người dùng biết có phím tắt:
  - Tooltip nút ⟳ có ô phím `R`. Ô tìm có gợi ý khi rê chuột.
  - Toast giới thiệu 1 lần cho mỗi người.
  - Mẹo theo ngữ cảnh khi người dùng làm bằng chuột lần thứ 2 (bấm ⟳, bấm vào ô tìm).
  - Tối đa 1 mẹo mỗi phiên. Đã tự dùng phím đó thì không nhắc. File: `shortcuts/shortcutTips.ts`.
- File: `components/common/shortcuts/` (mới), `HeaderAction.tsx` (`data-header-action`), `FilterControls.tsx` (`data-shortcut`), ô tìm của Machine Monitor / Machine Locator, `MainLayout.tsx`, `SidebarSettingsMenu.tsx`, `FacConfirmPage.tsx` (`useUnsavedChangesGuard`), i18n `shortcuts.*`.

### 2026-11-20 — Đo hiệu năng (web-vitals)

Đợt 6 (đề xuất 9). Không đổi giao diện. Chỉ chạy khi bật, cách dùng xem mục [Đo hiệu năng](#đo-hiệu-năng-web-vitals).

| Phần | Nội dung | File |
| --- | --- | --- |
| Core Web Vitals | Thư viện `web-vitals` 6.2.3 (bản attribution). Tải lúc trình duyệt rảnh, thành chunk riêng ~5 kB gzip, chỉ khi bật. Đăng ký muộn vẫn đo đúng từ đầu vì thư viện dùng buffered PerformanceObserver | `utils/webVitals.ts`, `main.tsx` (`startWebVitals`) |
| "Trang sẵn sàng" | `usePageReadyMetric(name, ready)` ghi thời gian từ lúc mở trang tới lần vẽ đầu tiên có dữ liệu, mỗi lần mở trang ghi 1 lần. Đã gắn ở Backlog, Fac Confirm, Shipment, Cost Monitoring, Machine Monitor | `hooks/usePageReadyMetric.ts` và 5 trang |
| Lúc bắt đầu chuyển trang | Lấy từ Navigation API (Chrome / Edge), ngay lúc URL đổi, trước khi chunk của trang lazy tải xong. Dự phòng: lúc bấm sidebar (`setNavPending`) và lúc router đổi đường dẫn (`MainLayout`). Đổi query (bộ lọc trên URL) không tính là chuyển trang | `utils/webVitals.ts`, `layout/navPending.ts`, `layout/MainLayout.tsx` |
| Chi tiết INP | Kèm phần tử vừa bấm (ghi lại lúc bấm, nên vẫn biết kể cả khi phần tử đã bị gỡ khỏi DOM, vd menu đã đóng), thời gian 3 pha *chờ · xử lý · vẽ* và script chạy lâu nhất | `utils/webVitals.ts` |
| Bớt log lặp | `reportAllChanges` báo cả thay đổi rất nhỏ (CLS 0.0001 mỗi lần thanh tiến trình chạy). Cùng giá trị sau khi làm tròn thì không in lại | `utils/webVitals.ts` |

**Sửa từ số đo đầu tiên: nhảy bố cục ở bảng dữ liệu.** Fac Confirm đo được CLS 0.206 (cần cải thiện), Backlog 0.066. Phần tử nhảy là `MuiDataGrid-filler`.

- Nguyên nhân: style bảng tô nền màu header cho mọi `.MuiDataGrid-filler`. Ngoài phần đệm trong header, quy tắc này còn tô cả khoảng trống dưới các dòng (`flex: 1 0 auto`). Khối nền lớn này bị các dòng đẩy xuống mỗi lần dữ liệu về.
- Sửa: chỉ tô phần đệm trong header (`.MuiDataGrid-columnHeaders .MuiDataGrid-filler`), giống mặc định của MUI. File: `theme/dataGridHeaderStyles.ts`.
- Thay đổi nhìn thấy được: khi bảng ít dòng, khoảng trống phía dưới mang màu nền bảng thay vì màu header. Áp dụng cho bảng ở Backlog, Fac Confirm, Shipment.

- Chưa có nơi thu thập tập trung (backend chưa có API nhận số liệu), nên mỗi người đo trên máy mình qua console.

### 2026-11-20 — Dark mode và độ tương phản

Đợt 5 (đề xuất 6). Chế độ sáng (mặc định) gần như giữ nguyên, chỉ đổi màu cam của chữ (xem bảng). Phần lớn thay đổi chỉ có tác dụng ở chế độ tối.

Đo bằng tỉ lệ tương phản WCAG; chữ thường cần ≥ 4.5:1.

| Chỗ | Trước | Sau | File |
| --- | --- | --- | --- |
| Control gốc của trình duyệt ở chế độ tối (popup lịch của ô ngày, thanh cuộn, dropdown, ô autofill) | Vẫn sáng trên nền tối | Tối theo theme (`color-scheme: dark`). Chế độ sáng không đổi | `App.tsx` (`CssBaseline enableColorScheme`) |
| Icon lịch của ô ngày ở chế độ tối | Đảo màu bằng `filter: invert()` | Trình duyệt tự vẽ icon sáng, bỏ invert (để invert sẽ thành icon tối) | `theme/dashboardTheme.ts`, `filterBar/FilterControls.tsx` |
| Ô "sắp tới hạn" (cam) trong bảng, **chế độ sáng** | `warning.main` #ed6c02 ≈ 2.8:1 | Cam đậm #c2410c ≈ 4.6:1 (nền tô nhạt giữ nguyên) | `theme/statusTones.ts` (`statusTextColor`), `theme/dataGridHeaderStyles.ts` |
| Ô "trễ hạn" (đỏ) trong bảng và Backlog Summary, chế độ tối | `error.main` ≈ 4.1:1; dòng phụ của Summary (đỏ mờ 76%) ≈ 2.8:1 | `error.light` ≈ 5:1 | `dataGridHeaderStyles.ts`, `BacklogSummaryCell.tsx` |
| Nút trên toast (vd *Thử lại*), **chế độ sáng**, toast cảnh báo | Cam #ed6c02 ≈ 3.1:1 | Cam đậm #c2410c. Sọc màu và icon giữ nguyên | `notify/NotifyHost.tsx` |
| Chip Status của Backlog, chế độ tối | WIP #2563eb ≈ 3.1:1, NYI #64748b ≈ 3.3:1 | Bản sáng hơn cùng sắc (#60a5fa, #94a3b8, #fbbf24, #2dd4bf), ≥ 5.9:1 | `backlog/backlogStatus.tsx` (`BACKLOG_STATUS_COLORS_DARK`), `backlogColumns.tsx` |
| Export List, Sales Status, các trang "sắp ra mắt" | Gọi `useColorScheme()` để truyền nút sáng/tối vào header, nhưng header đã bỏ nút này (đã chuyển sang sidebar) | Bỏ code thừa, giao diện không đổi | `PlaceholderPage.tsx`, `ExportListPage.tsx`, `SalesStatusPage.tsx` |

- Chưa đổi (để giữ giao diện sáng như cũ): `text.secondary` #64748b trên nền trang #eef3f8 ≈ 4.3:1; chip Status *NY PROCESS* (cam #d97706 ≈ 2.9:1) và *Finished* ở chế độ sáng.
- Các phần vốn đã tối cố định (bảng LED, "Việc của tôi hôm nay", màn đăng nhập, mascot, kho 3D) và bản vẽ nền trắng (Machine Locator / Monitor) giữ nguyên ở cả hai chế độ.

### 2026-11-19 — Việc tồn: tải nhanh hơn ở Cost Monitoring và Machine Monitor

Đợt 4 (đề xuất 10). Không đổi giao diện, chỉ bớt lượt chờ và request thừa.

| Trang | Trước | Sau | File |
| --- | --- | --- | --- |
| Cost Monitoring | Chờ `/months` xong mới gọi `/chart` (2 lượt nối tiếp) | Gọi `/chart` tháng hiện tại song song với `/months`, cùng key cache. Đúng tháng mới nhất thì dùng lại luôn; khác tháng thì tải như cũ | `hooks/useCostMonitoring.ts` |
| Machine Monitor | Mỗi lần tải dữ liệu (mở lại trang sau 1 phút, tự làm mới 5 phút) đều tải lại sơ đồ tầng; mỗi lần quay lại trang đều gọi `/floors` | Sơ đồ tầng và danh sách tầng giữ 10 phút. Nút *Làm mới* vẫn tải lại sơ đồ. Có ghi ở Machine Locator thì tự hết hạn | `hooks/useMonitorData.ts`, `pages/monitoring/MachineMonitorPage.tsx`, `services/machineLocatorService.ts` (`onMachineStoreWrite`) |

- Không cần backend thêm API "tháng mới nhất". Backend `/chart` không truyền `month` sẽ trả tháng hiện tại, chứ không phải tháng mới nhất trong `/months`, nên frontend tự tải trước như trên.

### 2026-11-19 — Nâng cấp bảng dữ liệu và "Việc của tôi hôm nay"

Đợt 3 trong kế hoạch cải thiện UI (đề xuất 4 và 5).

#### Bảng dữ liệu (đề xuất 4)

| Nội dung | File |
| --- | --- |
| Mật độ dòng gọn / vừa / thoáng, nhớ theo người đăng nhập (`grid-density:<MSNV>:<bảng>`) | `uiPreferences.ts`, `useGridPreferences.ts`, toolbar của Backlog / Fac Confirm / Shipment |
| Ghim cột bằng CSS sticky, chỉ khi người dùng chọn ở menu cột (mặc định không ghim, giữ nguyên giao diện cũ) | `ReusableDataGrid.tsx`, `gridPinContext.ts`, `ExcelColumnMenu.tsx`, `dataGridHeaderStyles.ts` |
| Tô màu hạn thống nhất (đỏ trễ hạn, cam ≤ 2 ngày): cột Export Date của Backlog / Shipment, Backlog Summary dùng cùng hàm | [theme/statusTones.ts](src/theme/statusTones.ts), `backlogColumns.tsx`, `BacklogSummaryCell.tsx` |
| Chữ số cùng độ rộng cho mọi ô của bảng | `dataGridHeaderStyles.ts` |

#### Trang chủ (đề xuất 5)

- Thêm bảng **Việc của tôi hôm nay** (`components/userHome/todayTasks/`) với 3 thẻ: Fac Confirm, Cost, Máy cảnh báo. Bấm vào là mở trang đã lọc sẵn (dùng link URL của Đợt 2).
- Vị trí: màn ≥ 1200px treo giữa bảng LED và thẻ nhân viên, không lấy chiều cao của kệ hàng. Màn hẹp hơn thành dải ngang bên dưới.
- Số liệu lấy từ API có sẵn: `/fac-confirm/process-groups`, `/cost-monitoring/chart` (`/months` khi tháng này chưa có số), `/machine-locator/floors` + `/machine-monitor/hse` từng tầng.

#### Sửa giao diện sau khi kiểm tra

- **Thanh lọc Fac Confirm bị chật**, dải thẻ Rough / Heat / Fine bị cắt (lỗi từ Đợt 2):
  - Bỏ khoảng trống co giãn trong `FilterBar`, nhóm bên phải đẩy bằng `margin-left: auto`.
  - Thêm chế độ `compact` cho Fac Confirm: giữ 1 hàng, không lọc thì không hiện nút, có lọc thì chỉ 1 nút icon kèm số.
  - Ô tìm được co lại như trước (tối thiểu 140px).
- **Ghim cột đổi sang tự bật**: lúc đầu ghim sẵn Aufnr và đưa lên đầu bảng, làm đổi thứ tự cột quen thuộc. Giờ mặc định không ghim gì.

#### Chưa làm / còn lại

- Ghim cột chưa áp cho các bảng không dùng `ReusableDataGrid` (EVN, ODBF, AI Logs) và bảng chi tiết Shipment (dùng menu cột mặc định).
- Cost Monitoring chưa có bộ lọc trên URL, nên thẻ Cost chỉ mở trang (tháng mặc định).
- Đề xuất 6–10: dark mode / độ tương phản, phím tắt, design token, đo hiệu năng, việc tồn (API "tháng mới nhất" của Cost, Machine Monitor tải lại sơ đồ).

### 2026-11-19 — Thanh bộ lọc dùng chung và bộ lọc trên URL

Đợt 2 trong kế hoạch cải thiện UI (đề xuất 2). Cách dùng xem ở mục [Quy ước](#cấu-trúc-thư-mục).

#### Thêm mới

| File | Nội dung |
| --- | --- |
| [components/common/filterBar/](src/components/common/filterBar/) | `FilterBar` (khung + "Đang lọc: N" + *Xóa bộ lọc*), `FilterSearch`, `FilterText`, `FilterSelect`, `FilterDate`, `FilterDateRange` |
| [hooks/useUrlFilters.ts](src/hooks/useUrlFilters.ts) | Đồng bộ bộ lọc ⇄ URL (`readUrlParams`, `useUrlFilters`, `urlParam.*`) |
| [hooks/useDebouncedField.ts](src/hooks/useDebouncedField.ts) | Ô nhập chỉ đẩy giá trị lên sau khi ngừng gõ (tách từ AI Logs) |
| [facConfirm/facConfirmFilters.ts](src/components/facConfirm/facConfirmFilters.ts) | Division, Heat Type theo Division, tham số URL của Fac Confirm |

#### Thay đổi theo trang

| Trang | Tham số URL | Thay đổi khác |
| --- | --- | --- |
| Fac Confirm | `div`, `expD`, `procGrp`, `classify`, `heat`, `q` | Thêm "Đang lọc" + *Xóa bộ lọc* (xóa tìm, loại hàng, Heat Type, lọc cột; giữ Division / ngày / công đoạn). Đợt 3 đổi sang kiểu gọn (nút icon) để giữ bố cục cũ |
| Backlog | `q`, `status`, `div`, `process`, `shipBy`, `prodD` | Ô tìm có debounce 300 ms (trước đây mỗi phím gõ gọi API một lần); bỏ nút *Clear all* trùng ở hàng chip |
| Shipment | `from`, `to` (khoảng đang áp dụng) | Nút *14 Days* thay bằng *Xóa bộ lọc* (về 2 tuần mặc định); chọn ngày tự giữ from ≤ to |
| AI Logs | `from`, `to`, `user`, `q`, `ok`, `source`, `slower`, `screen` | Ô ngày đổi từ DatePicker sang ô ngày chung; *Đặt lại* thành *Xóa bộ lọc* (vẫn giữ tab màn hình) |
| EVN | `month`, `scope`, `unit`, `view` (cùng `tab` đã có) | Đổi tab Import không còn xóa các tham số khác |
| Đăng nhập | — | Mở link khi chưa đăng nhập: đăng nhập xong quay lại đúng link (trước đây chỉ giữ pathname và luôn về trang chủ) — `ProtectedRoute`, `LoginPage` |
| Backlog, Fac Confirm, Shipment, AI Logs | — | Link cũ không còn dữ liệu: cảnh *"Không tìm thấy kết quả phù hợp"* + mô tả bộ lọc + *Xóa bộ lọc* (Fac Confirm thêm *Về hôm nay*). Tham số sai trên link: bỏ qua + toast cảnh báo. Thêm `FilteredEmptyState`, `EmptyStateAction` tách file riêng |

#### Chưa làm / còn lại

- Lọc theo cột kiểu Excel và ô Summary (Backlog) chưa lên URL vì dữ liệu dài và phức tạp.
- Đợt tiếp theo: đề xuất 4 (DataGrid: mật độ dòng, ghim cột mã, tô màu thống nhất) và đề xuất 5 (Trang chủ "Việc của tôi hôm nay", thẻ bấm vào đi thẳng tới trang đã lọc sẵn bằng link URL ở trên).

### 2026-11-19 — Thống nhất trạng thái tải / trống / lỗi và thông báo

Đợt 1 trong kế hoạch cải thiện UI (đề xuất 1 + 3). Cách dùng xem ở mục [Quy ước](#cấu-trúc-thư-mục).

#### Thêm mới

| File | Nội dung |
| --- | --- |
| [components/common/loadState/](src/components/common/loadState/) | `PageSkeleton` (skeleton theo hình nội dung), `AsyncContent` (chọn nội dung / skeleton / lỗi / trống), `EmptyStateAction` (nút *Xóa bộ lọc* / *Làm mới*) |
| [components/common/notify/](src/components/common/notify/) | `notify.*` (store toast), `NotifyHost` (hiển thị toast), `notifyExport` (toast tiến trình xuất file) |
| [hooks/useDelayedFlag.ts](src/hooks/useDelayedFlag.ts) | Chỉ bật cờ khi trạng thái kéo dài quá 300 ms |
| [utils/download.ts](src/utils/download.ts) | Đọc file tải về kèm tiến trình, lấy tên file từ `Content-Disposition`, lưu file |

#### Thay đổi theo trang

| Trang | Trước | Sau |
| --- | --- | --- |
| Shipment | Spinner; không có trạng thái trống | Skeleton heatmap; cảnh trống có *Xóa bộ lọc* (về 2 tuần mặc định) / *Làm mới* |
| ODBF | Spinner trong từng ma trận | Skeleton bảng; cảnh trống có *Làm mới* |
| Machine Monitor | Dòng chữ "Đang tải…" | Skeleton bản đồ + danh sách; cảnh lỗi chung kèm *Thử lại* |
| AI Logs | Spinner khi mở tab; Snackbar lỗi xuất file | Skeleton; toast tiến trình xuất Excel |
| Backlog, Fac Confirm | Lỗi xuất Excel chỉ ghi ra console | Toast tiến trình / xong / lỗi |
| Fac Confirm | `FacConfirmEditErrorSnackbar` riêng (đã xoá) | Toast cảnh báo / lỗi; lưu xong báo *"Đã lưu N ô"*, **không có Hoàn tác** |
| Cost Monitoring | Snackbar nạp OT; Alert lỗi xuất CSV giao dịch | Toast; xuất CSV có tiến trình theo số trang đã tải |
| AI Logs › Phòng thay đồ, Bộ test | Snackbar riêng | Toast |

#### Service

- `exportBacklogExcel`, `exportFacConfirmExcel`, `exportAiLogsExcel` và `exportCostTransactionsExcel` nhận thêm `onProgress` và trả về tên file. Phần tải file trùng lặp được gom về `utils/download.ts`.
- Sửa kiểu `FacConfirmProcessTimeResponse` cho khớp response thật của backend: `{ updated, clientIp, machineName }`.

#### Chưa làm / còn lại

- Skeleton có sẵn ở Cost Monitoring và EVN chưa áp độ trễ 300 ms.
- Giữ nguyên Snackbar gợi ý chất lượng đồ hoạ (User Home) và thanh thông báo của Machine Locator, vì đó không phải phản hồi lưu / nhập / xuất.
- Đợt tiếp theo: `FilterBar` dùng chung và lưu bộ lọc lên URL (đề xuất 2).
