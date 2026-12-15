// Đoạn code mẫu + README tích hợp SSO cho site khác (tab "Thêm SSO cho web khác").
// Trang (SsoIntegrateGuide) và file README tải về dùng CHUNG các hằng ở đây → luôn khớp nhau.
// Nguồn: dev_manager_be (SsoController, SsoTicketService), web_stack (web/sso.html),
// backlog-be (ProductionControlSessionRepository.consumeSsoTicket, ProductionControlAuthService.exchangeSsoTicket),
// backlog-web (main.tsx, authService.consumeSsoTicketFromUrl, services/ssoRedirect.ts).

export const SQL_GRANT = `USE F2Database;
-- site chỉ cần đọc + đánh dấu ticket đã dùng
GRANT SELECT, UPDATE ON dbo.F2_ProductionControl_SsoTicket TO [<user DB của site>];`

export const SQL_CONSUME = `-- Dùng ticket (đúng 1 lần). Không ra dòng nào ⇒ 401.
UPDATE dbo.F2_ProductionControl_SsoTicket
SET UsedAt = DATEADD(HOUR, 7, SYSUTCDATETIME()), UsedBy = '<APP_CODE>'
OUTPUT INSERTED.EmpCode
WHERE TicketHash = CAST(@ticketHash AS CHAR(64))
  AND UsedAt IS NULL
  AND ExpiresAt > DATEADD(HOUR, 7, SYSUTCDATETIME());`

export const JAVA_HASH = `// ticketHash = SHA-256 của ticket (UTF-8), hex chữ thường, 64 ký tự
String ticketHash = HexFormat.of().formatHex(
    MessageDigest.getInstance("SHA-256")
        .digest(ticket.trim().getBytes(StandardCharsets.UTF_8)));`

export const JAVA_EXCHANGE = `// Spring Boot + JdbcTemplate. Endpoint PUBLIC: đưa vào danh sách bỏ qua filter kiểm token.
@PostMapping("/api/<app>/auth/sso/exchange")
public LoginResponse ssoExchange(@RequestBody(required = false) Map<String, String> body) {
    String ticket = body == null ? null : body.get("ticket");
    if (ticket == null || ticket.isBlank() || ticket.length() > 100) throw unauthorized();

    String empCode = jdbc.query("""
            UPDATE F2Database.dbo.F2_ProductionControl_SsoTicket
            SET UsedAt = DATEADD(HOUR, 7, SYSUTCDATETIME()), UsedBy = ?
            OUTPUT INSERTED.EmpCode
            WHERE TicketHash = CAST(? AS CHAR(64))
              AND UsedAt IS NULL
              AND ExpiresAt > DATEADD(HOUR, 7, SYSUTCDATETIME())
            """, (rs, i) -> rs.getString("EmpCode"), "<APP_CODE>", sha256Hex(ticket.trim()))
        .stream().findFirst().orElseThrow(this::unauthorized);   // 0 dòng ⇒ 401

    // Như đăng nhập thành công: kiểm tra tài khoản còn hiệu lực, tạo phiên, trả response giống /login
    return loginService.createSessionFor(empCode.trim().toUpperCase(Locale.ROOT));
}`

export const JS_FE = `// Chạy lúc khởi động, TRƯỚC router và trước khi kiểm tra đăng nhập
const url = new URL(location.href)
const ticket = url.searchParams.get('sso_ticket')
if (ticket) {
  url.searchParams.delete('sso_ticket')            // xoá khỏi URL dù đổi được hay không
  history.replaceState(history.state, '', url.pathname + url.search + url.hash)
  const res = await fetch(\`\${API}/…/auth/sso/exchange\`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticket }),
  })
  if (res.ok) saveLikeNormalLogin(await res.json()) // lỗi ⇒ để luồng login thường xử lý
}
renderApp()`

export const JS_SILENT = `// Chưa có token (hoặc /me → 401) -> sang dashboard xin vé, quay về kèm ?sso_ticket
// Bản đầy đủ: backlog-web src/services/ssoRedirect.ts
const DASHBOARD_URL = import.meta.env.VITE_DASHBOARD_URL   // trống = tắt
function redirectToDashboardSso() {
  if (!DASHBOARD_URL || sessionStorage.getItem('sso.suppress')) return false
  const last = Number(sessionStorage.getItem('sso.redirectAt') ?? 0)
  if (Date.now() - last < 60_000) return false             // mỗi tab 1 lần / 60s: không lặp
  sessionStorage.setItem('sso.redirectAt', String(Date.now()))
  const back = new URL(location.href)
  back.searchParams.delete('sso_ticket'); back.searchParams.delete('sso_error')
  const to = new URL('sso.html', DASHBOARD_URL.replace(/\\/?$/, '/'))
  to.searchParams.set('return', back.href)
  location.replace(to.href)
  return true
}
// Khởi động: xoá ?sso_error, đổi ?sso_ticket (nếu có), rồi:
if (!hasToken() && redirectToDashboardSso()) { /* đang chuyển trang: không render */ }
// Bấm Đăng xuất: sessionStorage.setItem('sso.suppress', '1')`

