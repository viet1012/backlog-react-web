import BadgeOutlinedIcon from '@mui/icons-material/BadgeOutlined'
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined'
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded'
import ExtensionOutlinedIcon from '@mui/icons-material/ExtensionOutlined'
import ManageSearchRoundedIcon from '@mui/icons-material/ManageSearchRounded'
import PlayCircleOutlineRoundedIcon from '@mui/icons-material/PlayCircleOutlineRounded'
import LoginRoundedIcon from '@mui/icons-material/LoginRounded'
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded'
import SyncRoundedIcon from '@mui/icons-material/SyncRounded'
import TimerOffOutlinedIcon from '@mui/icons-material/TimerOffOutlined'
import { Alert, Box, ButtonBase, Collapse, Typography } from '@mui/material'
import { alpha, useTheme } from '@mui/material/styles'
import { useState, type ReactNode } from 'react'

import { useI18n } from '../../i18n/useI18n'
import { Block, Card, Code, CodeBlock, SectionLink } from './AuthGuideParts'
import { loadSsoView, saveSsoView, type SsoView } from './authGuideNav'
import { SsoFlowPlayer } from './SsoFlowPlayer'
import { SsoIntegrateGuide } from './SsoIntegrateGuide'
import { SsoStory } from './SsoStory'

// Tab con "SSO & Session" (Phân quyền, trang Admin): tài liệu tĩnh vi / en.
// Nguồn: web_stack/docs/SSO.md; code ở dev_manager_be (SsoController, SsoTicketService, AuthService),
// web_stack (widgets/dash_ui.openWebsite, web/sso.html), backlog-be (ProductionControlAuthService.exchangeSsoTicket,
// ProductionControlSessionService), backlog-web (main.tsx, authService.consumeSsoTicketFromUrl, services/ssoRedirect.ts).
// Đổi logic ở đó thì sửa lại trang này.

function useEn() {
  return useI18n().language === 'en'
}

function CardTitle({ children }: { children: ReactNode }) {
  return <Typography sx={{ fontSize: 13, fontWeight: 700, mb: 0.5 }}>{children}</Typography>
}

