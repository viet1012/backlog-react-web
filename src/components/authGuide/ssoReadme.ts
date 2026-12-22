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

// ---------- Khối dùng trong README (giữ cùng tham số <…> với code mẫu ở trên) ----------

const PROMPT_VI = `Đọc docs/SSO-INTEGRATION.md rồi thêm SSO từ IT PRO Dashboard vào repo này.

1. Khảo sát repo: stack BE/FE; endpoint login hiện tại; hàm tạo phiên/token; filter/middleware
   xác thực và danh sách path public; FE lưu token ở đâu; file khởi động FE và router.
2. Điền các tham số <…> ở §2 bằng giá trị tìm được trong repo. Giá trị nào không chắc thì hỏi tôi,
   không tự bịa.
3. Đề xuất kế hoạch cho bước 2, 3, 4 ở §5: liệt kê file sẽ sửa / tạo. Chờ tôi duyệt rồi mới code.
4. Code đúng hợp đồng §4 và quy tắc §6. Dùng lại hàm tạo phiên của login hiện có, không viết luồng
   phiên mới. Không sửa dashboard, dev_manager_be hay bảng ticket.
5. Thêm unit test băm với giá trị mẫu §4.6 và test endpoint trả 401 khi ticket sai.
6. Cuối cùng in ra: file đã sửa; việc IT cần làm (bước 1 và 5, SQL đã điền tham số);
   cách tự kiểm tra theo §8.`

const PROMPT_EN = `Read docs/SSO-INTEGRATION.md and add SSO from IT PRO Dashboard to this repo.

1. Survey the repo: BE/FE stack; the current login endpoint; the function that creates a session/token;
   the auth filter/middleware and its list of public paths; where the FE stores the token; the FE
   startup file and router.
2. Fill in the <…> parameters of §2 with values found in the repo. Ask me about anything you are not
   sure of — do not make values up.
3. Propose a plan for steps 2, 3 and 4 of §5: list the files to change / create. Wait for my approval
   before writing code.
4. Follow the contract in §4 and the rules in §6. Reuse the existing login's session function; do not
   write a new session flow. Do not touch the dashboard, dev_manager_be or the ticket table.
5. Add a hashing unit test with the sample values of §4.6 and a test that the endpoint returns 401 for
   a wrong ticket.
6. Finally print: files changed; what IT must do (steps 1 and 5, SQL with parameters filled in);
   how to check it yourself following §8.`

const YAML_SPEC = `# Machine-readable: same as the table above + fixed constants
site:
  name: "<tên site>"
  app_code: "<APP_CODE>"           # UsedBy, <= 20 chars
  url: "<url site>"                # = KVH.dbo.F2_websites.url of the card
  db_user: "<user DB của site>"
  api_base: "<API của site>"
dashboard:
  url: "<dashboard>"
  sso_page: "<dashboard>/sso.html?return={url-encoded current url}"
ticket:
  table: F2Database.dbo.F2_ProductionControl_SsoTicket   # exists; site only SELECT + UPDATE
  url_param: sso_ticket
  error_param: sso_error           # login_required | sso_failed
  ttl_seconds: 60
  single_use: true
  max_length: 100
  hash: "lowercase hex of SHA-256(UTF-8(trim(ticket)))"
  now_sql: "DATEADD(HOUR, 7, SYSUTCDATETIME())"           # Vietnam time (UTC+7)
exchange_endpoint:
  method: POST
  path: "/api/<app>/auth/sso/exchange"
  auth: none                       # public; it checks the ticket itself
  request: '{ "ticket": "string" }'
  success: "200, same body as a successful /login"
  failure: "401 for every error (missing, wrong, expired, used, account inactive)"`

const PSEUDO_BE = `exchange(body):
  ticket = trim(body.ticket)
  if ticket is empty or longer than 100: return 401
  hash = lowercase_hex(sha256(utf8_bytes(ticket)))          # 64 chars
  empCode = ONE atomic SQL statement (see step 2):
      UPDATE F2Database.dbo.F2_ProductionControl_SsoTicket
      SET UsedAt = <VN now>, UsedBy = '<APP_CODE>'
      OUTPUT INSERTED.EmpCode
      WHERE TicketHash = hash AND UsedAt IS NULL AND ExpiresAt > <VN now>
  if no row: return 401
  account = find account by upper(trim(empCode))
  if not found or inactive: return 401
  return <existing login's create-session function>(account)   # same body as /login`

const PSEUDO_FE = `app startup (BEFORE the router, BEFORE the auth check):
  ticket = query param "sso_ticket"
  if ticket:
    remove "sso_ticket" from the URL (history.replaceState) — always, even on error
    res = POST <API của site>/api/<app>/auth/sso/exchange { ticket }
    if res is 200: save the session exactly like a successful login (drop any old session)
    else: do nothing — the normal login page takes over
  if query param "sso_error": remove it from the URL, show the normal login
  [step 4] if no session AND allowed (once per tab every 60 s, not right after Sign out):
    location.replace(<dashboard>/sso.html?return={current url})   # stop, do not render
  render app`

