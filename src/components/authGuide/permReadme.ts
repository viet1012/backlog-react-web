// README "làm phân quyền giống Backlog" cho site khác (tab Đăng nhập & quyền).
// Viết cho cả người và trợ lý AI: prompt dán sẵn, tham số + YAML, đặc tả kỹ thuật không phụ thuộc ngôn ngữ, code mẫu.
// Nguồn: backlog-be (auth/*, ProductionControlAuthService, ProductionControlPermRepository, docs/auth/README.md,
// sql/f2_pc_permission_seed.sql) và backlog-web (authStore, apiClient, PermRoute, appPages).
// Khác Backlog có chủ ý: chặn thật ngay từ đầu (không có chế độ auth.enforce=false / header X-Employee-Id),
// path public khai báo 1 chỗ cho cả filter và interceptor, seed không xóa dữ liệu.

import { fence, readmeSlug } from './readmeUtils'

// =========================================================
// CODE MẪU (comment tiếng Anh: dùng chung cho bản vi / en)
// =========================================================

export const SQL_CHECK_CODE = `USE F2Database;
-- App codes already taken. Yours must NOT be in this list.
SELECT AppCode, AppName FROM dbo.F2_ProductionControl_App ORDER BY AppCode;
-- Must return 0 rows for a new app.
SELECT * FROM dbo.F2_ProductionControl_RolePerm WHERE AppCode = '<APP_CODE>';`

export const SQL_SEED = `USE F2Database;
SET XACT_ABORT ON;
BEGIN TRAN;

-- 1. Register the app
IF NOT EXISTS (SELECT 1 FROM dbo.F2_ProductionControl_App WHERE AppCode = '<APP_CODE>')
    INSERT INTO dbo.F2_ProductionControl_App (AppCode, AppName) VALUES ('<APP_CODE>', N'<SITE_NAME>');

-- 2. What each role can do (add one row per role + feature)
INSERT INTO dbo.F2_ProductionControl_RolePerm (AppCode, RoleCode, Feature, Actions)
SELECT v.AppCode, v.RoleCode, v.Feature, v.Actions
FROM (VALUES
    ('<APP_CODE>', 'ADMIN',  '*',         '*'),        -- everything
    ('<APP_CODE>', 'EDITOR', '<FEATURE>', 'V,C,E,X'),
    ('<APP_CODE>', 'VIEWER', '<FEATURE>', 'V')
) v (AppCode, RoleCode, Feature, Actions)
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.F2_ProductionControl_RolePerm r
    WHERE r.AppCode = v.AppCode AND r.RoleCode = v.RoleCode AND r.Feature = v.Feature
);

-- 3. First admin: one person, so nobody gets access by accident
IF NOT EXISTS (
    SELECT 1 FROM dbo.F2_ProductionControl_Assign
    WHERE AppCode = '<APP_CODE>' AND RoleCode = 'ADMIN' AND EmpCode = '<ADMIN_EMP_CODE>'
)
    INSERT INTO dbo.F2_ProductionControl_Assign
        (AppCode, RoleCode, EmpCode, Fac, Dept, Section, Line, Grp, MaxBand, ValidTo, Note)
    VALUES
        ('<APP_CODE>', 'ADMIN', '<ADMIN_EMP_CODE>', NULL, NULL, NULL, NULL, NULL, NULL, NULL, N'First admin');

COMMIT;`

export const SQL_ASSIGN = `-- Columns: AppCode, RoleCode, EmpCode, Fac, Dept, Section, Line, Grp, MaxBand, ValidTo, Note
INSERT INTO dbo.F2_ProductionControl_Assign
    (AppCode, RoleCode, EmpCode, Fac, Dept, Section, Line, Grp, MaxBand, ValidTo, Note)
VALUES
    -- a whole section
    ('<APP_CODE>', 'EDITOR', NULL, NULL, N'<Dept>', N'<Section>', NULL, NULL, NULL, NULL, N'Section team'),
    -- band 3 and above (band 1 is the highest)
    ('<APP_CODE>', 'VIEWER', NULL, NULL, NULL, NULL, NULL, NULL, 3, NULL, N'Managers'),
    -- one person, until a date
    ('<APP_CODE>', 'EDITOR', '<EMP_CODE>', NULL, NULL, NULL, NULL, NULL, NULL, '2027-03-31', N'Temporary');`

export const SQL_EMP_PERM = `SELECT DISTINCT RoleCode, Feature, ActionCode
FROM F2Database.dbo.vw_F2_ProductionControl_EmpPerm
WHERE AppCode = '<APP_CODE>' AND EmpCode = '<EMP_CODE>'
ORDER BY RoleCode, Feature, ActionCode;`

export const SQL_GRANT = `USE F2Database;
GRANT SELECT ON dbo.vw_F2_ProductionControl_EmpPerm  TO [<DB_USER>];
GRANT SELECT ON dbo.vw_F2_ProductionControl_Employee TO [<DB_USER>];
GRANT SELECT, INSERT, UPDATE ON dbo.F2_ProductionControl_Session TO [<DB_USER>];
GRANT SELECT ON dbo.HSE_Patrol_Account (Account, Pass) TO [<DB_USER>];   -- only if the site has its own login form`

export const JAVA_BASICS = `// RequirePerm.java
@Retention(RetentionPolicy.RUNTIME)
@Target({ElementType.METHOD, ElementType.TYPE})
public @interface RequirePerm {
    String feature();
    String action();
}

// AuthPaths.java - the ONLY list of public paths: the filter and the interceptor both use it
final class AuthPaths {
    static final Set<String> PUBLIC = Set.of(
            "/api/<app>/auth/login",
            "/api/<app>/auth/logout",
            "/api/<app>/auth/sso/exchange",   // only if the site uses SSO
            "/api/health");

    static String path(HttpServletRequest req) {
        return req.getRequestURI().substring(req.getContextPath().length());
    }

    static String bearer(HttpServletRequest req) {
        String h = req.getHeader("Authorization");
        if (h == null || !h.regionMatches(true, 0, "Bearer ", 0, 7)) return null;
        String token = h.substring(7).trim();
        return token.isEmpty() || token.length() > 100 ? null : token;
    }

    static void error(HttpServletResponse res, int status, String message) throws IOException {
        res.setStatus(status);
        res.setContentType("application/json;charset=UTF-8");
        res.getWriter().write("{\\"status\\":" + status + ",\\"message\\":\\"" + message + "\\"}");
    }
}`

