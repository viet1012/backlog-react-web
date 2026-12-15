import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded'
import CheckRoundedIcon from '@mui/icons-material/CheckRounded'
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded'
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded'
import EditNoteRoundedIcon from '@mui/icons-material/EditNoteRounded'
import TaskAltRoundedIcon from '@mui/icons-material/TaskAltRounded'
import { Alert, Box, Button, Typography } from '@mui/material'
import { alpha, useTheme } from '@mui/material/styles'
import { useState, type ReactNode } from 'react'

import { useI18n } from '../../i18n/useI18n'
import { Block, Code, CodeBlock, SectionLink } from './AuthGuideParts'
import { downloadSsoReadme, JAVA_EXCHANGE, JAVA_HASH, JS_FE, JS_SILENT, SQL_CONSUME, SQL_ENABLE, SQL_GRANT } from './ssoReadme'

// "Thêm SSO cho web khác" (tab SSO & Session): site X muốn dashboard bấm card là tự đăng nhập như backlog.
// Theo web_stack/docs/SSO.md §5 và code thật ở backlog-be (ProductionControlSessionService.consumeSsoTicket,
// ProductionControlAuthService.exchangeSsoTicket) / backlog-web (authService.consumeSsoTicketFromUrl, main.tsx).

function useEn() {
  return useI18n().language === 'en'
}

// Bản checklist dạng text để gửi cho dev (nút "Sao chép checklist")
const CHECKLIST_VI = `# Thêm SSO (đăng nhập từ IT PRO Dashboard) cho site <tên site>
Dashboard + dev_manager_be không cần sửa. Theo web_stack/docs/SSO.md §5.

Điều kiện: đăng nhập bằng mã NV (HSE_Patrol_Account); BE kết nối được F2Database.

1. DB (IT): GRANT SELECT, UPDATE ON F2Database.dbo.F2_ProductionControl_SsoTicket TO [<user DB của site>]
2. BE: endpoint public POST …/auth/sso/exchange { ticket }
   - ticketHash = SHA-256(ticket, UTF-8) → hex chữ thường
   - UPDATE … SET UsedAt, UsedBy='<APP_CODE>' OUTPUT INSERTED.EmpCode WHERE TicketHash=… AND UsedAt IS NULL AND ExpiresAt > giờ VN
   - 0 dòng → 401; có EmpCode → kiểm tra tài khoản còn hiệu lực → tạo phiên như login → trả response giống /login
3. FE: lúc khởi động, trước router: đọc ?sso_ticket, xoá khỏi URL, gọi exchange, lưu token như login; lỗi → login thường
4. FE (nên làm): chưa có token / /me 401 → location.replace(<dashboard>/sso.html?return=<url hiện tại>)
   - mỗi tab 1 lần / 60s (sessionStorage); về kèm ?sso_error → xoá, hiện login; bấm Đăng xuất → tắt trong tab đó
   - cấu hình VITE_DASHBOARD_URL (hoặc tương đương) lúc build
5. IT: UPDATE KVH.dbo.F2_websites SET sso_enabled = 1 WHERE url LIKE '<url site>%'
   - url card phải cùng http(s) + host + port với địa chỉ người dùng mở (bước 4 dựa vào đó)

Kiểm tra: ticket 200 → exchange 200 → vào thẳng trang chủ, URL không còn sso_ticket; gửi lại ticket cũ → 401;
mở thẳng URL site khi chưa đăng nhập (dashboard đang đăng nhập) → tự vào đúng trang.`