const CURL = `# Wrong ticket -> 401 (public endpoint: no token needed)
curl -i -X POST "<API của site>/api/<app>/auth/sso/exchange" \\
  -H "Content-Type: application/json" -d '{"ticket":"not-a-real-ticket"}'

# Missing ticket -> 401
curl -i -X POST "<API của site>/api/<app>/auth/sso/exchange" \\
  -H "Content-Type: application/json" -d '{}'

# Must be the endpoint's own 401 — not 403 or a redirect to /login (= still behind the auth filter)`

// Bản EN: placeholder tiếng Việt trong các khối dùng chung → tiếng Anh (fillSiteInfo hiểu cả hai)
function enPlaceholders(text: string): string {
  return text
    .split('<tên site>').join('<site name>')
    .split('<user DB của site>').join('<site DB user>')
    .split('<url của site>').join('<site url>')
    .split('<url site>').join('<site url>')
    .split('<API của site>').join('<site API>')
}

/** README.md tích hợp SSO cho 1 site khác (tải về từ tab "Thêm SSO cho web khác").
 *  Viết cho cả người và trợ lý AI: prompt dán sẵn, tham số + YAML, hợp đồng không phụ thuộc ngôn ngữ,
 *  quy tắc PHẢI / KHÔNG ĐƯỢC, lệnh kiểm tra. */