export const JAVA_SESSION = `// SessionService.java - token = 32 random bytes; the DB only stores its SHA-256
@Service
public class SessionService {
    private static final int MAX_DAYS = 30;
    private final SecureRandom random = new SecureRandom();
    private final JdbcTemplate jdbc;

    public SessionService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    /** Call after the password (or SSO ticket) was accepted. Return the token to the FE once. */
    public String create(String empCode) {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        jdbc.update("""
                INSERT INTO F2Database.dbo.F2_ProductionControl_Session
                    (TokenHash, EmpCode, CreatedAt, LastSeenAt, ExpiresAt, RevokedAt)
                SELECT CAST(? AS CHAR(64)), ?, n.Now, n.Now, DATEADD(DAY, ?, n.Now), NULL
                FROM (SELECT DATEADD(HOUR, 7, SYSUTCDATETIME()) AS Now) n
                """, hash(token), empCode, MAX_DAYS);
        return token;
    }

    /** Employee code of a valid session; empty = wrong, expired or revoked token */
    public Optional<String> resolve(String token) {
        return jdbc.queryForList("""
                SELECT EmpCode FROM F2Database.dbo.F2_ProductionControl_Session
                WHERE TokenHash = CAST(? AS CHAR(64))
                  AND RevokedAt IS NULL
                  AND ExpiresAt > DATEADD(HOUR, 7, SYSUTCDATETIME())
                """, String.class, hash(token)).stream().map(String::trim).findFirst();
    }

    public void revoke(String token) {
        jdbc.update("""
                UPDATE F2Database.dbo.F2_ProductionControl_Session
                SET RevokedAt = DATEADD(HOUR, 7, SYSUTCDATETIME())
                WHERE TokenHash = CAST(? AS CHAR(64)) AND RevokedAt IS NULL
                """, hash(token));
    }

    static String hash(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}`

export const JAVA_PERMS = `// PermissionService.java - reads the EmpPerm view, keeps each employee for 60 s
@Service
public class PermissionService {
    static final String APP_CODE = "<APP_CODE>";
    private static final long TTL_MS = 60_000;

    public record EmpPerms(Set<String> roles, Map<String, Set<String>> perms) {
        public boolean allows(String feature, String action) {
            for (String f : List.of(norm(feature), "*")) {
                Set<String> actions = perms.get(f);
                if (actions != null && (actions.contains(norm(action)) || actions.contains("*"))) return true;
            }
            return false;
        }
    }

    private record Cached(EmpPerms perms, long loadedAt) {}

    private final Map<String, Cached> cache = new ConcurrentHashMap<>();
    private final JdbcTemplate jdbc;

    public PermissionService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public EmpPerms get(String empCode) {
        String key = norm(empCode);
        Cached c = cache.get(key);
        if (c != null && System.currentTimeMillis() - c.loadedAt() < TTL_MS) return c.perms();
        EmpPerms perms = load(key);
        cache.put(key, new Cached(perms, System.currentTimeMillis()));
        return perms;
    }

    /** At login, or after changing RolePerm / Assign from an admin screen */
    public void evict(String empCode) { cache.remove(norm(empCode)); }

    private EmpPerms load(String empCode) {
        Set<String> roles = new TreeSet<>();
        Map<String, Set<String>> perms = new TreeMap<>();
        // CAST: JDBC sends NVARCHAR; without it SQL Server converts the column and scans
        jdbc.query("""
                SELECT DISTINCT RoleCode, Feature, ActionCode
                FROM F2Database.dbo.vw_F2_ProductionControl_EmpPerm
                WHERE EmpCode = CAST(? AS VARCHAR(50)) AND AppCode = ?
                """, (ResultSet rs) -> {
            roles.add(norm(rs.getString("RoleCode")));
            perms.computeIfAbsent(norm(rs.getString("Feature")), k -> new TreeSet<>())
                    .add(norm(rs.getString("ActionCode")));
        }, empCode, APP_CODE);
        return new EmpPerms(roles, perms);
    }

    static String norm(String s) { return s == null ? "" : s.trim().toUpperCase(Locale.ROOT); }
}`

export const JAVA_FILTER = `// AuthFilter.java - who is calling? (401 / 503)
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)   // after the CORS filter, so a 401 still has CORS headers
public class AuthFilter extends OncePerRequestFilter {
    static final String EMP_CODE = "auth.empCode";
    private final SessionService sessions;

    public AuthFilter(SessionService sessions) { this.sessions = sessions; }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest req) {
        String path = AuthPaths.path(req);
        return "OPTIONS".equalsIgnoreCase(req.getMethod())
                || !path.startsWith("/api/")
                || AuthPaths.PUBLIC.contains(path);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        String token = AuthPaths.bearer(req);
        String empCode;
        try {
            empCode = token == null ? null : sessions.resolve(token).orElse(null);
        } catch (DataAccessException e) {
            AuthPaths.error(res, 503, "Cannot check the session, please retry.");
            return;
        }
        if (empCode == null) {
            AuthPaths.error(res, 401, "Login is required.");
            return;
        }
        req.setAttribute(EMP_CODE, empCode);
        chain.doFilter(req, res);
    }
}

// PermInterceptor.java - is this person allowed? (403)
@Component
public class PermInterceptor implements HandlerInterceptor {
    private static final Logger log = LoggerFactory.getLogger(PermInterceptor.class);
    private final PermissionService permissions;

    public PermInterceptor(PermissionService permissions) { this.permissions = permissions; }

    @Override
    public boolean preHandle(HttpServletRequest req, HttpServletResponse res, Object handler) throws IOException {
        if (!(handler instanceof HandlerMethod method)) return true;

        String empCode = (String) req.getAttribute(AuthFilter.EMP_CODE);
        if (empCode == null) {                          // second check on purpose: the filter was bypassed
            AuthPaths.error(res, 401, "Login is required.");
            return false;
        }

        RequirePerm perm = method.getMethodAnnotation(RequirePerm.class);
        if (perm == null) perm = method.getBeanType().getAnnotation(RequirePerm.class);
        if (perm == null) return true;                  // no annotation = any signed-in user

        if (!permissions.get(empCode).allows(perm.feature(), perm.action())) {
            log.warn("Auth deny: path={} empCode={} feature={} action={}",
                    AuthPaths.path(req), empCode, perm.feature(), perm.action());
            AuthPaths.error(res, 403, "Missing permission " + perm.feature() + "/" + perm.action() + ".");
            return false;
        }
        return true;
    }
}

// AuthWebConfig.java
@Configuration
public class AuthWebConfig implements WebMvcConfigurer {
    private final PermInterceptor interceptor;

    public AuthWebConfig(PermInterceptor interceptor) { this.interceptor = interceptor; }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(interceptor)
                .addPathPatterns("/api/**")
                .excludePathPatterns(AuthPaths.PUBLIC.toArray(String[]::new));
    }
}`