const CHECKLIST_EN = `# Add SSO (sign-in from IT PRO Dashboard) to <site>
No change to the dashboard or dev_manager_be. See web_stack/docs/SSO.md §5.

Requires: login by employee code (HSE_Patrol_Account); the BE can reach F2Database.

1. DB (IT): GRANT SELECT, UPDATE ON F2Database.dbo.F2_ProductionControl_SsoTicket TO [<site DB user>]
2. BE: public endpoint POST …/auth/sso/exchange { ticket }
   - ticketHash = SHA-256(ticket, UTF-8) → lowercase hex
   - UPDATE … SET UsedAt, UsedBy='<APP_CODE>' OUTPUT INSERTED.EmpCode WHERE TicketHash=… AND UsedAt IS NULL AND ExpiresAt > VN time
   - 0 rows → 401; EmpCode → check the account is still active → create a session like login → same response as /login
3. FE: at startup, before the router: read ?sso_ticket, remove it from the URL, call exchange, save the token like login; on error → normal login
4. FE (recommended): no token / /me 401 → location.replace(<dashboard>/sso.html?return=<current url>)
   - once per tab every 60 s (sessionStorage); back with ?sso_error → remove it, show login; Sign out → disable in that tab
   - configure VITE_DASHBOARD_URL (or equivalent) at build time
5. IT: UPDATE KVH.dbo.F2_websites SET sso_enabled = 1 WHERE url LIKE '<site url>%'
   - the card url must match http(s) + host + port of the address users open (step 4 relies on it)

Check: ticket 200 → exchange 200 → lands on home, no sso_ticket in URL; replaying the ticket → 401;
opening the site URL directly while signed out (dashboard signed in) → signed in on the same page.`

function Who({ label, color }: { label: string; color: string }) {
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-block',
        px: 0.75,
        borderRadius: 999,
        fontSize: 11,
        fontWeight: 800,
        lineHeight: '18px',
        whiteSpace: 'nowrap',
        color,
        bgcolor: alpha(color, 0.12),
        border: `1px solid ${alpha(color, 0.35)}`,
      }}
    >
      {label}
    </Box>
  )
}

function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <Box component="ul" sx={{ m: 0, pl: 2.25, fontSize: 12.5, lineHeight: 1.65, color: 'text.secondary', '& li::marker': { color: 'text.disabled' } }}>
      {items.map((item, i) => <li key={i}>{item}</li>)}
    </Box>
  )
}