export function buildSsoReadme(en: boolean): string {
  const today = new Date().toISOString().slice(0, 10)

  if (en) {
    return enPlaceholders(`# SSO from IT PRO Dashboard — integration guide for \`<site name>\`

> Exported from Production Control › Admin › Permissions › SSO & Session on ${today}.
> For the **site's developers** and **AI assistants** (Claude Code, Copilot, Cursor…). Reference implementation: Backlog (backlog-web + backlog-be).
> Anything still written as \`<…>\` is a parameter not filled in yet — see §2.

## 0. How to use this file

**People:** read §1 (5 min) → check §3 → do §5 in order → test §8.

**Hand it to an AI:** copy this file into the site's repo (e.g. \`docs/SSO-INTEGRATION.md\`), open the AI assistant in that repo and paste:

${fence('text', PROMPT_EN)}

## 1. Summary

- Goal: users already signed in to IT PRO Dashboard get into \`<site name>\` without a password — by clicking the card on the dashboard, or (step 4) by opening the site directly.
- The dashboard side (IT PRO Dashboard, dev_manager_be, \`sso.html\`, the ticket table) is **already done — do not change it**.
- The ticket carries **no** employee code: it is 32 random bytes. The dashboard writes *"this ticket = employee X"* (as a hash) into a shared table; the site's BE looks it up exactly once.
- The site does: **BE** one endpoint that swaps the ticket for a session · **FE** reads the ticket at startup (+ recommended: asks the dashboard on its own). **IT** grants the table and turns the SSO flag on.

| Step | Who | What | Required |
|---|---|---|---|
| 1 | IT · DB | GRANT the ticket table to the site's DB user | yes |
| 2 | Dev BE | Endpoint \`POST …/auth/sso/exchange\` | yes |
| 3 | Dev FE | Read \`?sso_ticket\` at startup | yes |
| 4 | Dev FE | No session → ask the dashboard for a ticket | recommended |
| 5 | IT · DB | Turn on \`sso_enabled\` (**last**) | yes |

## 2. Parameters

Fill in once; the whole file uses these names.

| Parameter | Value | Meaning / where to find it |
|---|---|---|
| Site name | \`<site name>\` | Display name |
| App code | \`<APP_CODE>\` | Pick one, upper case, ≤ 20 chars; written to \`UsedBy\` to show which app used the ticket (Backlog: \`PCW\`) |
| API path segment | \`<app>\` | Part of the BE path, e.g. \`/api/<app>/auth/sso/exchange\` |
| Site URL | \`<site url>\` | Exact \`http(s)://host:port\` users open = \`F2_websites.url\` of the card |
| Site DB user | \`<site DB user>\` | From the BE connection string |
| Dashboard URL | \`<dashboard>\` | Folder that contains IT PRO Dashboard's \`sso.html\` |
| Site API | \`<API của site>\` | Base URL of the BE the FE calls |

${fence('yaml', YAML_SPEC)}

## 3. Requirements — stop if one is missing

- Users sign in with their **employee code**, like \`HSE_Patrol_Account\` (the ticket only gives an \`EmpCode\`).
- The site's BE can reach **F2Database** (same SQL Server).
- The site has its **own login / session** (login returns a token / cookie) and a card in \`KVH.dbo.F2_websites\`.

Quick check (run as the site's DB user, after step 1):

${fence('sql', 'SELECT TOP 1 TicketHash FROM F2Database.dbo.F2_ProductionControl_SsoTicket;  -- no permission error = OK')}

Missing one → this needs a separate design; do not apply this file as is.

## 4. Contract (language-agnostic)

### 4.1 Flow

${fence('text', FLOW_EN)}

### 4.2 Table \`F2Database.dbo.F2_ProductionControl_SsoTicket\` (exists — the site only SELECTs / UPDATEs)

| Column | Type | Meaning |
|---|---|---|
| \`TicketHash\` | CHAR(64) PK | SHA-256 hex of the ticket — the raw ticket is never stored |
| \`EmpCode\` | VARCHAR(50) | Employee code |
| \`SourceApp\` | VARCHAR(20) | Issuing app (\`ITPRO\`) |
| \`WebsiteId\` | INT | \`F2_websites.id\` (lookup only) |
| \`CreatedAt\` | DATETIME2 | Vietnam time |
| \`ExpiresAt\` | DATETIME2 | Vietnam time, \`CreatedAt + 60 s\` |
| \`UsedAt\` | DATETIME2 NULL | Vietnam time when exchanged; \`NULL\` = not used |
| \`UsedBy\` | VARCHAR(20) NULL | App that exchanged it (\`<APP_CODE>\`) |

Times are Vietnam time (UTC+7); compare in SQL with \`DATEADD(HOUR, 7, SYSUTCDATETIME())\`.

### 4.3 Exchange endpoint (built by the site)

| | |
|---|---|
| Method + path | \`POST /api/<app>/auth/sso/exchange\` (path is up to the site) |
| Auth | None — public, it checks the ticket itself |
| Request | \`Content-Type: application/json\` · \`{ "ticket": "<string>" }\` |
| 200 | Body **identical** to a successful \`/login\` (token, user…) → the FE reuses its login code |
| 401 | Missing, > 100 chars, wrong, expired, used, account inactive — same code for all, no detailed reason |

### 4.4 BE algorithm

${fence('text', PSEUDO_BE)}

### 4.5 FE algorithm

${fence('text', PSEUDO_FE)}

### 4.6 Sample values for a hashing unit test

| Ticket | TicketHash |
|---|---|
| \`test\` | \`9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08\` |
| \`  test  \` (spaces around) | same as above (trimmed) |
| \`abc\` | \`ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad\` |

## 5. Steps

Code samples are Spring Boot / TypeScript (Backlog). Other stacks: follow §4.4–4.5 and the hints in §7.

### Step 1 — IT · DB: grant access to the ticket table

Output: the site's DB user can SELECT and UPDATE the table. Sharing the \`kvh_write\` user (like Backlog)? It already has access.

${fence('sql', SQL_GRANT)}

### Step 2 — Dev BE: endpoint that swaps a ticket for a session

Output: \`POST /api/<app>/auth/sso/exchange\` returns 200 + the login body, or 401.

- **Public** (add it to the auth filter's list of public paths); it checks the ticket itself.
- Hash: SHA-256 of the UTF-8 string, **lowercase hex** (64 chars) — must match what dev_manager_be stored.
- One conditional \`UPDATE … OUTPUT INSERTED.EmpCode\`. Zero rows → **401**. \`UsedBy\` = \`<APP_CODE>\`.
- Got an EmpCode → check the account is still active → create a session exactly like a successful login → same response as \`/login\`.

${fence('sql', SQL_CONSUME)}

${fence('java', JAVA_HASH)}

${fence('java', JAVA_EXCHANGE)}

### Step 3 — Dev FE: pick up the ticket at startup

Output: opening \`<site url>?sso_ticket=…\` lands signed in, and the address bar no longer shows \`sso_ticket\`.

- Run it **before the router** and the auth check (a redirect to \`/login?returnUrl=…\` first would drop the ticket).
- Always remove \`sso_ticket\` from the URL, success or not.
- On error do nothing — the normal login page takes over.
- Recommended: if another token is already stored, log it out and clear caches.

${fence('ts', JS_FE)}

### Step 4 — Dev FE (recommended): direct open → ask the dashboard

Output: opening \`<site url>\` while signed out (dashboard signed in) lands signed in on the same page.

- No token, or \`/me\` returns 401 → \`location.replace(<dashboard>/sso.html?return=<current url>)\`.
- The dashboard comes back with \`?sso_ticket=…\` (step 3 handles it) or \`?sso_error=…\` → remove it, show the normal login.
- **Loop guard**: at most once per tab every 60 s (sessionStorage).
- Sign out → disable it in that tab, otherwise signing out signs the user straight back in.
- Make the dashboard URL configurable at build time (Backlog: \`VITE_DASHBOARD_URL\`, empty = off).

${fence('ts', JS_SILENT)}

### Step 5 — IT · DB: turn SSO on for the site (last)

Output: the dashboard sends tickets to the site.

- Only IT can enable it (SQL, no button). **Deploy steps 2–4 first**, then enable.
- The card url must match **http(s) + host + port** of the address users open — a direct open (step 4) gets a ticket only then (e.g. machine name vs IP → 400 \`SSO_DISABLED\`).

${fence('sql', SQL_ENABLE)}

## 6. Rules

**MUST**

- Use the ticket with **one conditional \`UPDATE … OUTPUT\`**. Never SELECT then UPDATE (two parallel requests would both pass).
- Take the time inside SQL: \`DATEADD(HOUR, 7, SYSUTCDATETIME())\`. Never pass the BE machine's clock.
- Hash exactly: SHA-256 of the trimmed string, UTF-8, **lowercase hex**, 64 chars.
- Reuse the login's session function and return the same body as \`/login\`.
- FE: remove \`sso_ticket\` from the URL immediately, even when the exchange fails.
- FE: exchange the ticket **before the router** / before the auth check.
- Return the **same 401** for every exchange error.

**MUST NOT**

- Log the ticket or tokens (strip \`sso_ticket\` from access logs if they record query strings).
- Store the ticket (localStorage, cookie, the site's DB).
- INSERT into / DELETE from the ticket table, or change the dashboard / dev_manager_be.
- Grant extra permissions because of SSO — permissions stay in the site's app.
- Turn on \`sso_enabled\` before steps 2–4 are deployed.
- Set \`Referrer-Policy: no-referrer\` (sso.html needs the Referer to return automatically).

## 7. Where to plug it in (other stacks)

| Platform | Hint |
|---|---|
| Spring Boot | Controller next to login; add the path to the token filter's public list / \`SecurityConfig\` \`permitAll\` |
| Node / Express | Register the route **before** the auth middleware |
| ASP.NET Core | Action with \`[AllowAnonymous]\`; reuse the login service |
| React / Vite | \`main.tsx\`, before \`createRoot().render\` |
| Vue | \`main.ts\`, before \`app.use(router)\` / \`app.mount\` |
| Angular | \`APP_INITIALIZER\` (or \`provideAppInitializer\`) returning the exchange promise |
| Server-rendered (PHP, Razor, JSP…) | Exchange on the server when a request has \`?sso_ticket\`, set the session cookie, redirect to the same URL without the parameter |

## 8. Testing

### 8.1 Quick commands (no dashboard needed)

${fence('bash', CURL)}

### 8.2 Done when

- [ ] Refresh the dashboard → click the card → Network: \`ticket\` 200
- [ ] New tab: \`exchange\` 200 → lands on the home page
- [ ] Address bar no longer contains \`sso_ticket\`
- [ ] Sending the same ticket again → 401
- [ ] Logging out of the site leaves the dashboard signed in
- [ ] Step 4: open the site URL directly while signed out (dashboard signed in) → signed in on that page
- [ ] Step 4: dashboard signed out → back to your normal login page, no loop

## 9. Troubleshooting (F12 → Network, tick Preserve log)

| Symptom | Cause → fix |
|---|---|
| No \`ticket\` request on card click | \`sso_enabled\` not 1 / dashboard not refreshed / not signed in to the dashboard |
| \`ticket\` 400 \`SSO_DISABLED\` | Enable \`sso_enabled\`; with \`returnUrl\`: host/port differs from the card url |
| \`ticket\` 500 permission / invalid object | GRANT on \`F2_ProductionControl_SsoTicket\` / run \`itpro_sso_ticket.sql\` |
| Lands on \`/login?returnUrl=…\`, no \`exchange\` | FE handles the router before the ticket → move step 3 before the router |
| \`exchange\` 403 or redirect | Endpoint still behind the auth filter → add it to the public paths |
| \`exchange\` 401 | Ticket used / expired; if always: hash differs (case, trim, encoding) or the BEs use different time conventions (must be VN time) |
| Direct open never visits the dashboard | Step 4 not built / dashboard URL not configured / tab tried < 60 s ago / just signed out |
| \`sso.html\` 404 | Old web_stack build on the dashboard |
| Back with \`sso_error=login_required\` | Dashboard not signed in on this browser |
| Signed in but menus missing / 403 | Permissions of your app (SSO grants nothing) |

## 10. Security

- Never log the ticket or tokens. The DB only stores hashes.
- The exchange endpoint is public by design: a ticket is unguessable (256 bits), valid 60 s and usable once.
- The dashboard only sends tickets to registered SSO sites (\`F2_websites\`, matching origin).
- The ticket travels in clear text on the LAN (http), like every token today.

## 11. Reference implementation

| Part | Files |
|---|---|
| dev_manager_be (issues tickets) | \`controller/SsoController.java\` · \`auth/SsoTicketService.java\` · \`resources/sql/itpro_sso_ticket.sql\` |
| backlog-be (exchanges tickets) | \`controller/ProductionControlAuthController.java\` · \`service/auth/ProductionControlAuthService.java\` (\`exchangeSsoTicket\`, \`startSession\`) · \`repository/auth/ProductionControlSessionRepository.java\` (\`consumeSsoTicket\`) · \`auth/AuthPaths.java\` (\`PUBLIC_PATHS\`) |
| backlog-web (reads tickets) | \`src/main.tsx\` · \`src/services/authService.ts\` (\`consumeSsoTicketFromUrl\`) · \`src/services/ssoRedirect.ts\` |
| Source document | \`web_stack/docs/SSO.md\` |
`)
  }

  return `# SSO từ IT PRO Dashboard — hướng dẫn tích hợp cho \`<tên site>\`

> Xuất từ Production Control › Admin › Phân quyền › SSO & Session ngày ${today}.
> Dành cho **dev của site** và **trợ lý AI** (Claude Code, Copilot, Cursor…). Bản làm mẫu: Backlog (backlog-web + backlog-be).
> Chỗ nào còn dạng \`<…>\` là tham số chưa điền — xem §2.

## 0. Dùng file này thế nào

**Người đọc:** đọc §1 (5 phút) → kiểm tra §3 → làm §5 theo thứ tự → test §8.

**Giao cho AI:** chép file này vào repo của site (vd \`docs/SSO-INTEGRATION.md\`), mở trợ lý AI trong repo đó rồi dán:

${fence('text', PROMPT_VI)}

## 1. Tóm tắt

- Mục tiêu: người dùng đã đăng nhập IT PRO Dashboard vào \`<tên site>\` mà không gõ mật khẩu — bấm card trên dashboard, hoặc (bước 4) mở thẳng địa chỉ site.
- Phía dashboard (IT PRO Dashboard, dev_manager_be, \`sso.html\`, bảng ticket) **đã có sẵn — không sửa**.
- Ticket **không chứa MSNV**: chỉ là 32 byte ngẫu nhiên. Dashboard ghi *"ticket này = MSNV X"* (dạng hash) vào bảng chung; BE của site tra đúng 1 lần.
- Site phải làm: **BE** thêm 1 endpoint đổi ticket lấy phiên · **FE** nhận ticket lúc khởi động (+ nên làm: tự sang dashboard xin vé). **IT** cấp quyền bảng và bật cờ SSO.

| Bước | Ai | Việc | Bắt buộc |
|---|---|---|---|
| 1 | IT · DB | GRANT bảng ticket cho user DB của site | có |
| 2 | Dev BE | Endpoint \`POST …/auth/sso/exchange\` | có |
| 3 | Dev FE | Nhận \`?sso_ticket\` lúc khởi động | có |
| 4 | Dev FE | Chưa có phiên → sang dashboard xin vé | nên làm |
| 5 | IT · DB | Bật \`sso_enabled\` (làm **cuối cùng**) | có |

## 2. Tham số

Điền một lần; cả file dùng chung các tên này.

| Tham số | Giá trị | Ý nghĩa / tìm ở đâu |
|---|---|---|
| Tên site | \`<tên site>\` | Tên hiển thị |
| Mã app | \`<APP_CODE>\` | Tự đặt, viết hoa, ≤ 20 ký tự; ghi vào cột \`UsedBy\` để biết app nào đã đổi ticket (Backlog: \`PCW\`) |
| Đoạn path API | \`<app>\` | Một phần path BE, vd \`/api/<app>/auth/sso/exchange\` |
| URL site | \`<url site>\` | Đúng \`http(s)://host:port\` người dùng mở = \`F2_websites.url\` của card |
| User DB của site | \`<user DB của site>\` | Trong connection string của BE |
| URL dashboard | \`<dashboard>\` | Thư mục chứa \`sso.html\` của IT PRO Dashboard |
| API của site | \`<API của site>\` | Base URL BE mà FE đang gọi |

${fence('yaml', YAML_SPEC)}

## 3. Điều kiện — thiếu điều nào thì dừng

- Người dùng đăng nhập bằng **mã NV**, giống \`HSE_Patrol_Account\` (ticket chỉ cho biết \`EmpCode\`).
- BE của site kết nối được **F2Database** (cùng SQL Server).
- Site có **đăng nhập / phiên riêng** (login trả token / cookie) và có card trong \`KVH.dbo.F2_websites\`.

Kiểm tra nhanh (chạy bằng user DB của site, sau bước 1):

${fence('sql', 'SELECT TOP 1 TicketHash FROM F2Database.dbo.F2_ProductionControl_SsoTicket;  -- không lỗi permission là được')}

Thiếu điều kiện nào → cần thiết kế riêng, không áp dụng nguyên file này.

## 4. Hợp đồng (không phụ thuộc ngôn ngữ)

### 4.1 Luồng

${fence('text', FLOW)}

### 4.2 Bảng \`F2Database.dbo.F2_ProductionControl_SsoTicket\` (có sẵn — site chỉ SELECT / UPDATE)

| Cột | Kiểu | Ý nghĩa |
|---|---|---|
| \`TicketHash\` | CHAR(64) PK | SHA-256 hex của ticket — không lưu ticket gốc |
| \`EmpCode\` | VARCHAR(50) | Mã NV |
| \`SourceApp\` | VARCHAR(20) | App cấp (\`ITPRO\`) |
| \`WebsiteId\` | INT | \`F2_websites.id\` (tra cứu) |
| \`CreatedAt\` | DATETIME2 | Giờ VN |
| \`ExpiresAt\` | DATETIME2 | Giờ VN, \`CreatedAt + 60 giây\` |
| \`UsedAt\` | DATETIME2 NULL | Giờ VN lúc đổi; \`NULL\` = chưa dùng |
| \`UsedBy\` | VARCHAR(20) NULL | App đã đổi (\`<APP_CODE>\`) |

Thời gian lưu theo giờ Việt Nam (UTC+7); so sánh trong SQL bằng \`DATEADD(HOUR, 7, SYSUTCDATETIME())\`.

### 4.3 Endpoint exchange (site tự làm)

| | |
|---|---|
| Method + path | \`POST /api/<app>/auth/sso/exchange\` (path tuỳ site) |
| Xác thực | Không — public, tự kiểm ticket |
| Request | \`Content-Type: application/json\` · \`{ "ticket": "<chuỗi>" }\` |
| 200 | Body **giống hệt** \`/login\` thành công (token, user…) → FE dùng lại code lưu phiên của login |
| 401 | Thiếu, > 100 ký tự, sai, hết hạn, đã dùng, tài khoản không còn hiệu lực — cùng một mã, không nói lý do cụ thể |

### 4.4 Thuật toán BE

${fence('text', PSEUDO_BE)}

### 4.5 Thuật toán FE

${fence('text', PSEUDO_FE)}

### 4.6 Giá trị mẫu cho unit test băm

| Ticket | TicketHash |
|---|---|
| \`test\` | \`9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08\` |
| \`  test  \` (có khoảng trắng 2 đầu) | giống dòng trên (đã trim) |
| \`abc\` | \`ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad\` |

## 5. Các bước

Code mẫu là Spring Boot / TypeScript (Backlog). Stack khác: làm theo §4.4–4.5 và gợi ý ở §7.

### Bước 1 — IT · DB: cấp quyền bảng ticket

Kết quả: user DB của site SELECT và UPDATE được bảng. Dùng chung user \`kvh_write\` (như Backlog) thì đã có quyền.

${fence('sql', SQL_GRANT)}

### Bước 2 — Dev BE: endpoint đổi ticket lấy phiên

Kết quả: \`POST /api/<app>/auth/sso/exchange\` trả 200 + body như login, hoặc 401.

- **Public** (thêm vào danh sách path public của filter xác thực), tự kiểm tra ticket.
- Băm: SHA-256 của chuỗi UTF-8, **hex chữ thường** (64 ký tự) — phải khớp cách dev_manager_be lưu.
- Một lệnh \`UPDATE … OUTPUT INSERTED.EmpCode\` có điều kiện. 0 dòng → **401**. \`UsedBy\` = \`<APP_CODE>\`.
- Có EmpCode → kiểm tra tài khoản còn hiệu lực → tạo phiên y như đăng nhập thành công → trả response giống \`/login\`.

${fence('sql', SQL_CONSUME)}

${fence('java', JAVA_HASH)}

${fence('java', JAVA_EXCHANGE)}

### Bước 3 — Dev FE: nhận ticket lúc khởi động

Kết quả: mở \`<url site>?sso_ticket=…\` là vào thẳng, thanh địa chỉ không còn \`sso_ticket\`.

- Chạy **trước router** và trước khi kiểm tra đăng nhập (router đẩy về \`/login?returnUrl=…\` trước là mất ticket).
- Luôn xoá \`sso_ticket\` khỏi URL, đổi được hay không cũng xoá.
- Lỗi thì im lặng — để trang đăng nhập thường lo.
- Nên làm: đang có token khác thì đăng xuất token đó, xoá cache.

${fence('ts', JS_FE)}

### Bước 4 — Dev FE (nên làm): mở thẳng → sang dashboard xin vé

Kết quả: mở \`<url site>\` khi chưa đăng nhập (dashboard đang đăng nhập) là tự vào đúng trang đó.

- Không có token, hoặc \`/me\` trả 401 → \`location.replace(<dashboard>/sso.html?return=<url hiện tại>)\`.
- Dashboard quay về kèm \`?sso_ticket=…\` (bước 3 lo) hoặc \`?sso_error=…\` → xoá đi, hiện login thường.
- **Chống lặp**: mỗi tab tối đa 1 lần / 60 giây (sessionStorage).
- Bấm Đăng xuất → tắt trong tab đó, không thì vừa đăng xuất đã bị đăng nhập lại.
- Cho cấu hình URL dashboard lúc build (Backlog: \`VITE_DASHBOARD_URL\`, để trống = tắt).

${fence('ts', JS_SILENT)}

### Bước 5 — IT · DB: bật SSO cho site (làm cuối cùng)

Kết quả: dashboard bắt đầu gửi ticket cho site.

- Chỉ IT bật bằng SQL (không có nút). **Deploy bước 2–4 xong mới bật.**
- Url của card phải cùng **http(s) + host + port** với địa chỉ người dùng mở — mở thẳng (bước 4) chỉ được cấp vé khi khớp (vd tên máy thay vì IP → 400 \`SSO_DISABLED\`).

${fence('sql', SQL_ENABLE)}

## 6. Quy tắc

**PHẢI**

- Dùng ticket bằng **1 lệnh \`UPDATE … OUTPUT\` có điều kiện**. Không SELECT rồi mới UPDATE (2 request cùng lúc sẽ cùng lọt).
- Lấy giờ trong SQL: \`DATEADD(HOUR, 7, SYSUTCDATETIME())\`. Không truyền giờ của máy BE.
- Băm đúng: SHA-256 của chuỗi đã trim, mã UTF-8, **hex chữ thường**, 64 ký tự.
- Dùng lại hàm tạo phiên của login, trả body giống \`/login\`.
- FE xoá \`sso_ticket\` khỏi URL ngay, kể cả khi đổi lỗi.
- FE đổi ticket **trước router** / trước khi kiểm tra đăng nhập.
- Mọi lỗi exchange trả **cùng một mã 401**.

**KHÔNG ĐƯỢC**

- Ghi log ticket hay token (access log có ghi query string thì bỏ \`sso_ticket\` ra).
- Lưu ticket (localStorage, cookie, DB của site).
- INSERT / DELETE bảng ticket, hay sửa dashboard / dev_manager_be.
- Cấp thêm quyền nhờ SSO — quyền vẫn theo app của site.
- Bật \`sso_enabled\` trước khi deploy bước 2–4.
- Đặt \`Referrer-Policy: no-referrer\` (sso.html cần Referer để tự quay về).

## 7. Gắn vào đâu (stack khác)

| Nền tảng | Gợi ý |
|---|---|
| Spring Boot | Controller cạnh login; thêm path vào danh sách public của filter token / \`SecurityConfig\` \`permitAll\` |
| Node / Express | Đăng ký route **trước** middleware xác thực |
| ASP.NET Core | Action có \`[AllowAnonymous]\`; dùng lại service login |
| React / Vite | \`main.tsx\`, trước \`createRoot().render\` |
| Vue | \`main.ts\`, trước \`app.use(router)\` / \`app.mount\` |
| Angular | \`APP_INITIALIZER\` (hoặc \`provideAppInitializer\`) trả về promise đổi ticket |
| Render phía server (PHP, Razor, JSP…) | Đổi ticket ở server khi request có \`?sso_ticket\`, set cookie phiên, redirect về cùng URL bỏ tham số |

## 8. Kiểm tra

### 8.1 Lệnh nhanh (không cần dashboard)

${fence('bash', CURL)}

### 8.2 Xong khi

- [ ] F5 dashboard → bấm card → Network: \`ticket\` 200
- [ ] Tab mới: \`exchange\` 200 → vào thẳng trang chủ
- [ ] Thanh địa chỉ không còn \`sso_ticket\`
- [ ] Gửi lại đúng ticket đó → 401
- [ ] Đăng xuất site, dashboard vẫn đăng nhập
- [ ] Bước 4: mở thẳng URL site khi chưa đăng nhập (dashboard đang đăng nhập) → tự vào đúng trang
- [ ] Bước 4: dashboard chưa đăng nhập → về trang login của site, không lặp

## 9. Sự cố thường gặp (F12 → Network, tick Preserve log)

| Triệu chứng | Nguyên nhân → cách sửa |
|---|---|
| Bấm card không có request \`ticket\` | \`sso_enabled\` chưa = 1 / chưa F5 dashboard / chưa đăng nhập dashboard |
| \`ticket\` 400 \`SSO_DISABLED\` | Bật \`sso_enabled\`; nếu gửi \`returnUrl\`: host/port khác url card |
| \`ticket\` 500 permission / invalid object | GRANT bảng \`F2_ProductionControl_SsoTicket\` / chạy \`itpro_sso_ticket.sql\` |
| Ra \`/login?returnUrl=…\`, không có \`exchange\` | Router chạy trước khi nhận ticket → đưa bước 3 lên trước router |
| \`exchange\` 403 hoặc bị redirect | Endpoint còn nằm sau filter xác thực → thêm vào path public |
| \`exchange\` 401 | Ticket đã dùng / quá hạn; nếu luôn luôn: băm lệch (hoa/thường, trim, encoding) hoặc 2 BE lệch quy ước giờ (phải là giờ VN) |
| Mở thẳng không ghé dashboard | Chưa làm bước 4 / chưa cấu hình URL dashboard / tab vừa thử < 60 giây / vừa đăng xuất |
| \`sso.html\` 404 | Dashboard đang chạy bản web_stack cũ |
| Về kèm \`sso_error=login_required\` | Dashboard trên trình duyệt này chưa đăng nhập |
| Vào được nhưng thiếu menu / 403 | Quyền trong app của bạn (SSO không cấp quyền) |

## 10. Bảo mật

- Không ghi log ticket hay token. DB chỉ lưu hash.
- Endpoint exchange public là cố ý: ticket không đoán được (256 bit), sống 60 giây, dùng 1 lần.
- Dashboard chỉ gửi ticket cho site đã đăng ký SSO (\`F2_websites\`, khớp origin).
- Ticket đi dạng rõ trong LAN (http), như mọi token hiện nay.

## 11. Bản làm mẫu

| Phần | File |
|---|---|
| dev_manager_be (cấp ticket) | \`controller/SsoController.java\` · \`auth/SsoTicketService.java\` · \`resources/sql/itpro_sso_ticket.sql\` |
| backlog-be (đổi ticket) | \`controller/ProductionControlAuthController.java\` · \`service/auth/ProductionControlAuthService.java\` (\`exchangeSsoTicket\`, \`startSession\`) · \`repository/auth/ProductionControlSessionRepository.java\` (\`consumeSsoTicket\`) · \`auth/AuthPaths.java\` (\`PUBLIC_PATHS\`) |
| backlog-web (nhận ticket) | \`src/main.tsx\` · \`src/services/authService.ts\` (\`consumeSsoTicketFromUrl\`) · \`src/services/ssoRedirect.ts\` |
| Tài liệu gốc | \`web_stack/docs/SSO.md\` |
`
}