export const SQL_ENABLE = `UPDATE KVH.dbo.F2_websites SET sso_enabled = 1 WHERE url LIKE '<url của site>%';
SELECT id, name, url, sso_enabled FROM KVH.dbo.F2_websites WHERE sso_enabled = 1;`

const fence = (lang: string, code: string) => `\`\`\`${lang}\n${code}\n\`\`\``

const FLOW = `BẤM CARD (luôn có)
  Dashboard ──POST /api/auth/sso/ticket { websiteId } + Bearer──▶ dev_manager_be
  dev_manager_be ──INSERT (TicketHash, EmpCode, +60s)──▶ F2_ProductionControl_SsoTicket
  Dashboard ──mở tab: <url site>?sso_ticket=…──▶ Site FE
  Site FE ──xoá ?sso_ticket, POST …/auth/sso/exchange { ticket }──▶ Site BE
  Site BE ──UPDATE … SET UsedAt OUTPUT EmpCode──▶ F2_ProductionControl_SsoTicket
  Site BE ──tạo phiên như /login──▶ Site FE (lưu token, vẽ trang)

MỞ THẲNG SITE (bước 4, nên làm)
  Site FE (không có token / /me 401) ──location.replace──▶ <dashboard>/sso.html?return=<url hiện tại>
  sso.html ──POST /api/auth/sso/ticket { returnUrl } + token dashboard──▶ dev_manager_be (… như trên)
  sso.html ──location.replace──▶ <url hiện tại>?sso_ticket=…        (dashboard chưa đăng nhập: ?sso_error=login_required)
  … rồi đổi ticket y như bấm card`

const FLOW_EN = `CARD CLICK (always available)
  Dashboard ──POST /api/auth/sso/ticket { websiteId } + Bearer──▶ dev_manager_be
  dev_manager_be ──INSERT (TicketHash, EmpCode, +60s)──▶ F2_ProductionControl_SsoTicket
  Dashboard ──opens tab: <site url>?sso_ticket=…──▶ Site FE
  Site FE ──remove ?sso_ticket, POST …/auth/sso/exchange { ticket }──▶ Site BE
  Site BE ──UPDATE … SET UsedAt OUTPUT EmpCode──▶ F2_ProductionControl_SsoTicket
  Site BE ──create a session like /login──▶ Site FE (store token, render)

DIRECT OPEN (step 4, recommended)
  Site FE (no token / /me 401) ──location.replace──▶ <dashboard>/sso.html?return=<current url>
  sso.html ──POST /api/auth/sso/ticket { returnUrl } + dashboard token──▶ dev_manager_be (… as above)
  sso.html ──location.replace──▶ <current url>?sso_ticket=…        (dashboard signed out: ?sso_error=login_required)
  … then the ticket is exchanged exactly like a card click`

