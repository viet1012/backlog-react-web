import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded'
import CheckBoxOutlineBlankRoundedIcon from '@mui/icons-material/CheckBoxOutlineBlankRounded'
import CheckBoxRoundedIcon from '@mui/icons-material/CheckBoxRounded'
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded'
import CheckRoundedIcon from '@mui/icons-material/CheckRounded'
import CodeRoundedIcon from '@mui/icons-material/CodeRounded'
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded'
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined'
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded'
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined'
import CloseRoundedIcon from '@mui/icons-material/CloseRounded'
import {
  Box,
  Button,
  ButtonBase,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import { alpha, useTheme } from '@mui/material/styles'
import { useDeferredValue, useState, type ReactNode } from 'react'

import { DASHBOARD_URL } from '../../config/api'
import { useI18n } from '../../i18n/useI18n'
import { codeFontFamily } from '../machineLocator/machineLocatorColors'
import { Code, CodeBlock, SectionLink } from './AuthGuideParts'
import {
  buildFilledSsoReadme,
  downloadSsoReadme,
  EMPTY_SITE_INFO,
  fillSiteInfo,
  siteInfoFilled,
  JAVA_EXCHANGE,
  JAVA_HASH,
  JS_FE,
  JS_SILENT,
  SQL_CONSUME,
  SQL_ENABLE,
  SQL_GRANT,
  type SsoSiteInfo,
} from './ssoReadme'
import { SsoReadmeView } from './SsoReadmeView'

// "Thêm SSO cho web khác" (tab SSO & Session): site X muốn dashboard bấm card là tự đăng nhập như backlog.
// Theo web_stack/docs/SSO.md §5 và code thật ở backlog-be (ProductionControlSessionService.consumeSsoTicket,
// ProductionControlAuthService.exchangeSsoTicket) / backlog-web (authService.consumeSsoTicketFromUrl, main.tsx).
// Code mẫu + README dùng chung hằng trong ssoReadme.ts → trang và file tải về luôn khớp nhau.

function useEn() {
  return useI18n().language === 'en'
}

// Cỡ chữ của trang này: to + đậm hơn phần còn lại của Admin để đọc như tài liệu
const TEXT = { body: 14, small: 13, title: 16, lead: 15 } as const

// Bản checklist ngắn để dán vào chat (nút "Sao chép checklist ngắn")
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
5. IT (làm cuối): UPDATE KVH.dbo.F2_websites SET sso_enabled = 1 WHERE url LIKE '<url site>%'
   - url card phải cùng http(s) + host + port với địa chỉ người dùng mở

Kiểm tra: ticket 200 → exchange 200 → vào thẳng trang chủ, URL không còn sso_ticket; gửi lại ticket cũ → 401.`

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
5. IT (last): UPDATE KVH.dbo.F2_websites SET sso_enabled = 1 WHERE url LIKE '<site url>%'
   - the card url must match http(s) + host + port of the address users open

Check: ticket 200 → exchange 200 → lands on home, no sso_ticket in URL; replaying the ticket → 401.`

// =========================================================
// MẢNH NHỎ
// =========================================================

function Pill({ label, color, solid }: { label: string; color: string; solid?: boolean }) {
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-block',
        px: 1,
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 800,
        lineHeight: '20px',
        whiteSpace: 'nowrap',
        color: solid ? '#fff' : color,
        bgcolor: solid ? color : alpha(color, 0.12),
        border: `1px solid ${alpha(color, solid ? 1 : 0.4)}`,
      }}
    >
      {label}
    </Box>
  )
}

function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <Box
      component="ul"
      sx={{
        m: 0,
        pl: 2.5,
        display: 'flex',
        flexDirection: 'column',
        gap: 0.5,
        fontSize: TEXT.body,
        lineHeight: 1.7,
        color: 'text.primary',
        '& li::marker': { color: 'text.disabled' },
      }}
    >
      {items.map((item, i) => <li key={i}>{item}</li>)}
    </Box>
  )
}

function SectionTitle({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <Box>
      <Typography component="h2" sx={{ fontSize: 17, fontWeight: 800, letterSpacing: '-0.01em' }}>{children}</Typography>
      {hint && <Typography sx={{ fontSize: TEXT.small, color: 'text.secondary', mt: 0.25, lineHeight: 1.55 }}>{hint}</Typography>}
    </Box>
  )
}