// =========================================================
// ĐIỀN SẴN THÔNG TIN SITE (tùy chọn) → thay các chỗ <…> trong code mẫu + README
// =========================================================

export interface SsoSiteInfo {
  /** Tên site, vd "Kho F2" */
  name: string
  /** Mã app ghi vào UsedBy, vd "PCW" */
  appCode: string
  /** Url card / url người dùng mở, vd "http://192.168.122.16:8080" */
  url: string
  /** User DB của BE site, vd "kvh_write" */
  dbUser: string
  /** Url IT PRO Dashboard (thư mục chứa sso.html) */
  dashboard: string
  /** Base URL BE của site mà FE đang gọi */
  api: string
}

export const EMPTY_SITE_INFO: SsoSiteInfo = { name: '', appCode: '', url: '', dbUser: '', dashboard: '', api: '' }

const PLACEHOLDERS: { keys: string[]; get: (i: SsoSiteInfo) => string }[] = [
  { keys: ['<tên site>', '<site name>', '<site>'], get: (i) => i.name.trim() },
  { keys: ['<APP_CODE>'], get: (i) => i.appCode.trim().toUpperCase() },
  { keys: ['<app>'], get: (i) => i.appCode.trim().toLowerCase() },
  { keys: ['<user DB của site>', '<site DB user>'], get: (i) => i.dbUser.trim() },
  { keys: ['<url của site>', '<url site>', '<site url>'], get: (i) => i.url.trim().replace(/\/+$/, '') },
  { keys: ['<dashboard>'], get: (i) => i.dashboard.trim().replace(/\/+$/, '') },
  { keys: ['<API của site>', '<site API>'], get: (i) => i.api.trim().replace(/\/+$/, '') },
]