export const JAVA_ENDPOINT = `@RestController
@RequestMapping("/api/<app>/items")
@RequirePerm(feature = "<FEATURE>", action = "V")          // default for every method
public class ItemController {

    @GetMapping
    public List<String> list() { return List.of(); }

    @PutMapping("/{id}")
    @RequirePerm(feature = "<FEATURE>", action = "E")      // method overrides the class
    public void save(@PathVariable String id, @RequestAttribute("auth.empCode") String empCode) {
        // empCode comes from the session - never from the body, a query parameter or a header
    }

    @GetMapping("/export")
    @RequirePerm(feature = "<FEATURE>", action = "X")
    public byte[] export() { return new byte[0]; }
}

@RestController
@RequestMapping("/api/<app>/auth")
public class AuthController {
    private final SessionService sessions;
    private final PermissionService permissions;

    public AuthController(SessionService sessions, PermissionService permissions) {
        this.sessions = sessions;
        this.permissions = permissions;
    }

    @GetMapping("/me")
    public Map<String, Object> me(@RequestAttribute("auth.empCode") String empCode) {
        PermissionService.EmpPerms p = permissions.get(empCode);
        return Map.of("employeeId", empCode, "roles", p.roles(), "perms", p.perms());
        // + name, fac, dept, section, line, group from vw_F2_ProductionControl_Employee
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(HttpServletRequest req) {
        String token = AuthPaths.bearer(req);
        if (token != null) sessions.revoke(token);
    }
}`

export const PSEUDO_LOGIN = `login(employeeId, password, ip):
  id = upper(trim(employeeId))
  if id or password is empty: return 400
  if failures(id + ip) >= 5 within 5 minutes: return 429
  row = SELECT Account, Pass FROM F2Database.dbo.HSE_Patrol_Account
        WHERE UPPER(LTRIM(RTRIM(Account))) = id
  if no row OR not constant_time_equals(password, row.Pass):
    record failure(id + ip); return 400 "Invalid Employee ID or password."   # same text for both cases
  clear failures(id + ip)
  permissions.evict(id)
  token = sessions.create(id)
  return 200 { employeeId: id, token }                      # the FE then calls /me`

export const PSEUDO_ALLOWS = `allows(perms, feature, action):            # perms = { FEATURE: [actions] }, all upper case, trimmed
  for f in [feature, "*"]:
    if f in perms and (action in perms[f] or "*" in perms[f]): return true
  return false                              # nothing matched = denied`

export const TS_STORE = `// auth.ts
export type Perms = Record<string, string[]>
export interface Me { employeeId: string; name?: string | null; roles: string[]; perms: Perms }

const TOKEN_KEY = '<app>_token'
export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const saveToken = (token: string) => localStorage.setItem(TOKEN_KEY, token)
export const clearToken = () => localStorage.removeItem(TOKEN_KEY)

// Same rule as the BE. Perms live in memory only: always reload them from /me.
export function canWith(perms: Perms | undefined, feature: string, action: string): boolean {
  if (!perms) return false
  return [feature, '*'].some((f) => perms[f]?.includes(action) || perms[f]?.includes('*'))
}

// Every request to the BE goes through here (downloads and uploads too)
export async function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  const token = getToken()
  if (token) headers.set('Authorization', \`Bearer \${token}\`)
  const res = await fetch(url, { ...init, headers })
  if (res.status === 401) {                    // session gone -> login, then back to this page
    clearToken()
    const back = location.pathname + location.search + location.hash
    location.assign(\`/login?returnUrl=\${encodeURIComponent(back)}\`)
  }
  // 403: show the BE message, do NOT log out
  return res
}`

export const TS_MENU = `// pages.ts - ONE list for routes, menu and view permission
export const PAGES = [
  { path: '/home',  label: 'Home' },                                    // no perm = any signed-in user
  { path: '/items', label: 'Items', perm: ['<FEATURE>', 'V'] },
] as { path: string; label: string; perm?: [feature: string, action: string] }[]

type Can = (feature: string, action: string) => boolean
export const canOpen = (page: { perm?: [string, string] }, can: Can) => !page.perm || can(...page.perm)

// menu    : PAGES.filter((p) => canOpen(p, can))
// route   : canOpen(page, can) ? <Page /> : <Navigate to="/home" replace />
// buttons : {can('<FEATURE>', 'E') && <SaveButton />}
// startup : token -> GET /me -> keep { user, perms } in memory -> render; 401 -> login page`

const YAML_SPEC = `# Machine-readable: same as the table above + fixed constants
site:
  name: "<SITE_NAME>"
  app_code: "<APP_CODE>"               # unique, A-Z 0-9 _, <= 20 chars
  api_base_path: "/api/<app>"
  db_user: "<DB_USER>"
  first_admin: "<ADMIN_EMP_CODE>"
  features: [<FEATURES>]               # one per screen / function group
actions: { V: view, C: create, E: edit, D: delete, X: import_export, "*": all }
tables:                                # F2Database.dbo - all exist already, create nothing
  employee_view: vw_F2_ProductionControl_Employee    # read
  permission_view: vw_F2_ProductionControl_EmpPerm   # read - the only source for permission checks
  app: F2_ProductionControl_App                      # config
  role_perm: F2_ProductionControl_RolePerm           # config
  assign: F2_ProductionControl_Assign                # config
  session: F2_ProductionControl_Session              # read / write
  account: HSE_Patrol_Account                        # read (owned by S-Patrol)
session:
  token: "32 random bytes, base64url, no padding"
  stored_as: "lowercase hex of SHA-256(UTF-8(token))"
  lifetime_days: 30                                  # fixed from login
  now_sql: "DATEADD(HOUR, 7, SYSUTCDATETIME())"      # Vietnam time (UTC+7)
permission_cache_seconds: 60
login_limit: { failures: 5, window_minutes: 5, key: "employeeId + ip", status: 429 }
errors: { not_signed_in: 401, no_permission: 403, session_check_failed: 503, body: '{ "status": 401, "message": "..." }' }`

const CURL = `API="<API>"
# 1. No token -> 401
curl -i "$API/api/<app>/items"
# 2. Made-up token -> 401
curl -i "$API/api/<app>/items" -H "Authorization: Bearer not-a-real-token"
# 3. Public path without a token -> NOT 401 from the filter (400 = the login itself answered)
curl -i -X POST "$API/api/<app>/auth/login" -H "Content-Type: application/json" -d '{}'
# 4. Identity sent by the client is ignored -> still 401
curl -i "$API/api/<app>/items" -H "X-Employee-Id: <ADMIN_EMP_CODE>"`

const FLOW = `LOGIN (once)
  FE --POST /auth/login--> BE --check--> HSE_Patrol_Account
  BE --INSERT SHA-256(token)--> Session          BE --token--> FE
  FE --GET /auth/me--> { roles, perms } --> build menu + routes

EVERY API CALL
  FE --Authorization: Bearer <token>--> AuthFilter --look up--> Session      not found / expired -> 401
  AuthFilter --employee code--> PermInterceptor --look up--> EmpPerm view    no (feature, action) -> 403
  PermInterceptor --> controller -> 200

PERMISSIONS, COMPUTED IN THE DB
  Employee view x Assign (who gets which role) x RolePerm (what a role can do) = EmpPerm view`