function Grid({ min = 240, children }: { min?: number; children: ReactNode }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${min}px), 1fr))`, gap: 1 }}>
      {children}
    </Box>
  )
}

function IconDot({ color, size = 36, children }: { color: string; size?: number; children: ReactNode }) {
  return (
    <Box
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: '50%',
        display: 'grid',
        placeItems: 'center',
        color,
        bgcolor: alpha(color, 0.14),
      }}
    >
      {children}
    </Box>
  )
}

// =========================================================
// QUY TRÌNH SSO (sơ đồ chạy thử)
// =========================================================

// Chi tiết kỹ thuật (sơ đồ 12 bước, 2 bảng, vòng đời phiên): đóng sẵn, ai cần mới mở
function TechDetails() {
  const en = useEn()
  const [open, setOpen] = useState(false)

  return (
    <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}>
      <ButtonBase
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        sx={{ width: '100%', justifyContent: 'flex-start', gap: 1, px: 1.5, py: 1, textAlign: 'left', '&:hover': { bgcolor: 'action.hover' } }}
      >
        <ExpandMoreRoundedIcon sx={{ fontSize: 22, color: 'text.secondary', transition: 'transform 200ms', transform: open ? 'rotate(180deg)' : 'none' }} />
        <Box>
          <Typography sx={{ fontSize: 14, fontWeight: 800 }}>{en ? 'Technical details' : 'Chi tiết kỹ thuật'}</Typography>
          <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
            {en ? 'For IT / dev: step-by-step diagram (card click & direct open, 6 scenarios), the 2 DB tables, session lifecycle' : 'Cho IT / dev: sơ đồ từng bước (bấm card & mở thẳng, 6 tình huống), 2 bảng DB, vòng đời phiên'}
          </Typography>
        </Box>
      </ButtonBase>
      <Collapse in={open} unmountOnExit>
        <Box sx={{ p: 1.5, borderTop: 1, borderColor: 'divider', display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          <SsoFlowPlayer />
          <Compare />
          <SessionLifecycle />
        </Box>
      </Collapse>
    </Box>
  )
}

// =========================================================
// SESSION vs SSO TICKET
// =========================================================

function Compare() {
  const en = useEn()
  const theme = useTheme()
  const dark = theme.palette.mode === 'dark'
  const amber = dark ? '#FBBF24' : '#D97706'

  const cols: { icon: ReactNode; color: string; nick: string; table: string; rows: [string, ReactNode][] }[] = [
    {
      icon: <BadgeOutlinedIcon />,
      color: theme.palette.success.main,
      nick: en ? 'The badge' : 'Thẻ ra vào',
      table: 'F2_ProductionControl_Session',
      rows: [
        [en ? 'Purpose' : 'Vai trò', en ? 'Login session — every API request checks it' : 'Phiên đăng nhập — mọi request API đều tra bảng này'],
        [en ? 'Lifetime' : 'Thời hạn', en
          ? <>dashboard: 30 days after <b>last use</b> (sliding) · backlog: 30 days after <b>sign-in</b> (fixed)</>
          : <>dashboard: 30 ngày kể từ <b>lần dùng cuối</b> (trượt) · backlog: 30 ngày kể từ <b>lúc đăng nhập</b> (cố định)</>],
        [en ? 'Written by' : 'Ai ghi', en ? 'Both BEs — one row per login, per app' : 'Cả 2 BE — mỗi lần đăng nhập, mỗi app 1 dòng'],
        [en ? 'Key' : 'Khóa', <><Code>TokenHash</Code> (SHA-256)</>],
        [en ? 'Without it' : 'Nếu bỏ', en ? 'Nobody can log in (password or SSO)' : 'Không ai đăng nhập được (cả mật khẩu lẫn SSO)'],
      ],
    },
    {
      icon: <ConfirmationNumberOutlinedIcon />,
      color: amber,
      nick: en ? 'The one-time pass' : 'Phiếu vào cửa',
      table: 'F2_ProductionControl_SsoTicket',
      rows: [
        [en ? 'Purpose' : 'Vai trò', en ? 'Hand-off — only while moving from the dashboard to backlog' : 'Vé chuyển tiếp — chỉ dùng lúc chuyển từ dashboard sang backlog'],
        [en ? 'Lifetime' : 'Thời hạn', en ? '60 s, single use (a new one per click / per direct open)' : '60 giây, dùng 1 lần (mỗi lần bấm / mở thẳng là 1 vé mới)'],
        [en ? 'Written by' : 'Ai ghi', en ? <>dev_manager_be creates (<Code>{'{ websiteId }'}</Code> or <Code>{'{ returnUrl }'}</Code>) · backlog-be consumes</> : <>dev_manager_be tạo (<Code>{'{ websiteId }'}</Code> hoặc <Code>{'{ returnUrl }'}</Code>) · backlog-be tiêu thụ</>],
        [en ? 'Key' : 'Khóa', <><Code>TicketHash</Code> (SHA-256)</>],
        [en ? 'Without it' : 'Nếu bỏ', en ? 'Only SSO stops; password login still works' : 'Chỉ mất SSO; đăng nhập mật khẩu vẫn chạy'],
      ],
    },
  ]

  return (
    <Block
      title={en ? 'Two tables, two jobs' : 'Hai bảng, hai việc'}
      hint={en
        ? <>Both live in <Code>F2Database.dbo</Code>. The pass does not replace the badge — SSO needs both.</>
        : <>Cả hai nằm ở <Code>F2Database.dbo</Code>. Phiếu không thay được thẻ — SSO cần cả hai.</>}
    >
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1 }}>
        {cols.map((col) => (
          <Box key={col.table} sx={{ borderRadius: 2, border: 1, borderColor: alpha(col.color, 0.4), overflow: 'hidden', minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.25, py: 0.75, bgcolor: alpha(col.color, dark ? 0.14 : 0.08) }}>
              <IconDot color={col.color} size={30}>{col.icon}</IconDot>
              <Typography sx={{ fontSize: 14, fontWeight: 800, lineHeight: 1.3 }}>{col.nick}</Typography>
              <Typography sx={{ fontSize: 11.5, color: 'text.secondary', overflowWrap: 'anywhere', minWidth: 0 }}><Code>{col.table}</Code></Typography>
            </Box>
            <Box sx={{ display: 'grid', gridTemplateColumns: '84px minmax(0, 1fr)', columnGap: 1, rowGap: 0.375, px: 1.25, py: 0.875, fontSize: 12.5, lineHeight: 1.5 }}>
              {col.rows.map(([k, v]) => (
                <Box key={k} sx={{ display: 'contents' }}>
                  <Box sx={{ color: 'text.secondary', fontWeight: 600 }}>{k}</Box>
                  <Box>{v}</Box>
                </Box>
              ))}
            </Box>
          </Box>
        ))}
      </Box>
    </Block>
  )
}

// =========================================================
// VÒNG ĐỜI SESSION
// =========================================================

function SessionLifecycle() {
  const en = useEn()
  const theme = useTheme()

  const steps: { title: string; icon: ReactNode; color: string; body: ReactNode }[] = [
    {
      title: en ? 'Create' : 'Tạo',
      icon: <LoginRoundedIcon sx={{ fontSize: 16 }} />,
      color: theme.palette.primary.main,
      body: en ? <>Login or SSO → 32-byte token to FE, DB keeps SHA-256</> : <>Đăng nhập / đổi ticket → token 32 byte cho FE, DB giữ SHA-256</>,
    },
    {
      title: en ? 'Every request' : 'Mỗi request',
      icon: <SyncRoundedIcon sx={{ fontSize: 16 }} />,
      color: theme.palette.info.main,
      body: en ? <>Hash <Code>Bearer</Code>, look it up (cached 60 s)</> : <>Băm <Code>Bearer</Code> rồi tra bảng (cache 60 giây)</>,
    },
    {
      title: en ? 'Expire' : 'Hết hạn',
      icon: <TimerOffOutlinedIcon sx={{ fontSize: 16 }} />,
      color: theme.palette.warning.main,
      body: en
        ? <>→ 401. dashboard: 30 days idle · backlog: 30 days after sign-in → backlog-web bounces to the dashboard for a new one</>
        : <>→ 401. dashboard: 30 ngày không dùng · backlog: 30 ngày từ lúc đăng nhập → backlog-web tự sang dashboard lấy phiên mới</>,
    },
    {
      title: en ? 'Log out' : 'Đăng xuất',
      icon: <LogoutRoundedIcon sx={{ fontSize: 16 }} />,
      color: theme.palette.error.main,
      body: en
        ? <><Code>RevokedAt</Code> on that token only — the other app stays signed in. Signing out of backlog stops the auto sign-in in that tab only</>
        : <><Code>RevokedAt</Code> cho đúng token đó — app kia vẫn đăng nhập. Đăng xuất backlog chỉ tắt tự đăng nhập ở tab đó</>,
    },
  ]

  return (
    <Block
      title={en ? 'Life of a session' : 'Vòng đời 1 phiên (Session)'}
      hint={en ? 'Both apps share the table; each login is its own row.' : 'Hai app dùng chung bảng; mỗi lần đăng nhập là 1 dòng riêng nên không đụng nhau.'}
    >
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(4, minmax(0, 1fr))' }, gap: { xs: 1, md: 0 } }}>
        {steps.map((s, i) => (
          <Box
            key={s.title}
            sx={{
              display: 'flex',
              gap: 1,
              px: { md: 1.25 },
              minWidth: 0,
              borderLeft: { md: i > 0 ? 1 : 0 },
              borderColor: { md: 'divider' },
              '&:first-of-type': { pl: { md: 0 } },
            }}
          >
            <IconDot color={s.color} size={28}>{s.icon}</IconDot>
            <Box sx={{ minWidth: 0, pt: 0.25 }}>
              <Typography sx={{ fontSize: 13, fontWeight: 800, lineHeight: 1.3 }}>
                <Box component="span" sx={{ color: s.color, mr: 0.5 }}>{i + 1}.</Box>
                {s.title}
              </Typography>
              <Typography component="div" sx={{ fontSize: 12, lineHeight: 1.5, color: 'text.secondary', mt: 0.25 }}>{s.body}</Typography>
            </Box>
          </Box>
        ))}
      </Box>
    </Block>
  )
}

// =========================================================
// GIỜ VN + SQL KIỂM TRA
// =========================================================

const SQL_SESSIONS = `-- Phiên còn hiệu lực của 1 nhân viên (giờ VN)
SELECT EmpCode, CreatedAt, LastSeenAt, ExpiresAt, RevokedAt
FROM F2Database.dbo.F2_ProductionControl_Session
WHERE EmpCode = 'XXXXX'
  AND RevokedAt IS NULL
  AND ExpiresAt > DATEADD(HOUR, 7, SYSUTCDATETIME())