/** Thay các chỗ <…> đã biết bằng giá trị người dùng điền; ô trống thì giữ nguyên chỗ <…>. */
export function fillSiteInfo(text: string, info: SsoSiteInfo): string {
  let out = text
  for (const p of PLACEHOLDERS) {
    const value = p.get(info)
    if (!value) continue
    for (const key of p.keys) out = out.split(key).join(value)
  }
  return out
}

export function siteInfoFilled(info: SsoSiteInfo): number {
  return Object.values(info).filter((v) => v.trim()).length
}

function readmeFileName(info: SsoSiteInfo): string {
  const slug = info.name.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd')
    .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return slug ? `SSO-INTEGRATION-${slug}.md` : 'SSO-INTEGRATION.md'
}

/** README đã điền thông tin site (nếu có). */
export function buildFilledSsoReadme(en: boolean, info: SsoSiteInfo = EMPTY_SITE_INFO): string {
  return fillSiteInfo(buildSsoReadme(en), info)
}

/** Tải README về máy (không gửi đi đâu). */
export function downloadSsoReadme(en: boolean, info: SsoSiteInfo = EMPTY_SITE_INFO): void {
  const blob = new Blob([buildFilledSsoReadme(en, info)], { type: 'text/markdown;charset=utf-8' })
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = readmeFileName(info)
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(href), 1000)
}