export function buildPermPrompt(en: boolean): string {
  return en
    ? `Read docs/PERMISSIONS.md and add login + role-based permissions to this repo, working the same way as Backlog.

1. Survey the repo: BE/FE stack; every endpoint; every screen, route and menu item; the current login / session
   (if any); how the BE connects to the DB.
2. Fill in the <...> parameters of §2 from the repo. Ask me about anything you are not sure of - do not make values up.
3. Propose a permission matrix and wait for my approval before writing code:
   FEATURE list; roles; endpoint -> (feature, action); screen -> (feature, V); who gets each role.
4. Implement §5 step by step, following the contract in §4 and the rules in §6. If the repo already has a login,
   keep it and only add the missing parts.
5. The tables already exist in F2Database: create no tables or views. Write the SQL that adds rows to .sql files
   only. Do not run it: IT reviews and runs it.
6. Write the tests of §8.1 and run them.
7. Finally print: files changed; the approved matrix; SQL for IT to run, in order; endpoints that only need a
   login (no feature), with the reason; how to check it myself following §8.`
    : `Đọc docs/PERMISSIONS.md rồi thêm đăng nhập + phân quyền theo vai trò vào repo này, chạy giống Backlog.

1. Khảo sát repo: stack BE/FE; mọi endpoint; mọi màn hình, route, menu; đăng nhập / phiên hiện có (nếu có);
   BE đang nối DB thế nào.
2. Điền các tham số <...> ở §2 bằng giá trị trong repo. Giá trị nào không chắc thì hỏi tôi, không tự bịa.
3. Đề xuất ma trận quyền và chờ tôi duyệt rồi mới code:
   danh sách FEATURE; các vai trò; endpoint -> (feature, action); màn hình -> (feature, V); ai nhận vai trò nào.
4. Làm §5 theo thứ tự, đúng đặc tả §4 và quy tắc §6. Repo đã có đăng nhập thì giữ nguyên, chỉ thêm phần còn thiếu.
5. Các bảng đã có sẵn trong F2Database: không tạo bảng hay view. SQL thêm dòng chỉ ghi ra file .sql,
   không tự chạy: IT xem rồi chạy.
6. Viết test theo §8.1 và chạy.
7. Cuối cùng in ra: file đã sửa; ma trận đã duyệt; SQL cho IT chạy theo thứ tự; các endpoint chỉ cần đăng nhập
   (không gắn feature) kèm lý do; cách tự kiểm tra theo §8.`
}

// =========================================================
// README
// =========================================================