export function SsoIntegrateGuide() {
  const en = useEn()
  const theme = useTheme()
  const dark = theme.palette.mode === 'dark'
  const [copied, setCopied] = useState(false)

  const color = {
    it: dark ? '#FBBF24' : '#D97706',
    be: theme.palette.success.main,
    fe: theme.palette.info.main,
    ready: theme.palette.text.secondary,
  }

  async function copyChecklist() {
    try {
      await navigator.clipboard.writeText(en ? CHECKLIST_EN : CHECKLIST_VI)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // clipboard bị chặn → bỏ qua
    }
  }

  const steps: { who: string; color: string; title: string; body: ReactNode; code?: { title: string; code: string }[] }[] = [
    {
      who: 'IT · DB',
      color: color.it,
      title: en ? 'Grant the site’s DB user access to the ticket table' : 'Cấp quyền bảng ticket cho user DB của site',
      body: <Bullets items={[
        en ? 'The site only reads tickets and marks them used — it never creates them.' : 'Site chỉ đọc và đánh dấu ticket đã dùng — không tự tạo ticket.',
        en ? <>Sharing the <Code>kvh_write</Code> user (like backlog)? It already has access.</> : <>Dùng chung user <Code>kvh_write</Code> (như backlog) thì đã có quyền.</>,
      ]} />,
      code: [{ title: 'SQL · GRANT', code: SQL_GRANT }],
    },
    {
      who: 'Dev BE',
      color: color.be,
      title: en ? 'BE: endpoint that swaps a ticket for a session' : 'BE: endpoint đổi ticket lấy phiên',
      body: <Bullets items={[
        en ? <><Code>POST …/auth/sso/exchange {'{ ticket }'}</Code> — <b>public</b> (outside the token filter); it checks the ticket itself.</> : <><Code>POST …/auth/sso/exchange {'{ ticket }'}</Code> — <b>public</b> (không qua filter bắt token), tự kiểm tra ticket.</>,
        en ? <>Hash the ticket: SHA-256 of the UTF-8 string, <b>lowercase hex</b> — must match what dev_manager_be stored.</> : <>Băm ticket: SHA-256 của chuỗi UTF-8, <b>hex chữ thường</b> — phải khớp cách dev_manager_be lưu.</>,
        en ? <>One conditional <Code>UPDATE … OUTPUT INSERTED.EmpCode</Code>. Zero rows → <b>401</b>. Set <Code>UsedBy</Code> to the site’s app code (backlog uses <Code>PCW</Code>).</> : <>Một lệnh <Code>UPDATE … OUTPUT INSERTED.EmpCode</Code> có điều kiện. 0 dòng → <b>401</b>. <Code>UsedBy</Code> = mã app của site (backlog dùng <Code>PCW</Code>).</>,
        en ? 'Got an EmpCode → check the account still exists → create a session exactly like a successful login → return the same response as /login.' : 'Có EmpCode → kiểm tra tài khoản còn hiệu lực → tạo phiên y như đăng nhập thành công → trả response giống /login.',
      ]} />,
      code: [
        { title: en ? 'SQL · use the ticket once' : 'SQL · dùng ticket 1 lần', code: SQL_CONSUME },
        { title: en ? 'Java · ticket hash' : 'Java · băm ticket', code: JAVA_HASH },
        { title: en ? 'Java · exchange endpoint (sample)' : 'Java · endpoint exchange (mẫu)', code: JAVA_EXCHANGE },
      ],
    },
    {
      who: 'Dev FE',
      color: color.fe,
      title: en ? 'FE: pick up the ticket at startup' : 'FE: nhận ticket lúc khởi động',
      body: <Bullets items={[
        en ? <>Run it <b>before the router</b> and the auth check. A redirect to <Code>/login?returnUrl=…</Code> first would drop the ticket (backlog hit exactly this).</> : <>Chạy <b>trước router</b> và trước khi kiểm tra đăng nhập. Router đẩy về <Code>/login?returnUrl=…</Code> trước là mất ticket (backlog từng dính lỗi này).</>,
        en ? 'Always remove sso_ticket from the URL, success or not.' : 'Luôn xoá sso_ticket khỏi URL, đổi được hay không cũng xoá.',
        en ? 'On error do nothing — the normal login page takes over.' : 'Lỗi thì im lặng — để trang đăng nhập thường lo.',
        en ? 'Optional (backlog does it): if another token is already stored, log it out and clear caches.' : 'Nên làm (backlog có làm): đang có token khác thì đăng xuất token đó, xoá cache.',
      ]} />,
      code: [{ title: 'FE · main.ts', code: JS_FE }],
    },
    {
      who: en ? 'Dev FE · recommended' : 'Dev FE · nên làm',
      color: color.fe,
      title: en ? 'FE: opened directly without a session → ask the dashboard' : 'FE: mở thẳng mà chưa có phiên → sang dashboard xin vé',
      body: <Bullets items={[
        en ? <>No token, or <Code>/me</Code> returns 401 → <Code>location.replace(&lt;dashboard&gt;/sso.html?return=&lt;current url&gt;)</Code>. The dashboard comes back with <Code>?sso_ticket=…</Code> (step 3 handles it) or <Code>?sso_error=…</Code>.</> : <>Không có token, hoặc <Code>/me</Code> trả 401 → <Code>location.replace(&lt;dashboard&gt;/sso.html?return=&lt;url hiện tại&gt;)</Code>. Dashboard quay về kèm <Code>?sso_ticket=…</Code> (bước 3 lo) hoặc <Code>?sso_error=…</Code>.</>,
        en ? <><b>Loop guard</b>: at most once per tab every 60 s (sessionStorage). On <Code>sso_error</Code>: remove it, show the normal login.</> : <><b>Chống lặp</b>: mỗi tab tối đa 1 lần / 60 giây (sessionStorage). Về kèm <Code>sso_error</Code>: xoá đi, hiện login thường.</>,
        en ? 'Sign out → disable it in that tab, otherwise signing out signs you straight back in.' : 'Bấm Đăng xuất → tắt trong tab đó, không thì vừa đăng xuất đã bị đăng nhập lại.',
        en ? <>Without this step SSO still works — only from a dashboard card click. Backlog: <Code>VITE_DASHBOARD_URL</Code>.</> : <>Không làm bước này SSO vẫn chạy — chỉ là phải bấm từ card dashboard. Backlog: <Code>VITE_DASHBOARD_URL</Code>.</>,
      ]} />,
      code: [{ title: 'FE · ssoRedirect.ts', code: JS_SILENT }],
    },
    {
      who: 'IT · DB',
      color: color.it,
      title: en ? 'Turn SSO on for the site' : 'Bật SSO cho site',
      body: <Bullets items={[
        en ? 'Only IT can enable it (SQL, no button). The dashboard sends tickets only to sites with this flag.' : 'Chỉ IT bật bằng SQL (không có nút). Dashboard chỉ gửi ticket cho site có cờ này.',
        en ? <>The card url must match <b>http(s) + host + port</b> of the address users open — a direct open (step 4) is allowed only then.</> : <>Url của card phải cùng <b>http(s) + host + port</b> với địa chỉ người dùng mở — mở thẳng (bước 4) chỉ được cấp vé khi khớp.</>,
        en ? 'Deploy steps 2–4 first, then enable — otherwise users land on the login page.' : 'Deploy bước 2–4 xong mới bật — bật trước thì người dùng chỉ thấy trang đăng nhập.',
      ]} />,
      code: [{ title: 'SQL · sso_enabled', code: SQL_ENABLE }],
    },
  ]

  const checks: string[] = en
    ? [
        'Refresh the dashboard → click the card → Network: ticket 200',
        'New tab: exchange 200 → lands on the home page',
        'Address bar no longer contains sso_ticket',
        'Sending the same ticket again → 401',
        'Logging out of the site leaves the dashboard signed in',
        'Step 4: open the site URL directly while signed out → signed in on that page',
      ]
    : [
        'F5 dashboard → bấm card → Network: ticket 200',
        'Tab mới: exchange 200 → vào thẳng trang chủ',
        'Thanh địa chỉ không còn sso_ticket',
        'Gửi lại đúng ticket đó → 401',
        'Đăng xuất site, dashboard vẫn đăng nhập',
        'Bước 4: mở thẳng URL site khi chưa đăng nhập → tự vào đúng trang',
      ]

  return (
    <>
      {/* Có sẵn vs phải làm */}
      <Block
        title={en ? 'Can another site sign in from the dashboard like backlog?' : 'Site khác muốn bấm từ dashboard là tự đăng nhập như backlog?'}
        hint={en ? 'Yes. The dashboard side is generic — only the target site has work to do.' : 'Được. Phía dashboard đã làm chung cho mọi site — chỉ site đích phải làm thêm.'}
      >
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1.4fr' }, gap: 1 }}>
          <Box sx={{ p: 1.25, borderRadius: 2, border: 1, borderColor: 'divider', bgcolor: 'action.hover' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.5 }}>
              <CheckCircleRoundedIcon sx={{ fontSize: 18, color: 'success.main' }} />
              <Typography sx={{ fontSize: 13.5, fontWeight: 800 }}>{en ? 'Already done — no change' : 'Có sẵn — không phải sửa'}</Typography>
            </Box>
            <Bullets items={[
              en ? 'IT PRO Dashboard: opens the tab, asks for a ticket, redirects' : 'IT PRO Dashboard: mở tab, xin ticket, chuyển tab',
              en ? <>Dashboard <Code>sso.html</Code>: gives a ticket to a site opened directly</> : <>Trang <Code>sso.html</Code> của dashboard: cấp vé cho site được mở thẳng</>,
              en ? <>dev_manager_be: issues the 60-second one-time ticket (<Code>websiteId</Code> or <Code>returnUrl</Code>)</> : <>dev_manager_be: cấp ticket 60 giây dùng 1 lần (<Code>websiteId</Code> hoặc <Code>returnUrl</Code>)</>,
              en ? <>Table <Code>F2_ProductionControl_SsoTicket</Code></> : <>Bảng <Code>F2_ProductionControl_SsoTicket</Code></>,
            ]} />
            <Typography sx={{ fontSize: 11.5, color: 'text.disabled', mt: 0.5 }}>{en ? 'The “Dashboard asks for a ticket” phase of the flow' : 'Tương ứng giai đoạn “Dashboard xin vé” của sơ đồ'}</Typography>
          </Box>
          <Box sx={{ p: 1.25, borderRadius: 2, border: 1.5, borderColor: alpha(theme.palette.primary.main, 0.45), bgcolor: alpha(theme.palette.primary.main, dark ? 0.1 : 0.04) }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.75, flexWrap: 'wrap' }}>
              <EditNoteRoundedIcon sx={{ fontSize: 20, color: 'primary.main' }} />
              <Typography sx={{ fontSize: 13.5, fontWeight: 800 }}>{en ? 'The new site does 4 things (+1 recommended)' : 'Site mới làm 4 việc (+1 nên làm)'}</Typography>
              <Box sx={{ flex: 1 }} />
              <Button
                size="small"
                variant="outlined"
                startIcon={copied ? <CheckRoundedIcon /> : <ContentCopyRoundedIcon />}
                onClick={() => void copyChecklist()}
                sx={{ textTransform: 'none', py: 0.125 }}
              >
                {copied ? (en ? 'Copied' : 'Đã sao chép') : (en ? 'Copy checklist' : 'Sao chép checklist')}
              </Button>
              <Button
                size="small"
                variant="contained"
                startIcon={<DownloadRoundedIcon />}
                onClick={() => downloadSsoReadme(en)}
                title={en ? 'Full guide for the site’s developers: flow, steps with code, contract, checks, troubleshooting' : 'Hướng dẫn đầy đủ cho dev của site: luồng, từng bước kèm code, thông số, kiểm tra, sự cố'}
                sx={{ textTransform: 'none', py: 0.125 }}
              >
                {en ? 'Download README (.md)' : 'Tải README (.md)'}
              </Button>
            </Box>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 0.75 }}>
              {steps.map((s, i) => (
                <Box key={i} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
                  <Box sx={{ width: 22, height: 22, flexShrink: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 800, color: '#fff', bgcolor: s.color }}>{i + 1}</Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontSize: 12.5, fontWeight: 700, lineHeight: 1.3 }}>{s.title}</Typography>
                    <Who label={s.who} color={s.color} />
                  </Box>
                </Box>
              ))}
            </Box>
          </Box>
        </Box>
      </Block>

      {/* Điều kiện */}
      <Block title={en ? 'Requirements' : 'Điều kiện'}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' }, gap: 1 }}>
          {[
            {
              title: en ? 'Same accounts' : 'Cùng tài khoản',
              body: en ? <>Users sign in with the employee code of <Code>HSE_Patrol_Account</Code> — the ticket table only maps a ticket to an EmpCode.</> : <>Người dùng đăng nhập bằng mã NV của <Code>HSE_Patrol_Account</Code> — bảng ticket chỉ cho biết vé thuộc EmpCode nào.</>,
            },
            {
              title: en ? 'Reaches F2Database' : 'Kết nối được F2Database',
              body: en ? 'The site’s BE reads the ticket table directly (same SQL Server).' : 'BE của site đọc thẳng bảng ticket (cùng SQL Server).',
            },
            {
              title: en ? 'Has its own login' : 'Có đăng nhập riêng',
              body: en ? <>A session/token of its own (backlog uses <Code>F2_ProductionControl_Session</Code>) and a card in <Code>F2_websites</Code>.</> : <>Có phiên / token riêng (backlog dùng <Code>F2_ProductionControl_Session</Code>) và có card trong <Code>F2_websites</Code>.</>,
            },
          ].map((item) => (
            <Box key={item.title} sx={{ display: 'flex', gap: 1, p: 1.25, borderRadius: 1.5, border: 1, borderColor: 'divider' }}>
              <CheckRoundedIcon sx={{ fontSize: 18, color: 'success.main', mt: '1px' }} />
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontSize: 13, fontWeight: 800 }}>{item.title}</Typography>
                <Typography component="div" sx={{ fontSize: 12.5, color: 'text.secondary', lineHeight: 1.55 }}>{item.body}</Typography>
              </Box>
            </Box>
          ))}
        </Box>
        <Alert severity="info" variant="outlined" sx={{ py: 0 }}>
          {en
            ? 'A site with a different account system or no access to F2Database needs a separate design (e.g. an exchange API on dev_manager_be) — not covered here yet.'
            : 'Site dùng hệ tài khoản khác, hoặc không kết nối được F2Database → cần thiết kế riêng (vd dev_manager_be mở API đổi ticket) — chưa có trong hướng dẫn này.'}
        </Alert>
      </Block>

      {/* 4 bước chi tiết */}
      <Block title={en ? 'Step by step' : 'Làm từng bước'}>
        <Box component="ol" sx={{ m: 0, p: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 1.25 }}>
          {steps.map((s, i) => (
            <Box component="li" key={i} sx={{ display: 'grid', gridTemplateColumns: '30px minmax(0, 1fr)', columnGap: 1.25 }}>
              <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <Box sx={{ width: 28, height: 28, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 800, color: '#fff', bgcolor: s.color, flexShrink: 0 }}>{i + 1}</Box>
                {i < steps.length - 1 && <Box sx={{ flex: 1, width: 2, bgcolor: 'divider', mt: 0.5 }} />}
              </Box>
              <Box sx={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap', minHeight: 28 }}>
                  <Typography sx={{ fontSize: 14, fontWeight: 800 }}>{s.title}</Typography>
                  <Who label={s.who} color={s.color} />
                </Box>
                {s.body}
                {s.code && (
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: s.code.length > 1 ? '1.3fr 1fr' : '1fr' }, gap: 0.75 }}>
                    {s.code.map((c) => <CodeBlock key={c.title} title={c.title} code={c.code} />)}
                  </Box>
                )}
              </Box>
            </Box>
          ))}
        </Box>
      </Block>

      {/* Kiểm tra */}
      <Block title={en ? 'Done when' : 'Xong khi'}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(auto-fill, minmax(260px, 1fr))' }, gap: 0.75 }}>
          {checks.map((check) => (
            <Box key={check} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, px: 1, py: 0.75, borderRadius: 1.5, border: 1, borderColor: 'divider', fontSize: 12.5, fontWeight: 600 }}>
              <TaskAltRoundedIcon sx={{ fontSize: 17, color: 'success.main', flexShrink: 0 }} />
              {check}
            </Box>
          ))}
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', fontSize: 12.5, color: 'text.secondary' }}>
          {en ? 'Something fails?' : 'Có bước lỗi?'}
          <SectionLink to="trouble">{en ? 'SSO troubleshooting' : 'Xem sự cố SSO'}</SectionLink>
          <Box component="span" sx={{ ml: 0.5 }}>
            {en
              ? <>Security: the ticket travels in clear text on the LAN (http), like every token today — never log it.</>
              : <>Bảo mật: ticket đi dạng rõ trong LAN (http) như mọi token hiện nay — đừng ghi log ticket.</>}
          </Box>
        </Box>
      </Block>
    </>
  )
}