ORDER BY CreatedAt DESC;`

const SQL_TICKETS = `-- Ticket SSO gần đây: UsedAt NULL + quá ExpiresAt = bấm mà chưa tới được backlog
SELECT TOP 20 EmpCode, SourceApp, WebsiteId, CreatedAt, ExpiresAt, UsedAt, UsedBy
FROM F2Database.dbo.F2_ProductionControl_SsoTicket
ORDER BY CreatedAt DESC;`

const SQL_SITES = `-- Site nào đang bật SSO (chỉ IT bật bằng SQL, không có nút trên giao diện)
-- Mở thẳng backlog: url ở đây phải cùng http(s) + host + port với địa chỉ người dùng mở
SELECT id, name, url, sso_enabled FROM KVH.dbo.F2_websites WHERE sso_enabled = 1;`

const SQL_REVOKE = `-- Buộc 1 nhân viên đăng nhập lại ở mọi app
UPDATE F2Database.dbo.F2_ProductionControl_Session
SET RevokedAt = DATEADD(HOUR, 7, SYSUTCDATETIME())
WHERE EmpCode = 'XXXXX' AND RevokedAt IS NULL;`

function TimeAndSql() {
  const en = useEn()
  const [open, setOpen] = useState(true)

  return (
    <Block
      title={en ? 'Times in DB & handy queries' : 'Giờ lưu trong DB & câu SQL hay dùng'}
      hint={en
        ? <>Every time column of both tables is <b>Vietnam time (UTC+7)</b>: <Code>DATEADD(HOUR, 7, SYSUTCDATETIME())</Code>, independent of the server's time zone.</>
        : <>Mọi cột thời gian của 2 bảng là <b>giờ Việt Nam (UTC+7)</b>: <Code>DATEADD(HOUR, 7, SYSUTCDATETIME())</Code>, không phụ thuộc múi giờ máy chủ.</>}
    >
      <Alert severity="warning" sx={{ py: 0 }}>
        {en
          ? <>Deploy dev_manager_be and backlog-be <b>together</b>. If one still writes UTC: sessions are 7 h off, SSO tickets look expired (401).</>
          : <>Deploy dev_manager_be và backlog-be <b>cùng lúc</b>. Một bên còn ghi UTC: phiên lệch 7h, ticket SSO bị coi là hết hạn (401).</>}
      </Alert>
      <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 1.5, overflow: 'hidden' }}>
        <ButtonBase
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          sx={{ width: '100%', justifyContent: 'flex-start', gap: 1, px: 1.25, py: 0.75, fontSize: 13, fontWeight: 700, '&:hover': { bgcolor: 'action.hover' } }}
        >
          <ExpandMoreRoundedIcon sx={{ fontSize: 20, transition: 'transform 200ms', transform: open ? 'rotate(180deg)' : 'none' }} />
          {en ? '4 handy queries' : '4 câu SQL hay dùng'}
          <Typography component="span" sx={{ fontSize: 12, color: 'text.secondary' }}>
            {en ? '— active sessions · recent tickets · sites with SSO · force re-login' : '— phiên còn hiệu lực · ticket gần đây · site bật SSO · buộc đăng nhập lại'}
          </Typography>
        </ButtonBase>
        <Collapse in={open} unmountOnExit>
          <Box sx={{ p: 1, borderTop: 1, borderColor: 'divider' }}>
            <Grid min={420}>
              <CodeBlock title={en ? 'SQL · active sessions' : 'SQL · phiên còn hiệu lực'} code={SQL_SESSIONS} />
              <CodeBlock title={en ? 'SQL · recent SSO tickets' : 'SQL · ticket SSO gần đây'} code={SQL_TICKETS} />
              <CodeBlock title={en ? 'SQL · sites with SSO on' : 'SQL · site đang bật SSO'} code={SQL_SITES} />
              <CodeBlock title={en ? 'SQL · force re-login' : 'SQL · buộc đăng nhập lại'} code={SQL_REVOKE} />
            </Grid>
          </Box>
        </Collapse>
      </Box>
    </Block>
  )
}

// =========================================================
// SỰ CỐ — theo F12 → Network
// =========================================================

interface Trouble {
  status: string
  tone: 'none' | 'warn' | 'error' | 'ok'
  symptom: ReactNode
  fix: ReactNode
}

function StatusBadge({ status, tone }: { status: string; tone: Trouble['tone'] }) {
  const theme = useTheme()
  const color = {
    none: theme.palette.text.secondary,
    warn: theme.palette.warning.main,
    error: theme.palette.error.main,
    ok: theme.palette.info.main,
  }[tone]
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-block',
        minWidth: 44,
        px: 0.75,
        borderRadius: 1,
        textAlign: 'center',
        fontSize: 11.5,
        fontWeight: 800,
        lineHeight: '20px',
        whiteSpace: 'nowrap',
        color,
        bgcolor: alpha(color, 0.12),
        border: `1px solid ${alpha(color, 0.35)}`,
      }}
    >
      {status}
    </Box>
  )
}

export function SsoTrouble() {
  const en = useEn()
  const theme = useTheme()

  const groups: { title: ReactNode; color: string; items: Trouble[] }[] = [
    {
      title: en ? <>Dashboard tab → request <Code>ticket</Code></> : <>Tab dashboard → request <Code>ticket</Code></>,
      color: theme.palette.primary.main,
      items: [
        {
          status: en ? 'none' : 'không có',
          tone: 'none',
          symptom: en ? 'Site not enabled, dashboard not refreshed / not signed in, or old BE (no ssoEnabled in /api/websites)' : 'Site chưa bật, chưa F5 / chưa đăng nhập dashboard, hoặc BE bản cũ (/api/websites không có ssoEnabled)',
          fix: <>
            <Code>sso_enabled = 1</Code>, F5; restart BE
          </>,
        },
        { status: '400', tone: 'warn', symptom: <Code>SSO_DISABLED</Code>, fix: en ? <>Enable <Code>sso_enabled</Code> for the site</> : <>Bật <Code>sso_enabled</Code> cho site</> },
        {
          status: '401',
          tone: 'warn',
          symptom: en ? <>Dashboard session ended — the dashboard shows “Could not sign in to …” and signs you out</> : <>Phiên dashboard đã hết — dashboard báo “Không tự đăng nhập được vào …” rồi đăng xuất</>,
          fix: en ? 'Sign in to the dashboard again' : 'Đăng nhập lại dashboard',
        },
        { status: '404', tone: 'error', symptom: en ? 'dev_manager_be is an old build' : 'dev_manager_be bản cũ', fix: en ? 'Deploy / restart the new build' : 'Deploy / restart bản mới' },
        { status: '500', tone: 'error', symptom: <>permission denied … <Code>SsoTicket</Code></>, fix: <Code>GRANT SELECT, INSERT, UPDATE, DELETE … TO [kvh_write]</Code> },
        { status: '500', tone: 'error', symptom: <>Invalid object name … <Code>SsoTicket</Code></>, fix: en ? <>Run <Code>itpro_sso_ticket.sql</Code></> : <>Chạy <Code>itpro_sso_ticket.sql</Code></> },
      ],
    },
    {
      title: en ? <>Backlog tab → request <Code>exchange</Code></> : <>Tab backlog → request <Code>exchange</Code></>,
      color: theme.palette.info.main,
      items: [
        {
          status: en ? 'none' : 'không có',
          tone: 'none',
          symptom: en ? <>Lands on <Code>/login?returnUrl=…</Code> — old backlog-web drops the ticket</> : <>Ra <Code>/login?returnUrl=…</Code> — backlog-web bản cũ làm rơi ticket</>,
          fix: en ? 'Deploy backlog-web' : 'Deploy backlog-web',
        },
        { status: '404', tone: 'error', symptom: en ? 'backlog-be is an old build' : 'backlog-be bản cũ', fix: en ? 'Deploy backlog-be' : 'Deploy backlog-be' },
        {
          status: '401',
          tone: 'warn',
          symptom: en ? 'Ticket used / over 60 s / the two BEs use different time conventions' : 'Ticket đã dùng / quá 60 giây / 2 BE lệch quy ước giờ',
          fix: en ? 'Click the card again; check both BEs run the VN-time build' : 'Bấm lại card; kiểm tra 2 BE cùng bản giờ VN',
        },
      ],
    },
    {
      title: en ? <>Open backlog directly → <Code>sso.html</Code></> : <>Mở thẳng backlog → <Code>sso.html</Code></>,
      color: theme.palette.warning.main,
      items: [
        {
          status: en ? 'none' : 'không đi',
          tone: 'none',
          symptom: en ? 'Goes straight to /login, never visits the dashboard' : 'Ra thẳng /login, không ghé dashboard',
          fix: en
            ? <>Build backlog-web with <Code>VITE_DASHBOARD_URL</Code>; or this tab already tried within 60 s / just signed out → open a new tab</>
            : <>Build backlog-web có <Code>VITE_DASHBOARD_URL</Code>; hoặc tab này vừa thử trong 60 giây / vừa Đăng xuất → mở tab mới</>,
        },
        { status: '404', tone: 'error', symptom: <><Code>sso.html</Code> {en ? 'not found on the dashboard' : 'không có trên dashboard'}</>, fix: en ? 'Old web_stack build → rebuild & deploy (web/sso.html)' : 'web_stack bản cũ → build & deploy lại (web/sso.html)' },
        {
          status: 'login',
          tone: 'warn',
          symptom: en ? <>Back with <Code>sso_error=login_required</Code>, no <Code>ticket</Code> request</> : <>Về kèm <Code>sso_error=login_required</Code>, không có request <Code>ticket</Code></>,
          fix: en ? 'Dashboard not signed in on this browser → sign in there, open a new tab' : 'Dashboard trên trình duyệt này chưa đăng nhập → đăng nhập rồi mở tab mới',
        },
        {
          status: '400',
          tone: 'error',
          symptom: <><Code>SSO_DISABLED</Code> {en ? 'with returnUrl' : 'khi gửi returnUrl'}</>,
          fix: en
            ? <>The address opened differs in host / port from the card url in <Code>F2_websites</Code> (e.g. machine name vs IP) → fix the card url or open the registered address</>
            : <>Địa chỉ đang mở khác host / port với url card trong <Code>F2_websites</Code> (vd tên máy thay vì IP) → sửa url card hoặc mở đúng địa chỉ đã đăng ký</>,
        },
        { status: '400', tone: 'error', symptom: en ? '“Thiếu websiteId…” (missing websiteId)' : '“Thiếu websiteId…”', fix: en ? 'dev_manager_be too old for returnUrl → deploy' : 'dev_manager_be bản cũ chưa nhận returnUrl → deploy' },
        {
          status: en ? 'link' : 'link',
          tone: 'none',
          symptom: en ? 'Stops on “Could not sign in automatically. Back to …”' : 'Dừng ở “Không đăng nhập tự động được. Quay lại …”',
          fix: en ? <>Browser sent no Referer → click the link; check backlog’s <Code>Referrer-Policy</Code></> : <>Trình duyệt không gửi Referer → bấm link; kiểm tra <Code>Referrer-Policy</Code> của backlog</>,
        },
      ],
    },
    {
      title: en ? 'After signing in' : 'Sau khi vào được',
      color: theme.palette.success.main,
      items: [
        { status: '403', tone: 'warn', symptom: en ? 'Missing menu / 403 — user has no PCW permission' : 'Thiếu menu / 403 — user không có quyền PCW', fix: en ? 'Grant PCW (not an SSO issue)' : 'Phân quyền PCW (không liên quan SSO)' },
        { status: '~7h', tone: 'error', symptom: en ? 'Sessions expire ~7 h early — one BE still writes UTC' : 'Phiên hết hạn sớm ~7h — 1 BE còn ghi UTC', fix: en ? <>Stop both BEs, run <Code>session_time_to_vn.sql</Code>, start new builds</> : <>Dừng 2 BE, chạy <Code>session_time_to_vn.sql</Code>, bật bản mới</> },
        { status: 'OK', tone: 'ok', symptom: en ? 'Logged out of dashboard, backlog still open' : 'Đăng xuất dashboard, backlog vẫn vào được', fix: en ? 'By design — separate Session rows' : 'Đúng thiết kế — 2 dòng Session riêng' },
      ],
    },
  ]

  return (
    <Block
      title={en ? 'Troubleshooting' : 'Sự cố thường gặp'}
      hint={en
        ? <>Open <b>F12 → Network</b> and tick <b>Preserve log</b> (the page redirects), reproduce, then read the status of the requests below.</>
        : <>Mở <b>F12 → Network</b>, tick <b>Preserve log</b> (trang có chuyển hướng), làm lại thao tác, rồi xem mã trả về của các request dưới đây.</>}
    >
      <Grid min={340}>
        {groups.map((g, gi) => (
          <Card key={gi} accent={g.color}>
            <CardTitle>{g.title}</CardTitle>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mt: 0.75 }}>
              {g.items.map((item, i) => (
                <Box key={i} sx={{ display: 'grid', gridTemplateColumns: '64px minmax(0, 1fr)', columnGap: 1, alignItems: 'start' }}>
                  <Box sx={{ pt: '1px' }}><StatusBadge status={item.status} tone={item.tone} /></Box>
                  <Box sx={{ fontSize: 12.5, lineHeight: 1.55, minWidth: 0 }}>
                    <Box sx={{ color: 'text.secondary' }}>{item.symptom}</Box>
                    <Box sx={{ fontWeight: 600, display: 'flex', gap: 0.5 }}>
                      <Box component="span" sx={{ color: g.color }}>→</Box>
                      <Box component="span" sx={{ minWidth: 0 }}>{item.fix}</Box>
                    </Box>
                  </Box>
                </Box>
              ))}
            </Box>
          </Card>
        ))}
      </Grid>
    </Block>
  )
}

// =========================================================
// PANEL
// =========================================================

// Chọn theo người đọc: chỉ hiện phần người đó cần (nhớ ở localStorage, xem authGuideNav)

function ViewPicker({ value, onChange }: { value: SsoView; onChange: (v: SsoView) => void }) {
  const en = useEn()
  const theme = useTheme()
  const dark = theme.palette.mode === 'dark'

  const views: { value: SsoView; icon: ReactNode; title: string; who: string; color: string }[] = [
    { value: 'flow', icon: <PlayCircleOutlineRoundedIcon />, title: en ? 'Quick understanding' : 'Hiểu nhanh', who: en ? 'everyone · 1 min' : 'mọi người · 1 phút', color: theme.palette.primary.main },
    { value: 'integrate', icon: <ExtensionOutlinedIcon />, title: en ? 'Add SSO to another site' : 'Thêm SSO cho web khác', who: en ? 'dev · 4-step checklist' : 'dev · checklist 4 bước', color: theme.palette.success.main },
    { value: 'ops', icon: <ManageSearchRoundedIcon />, title: en ? 'Operate & check' : 'Vận hành & kiểm tra', who: en ? 'IT · time zone, SQL, errors' : 'IT · giờ DB, SQL, sự cố', color: dark ? '#FBBF24' : '#D97706' },
  ]

  return (
    <Box role="tablist" aria-label="SSO" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 0.75 }}>
      {views.map((v) => {
        const active = v.value === value
        return (
          <ButtonBase
            key={v.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(v.value)}
            sx={{
              justifyContent: 'flex-start',
              gap: 1,
              px: 1.25,
              py: 0.875,
              borderRadius: 2,
              border: 1.5,
              textAlign: 'left',
              borderColor: active ? v.color : 'divider',
              bgcolor: active ? alpha(v.color, dark ? 0.16 : 0.08) : 'transparent',
              transition: 'border-color 150ms, background-color 150ms',
              '&:hover': { borderColor: v.color },
            }}
          >
            <Box sx={{ display: 'flex', color: active ? v.color : 'text.secondary', '& svg': { fontSize: 22 } }}>{v.icon}</Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: 13.5, fontWeight: 800, lineHeight: 1.3, color: active ? 'text.primary' : 'text.secondary' }}>{v.title}</Typography>
              <Typography sx={{ fontSize: 11.5, color: active ? v.color : 'text.disabled', fontWeight: 600 }}>{v.who}</Typography>
            </Box>
          </ButtonBase>
        )
      })}
    </Box>
  )
}

export function SsoSessionGuide() {
  const [view, setView] = useState<SsoView>(loadSsoView)

  function change(next: SsoView) {
    setView(next)
    saveSsoView(next)
  }

  return (
    <>
      <ViewPicker value={view} onChange={change} />
      {view === 'flow' && (
        <>
          <SsoStory />
          <TechDetails />
        </>
      )}
      {view === 'integrate' && <SsoIntegrateGuide />}
      {view === 'ops' && (
        <>
          <TimeAndSql />
          <TroubleHint />
        </>
      )}
    </>
  )
}

function TroubleHint() {
  const en = useEn()
  return (
    <Alert severity="info" variant="outlined" icon={false} sx={{ alignItems: 'center', '& .MuiAlert-message': { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1, width: '100%' } }}>
      <Box component="span" sx={{ fontSize: 13 }}>
        {en ? 'Card click or direct open still shows the login page, or 401 / 500?' : 'Bấm card / mở thẳng vẫn ra trang đăng nhập, hay gặp 401 / 500?'}
      </Box>
      <SectionLink to="trouble">{en ? 'SSO troubleshooting' : 'Xem sự cố SSO'}</SectionLink>
    </Alert>
  )
}