export function buildPermReadme(en: boolean, today = new Date().toISOString().slice(0, 10)): string {
  const t = (vi: string, enText: string) => (en ? enText : vi)

  return `# ${t('Đăng nhập & phân quyền theo vai trò — hướng dẫn cho', 'Login & role-based permissions — guide for')} \`<SITE_NAME>\`

> ${t(`Xuất từ Production Control › Admin › Phân quyền › Đăng nhập & quyền ngày ${today}.`, `Exported from Production Control › Admin › Permissions › Login & permissions on ${today}.`)}
> ${t('Dành cho **dev của site** và **trợ lý AI** (Claude Code, Copilot, Cursor…). Mã nguồn tham chiếu: Backlog (backlog-web + backlog-be).', 'For the **site’s developers** and **AI assistants** (Claude Code, Copilot, Cursor…). Reference implementation: Backlog (backlog-web + backlog-be).')}
> ${t('Chỗ nào còn dạng `<…>` là tham số chưa điền — xem §2. Tài liệu nội bộ, không gửi ra ngoài công ty.', 'Anything still written as `<…>` is a parameter not filled in yet — see §2. Internal document, do not share outside the company.')}

## 0. ${t('Cách sử dụng tài liệu', 'How to use this file')}

**${t('Người đọc:', 'People:')}** ${t('đọc §1 → kiểm tra §3 → làm §5 theo thứ tự → test §8.', 'read §1 → check §3 → do §5 in order → test §8.')}

**${t('Giao cho AI:', 'Hand it to an AI:')}** ${t('chép file này vào repo của site thành `docs/PERMISSIONS.md`, mở trợ lý AI trong repo đó rồi dán:', 'copy this file into the site’s repo as `docs/PERMISSIONS.md`, open the AI assistant in that repo and paste:')}

${fence('text', buildPermPrompt(en))}

## 1. ${t('Tóm tắt', 'Summary')}

${t('Cả hệ thống nằm trong 1 dòng:', 'The whole system in one line:')} **${t('Nhân viên → Vai trò (Assign) → Quyền = FEATURE + ACTION (RolePerm) → menu và API', 'Employee → Role (Assign) → Permission = FEATURE + ACTION (RolePerm) → menu and API')}**

- ${t('BE kiểm **quyền** (feature + action), không kiểm tên vai trò. Đổi ai được làm gì chỉ cần sửa DB, không sửa code.', 'The BE checks the **permission** (feature + action), never the role name. Changing who can do what is a DB edit, not a code change.')}
- ${t('BE là nơi chặn thật. FE ẩn menu và nút chỉ để dễ dùng.', 'The BE is what actually blocks. The FE hides menus and buttons only for convenience.')}
- ${t('Nhiều app dùng chung một bộ bảng, tách nhau bằng `AppCode` (đang có `PCW`, `SPATROL`, `ITPRO`). Site mới đăng ký thêm 1 mã, **không tạo lại bảng**.', 'Several apps share one set of tables, separated by `AppCode` (`PCW`, `SPATROL`, `ITPRO` today). A new site registers one more code and **does not recreate the tables**.')}

| ${t('Bước', 'Step')} | ${t('Ai', 'Who')} | ${t('Việc', 'What')} |
|---|---|---|
| 1 | IT · DB | ${t('Đăng ký `AppCode`, nạp RolePerm + admin đầu tiên, cấp quyền DB', 'Register the `AppCode`, load RolePerm + the first admin, grant DB access')} |
| 2 | Dev BE | ${t('Đăng nhập → tạo phiên → trả token', 'Login → create a session → return a token')} |
| 3 | Dev BE | ${t('Filter tra phiên (401) + interceptor kiểm quyền (403)', 'Filter looks up the session (401) + interceptor checks permission (403)')} |
| 4 | Dev BE | ${t('Gắn feature + action cho từng endpoint, thêm `/me`', 'Declare feature + action on every endpoint, add `/me`')} |
| 5 | Dev FE | ${t('Gửi token, dựng menu / route / nút theo `perms`', 'Send the token, build menu / routes / buttons from `perms`')} |
| 6 | IT · DB | ${t('Gán vai trò cho người dùng thật', 'Assign roles to the real users')} |

## 2. ${t('Tham số', 'Parameters')}

| ${t('Tham số', 'Parameter')} | ${t('Giá trị', 'Value')} | ${t('Ý nghĩa / tìm ở đâu', 'Meaning / where to find it')} |
|---|---|---|
| ${t('Tên site', 'Site name')} | \`<SITE_NAME>\` | ${t('Tên hiển thị', 'Display name')} |
| ${t('Mã app', 'App code')} | \`<APP_CODE>\` | ${t('Tự đặt, viết hoa, ≤ 20 ký tự, **chưa app nào dùng** (kiểm tra ở bước 1)', 'Pick one, upper case, ≤ 20 chars, **not used by any app** (checked in step 1)')} |
| ${t('Path prefix của API', 'API path segment')} | \`<app>\` | ${t('Vd `/api/<app>/auth/login`', 'E.g. `/api/<app>/auth/login`')} |
| Feature | \`<FEATURES>\` | ${t('Mỗi màn hình / nhóm chức năng 1 mã, viết hoa `A-Z 0-9 _`. Code mẫu dùng mã đầu: `<FEATURE>`', 'One code per screen / function group, upper case `A-Z 0-9 _`. Samples use the first one: `<FEATURE>`')} |
| ${t('Admin đầu tiên', 'First admin')} | \`<ADMIN_EMP_CODE>\` | ${t('MSNV của 1 người, do chủ site quyết định', 'Employee code of one person, chosen by the site owner')} |
| ${t('User DB của site', 'Site DB user')} | \`<DB_USER>\` | ${t('User trong connection string của BE (không ghi mật khẩu vào file này)', 'User in the BE connection string (never write the password here)')} |
| API | \`<API>\` | ${t('Base URL của BE', 'Base URL of the BE')} |

${fence('yaml', YAML_SPEC)}

## 3. ${t('Điều kiện — thiếu điều nào thì dừng, hỏi IT', 'Requirements — stop and ask IT if one is missing')}

- ${t('**Bảng và view đã có sẵn trong F2Database. Không tạo bảng, không tạo view.** Site chỉ thêm dòng của mình (bước 1).', '**The tables and views already exist in F2Database. Create no tables and no views.** The site only adds its own rows (step 1).')}
- ${t('BE của site kết nối được F2Database (cùng SQL Server).', 'The site’s BE can reach F2Database (same SQL Server).')}
- ${t('Người dùng là nhân viên có MSNV.', 'Users are employees with an employee code.')}

## 4. ${t('Đặc tả kỹ thuật (áp dụng cho mọi ngôn ngữ)', 'Contract (language-agnostic)')}

### 4.1 ${t('Luồng', 'Flow')}

${fence('text', FLOW)}

### 4.2 ${t('Bảng và view có sẵn (`F2Database.dbo`)', 'Existing tables and views (`F2Database.dbo`)')}

| ${t('Tên', 'Name')} | ${t('Cột dùng', 'Columns used')} | ${t('Site được làm gì', 'What the site may do')} |
|---|---|---|
| \`F2_ProductionControl_App\` | AppCode, AppName | ${t('Thêm 1 dòng của mình', 'Add its own row')} |
| \`F2_ProductionControl_RolePerm\` | AppCode, RoleCode, Feature, Actions (\`V,E,X\`) | ${t('Chỉ dòng có `AppCode` của mình', 'Only rows with its own `AppCode`')} |
| \`F2_ProductionControl_Assign\` | AppCode, RoleCode, EmpCode, Fac, Dept, Section, Line, Grp, MaxBand, ValidTo, Note | ${t('Chỉ dòng có `AppCode` của mình', 'Only rows with its own `AppCode`')} |
| \`F2_ProductionControl_Session\` | TokenHash, EmpCode, CreatedAt, LastSeenAt, ExpiresAt, RevokedAt | ${t('Thêm, đọc, thu hồi phiên', 'Insert, read, revoke sessions')} |
| \`vw_F2_ProductionControl_Employee\` | EmpCode, Name, Fac, Dept, Section, Line, Grp, IsActive | ${t('Chỉ đọc', 'Read only')} |
| \`vw_F2_ProductionControl_EmpPerm\` | EmpCode, AppCode, RoleCode, Feature, ActionCode | ${t('Chỉ đọc. **Nguồn duy nhất để kiểm quyền**', 'Read only. **The only source for permission checks**')} |
| \`HSE_Patrol_Account\` | Account, Pass | ${t('Chỉ đọc. Bảng của S-Patrol', 'Read only. Owned by S-Patrol')} |

### 4.3 ${t('Quy tắc gán vai trò (Assign)', 'Who gets which role (Assign)')}

- ${t('Trong 1 dòng: mọi cột có giá trị phải khớp (**AND**), cột `NULL` không xét.', 'Within a row: every filled column must match (**AND**); `NULL` columns are ignored.')}
- ${t('Nhiều dòng khớp: cộng dồn vai trò (**OR**). Không có dòng "cấm".', 'Several matching rows: roles add up (**OR**). There is no "deny" row.')}
- ${t('`MaxBand = 3` nghĩa là Band 1–3. `ValidTo` là ngày cuối còn hiệu lực.', '`MaxBand = 3` means bands 1–3. `ValidTo` is the last valid day.')}
- ${t('Mọi cột điều kiện đều `NULL` = **mọi nhân viên**. Chỉ dùng khi thật sự muốn vậy.', 'All condition columns `NULL` = **every employee**. Use it only when you mean it.')}
- ${t('Người nghỉ việc (`IsActive = 0`) mất hết quyền.', 'People who left (`IsActive = 0`) lose all permissions.')}

${t('Định nghĩa view nằm trên DB, không có trong repo của Backlog; các quy tắc trên lấy từ tài liệu. Cần chắc chắn thì xem trực tiếp:', 'The view definitions live in the DB, not in the Backlog repo; the rules above come from its documentation. To be certain, read them directly:')}

${fence('sql', "EXEC F2Database.sys.sp_helptext 'dbo.vw_F2_ProductionControl_EmpPerm';\nEXEC F2Database.sys.sp_helptext 'dbo.vw_F2_ProductionControl_Employee';")}

### 4.4 ${t('Quyền của vai trò (RolePerm)', 'What a role can do (RolePerm)')}

| Action | ${t('Nghĩa', 'Meaning')} | ${t('Thường gắn cho', 'Usually on')} |
|---|---|---|
| \`V\` | ${t('Xem', 'View')} | GET |
| \`C\` | ${t('Tạo', 'Create')} | POST |
| \`E\` | ${t('Sửa', 'Edit')} | PUT / PATCH |
| \`D\` | ${t('Xóa', 'Delete')} | DELETE |
| \`X\` | ${t('Xuất / nhập file', 'Import / export')} | ${t('tải Excel, import', 'Excel download, import')} |
| \`*\` | ${t('Mọi action; `Feature = *` là mọi feature', 'Every action; `Feature = *` is every feature')} | ${t('chỉ `ADMIN`', '`ADMIN` only')} |

${t('Thuật toán so khớp, dùng giống nhau ở BE và FE:', 'Matching algorithm, identical in BE and FE:')}

${fence('text', PSEUDO_ALLOWS)}

### 4.5 ${t('Phiên đăng nhập', 'Session')}

- ${t('Token = 32 byte ngẫu nhiên (bộ sinh số an toàn), base64url. DB chỉ lưu SHA-256 hex chữ thường.', 'Token = 32 random bytes (secure generator), base64url. The DB only stores the lowercase hex SHA-256.')}
- ${t('Hết hạn cố định 30 ngày sau khi đăng nhập. Đăng xuất = ghi `RevokedAt`.', 'Expires a fixed 30 days after login. Logout = set `RevokedAt`.')}
- ${t('Giờ lưu là giờ Việt Nam, luôn tính trong SQL: `DATEADD(HOUR, 7, SYSUTCDATETIME())`.', 'Times are Vietnam time, always computed in SQL: `DATEADD(HOUR, 7, SYSUTCDATETIME())`.')}
- ${t('Bảng `Session` dùng chung và không có cột app: token do app khác cấp cũng được nhận là **đúng người đó**. Quyền vẫn tách theo `AppCode`.', 'The `Session` table is shared and has no app column: a token issued by another app is accepted as **that same person**. Permissions stay separate per `AppCode`.')}

### 4.6 API

| Method | Path | Token | ${t('Kết quả', 'Result')} |
|---|---|---|---|
| POST | \`/api/<app>/auth/login\` | – | 200 \`{ employeeId, token }\` · 400 ${t('sai thông tin', 'wrong credentials')} · 429 ${t('sai quá 5 lần / 5 phút', 'over 5 failures / 5 min')} |
| GET | \`/api/<app>/auth/me\` | ${t('có', 'yes')} | 200 \`{ employeeId, name, dept…, roles, perms }\` · 401 |
| POST | \`/api/<app>/auth/logout\` | ${t('gửi kèm', 'sent')} | 204, ${t('kể cả token đã hết hạn', 'even for an expired token')} |
| * | ${t('API nghiệp vụ', 'business APIs')} | ${t('có', 'yes')} | 401 ${t('chưa đăng nhập', 'not signed in')} · 403 ${t('thiếu quyền', 'no permission')} · 503 ${t('không tra được phiên', 'session check failed')} |

${fence('json', '{ "employeeId": "<EMP_CODE>", "name": "...", "roles": ["EDITOR"],\n  "perms": { "<FEATURE>": ["V", "C", "E", "X"] } }')}

${t('Mọi lỗi 401 / 403 / 503 có body `{ "status": 403, "message": "..." }`.', 'Every 401 / 403 / 503 has the body `{ "status": 403, "message": "..." }`.')}

## 5. ${t('Các bước', 'Steps')}

${t('Code mẫu là Spring Boot 3 + TypeScript (đã lược bớt import). Stack khác: làm theo §4 và gợi ý ở §7.', 'Samples are Spring Boot 3 + TypeScript (imports omitted). Other stacks: follow §4 and the hints in §7.')}

### ${t('Bước 1 — IT · DB: đăng ký app, nạp quyền', 'Step 1 — IT · DB: register the app, load permissions')}

${t('Kiểm tra mã app còn trống:', 'Check the app code is free:')}

${fence('sql', SQL_CHECK_CODE)}

${t('Nạp dữ liệu (chạy lại được, không xóa gì):', 'Load the data (safe to rerun, deletes nothing):')}

${fence('sql', SQL_SEED)}

${t('Cấp quyền cho user DB của BE:', 'Grant access to the BE’s DB user:')}

${fence('sql', SQL_GRANT)}

${t('Kết quả: câu dưới trả `ADMIN | * | *` cho admin đầu tiên.', 'Output: the query below returns `ADMIN | * | *` for the first admin.')}

${fence('sql', SQL_EMP_PERM)}

### ${t('Bước 2 — Dev BE: đăng nhập và phiên', 'Step 2 — Dev BE: login and session')}

- ${t('**Nên dùng** đăng nhập từ IT PRO Dashboard (SSO): site không phải xử lý mật khẩu. Tải README SSO ở tab *SSO & Session*.', '**Preferred:** sign in from IT PRO Dashboard (SSO), so the site never handles passwords. Download the SSO README from the *SSO & Session* tab.')}
- ${t('Có form đăng nhập riêng thì so với tài khoản S-Patrol như dưới. Không chép mật khẩu sang bảng khác, không ghi log.', 'With its own login form, check against the S-Patrol account as below. Never copy passwords to another table or log them.')}
- ${t('Đã có đăng nhập và phiên riêng thì giữ nguyên, chỉ cần lấy được **MSNV** từ phiên rồi sang bước 3.', 'Already have your own login and session? Keep them; you only need the **employee code** from the session, then go to step 3.')}

${fence('text', PSEUDO_LOGIN)}

${fence('java', JAVA_SESSION)}

### ${t('Bước 3 — Dev BE: xác thực (401) và kiểm quyền (403)', 'Step 3 — Dev BE: enforce 401 and 403')}

${fence('java', JAVA_BASICS)}

${fence('java', JAVA_PERMS)}

${fence('java', JAVA_FILTER)}

### ${t('Bước 4 — Dev BE: khai báo quyền cho endpoint', 'Step 4 — Dev BE: declare permissions on endpoints')}

- ${t('Đặt ở class = mặc định, đặt ở method = ghi đè.', 'On the class = default, on the method = override.')}
- ${t('Endpoint không gắn gì thì **ai đăng nhập cũng gọi được**. Liệt kê các endpoint này và ghi lý do.', 'An endpoint with no annotation is open to **anyone signed in**. List those endpoints and say why.')}

${fence('java', JAVA_ENDPOINT)}

### ${t('Bước 5 — Dev FE: token, menu, route, nút', 'Step 5 — Dev FE: token, menu, routes, buttons')}

${fence('ts', TS_STORE)}

${fence('ts', TS_MENU)}

- ${t('`returnUrl` chỉ nhận đường dẫn nội bộ (bắt đầu bằng một dấu `/`, không phải `//`).', '`returnUrl` must only accept internal paths (starting with a single `/`, not `//`).')}
- ${t('Trang chủ không cần quyền, để người chưa có quyền không bị chuyển hướng vòng lặp.', 'The home page needs no permission, so people without access do not end up in a redirect loop.')}

### ${t('Bước 6 — IT · DB: gán vai trò', 'Step 6 — IT · DB: assign roles')}

${t('Xem giá trị tổ chức thật trước khi viết điều kiện:', 'Look up the real organization values before writing conditions:')}

${fence('sql', 'SELECT Fac, Dept, Section, Line, Grp, COUNT(*) AS People\nFROM F2Database.dbo.vw_F2_ProductionControl_Employee\nWHERE IsActive = 1\nGROUP BY Fac, Dept, Section, Line, Grp\nORDER BY Fac, Dept, Section, Line, Grp;')}

${fence('sql', SQL_ASSIGN)}

${t('Có hiệu lực sau tối đa 60 giây (cache), hoặc ngay khi đăng nhập lại.', 'Takes effect within 60 seconds (cache), or right away after signing in again.')}

## 6. ${t('Quy tắc', 'Rules')}

**${t('PHẢI', 'MUST')}**

- ${t('Kiểm quyền ở BE cho mọi endpoint, kể cả tải file và import.', 'Check permissions in the BE for every endpoint, including downloads and imports.')}
- ${t('Lấy MSNV từ phiên. Mọi MSNV do client gửi để tự nhận diện đều bỏ qua.', 'Take the employee code from the session. Ignore any employee code the client sends to identify itself.')}
- ${t('Không khớp quyền nào = từ chối. Lỗi đọc phiên / quyền = từ chối (503 / 500), không cho qua.', 'No matching permission = denied. Failing to read the session / permissions = denied (503 / 500), never let through.')}
- ${t('Khai báo path public ở **một chỗ**, filter và interceptor cùng dùng.', 'Declare public paths in **one place**, shared by the filter and the interceptor.')}
- ${t('Tên FEATURE giống hệt nhau, viết hoa, ở FE, BE và DB.', 'FEATURE names identical, upper case, in FE, BE and DB.')}
- ${t('Mọi câu SQL lên bảng dùng chung đều lọc theo `AppCode = \'<APP_CODE>\'`.', 'Every SQL statement on the shared config tables filters by `AppCode = \'<APP_CODE>\'`.')}

**${t('KHÔNG ĐƯỢC', 'MUST NOT')}**

- ${t('Tạo bảng / view mới cho phân quyền; sửa hay xóa dòng của app khác; sửa view, `HSE_Patrol_Account`, hay cấu trúc bảng.', 'Create new permission tables / views; change or delete another app’s rows; alter the views, `HSE_Patrol_Account` or table structures.')}
- ${t('Kiểm tên vai trò trong code (`if role == "ADMIN"`). Luôn hỏi feature + action.', 'Check role names in code (`if role == "ADMIN"`). Always ask for feature + action.')}
- ${t('Chép chế độ chuyển tiếp của Backlog (`auth.enforce=false`, header `X-Employee-Id`): nó chỉ ghi log, không chặn.', 'Copy Backlog’s transition mode (`auth.enforce=false`, `X-Employee-Id` header): it only logs, it does not block.')}
- ${t('Ghi log token, mật khẩu; lưu `perms` xuống localStorage; đưa token vào URL.', 'Log tokens or passwords; store `perms` in localStorage; put the token in a URL.')}
- ${t('Dùng JWT chứa sẵn quyền: thu hồi quyền sẽ không có hiệu lực ngay.', 'Use a JWT with permissions baked in: revoking access would not take effect.')}

## 7. ${t('Vị trí tích hợp theo nền tảng', 'Where to plug it in (other stacks)')}

| ${t('Nền tảng', 'Platform')} | ${t('Xác thực (401)', 'Authentication (401)')} | ${t('Kiểm quyền (403)', 'Authorization (403)')} |
|---|---|---|
| Spring Security | ${t('Filter tạo `Authentication` từ phiên', 'Filter builds an `Authentication` from the session')} | \`@PreAuthorize("@perm.has('<FEATURE>','E')")\` |
| ASP.NET Core | \`AuthenticationHandler\` | ${t('`IAuthorizationFilter` + attribute `[RequirePerm("…","E")]`', '`IAuthorizationFilter` + `[RequirePerm("…","E")]` attribute')} |
| Node / Express | ${t('Middleware đặt `req.empCode`', 'Middleware sets `req.empCode`')} | ${t('`requirePerm(feature, action)` ở từng route', '`requirePerm(feature, action)` on each route')} |
| FastAPI | \`Depends(current_user)\` | \`Depends(require_perm("…", "E"))\` |
| Vue / Angular | ${t('Interceptor gắn token, bắt 401', 'Interceptor adds the token, handles 401')} | \`router.beforeEach\` / \`CanActivate\` + ${t('directive ẩn nút', 'a directive that hides buttons')} |

## 8. ${t('Kiểm tra', 'Testing')}

### 8.1 ${t('Unit test bắt buộc', 'Required unit tests')}

${t('Hàm `allows` với quyền', '`allows` with the permissions')} \`{ STOCK: [V, X], REPORT: [*] }\`:

| ${t('Đầu vào', 'Input')} | ${t('Kết quả mong đợi', 'Expected')} | ${t('Giải thích', 'Reason')} |
|---|---|---|
| STOCK, V | ${t('cho phép', 'allow')} | ${t('khớp', 'match')} |
| stock, v | ${t('cho phép', 'allow')} | ${t('BE không phân biệt hoa thường', 'the BE ignores case')} |
| STOCK, E | ${t('từ chối', 'deny')} | ${t('không có E', 'no E')} |
| REPORT, D | ${t('cho phép', 'allow')} | ${t('`*` = mọi action', '`*` = every action')} |
| ORDER, V | ${t('từ chối', 'deny')} | ${t('không có feature', 'no such feature')} |
| ${t('bất kỳ, quyền `{ *: [*] }`', 'anything, with `{ *: [*] }`')} | ${t('cho phép', 'allow')} | ADMIN |
| ${t('bất kỳ, quyền rỗng', 'anything, no permissions')} | ${t('từ chối', 'deny')} | ${t('mặc định là từ chối', 'denied by default')} |

${t('Hash của token: `test` →', 'Token hash: `test` →')} \`9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08\`

${t('Thêm test tích hợp: không token → 401; có token, thiếu quyền → 403; đủ quyền → 200; path public không token → không bị 401 của filter.', 'Add integration tests: no token → 401; token without permission → 403; with permission → 200; public path without a token → no 401 from the filter.')}

### 8.2 ${t('Kiểm tra nhanh bằng curl', 'Quick commands')}

${fence('bash', CURL)}

### 8.3 ${t('Tiêu chí nghiệm thu', 'Done when')}

- [ ] ${t('Admin đầu tiên thấy mọi menu, gọi được mọi API', 'The first admin sees every menu and can call every API')}
- [ ] ${t('Người có vai trò VIEWER: xem được, không thấy nút sửa, gọi thẳng API sửa → 403', 'A VIEWER can view, sees no edit button, and gets 403 when calling the edit API directly')}
- [ ] ${t('Người chưa được gán gì: đăng nhập được, chỉ thấy trang chủ', 'Someone with no assignment can sign in and only sees the home page')}
- [ ] ${t('Đổi RolePerm trong DB → có hiệu lực trong 60 giây, không deploy lại', 'Changing RolePerm in the DB takes effect within 60 seconds, no redeploy')}
- [ ] ${t('Đăng xuất → dùng lại token cũ → 401', 'Sign out → reuse the old token → 401')}
- [ ] ${t('Danh sách endpoint chỉ cần đăng nhập đã được chủ site xem', 'The list of login-only endpoints was reviewed by the site owner')}

## 9. ${t('Sự cố thường gặp', 'Troubleshooting')}

| ${t('Triệu chứng', 'Symptom')} | ${t('Nguyên nhân → cách sửa', 'Cause → fix')} |
|---|---|
| ${t('401 dù vừa đăng nhập', '401 right after signing in')} | ${t('FE không gửi `Authorization`; hash không khớp (phải là hex chữ thường); dùng giờ máy BE thay vì giờ VN trong SQL', 'FE does not send `Authorization`; hash mismatch (must be lowercase hex); BE clock used instead of Vietnam time in SQL')} |
| ${t('Path public bị 401', 'Public path returns 401')} | ${t('Có trong filter nhưng thiếu ở interceptor → dùng chung 1 danh sách', 'Listed in the filter but not in the interceptor → use one shared list')} |
| ${t('Chỉ ADMIN vào được', 'Only ADMIN gets in')} | ${t('Tên FEATURE lệch giữa FE, BE và DB', 'FEATURE name differs between FE, BE and DB')} |
| ${t('403 / thiếu menu với 1 người', '403 / missing menu for one person')} | ${t('Chạy câu tra quyền ở bước 1 với MSNV đó: không có dòng → thiếu Assign; có dòng nhưng thiếu action → sửa RolePerm', 'Run the permission query of step 1 for that employee: no rows → missing Assign; rows but no action → fix RolePerm')} |
| ${t('Người không có trong HR', 'Person not in HR data')} | ${t('Nhờ IT thêm vào `F2_ProductionControl_ExtEmployee`', 'Ask IT to add them to `F2_ProductionControl_ExtEmployee`')} |
| ${t('Trình duyệt báo lỗi CORS thay vì 401', 'Browser shows a CORS error instead of 401')} | ${t('Filter xác thực chạy trước filter CORS → đổi thứ tự', 'The auth filter runs before the CORS filter → swap the order')} |
| ${t('Đổi quyền chưa thấy hiệu lực', 'Permission change not visible')} | ${t('Cache 60 giây; FE cần tải lại `/me` (F5)', '60-second cache; the FE must reload `/me` (F5)')} |

## 10. ${t('Thêm màn hình mới', 'Adding a screen later')}

1. ${t('Chọn FEATURE: dùng lại mã cũ nếu cùng nhóm người dùng, không thì đặt mã mới.', 'Choose the FEATURE: reuse one if the same people use it, otherwise create a new code.')}
2. BE: ${t('gắn `@RequirePerm` cho từng endpoint.', 'add `@RequirePerm` to each endpoint.')}
3. FE: ${t('thêm 1 dòng vào `PAGES`.', 'add one row to `PAGES`.')}
4. DB: ${t('thêm dòng RolePerm cho feature mới (ADMIN đã có `*`).', 'add RolePerm rows for a new feature (ADMIN already has `*`).')}

## 11. ${t('Mã nguồn tham chiếu', 'Reference implementation')}

| ${t('Phần', 'Part')} | File |
|---|---|
| backlog-be · ${t('phiên, filter', 'session, filter')} | \`auth/ProductionControlSessionService\` · \`auth/ProductionControlAuthFilter\` · \`auth/AuthPaths\` |
| backlog-be · ${t('kiểm quyền', 'permission check')} | \`auth/ProductionControlPermissionService\` · \`auth/RequirePermInterceptor\` · \`auth/RequirePerm\` · \`auth/Perm\` |
| backlog-be · ${t('đăng nhập', 'login')} | \`controller/ProductionControlAuthController\` · \`service/auth/ProductionControlAuthService\` · \`auth/LoginRateLimiter\` |
| backlog-be · ${t('màn quản lý quyền', 'permission admin screen')} | \`controller/ProductionControlPermAdminController\` · \`service/auth/ProductionControlPermAdminService\` |
| backlog-be · ${t('tài liệu', 'docs')} | \`docs/auth/README.md\` |
| backlog-web | \`src/services/authStore.ts\` · \`src/services/apiClient.ts\` · \`src/components/auth/\` · \`src/routes/appPages.tsx\` |
`
}