function stepId(i: number) {
  return `sso-integrate-step-${i + 1}`
}

function scrollToStep(i: number) {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  document.getElementById(stepId(i))?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
}

// =========================================================
// TRANG
// =========================================================

interface Step {
  who: string
  color: string
  required: boolean
  short: string
  title: string
  goal: string
  body: ReactNode
  code: { title: string; code: string }[]
}

export function SsoIntegrateGuide() {
  const en = useEn()
  const theme = useTheme()
  const dark = theme.palette.mode === 'dark'

  const [site, setSite] = useState<SsoSiteInfo>({ ...EMPTY_SITE_INFO, dashboard: DASHBOARD_URL })
  const [openCode, setOpenCode] = useState<boolean[]>([false, false, false, false, false])
  const [done, setDone] = useState<boolean[]>([])
  const [preview, setPreview] = useState(false)
  const [previewMode, setPreviewMode] = useState<'view' | 'raw'>('view')
  // Gõ ô thông tin site không bị khựng: README vẽ lại sau, ưu tiên ô nhập
  const readme = useDeferredValue(preview ? buildFilledSsoReadme(en, site) : '')
  const [copied, setCopied] = useState<'' | 'readme' | 'checklist'>('')

  const color = {
    it: dark ? '#FBBF24' : '#B45309',
    be: theme.palette.success.main,
    fe: theme.palette.info.main,
  }
  const fill = (text: string) => fillSiteInfo(text, site)
  const filled = siteInfoFilled({ ...site, dashboard: site.dashboard === DASHBOARD_URL ? '' : site.dashboard })

  async function copy(kind: 'readme' | 'checklist') {
    const text = kind === 'readme' ? buildFilledSsoReadme(en, site) : fill(en ? CHECKLIST_EN : CHECKLIST_VI)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(kind)
      window.setTimeout(() => setCopied(''), 1500)
    } catch {
      // clipboard bị chặn → bỏ qua
    }
  }

  const steps: Step[] = [
    {
      who: 'IT · DB',
      color: color.it,
      required: true,
      short: en ? 'DB access' : 'Cấp quyền DB',
      title: en ? 'Grant the site’s DB user access to the ticket table' : 'Cấp quyền bảng ticket cho user DB của site',
      goal: en ? 'So the site’s BE can read the tickets the dashboard writes.' : 'Để BE của site đọc được vé mà dashboard đã ghi.',
      body: <Bullets items={[
        en ? 'The site only reads tickets and marks them used — it never creates them.' : 'Site chỉ đọc và đánh dấu vé đã dùng — không tự tạo vé.',
        en ? <>Sharing the <Code>kvh_write</Code> user (like backlog)? It already has access — skip this step.</> : <>Dùng chung user <Code>kvh_write</Code> (như backlog) thì đã có quyền — bỏ qua bước này.</>,
      ]} />,
      code: [{ title: 'SQL · GRANT', code: SQL_GRANT }],
    },
    {
      who: 'Dev BE',
      color: color.be,
      required: true,
      short: en ? 'Exchange API' : 'API đổi vé',
      title: en ? 'BE: an endpoint that swaps a ticket for a session' : 'BE: endpoint đổi vé lấy phiên đăng nhập',
      goal: en ? 'Turn the random ticket into the site’s own login session.' : 'Biến vé (chuỗi ngẫu nhiên) thành phiên đăng nhập của chính site.',
      body: <Bullets items={[
        en ? <><Code>POST …/auth/sso/exchange {'{ ticket }'}</Code> — <b>public</b> (outside the token filter); it checks the ticket itself.</> : <><Code>POST …/auth/sso/exchange {'{ ticket }'}</Code> — <b>public</b> (không qua filter bắt token), tự kiểm tra vé.</>,
        en ? <>Hash the ticket: SHA-256 of the UTF-8 string, <b>lowercase hex</b> — must match what dev_manager_be stored.</> : <>Băm vé: SHA-256 của chuỗi UTF-8, <b>hex chữ thường</b> — phải khớp cách dev_manager_be đã lưu.</>,
        en ? <>One conditional <Code>UPDATE … OUTPUT INSERTED.EmpCode</Code>. Zero rows → <b>401</b>. <Code>UsedBy</Code> = the site’s app code (backlog uses <Code>PCW</Code>).</> : <>Một lệnh <Code>UPDATE … OUTPUT INSERTED.EmpCode</Code> có điều kiện. Không ra dòng nào → <b>401</b>. <Code>UsedBy</Code> = mã app của site (backlog dùng <Code>PCW</Code>).</>,
        en ? 'Got an EmpCode → check the account is still active → create a session exactly like a successful login → return the same response as /login.' : 'Có EmpCode → kiểm tra tài khoản còn hiệu lực → tạo phiên y như đăng nhập thành công → trả response giống /login.',
      ]} />,
      code: [
        { title: en ? 'SQL · use the ticket once' : 'SQL · dùng vé đúng 1 lần', code: SQL_CONSUME },
        { title: en ? 'Java · ticket hash' : 'Java · băm vé', code: JAVA_HASH },
        { title: en ? 'Java · exchange endpoint (sample)' : 'Java · endpoint exchange (mẫu)', code: JAVA_EXCHANGE },
      ],
    },
    {
      who: 'Dev FE',
      color: color.fe,
      required: true,
      short: en ? 'FE reads ticket' : 'FE nhận vé',
      title: en ? 'FE: pick up the ticket at startup' : 'FE: nhận vé lúc khởi động',
      goal: en ? 'When the tab opens with ?sso_ticket=…, send it to the BE before the app checks the login.' : 'Tab mở ra kèm ?sso_ticket=… thì gửi vé cho BE, trước khi app kiểm tra đăng nhập.',
      body: <Bullets items={[
        en ? <>Run it <b>before the router</b>. A redirect to <Code>/login?returnUrl=…</Code> first would drop the ticket (backlog hit exactly this).</> : <>Chạy <b>trước router</b>. Router đẩy về <Code>/login?returnUrl=…</Code> trước là mất vé (backlog từng dính lỗi này).</>,
        en ? 'Always remove sso_ticket from the URL, success or not.' : 'Luôn xoá sso_ticket khỏi URL, đổi được hay không cũng xoá.',
        en ? 'On error do nothing — the normal login page takes over.' : 'Lỗi thì im lặng — để trang đăng nhập thường lo.',
        en ? 'Recommended: if another token is already stored, log it out and clear caches.' : 'Nên làm: đang có token khác thì đăng xuất token đó, xoá cache.',
      ]} />,
      code: [{ title: 'FE · main.ts', code: JS_FE }],
    },
    {
      who: 'Dev FE',
      color: color.fe,
      required: false,
      short: en ? 'Direct open' : 'Mở thẳng → xin vé',
      title: en ? 'FE: opened directly without a session → ask the dashboard' : 'FE: mở thẳng mà chưa có phiên → sang dashboard xin vé',
      goal: en ? 'A bookmark or typed URL also signs the user in — not only a card click.' : 'Bookmark hay gõ thẳng địa chỉ cũng tự đăng nhập — không chỉ khi bấm card.',
      body: <Bullets items={[
        en ? <>No token, or <Code>/me</Code> returns 401 → <Code>location.replace(&lt;dashboard&gt;/sso.html?return=&lt;current url&gt;)</Code>. It comes back with <Code>?sso_ticket=…</Code> (step 3 handles it) or <Code>?sso_error=…</Code>.</> : <>Không có token, hoặc <Code>/me</Code> trả 401 → <Code>location.replace(&lt;dashboard&gt;/sso.html?return=&lt;url hiện tại&gt;)</Code>. Dashboard trả về kèm <Code>?sso_ticket=…</Code> (bước 3 lo) hoặc <Code>?sso_error=…</Code>.</>,
        en ? <><b>Loop guard</b>: at most once per tab every 60 s (sessionStorage). On <Code>sso_error</Code>: remove it, show the normal login.</> : <><b>Chống lặp</b>: mỗi tab tối đa 1 lần / 60 giây (sessionStorage). Về kèm <Code>sso_error</Code>: xoá đi, hiện login thường.</>,
        en ? 'Sign out → disable it in that tab, otherwise signing out signs you straight back in.' : 'Bấm Đăng xuất → tắt trong tab đó, không thì vừa đăng xuất đã bị đăng nhập lại.',
        en ? 'Skip this step and SSO still works — users just have to click the dashboard card.' : 'Không làm bước này SSO vẫn chạy — chỉ là phải bấm từ card dashboard.',
      ]} />,
      code: [{ title: 'FE · ssoRedirect.ts', code: JS_SILENT }],
    },
    {
      who: 'IT · DB',
      color: color.it,
      required: true,
      short: en ? 'Turn SSO on' : 'Bật SSO',
      title: en ? 'Turn SSO on for the site — last' : 'Bật SSO cho site — làm cuối cùng',
      goal: en ? 'Flip the flag so the dashboard starts sending tickets to the site.' : 'Bật cờ để dashboard bắt đầu gửi vé cho site.',
      body: <Bullets items={[
        en ? <><b>Deploy steps 2–4 first</b>, then enable — otherwise users land on the login page.</> : <><b>Deploy bước 2–4 xong mới bật</b> — bật trước thì người dùng chỉ thấy trang đăng nhập.</>,
        en ? 'Only IT can enable it (SQL, no button).' : 'Chỉ IT bật, bằng SQL (không có nút).',
        en ? <>The card url must match <b>http(s) + host + port</b> of the address users open — a direct open (step 4) gets a ticket only then.</> : <>Url của card phải cùng <b>http(s) + host + port</b> với địa chỉ người dùng mở — mở thẳng (bước 4) chỉ được cấp vé khi khớp.</>,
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
        'Gửi lại đúng vé đó → 401',
        'Đăng xuất site, dashboard vẫn đăng nhập',
        'Bước 4: mở thẳng URL site khi chưa đăng nhập → tự vào đúng trang',
      ]

  const allCodeOpen = openCode.every(Boolean)
  const doneCount = checks.filter((_, i) => done[i]).length

  const fields: { key: keyof SsoSiteInfo; label: string; placeholder: string }[] = [
    { key: 'name', label: en ? 'Site name' : 'Tên site', placeholder: en ? 'e.g. F2 Warehouse' : 'vd Kho F2' },
    { key: 'appCode', label: en ? 'App code (UsedBy)' : 'Mã app (UsedBy)', placeholder: 'vd WHF2' },
    { key: 'url', label: en ? 'Site URL (card url)' : 'URL site (url của card)', placeholder: 'http://192.168.x.x:port' },
    { key: 'dbUser', label: en ? 'Site DB user' : 'User DB của site', placeholder: 'vd kvh_write' },
    { key: 'api', label: en ? 'Site API (BE base URL)' : 'API của site (base URL BE)', placeholder: 'http://192.168.x.x:port' },
    { key: 'dashboard', label: en ? 'Dashboard URL' : 'URL dashboard', placeholder: 'http://…/' },
  ]

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3.5 }}>
      {/* 1. Trả lời ngay + lộ trình 5 bước */}
      <Box sx={{ p: { xs: 1.75, md: 2.25 }, borderRadius: 2.5, border: 1, borderColor: alpha(theme.palette.primary.main, 0.3), bgcolor: alpha(theme.palette.primary.main, dark ? 0.08 : 0.035), display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, flexWrap: 'wrap' }}>
          <Box sx={{ flex: '1 1 420px', minWidth: 0 }}>
            <Typography component="h2" sx={{ fontSize: 19, fontWeight: 800, letterSpacing: '-0.015em', lineHeight: 1.35 }}>
              {en ? 'Yes — another site can sign in from the dashboard just like Backlog' : 'Được — site khác cũng tự đăng nhập từ dashboard y như Backlog'}
            </Typography>
            <Typography sx={{ fontSize: TEXT.lead, color: 'text.secondary', mt: 0.5, lineHeight: 1.65 }}>
              {en
                ? <>The dashboard already issues tickets for every site. The new site does <b>5 steps</b>: IT 2, Dev BE 1, Dev FE 2 (one of them optional). Click a step to jump to it.</>
                : <>Dashboard đã cấp vé sẵn cho mọi site. Site mới chỉ làm <b>5 bước</b>: IT 2 bước, Dev BE 1 bước, Dev FE 2 bước (1 bước không bắt buộc). Bấm vào bước để xem chi tiết.</>}
            </Typography>
          </Box>

          {/* Gửi cho dev site khác: bấm là có file */}
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: { xs: 'stretch', sm: 'flex-end' }, gap: 0.5, flex: { xs: '1 1 100%', sm: '0 0 auto' } }}>
            <Box sx={{ display: 'flex', gap: 0.75 }}>
              <Button
                variant="contained"
                size="large"
                startIcon={<DownloadRoundedIcon />}
                onClick={() => downloadSsoReadme(en, site)}
                sx={{ textTransform: 'none', fontWeight: 800, flex: { xs: 1, sm: 'none' } }}
              >
                {en ? 'Download README' : 'Tải README'}
              </Button>
              <Button
                variant="outlined"
                size="large"
                startIcon={<VisibilityOutlinedIcon />}
                onClick={() => setPreview(true)}
                sx={{ textTransform: 'none' }}
              >
                {en ? 'Preview' : 'Xem trước'}
              </Button>
            </Box>
            <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
              {en ? 'One .md file for the site’s developers: steps, code, checklist, fixes' : '1 file .md gửi dev của site: các bước, code, checklist, sự cố'}
            </Typography>
          </Box>
        </Box>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(5, minmax(0, 1fr))' }, gap: 1 }}>
          {steps.map((s, i) => (
            <ButtonBase
              key={i}
              onClick={() => scrollToStep(i)}
              sx={{
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: 0.75,
                p: 1.25,
                textAlign: 'left',
                borderRadius: 2,
                border: 1,
                borderStyle: s.required ? 'solid' : 'dashed',
                borderColor: alpha(s.color, 0.45),
                bgcolor: 'background.paper',
                transition: 'border-color 150ms, transform 150ms',
                '&:hover': { borderColor: s.color, transform: 'translateY(-1px)' },
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '100%' }}>
                <Box sx={{ width: 28, height: 28, flexShrink: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 14, fontWeight: 800, color: '#fff', bgcolor: s.color }}>{i + 1}</Box>
                <Typography sx={{ fontSize: TEXT.body, fontWeight: 800, lineHeight: 1.3, flex: 1, minWidth: 0 }}>{s.short}</Typography>
                {i < steps.length - 1 && <ArrowForwardRoundedIcon sx={{ fontSize: 18, color: 'text.disabled', display: { xs: 'none', lg: 'block' } }} />}
              </Box>
              <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                <Pill label={s.who} color={s.color} />
                {!s.required && <Pill label={en ? 'optional' : 'nên làm'} color={theme.palette.text.secondary} />}
              </Box>
            </ButtonBase>
          ))}
        </Box>
      </Box>

      {/* README: xem trước + điền sẵn thông tin site (tùy chọn) — mở từ nút ở đầu trang */}
      <Dialog open={preview} onClose={() => setPreview(false)} fullWidth maxWidth="lg" scroll="paper">
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, pr: 8, flexWrap: 'wrap' }}>
          <DescriptionOutlinedIcon color="primary" />
          <Box sx={{ minWidth: 0, flex: '1 1 260px' }}>
            <Typography sx={{ fontSize: TEXT.title, fontWeight: 800 }}>{en ? 'SSO integration README' : 'README tích hợp SSO'}</Typography>
            <Typography sx={{ fontSize: TEXT.small, color: 'text.secondary' }}>
              {en ? 'Fill in the site if you know it — the README updates on the right. All fields are optional.' : 'Biết thông tin site thì điền vào — README bên phải cập nhật ngay. Không điền cũng tải được.'}
            </Typography>
          </Box>
          <ToggleButtonGroup
            exclusive
            size="small"
            color="primary"
            value={previewMode}
            onChange={(_, next: 'view' | 'raw' | null) => { if (next) setPreviewMode(next) }}
            aria-label={en ? 'Display mode' : 'Chế độ xem'}
            sx={{ '& .MuiToggleButton-root': { textTransform: 'none', gap: 0.75, px: 1.25, py: 0.5, fontSize: TEXT.small, fontWeight: 700, '& svg': { fontSize: 18 } } }}
          >
            <ToggleButton value="view"><VisibilityOutlinedIcon />Preview</ToggleButton>
            <ToggleButton value="raw"><CodeRoundedIcon />Raw</ToggleButton>
          </ToggleButtonGroup>
          <IconButton onClick={() => setPreview(false)} aria-label={en ? 'Close' : 'Đóng'} sx={{ position: 'absolute', right: 12, top: 12 }}>
            <CloseRoundedIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '280px minmax(0, 1fr)' }, gap: 2, alignItems: 'start' }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, position: { md: 'sticky' }, top: 0 }}>
            <Typography sx={{ fontSize: TEXT.small, fontWeight: 800, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              {en ? 'Site info (optional)' : 'Thông tin site (tùy chọn)'}
            </Typography>
            {fields.map((f) => (
              <TextField
                key={f.key}
                size="small"
                label={f.label}
                placeholder={f.placeholder}
                value={site[f.key]}
                onChange={(e) => setSite((prev) => ({ ...prev, [f.key]: e.target.value }))}
                slotProps={{ inputLabel: { shrink: true } }}
              />
            ))}
            <Typography sx={{ fontSize: 12.5, color: 'text.secondary', lineHeight: 1.55 }}>
              {filled
                ? (en ? `${filled} value(s) filled in. Empty fields stay as <…> for the developer to fill.` : `Đã điền ${filled} thông tin. Ô trống giữ chỗ <…> để dev tự điền.`)
                : (en ? 'Empty fields stay as <…> for the developer to fill.' : 'Ô trống giữ chỗ <…> để dev tự điền.')}
            </Typography>
          </Box>
          <Box
            sx={{
              minWidth: 0,
              p: previewMode === 'view' ? { xs: 1.5, md: 3 } : 1.5,
              borderRadius: 1.5,
              border: 1,
              borderColor: 'divider',
              bgcolor: 'background.paper',
            }}
          >
            {previewMode === 'view'
              ? <SsoReadmeView markdown={readme} />
              : (
                <Box component="pre" sx={{ m: 0, fontFamily: codeFontFamily, fontSize: 12.5, lineHeight: 1.65, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                  {readme}
                </Box>
              )}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 1.5, gap: 1, flexWrap: 'wrap' }}>
          <Button startIcon={copied === 'checklist' ? <CheckRoundedIcon /> : <ContentCopyRoundedIcon />} onClick={() => void copy('checklist')} sx={{ textTransform: 'none' }}>
            {copied === 'checklist' ? (en ? 'Copied' : 'Đã sao chép') : (en ? 'Copy short checklist (for chat)' : 'Sao chép checklist ngắn (dán chat)')}
          </Button>
          <Box sx={{ flex: 1 }} />
          <Button variant="outlined" startIcon={copied === 'readme' ? <CheckRoundedIcon /> : <ContentCopyRoundedIcon />} onClick={() => void copy('readme')} sx={{ textTransform: 'none' }}>
            {copied === 'readme' ? (en ? 'Copied' : 'Đã sao chép') : (en ? 'Copy README' : 'Sao chép README')}
          </Button>
          <Button variant="contained" startIcon={<DownloadRoundedIcon />} onClick={() => downloadSsoReadme(en, site)} sx={{ textTransform: 'none', fontWeight: 700 }}>
            {en ? 'Download README (.md)' : 'Tải README (.md)'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* 3. Trước khi bắt đầu */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
        <SectionTitle hint={en ? 'Check these first — if one is not true, this guide does not apply as is.' : 'Kiểm tra trước — thiếu 1 điều là hướng dẫn này không áp dụng nguyên được.'}>
          {en ? 'Before you start' : 'Trước khi bắt đầu'}
        </SectionTitle>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.25fr) minmax(0, 1fr)' }, gap: 1.25 }}>
          <Box sx={{ p: 1.5, borderRadius: 2, border: 1, borderColor: 'divider' }}>
            <Typography sx={{ fontSize: TEXT.body, fontWeight: 800, mb: 0.75 }}>{en ? 'The site must have' : 'Site phải có'}</Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
              {[
                en ? <><b>Same accounts</b>: users sign in with the employee code of <Code>HSE_Patrol_Account</Code>.</> : <><b>Cùng tài khoản</b>: người dùng đăng nhập bằng mã NV của <Code>HSE_Patrol_Account</Code>.</>,
                en ? <><b>Access to F2Database</b>: the BE reads the ticket table directly (same SQL Server).</> : <><b>Kết nối được F2Database</b>: BE đọc thẳng bảng vé (cùng SQL Server).</>,
                en ? <><b>Its own login</b>: a session/token of its own and a card in <Code>F2_websites</Code>.</> : <><b>Có đăng nhập riêng</b>: có phiên / token riêng và có card trong <Code>F2_websites</Code>.</>,
              ].map((item, i) => (
                <Box key={i} sx={{ display: 'flex', gap: 1, fontSize: TEXT.body, lineHeight: 1.65 }}>
                  <CheckRoundedIcon sx={{ fontSize: 20, color: 'success.main', mt: '2px', flexShrink: 0 }} />
                  <Box sx={{ minWidth: 0 }}>{item}</Box>
                </Box>
              ))}
            </Box>
          </Box>
          <Box sx={{ p: 1.5, borderRadius: 2, border: 1, borderColor: 'divider', bgcolor: 'action.hover' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.75 }}>
              <CheckCircleRoundedIcon sx={{ fontSize: 20, color: 'success.main' }} />
              <Typography sx={{ fontSize: TEXT.body, fontWeight: 800 }}>{en ? 'Already done — nothing to change' : 'Có sẵn — không phải sửa'}</Typography>
            </Box>
            <Bullets items={[
              en ? 'IT PRO Dashboard: opens the tab, asks for a ticket' : 'IT PRO Dashboard: mở tab, xin vé',
              en ? <>Dashboard page <Code>sso.html</Code> (for direct opens)</> : <>Trang <Code>sso.html</Code> của dashboard (cho mở thẳng)</>,
              en ? 'dev_manager_be: issues the 60-second one-time ticket' : 'dev_manager_be: cấp vé 60 giây, dùng 1 lần',
              en ? <>Table <Code>F2_ProductionControl_SsoTicket</Code></> : <>Bảng <Code>F2_ProductionControl_SsoTicket</Code></>,
            ]} />
          </Box>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, px: 1.5, py: 1, borderRadius: 2, border: 1, borderColor: alpha(theme.palette.info.main, 0.4), color: 'text.primary', fontSize: TEXT.small, lineHeight: 1.6 }}>
          <InfoOutlinedIcon sx={{ fontSize: 20, color: 'info.main', flexShrink: 0 }} />
          {en
            ? 'A site with a different account system, or no access to F2Database, needs a separate design (e.g. an exchange API on dev_manager_be) — not covered here yet.'
            : 'Site dùng hệ tài khoản khác, hoặc không kết nối được F2Database → cần thiết kế riêng (vd dev_manager_be mở API đổi vé) — chưa có trong hướng dẫn này.'}
        </Box>
      </Box>

      {/* 4. Từng bước */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1, flexWrap: 'wrap' }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <SectionTitle hint={en ? 'Do them in order. Code samples are hidden to keep the page short.' : 'Làm theo thứ tự. Code mẫu được ẩn cho gọn — bấm để mở.'}>
              {en ? 'Step by step' : 'Làm từng bước'}
            </SectionTitle>
          </Box>
          <Button size="small" startIcon={<CodeRoundedIcon />} onClick={() => setOpenCode(steps.map(() => !allCodeOpen))} sx={{ textTransform: 'none' }}>
            {allCodeOpen ? (en ? 'Hide all code' : 'Ẩn tất cả code') : (en ? 'Show all code' : 'Hiện tất cả code')}
          </Button>
        </Box>

        <Box component="ol" sx={{ m: 0, p: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          {steps.map((s, i) => {
            const open = openCode[i]
            return (
              <Box
                component="li"
                key={i}
                id={stepId(i)}
                sx={{
                  scrollMarginTop: 96,
                  borderRadius: 2.5,
                  border: 1,
                  borderColor: 'divider',
                  borderLeft: `4px solid ${s.color}`,
                  overflow: 'hidden',
                }}
              >
                <Box sx={{ p: { xs: 1.5, md: 2 }, display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
                    <Box sx={{ width: 34, height: 34, flexShrink: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 16, fontWeight: 800, color: '#fff', bgcolor: s.color }}>{i + 1}</Box>
                    <Box sx={{ flex: 1, minWidth: 220 }}>
                      <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        {en ? `Step ${i + 1}` : `Bước ${i + 1}`}
                      </Typography>
                      <Typography component="h3" sx={{ fontSize: TEXT.title + 1, fontWeight: 800, lineHeight: 1.35 }}>{s.title}</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', gap: 0.5 }}>
                      <Pill label={s.who} color={s.color} solid />
                      <Pill label={s.required ? (en ? 'required' : 'bắt buộc') : (en ? 'optional' : 'nên làm')} color={s.required ? theme.palette.text.primary : theme.palette.text.secondary} />
                    </Box>
                  </Box>

                  <Box sx={{ px: 1.25, py: 0.75, borderRadius: 1.5, bgcolor: alpha(s.color, dark ? 0.12 : 0.07), fontSize: TEXT.body, lineHeight: 1.6 }}>
                    <Box component="span" sx={{ fontWeight: 800, color: s.color, mr: 0.75 }}>{en ? 'Why:' : 'Mục đích:'}</Box>
                    {s.goal}
                  </Box>

                  {s.body}
                </Box>

                <ButtonBase
                  onClick={() => setOpenCode((prev) => prev.map((v, k) => (k === i ? !v : v)))}
                  aria-expanded={open}
                  sx={{
                    width: '100%',
                    justifyContent: 'flex-start',
                    gap: 0.75,
                    px: { xs: 1.5, md: 2 },
                    py: 0.875,
                    borderTop: 1,
                    borderColor: 'divider',
                    fontSize: TEXT.small,
                    fontWeight: 700,
                    color: 'primary.main',
                    bgcolor: alpha(theme.palette.text.primary, dark ? 0.04 : 0.02),
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
                >
                  <ExpandMoreRoundedIcon sx={{ fontSize: 20, transition: 'transform 200ms', transform: open ? 'rotate(180deg)' : 'none' }} />
                  {open ? (en ? 'Hide sample code' : 'Ẩn code mẫu') : (en ? 'Sample code' : 'Code mẫu')}
                  <Box component="span" sx={{ fontWeight: 500, color: 'text.secondary' }}>· {s.code.map((c) => c.title).join(' · ')}</Box>
                </ButtonBase>
                <Collapse in={open} unmountOnExit>
                  <Box sx={{ p: { xs: 1.5, md: 2 }, pt: 1.25, display: 'grid', gridTemplateColumns: { xs: '1fr', lg: s.code.length > 1 ? '1fr 1fr' : '1fr' }, gap: 1 }}>
                    {s.code.map((c, k) => (
                      <Box key={c.title} sx={{ minWidth: 0, gridColumn: { lg: s.code.length > 2 && k === s.code.length - 1 ? '1 / -1' : 'auto' } }}>
                        <CodeBlock title={c.title} code={fill(c.code)} />
                      </Box>
                    ))}
                  </Box>
                </Collapse>
              </Box>
            )
          })}
        </Box>
      </Box>

      {/* 5. Xong khi */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
        <SectionTitle hint={en ? 'Tick each item as you test it (not saved).' : 'Bấm để đánh dấu khi test xong từng mục (không lưu lại).'}>
          {en ? `Done when (${doneCount}/${checks.length})` : `Xong khi (${doneCount}/${checks.length})`}
        </SectionTitle>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' }, gap: 0.75 }}>
          {checks.map((check, i) => {
            const on = Boolean(done[i])
            return (
              <ButtonBase
                key={check}
                onClick={() => setDone((prev) => { const next = [...prev]; next[i] = !on; return next })}
                aria-pressed={on}
                sx={{
                  justifyContent: 'flex-start',
                  gap: 1,
                  px: 1.25,
                  py: 1,
                  textAlign: 'left',
                  borderRadius: 1.5,
                  border: 1,
                  borderColor: on ? alpha(theme.palette.success.main, 0.5) : 'divider',
                  bgcolor: on ? alpha(theme.palette.success.main, dark ? 0.12 : 0.06) : 'transparent',
                  fontSize: TEXT.body,
                  fontWeight: 600,
                  lineHeight: 1.5,
                  color: on ? 'text.secondary' : 'text.primary',
                  '&:hover': { borderColor: 'success.main' },
                }}
              >
                {on
                  ? <CheckBoxRoundedIcon sx={{ fontSize: 21, color: 'success.main', flexShrink: 0 }} />
                  : <CheckBoxOutlineBlankRoundedIcon sx={{ fontSize: 21, color: 'text.disabled', flexShrink: 0 }} />}
                {check}
              </ButtonBase>
            )
          })}
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', fontSize: TEXT.small, color: 'text.secondary', lineHeight: 1.6 }}>
          {en ? 'A step fails?' : 'Có bước lỗi?'}
          <SectionLink to="trouble">{en ? 'SSO troubleshooting' : 'Xem sự cố SSO'}</SectionLink>
          <Box component="span" sx={{ ml: 0.5 }}>
            {en
              ? 'Security: the ticket travels in clear text on the LAN (http), like every token today — never log it.'
              : 'Bảo mật: vé đi dạng rõ trong LAN (http) như mọi token hiện nay — đừng ghi log vé.'}
          </Box>
        </Box>
      </Box>
    </Box>
  )
}