/** README.md tích hợp SSO cho 1 site khác (tải về từ tab "Thêm SSO cho web khác"). */
export function buildSsoReadme(en: boolean): string {
  const today = new Date().toISOString().slice(0, 10)

  if (en) {
    return `# SSO from IT PRO Dashboard — integration guide for \`<site name>\`

> Exported from Production Control › Admin › Permissions › SSO & Session on ${today}.
> Replace every \`<…>\` placeholder. The reference implementation is Backlog (backlog-web + backlog-be).

## 1. What you get

Users already signed in to **IT PRO Dashboard** get into your site without typing a password:

- **Card click** — clicking the site's card on the dashboard signs them in.
- **Direct open** (step 4, recommended) — a bookmark or typed URL also signs them in, through the dashboard.

The dashboard side (IT PRO Dashboard, \`dev_manager_be\`, \`sso.html\`, the ticket table) is **already done**. Only your site has work to do.

The ticket carries **no** employee code: it is 32 random bytes. The dashboard writes *"this ticket = employee X"* into a shared table; your BE looks it up once.

## 2. Flow

${fence('text', FLOW_EN)}

## 3. Requirements

- Users sign in with their **employee code** (\`HSE_Patrol_Account\`) — the ticket only maps to an \`EmpCode\`.
- Your BE can reach **F2Database** (same SQL Server).
- Your site has its **own login / session** and a card in \`KVH.dbo.F2_websites\`.

A site with another account system, or no access to F2Database, needs a separate design.

## 4. Steps

### Step 1 — IT · DB: grant access to the ticket table

Your site only reads tickets and marks them used. Sharing the \`kvh_write\` user (like Backlog)? It already has access.

${fence('sql', SQL_GRANT)}

### Step 2 — Dev BE: endpoint that swaps a ticket for a session

- \`POST …/auth/sso/exchange { ticket }\` — **public** (outside the token filter); it checks the ticket itself.
- Hash: SHA-256 of the UTF-8 string, **lowercase hex** (64 chars) — must match what dev_manager_be stored.
- One conditional \`UPDATE … OUTPUT INSERTED.EmpCode\`. Zero rows → **401**. \`UsedBy\` = your app code (Backlog uses \`PCW\`).
- Got an EmpCode → check the account is still active → create a session exactly like a successful login → same response as \`/login\`.

${fence('sql', SQL_CONSUME)}

${fence('java', JAVA_HASH)}

${fence('java', JAVA_EXCHANGE)}

### Step 3 — Dev FE: pick up the ticket at startup

- Run it **before the router** and the auth check (a redirect to \`/login?returnUrl=…\` first would drop the ticket).
- Always remove \`sso_ticket\` from the URL, success or not.
- On error do nothing — the normal login page takes over.
- Recommended: if another token is already stored, log it out and clear caches.

${fence('ts', JS_FE)}

### Step 4 — Dev FE (recommended): direct open → ask the dashboard

- No token, or \`/me\` returns 401 → \`location.replace(<dashboard>/sso.html?return=<current url>)\`.
- The dashboard comes back with \`?sso_ticket=…\` (step 3 handles it) or \`?sso_error=…\` → remove it, show the normal login.
- **Loop guard**: at most once per tab every 60 s (sessionStorage).
- Sign out → disable it in that tab, otherwise signing out signs the user straight back in.
- Do not set \`Referrer-Policy: no-referrer\`: sso.html returns automatically only when the Referer is your site (otherwise it shows a "Back to …" link).

${fence('ts', JS_SILENT)}

### Step 5 — IT · DB: turn SSO on for the site

- Only IT can enable it (SQL, no button). Deploy steps 2–4 first, then enable.
- The card url must match **http(s) + host + port** of the address users open — a direct open (step 4) gets a ticket only then (e.g. machine name vs IP → 400 \`SSO_DISABLED\`).

${fence('sql', SQL_ENABLE)}

## 5. Contract

| Item | Value |
|---|---|
| Ticket | 32 random bytes, base64url, ≤ 100 chars |
| Stored as | \`TicketHash\` = SHA-256 hex, lowercase, \`CHAR(64)\` |
| Lifetime | 60 s, single use (\`UsedAt\`) |
| Time columns | Vietnam time: \`DATEADD(HOUR, 7, SYSUTCDATETIME())\` |
| URL params | \`sso_ticket\` (ticket) · \`sso_error\` = \`login_required\` / \`sso_failed\` |
| Dashboard page | \`<dashboard>/sso.html?return=<url-encoded current url>\` |
| Ticket API | dev_manager_be \`POST /api/auth/sso/ticket\` \`{ websiteId }\` or \`{ returnUrl }\` |

## 6. Done when

- [ ] Refresh the dashboard → click the card → Network: \`ticket\` 200
- [ ] New tab: \`exchange\` 200 → lands on the home page
- [ ] Address bar no longer contains \`sso_ticket\`
- [ ] Sending the same ticket again → 401
- [ ] Logging out of the site leaves the dashboard signed in
- [ ] Step 4: open the site URL directly while signed out (dashboard signed in) → signed in on that page
- [ ] Step 4: dashboard signed out → back to your normal login page, no loop

## 7. Troubleshooting (F12 → Network, tick Preserve log)

| Symptom | Cause → fix |
|---|---|
| No \`ticket\` request on card click | \`sso_enabled\` not 1 / dashboard not refreshed / not signed in to the dashboard |
| \`ticket\` 400 \`SSO_DISABLED\` | Enable \`sso_enabled\`; with \`returnUrl\`: host/port differs from the card url |
| \`ticket\` 500 permission / invalid object | GRANT on \`F2_ProductionControl_SsoTicket\` / run \`itpro_sso_ticket.sql\` |
| Lands on \`/login?returnUrl=…\`, no \`exchange\` | FE handles the router before the ticket → move step 3 before the router |
| \`exchange\` 401 | Ticket used / expired; if always: the BEs use different time conventions (must be VN time) |
| Direct open never visits the dashboard | Step 4 not built / dashboard URL not configured / tab tried < 60 s ago / just signed out |
| \`sso.html\` 404 | Old web_stack build on the dashboard |
| Back with \`sso_error=login_required\` | Dashboard not signed in on this browser |
| Signed in but menus missing / 403 | Permissions of your app (SSO grants nothing) |

## 8. Security

- Never log the ticket or tokens. The DB only stores hashes.
- The exchange endpoint is public by design: a ticket is unguessable (256 bits), valid 60 s and usable once.
- The dashboard only sends tickets to registered SSO sites (\`F2_websites\`, matching origin).
- The ticket travels in clear text on the LAN (http), like every token today.
`
  }

  return `# SSO từ IT PRO Dashboard — hướng dẫn tích hợp cho \`<tên site>\`

> Xuất từ Production Control › Admin › Phân quyền › SSO & Session ngày ${today}.
> Thay mọi chỗ \`<…>\`. Bản làm mẫu là Backlog (backlog-web + backlog-be).

## 1. Được gì

Người dùng đã đăng nhập **IT PRO Dashboard** vào site của bạn mà không phải gõ mật khẩu:

- **Bấm card** — bấm card của site trên dashboard là tự đăng nhập.
- **Mở thẳng** (bước 4, nên làm) — bookmark hay gõ địa chỉ cũng tự đăng nhập, thông qua dashboard.

Phía dashboard (IT PRO Dashboard, \`dev_manager_be\`, \`sso.html\`, bảng ticket) **đã có sẵn**. Chỉ site của bạn phải làm thêm.

Ticket **không** chứa MSNV: chỉ là 32 byte ngẫu nhiên. Dashboard ghi *"ticket này = MSNV X"* vào bảng chung; BE của bạn tra 1 lần.

## 2. Luồng

${fence('text', FLOW)}

## 3. Điều kiện

- Người dùng đăng nhập bằng **mã NV** (\`HSE_Patrol_Account\`) — ticket chỉ cho biết \`EmpCode\`.
- BE của site kết nối được **F2Database** (cùng SQL Server).
- Site có **đăng nhập / phiên riêng** và có card trong \`KVH.dbo.F2_websites\`.

Site dùng hệ tài khoản khác, hoặc không kết nối được F2Database → cần thiết kế riêng.

## 4. Các bước

### Bước 1 — IT · DB: cấp quyền bảng ticket

Site chỉ đọc và đánh dấu ticket đã dùng. Dùng chung user \`kvh_write\` (như Backlog) thì đã có quyền.

${fence('sql', SQL_GRANT)}

### Bước 2 — Dev BE: endpoint đổi ticket lấy phiên

- \`POST …/auth/sso/exchange { ticket }\` — **public** (không qua filter bắt token), tự kiểm tra ticket.
- Băm: SHA-256 của chuỗi UTF-8, **hex chữ thường** (64 ký tự) — phải khớp cách dev_manager_be lưu.
- Một lệnh \`UPDATE … OUTPUT INSERTED.EmpCode\` có điều kiện. 0 dòng → **401**. \`UsedBy\` = mã app của site (Backlog dùng \`PCW\`).
- Có EmpCode → kiểm tra tài khoản còn hiệu lực → tạo phiên y như đăng nhập thành công → trả response giống \`/login\`.

${fence('sql', SQL_CONSUME)}

${fence('java', JAVA_HASH)}

${fence('java', JAVA_EXCHANGE)}

### Bước 3 — Dev FE: nhận ticket lúc khởi động

- Chạy **trước router** và trước khi kiểm tra đăng nhập (router đẩy về \`/login?returnUrl=…\` trước là mất ticket).
- Luôn xoá \`sso_ticket\` khỏi URL, đổi được hay không cũng xoá.
- Lỗi thì im lặng — để trang đăng nhập thường lo.
- Nên làm: đang có token khác thì đăng xuất token đó, xoá cache.

${fence('ts', JS_FE)}

### Bước 4 — Dev FE (nên làm): mở thẳng → sang dashboard xin vé

- Không có token, hoặc \`/me\` trả 401 → \`location.replace(<dashboard>/sso.html?return=<url hiện tại>)\`.
- Dashboard quay về kèm \`?sso_ticket=…\` (bước 3 lo) hoặc \`?sso_error=…\` → xoá đi, hiện login thường.
- **Chống lặp**: mỗi tab tối đa 1 lần / 60 giây (sessionStorage).
- Bấm Đăng xuất → tắt trong tab đó, không thì vừa đăng xuất đã bị đăng nhập lại.
- Đừng đặt \`Referrer-Policy: no-referrer\`: sso.html chỉ tự quay về khi Referer là site của bạn (không thì hiện link "Quay lại …").

${fence('ts', JS_SILENT)}

### Bước 5 — IT · DB: bật SSO cho site

- Chỉ IT bật bằng SQL (không có nút). Deploy bước 2–4 xong mới bật.
- Url của card phải cùng **http(s) + host + port** với địa chỉ người dùng mở — mở thẳng (bước 4) chỉ được cấp vé khi khớp (vd tên máy thay vì IP → 400 \`SSO_DISABLED\`).

${fence('sql', SQL_ENABLE)}

## 5. Thông số

| Mục | Giá trị |
|---|---|
| Ticket | 32 byte ngẫu nhiên, base64url, ≤ 100 ký tự |
| Lưu trong DB | \`TicketHash\` = SHA-256 hex chữ thường, \`CHAR(64)\` |
| Thời hạn | 60 giây, dùng 1 lần (\`UsedAt\`) |
| Cột thời gian | Giờ Việt Nam: \`DATEADD(HOUR, 7, SYSUTCDATETIME())\` |
| Tham số URL | \`sso_ticket\` (ticket) · \`sso_error\` = \`login_required\` / \`sso_failed\` |
| Trang dashboard | \`<dashboard>/sso.html?return=<url hiện tại, đã encode>\` |
| API xin ticket | dev_manager_be \`POST /api/auth/sso/ticket\` \`{ websiteId }\` hoặc \`{ returnUrl }\` |

## 6. Xong khi

- [ ] F5 dashboard → bấm card → Network: \`ticket\` 200
- [ ] Tab mới: \`exchange\` 200 → vào thẳng trang chủ
- [ ] Thanh địa chỉ không còn \`sso_ticket\`
- [ ] Gửi lại đúng ticket đó → 401
- [ ] Đăng xuất site, dashboard vẫn đăng nhập
- [ ] Bước 4: mở thẳng URL site khi chưa đăng nhập (dashboard đang đăng nhập) → tự vào đúng trang
- [ ] Bước 4: dashboard chưa đăng nhập → về trang login của site, không lặp

## 7. Sự cố thường gặp (F12 → Network, tick Preserve log)

| Triệu chứng | Nguyên nhân → cách sửa |
|---|---|
| Bấm card không có request \`ticket\` | \`sso_enabled\` chưa = 1 / chưa F5 dashboard / chưa đăng nhập dashboard |
| \`ticket\` 400 \`SSO_DISABLED\` | Bật \`sso_enabled\`; nếu gửi \`returnUrl\`: host/port khác url card |
| \`ticket\` 500 permission / invalid object | GRANT bảng \`F2_ProductionControl_SsoTicket\` / chạy \`itpro_sso_ticket.sql\` |
| Ra \`/login?returnUrl=…\`, không có \`exchange\` | Router chạy trước khi nhận ticket → đưa bước 3 lên trước router |
| \`exchange\` 401 | Ticket đã dùng / quá hạn; nếu luôn luôn: 2 BE lệch quy ước giờ (phải là giờ VN) |
| Mở thẳng không ghé dashboard | Chưa làm bước 4 / chưa cấu hình URL dashboard / tab vừa thử < 60 giây / vừa đăng xuất |
| \`sso.html\` 404 | Dashboard đang chạy bản web_stack cũ |
| Về kèm \`sso_error=login_required\` | Dashboard trên trình duyệt này chưa đăng nhập |
| Vào được nhưng thiếu menu / 403 | Quyền trong app của bạn (SSO không cấp quyền) |

## 8. Bảo mật

- Không ghi log ticket hay token. DB chỉ lưu hash.
- Endpoint exchange public là cố ý: ticket không đoán được (256 bit), sống 60 giây, dùng 1 lần.
- Dashboard chỉ gửi ticket cho site đã đăng ký SSO (\`F2_websites\`, khớp origin).
- Ticket đi dạng rõ trong LAN (http), như mọi token hiện nay.
`
}

/** Tải README về máy (không gửi đi đâu). */
export function downloadSsoReadme(en: boolean): void {
  const blob = new Blob([buildSsoReadme(en)], { type: 'text/markdown;charset=utf-8' })
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = 'SSO-INTEGRATION.md'
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(href), 1000)
}