// =========================================================
// ĐIỀN SẴN THÔNG TIN SITE (tùy chọn)
// =========================================================

export interface PermSiteInfo {
  name: string
  appCode: string
  /** Mã feature, cách nhau dấu phẩy */
  features: string
  admin: string
  dbUser: string
  api: string
}

export const EMPTY_PERM_INFO: PermSiteInfo = { name: '', appCode: '', features: '', admin: '', dbUser: '', api: '' }

/** AppCode đã có app dùng: site mới lấy trùng là đọc / ghi nhầm quyền của app đó */
export const TAKEN_APP_CODES = ['PCW', 'SPATROL', 'ITPRO']

/** "Kho hàng" → "KHO_HANG": bỏ dấu, chỉ A-Z 0-9 _ (dạng mã dùng trong DB) */
export function toCode(value: string, max = 50): string {
  return readmeSlug(value.replace(/_/g, ' ')).replace(/-/g, '_').toUpperCase().slice(0, max)
}

export function fillPermInfo(text: string, info: PermSiteInfo): string {
  const appCode = toCode(info.appCode, 20)
  const features = info.features.split(',').map((f) => toCode(f)).filter(Boolean)
  const values: [string, string][] = [
    // tên nằm trong chuỗi SQL N'…' và YAML "…"
    ['<SITE_NAME>', info.name.trim().replace(/["'`]/g, '')],
    ['<APP_CODE>', appCode],
    ['<app>', appCode.toLowerCase().replace(/_/g, '-')],
    ['<FEATURES>', features.join(', ')],
    ['<FEATURE>', features[0] ?? ''],
    ['<ADMIN_EMP_CODE>', info.admin.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '')],
    ['<DB_USER>', info.dbUser.trim().replace(/[[\]]/g, '')],
    ['<API>', info.api.trim().replace(/\/+$/, '')],
  ]
  return values.reduce((out, [key, value]) => (value ? out.split(key).join(value) : out), text)
}

export function buildFilledPermReadme(en: boolean, info: PermSiteInfo = EMPTY_PERM_INFO): string {
  return fillPermInfo(buildPermReadme(en), info)
}

export function permReadmeFileName(info: PermSiteInfo): string {
  const slug = readmeSlug(info.name)
  return slug ? `PERMISSIONS-${slug}.md` : 'PERMISSIONS.md'
}
