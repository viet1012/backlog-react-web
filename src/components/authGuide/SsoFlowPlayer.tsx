import BlockRoundedIcon from '@mui/icons-material/BlockRounded'
import CheckRoundedIcon from '@mui/icons-material/CheckRounded'
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded'
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded'
import DashboardRoundedIcon from '@mui/icons-material/DashboardRounded'
import DnsRoundedIcon from '@mui/icons-material/DnsRounded'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import PauseRoundedIcon from '@mui/icons-material/PauseRounded'
import PersonRoundedIcon from '@mui/icons-material/PersonRounded'
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded'
import ReplayRoundedIcon from '@mui/icons-material/ReplayRounded'
import StorageRoundedIcon from '@mui/icons-material/StorageRounded'
import WebRoundedIcon from '@mui/icons-material/WebRounded'
import { Box, Button, ButtonBase, IconButton, Paper, Typography, useMediaQuery, useTheme } from '@mui/material'
import { alpha, keyframes } from '@mui/material/styles'
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

import { useI18n } from '../../i18n/useI18n'
import { uiTokens } from '../../theme/uiTokens'
import { codeFontFamily } from '../machineLocator/machineLocatorColors'
import { Code } from './AuthGuideParts'

/*
 * Sơ đồ tuần tự SSO dashboard → backlog, chạy thử từng bước (tab "SSO & Session").
 * Bố cục: 3 giai đoạn (kèm ví dụ đời thường) · sơ đồ bên trái · giải thích + trạng thái bên phải.
 * 2 lối vào: bấm card (click → blank → …) hoặc mở thẳng backlog (open → bounce qua web_stack/web/sso.html → …).
 * Code: web_stack (dash_ui.openWebsite, web/sso.html), dev_manager_be (SsoController), backlog-be
 * (ProductionControlAuthService.exchangeSsoTicket), backlog-web (main.tsx, services/ssoRedirect.ts,
 * authService.consumeSsoTicketFromUrl). Chỉ minh họa, không gọi API.
 */

type Actor = 'user' | 'dash' | 'dmbe' | 'db' | 'bweb' | 'bbe'
type StepId =
  | 'open' | 'bounce'
  | 'click' | 'blank' | 'reqTicket' | 'insertTicket' | 'retUrl'
  | 'navigate' | 'stripUrl'
  | 'exchange' | 'consume' | 'insertSession' | 'retToken' | 'home'
type Phase = 'ask' | 'carry' | 'swap'
type Outcome = 'ok' | 'fail' | 'info'
type StepState = 'normal' | 'done' | 'current' | 'pending' | 'dimmed'

interface StepMeta {
  id: StepId
  from: Actor
  to: Actor
  kind: 'call' | 'reply' | 'self'
  phase: Phase
  /** Nhãn viên chạy theo mũi tên */
  carry?: string
}

const STEPS: StepMeta[] = [
  { id: 'open', from: 'user', to: 'bweb', kind: 'call', phase: 'ask' },
  { id: 'bounce', from: 'bweb', to: 'dash', kind: 'call', phase: 'ask', carry: 'return' },
  { id: 'click', from: 'user', to: 'dash', kind: 'call', phase: 'ask' },
  { id: 'blank', from: 'dash', to: 'dash', kind: 'self', phase: 'ask' },
  { id: 'reqTicket', from: 'dash', to: 'dmbe', kind: 'call', phase: 'ask', carry: 'Bearer' },
  { id: 'insertTicket', from: 'dmbe', to: 'db', kind: 'call', phase: 'ask', carry: 'hash' },
  { id: 'retUrl', from: 'dmbe', to: 'dash', kind: 'reply', phase: 'ask', carry: 'ticket' },
  { id: 'navigate', from: 'dash', to: 'bweb', kind: 'call', phase: 'carry', carry: 'ticket' },
  { id: 'stripUrl', from: 'bweb', to: 'bweb', kind: 'self', phase: 'carry' },
  { id: 'exchange', from: 'bweb', to: 'bbe', kind: 'call', phase: 'swap', carry: 'ticket' },
  { id: 'consume', from: 'bbe', to: 'db', kind: 'call', phase: 'swap', carry: 'hash' },
  { id: 'insertSession', from: 'bbe', to: 'db', kind: 'call', phase: 'swap' },
  { id: 'retToken', from: 'bbe', to: 'bweb', kind: 'reply', phase: 'swap', carry: 'token' },
  { id: 'home', from: 'bweb', to: 'bweb', kind: 'self', phase: 'swap' },
]

const STEP_INDEX = Object.fromEntries(STEPS.map((s, i) => [s.id, i])) as Record<StepId, number>
/** Bấm card trên dashboard */
const CLICK_PATH = STEPS.map((s) => s.id).filter((id) => id !== 'open' && id !== 'bounce')
/** Mở thẳng backlog khi chưa có phiên → sso.html của dashboard */
const DIRECT_PATH = STEPS.map((s) => s.id).filter((id) => id !== 'click' && id !== 'blank')
const PHASES: Phase[] = ['ask', 'carry', 'swap']

const ACTOR_ICON: Record<Actor, ReactNode> = {
  user: <PersonRoundedIcon sx={{ fontSize: 14 }} />,
  dash: <DashboardRoundedIcon sx={{ fontSize: 14 }} />,
  dmbe: <DnsRoundedIcon sx={{ fontSize: 14 }} />,
  db: <StorageRoundedIcon sx={{ fontSize: 14 }} />,
  bweb: <WebRoundedIcon sx={{ fontSize: 14 }} />,
  bbe: <DnsRoundedIcon sx={{ fontSize: 14 }} />,
}

// ---- Toạ độ trong viewBox (gọn: hàng 30px, 6 cột sát nhau) ----
const VB_W = 744
const COL_X: Record<Actor, number> = { user: 58, dash: 178, dmbe: 302, db: 420, bweb: 548, bbe: 680 }
const HEAD_W = 116
const HEAD_H = 40
const ROW0 = 70
const ROW_H = 30
const VB_H = ROW0 + (STEPS.length - 1) * ROW_H + 18
const STEP_MS = 1400
const rowY = (i: number) => ROW0 + i * ROW_H

function arrowPath(step: StepMeta, y: number): string {
  const x1 = COL_X[step.from]
  if (step.kind === 'self') return `M ${x1 + 5} ${y - 6} h 26 v 12 h -22`
  const x2 = COL_X[step.to]
  const dir = x2 > x1 ? 1 : -1
  return `M ${x1 + dir * 5} ${y} H ${x2 - dir * 8}`
}

const HOST = 'http://192.168.122.16:6001'
const DASH = '<dashboard>'
const TICKET_SAMPLE = 'k3J9xQv7…'
// Mở thẳng: trang người dùng định vào, sau khi đăng nhập quay lại đúng trang đó
const DEEP = `${HOST}/user-home`
const DIRECT_URLS: Partial<Record<StepId, string>> = {
  open: DEEP,
  bounce: `${DASH}/sso.html?return=${DEEP}`,
  navigate: `${DEEP}?sso_ticket=${TICKET_SAMPLE}`,
  stripUrl: DEEP,
  home: DEEP,
}
const DEFAULT_URL: Partial<Record<StepId, string>> = {
  blank: 'about:blank',
  navigate: `${HOST}/?sso_ticket=${TICKET_SAMPLE}`,
  stripUrl: `${HOST}/`,
  home: `${HOST}/`,
}

// =========================================================
// NỘI DUNG vi / en
// =========================================================

interface StepText {
  label: string
  title: string
  body: ReactNode
}

interface Scenario {
  id: string
  outcome: Outcome
  label: string
  path: StepId[]
  failAt?: StepId
  /** Bước không mang ticket trong tình huống này (ẩn viên chạy) */
  noCarry?: StepId[]
  urls?: Partial<Record<StepId, string>>
  notes: Partial<Record<StepId, ReactNode>>
  status: string
  message: ReactNode
}

interface Content {
  actors: Record<Actor, { name: string; sub: string }>
  phases: Record<Phase, { title: string; hint: string }>
  steps: Record<StepId, StepText>
  scenarios: Scenario[]
  pick: string
  play: string
  pause: string
  replay: string
  prev: string
  next: string
  step: string
  idleTitle: string
  legend: string[]
  notInPath: string
  forScenario: string
  urlBar: string
  urlNone: string
  ticketState: Record<'none' | 'alive' | 'used' | 'rejected', string>
  sessionState: Record<'none' | 'created', string>
  result: string
}

const VI: Content = {
  actors: {
    user: { name: 'Người dùng', sub: 'trình duyệt' },
    dash: { name: 'Dashboard', sub: 'web_stack · sso.html' },
    dmbe: { name: 'dev_manager_be', sub: 'BE dashboard' },
    db: { name: 'F2Database', sub: 'SsoTicket · Session' },
    bweb: { name: 'backlog-web', sub: 'FE backlog' },
    bbe: { name: 'backlog-be', sub: 'BE backlog' },
  },
  phases: {
    ask: { title: 'Dashboard xin vé', hint: 'Bấm card, hoặc backlog chuyển sang hỏi → 1 vé 60 giây' },
    carry: { title: 'Mang vé sang backlog', hint: 'Vé đi trên URL, tới nơi là bị xoá' },
    swap: { title: 'Backlog đổi vé lấy phiên', hint: 'Thu vé, phát phiên riêng (quyền PCW)' },
  },
  steps: {
    open: { label: 'mở thẳng URL', title: 'Mở thẳng backlog', body: <>Bookmark, gõ địa chỉ, link được gửi… backlog-web khởi động mà không có token, hoặc <Code>GET /auth/me</Code> trả 401 (phiên backlog đã hết).</> },
    bounce: { label: '→ sso.html?return=…', title: 'Sang dashboard hỏi phiên', body: <><Code>location.replace(&lt;dashboard&gt;/sso.html?return=&lt;url hiện tại&gt;)</Code> — trang tĩnh, không tải app Flutter nên rất nhanh. Chống lặp: mỗi tab 1 lần / 60 giây (sessionStorage); tab vừa bấm Đăng xuất thì không làm. Cần <Code>VITE_DASHBOARD_URL</Code> lúc build backlog-web.</> },
    click: { label: 'bấm card', title: 'Bấm card site', body: <>Đi luồng SSO khi site có <Code>sso_enabled = 1</Code> và bạn đang đăng nhập dashboard (cả nút ↗ trong xem trước và “Mở website” ở Website của tôi). Không thì mở url thường.</> },
    blank: { label: 'mở tab trống', title: 'Mở tab trống ngay lúc bấm', body: <>Trình duyệt chỉ cho <Code>window.open</Code> trong lượt click. Mở sau khi chờ API sẽ bị chặn popup — nên mở tab trước, điền địa chỉ sau.</> },
    reqTicket: { label: 'POST /sso/ticket', title: 'Xin ticket', body: <>Kèm token dashboard, gửi <Code>{'{ websiteId }'}</Code> (bấm card) hoặc <Code>{'{ returnUrl }'}</Code> (từ sso.html). BE kiểm phiên dashboard, site live, bật SSO, bạn được xem. Với <Code>returnUrl</Code>: phải cùng scheme + host + port với url card trong <Code>F2_websites</Code>, không thì 400 <Code>SSO_DISABLED</Code>.</> },
    insertTicket: { label: 'INSERT SsoTicket', title: 'Ghi ticket — chỉ lưu hash', body: <>Ticket = 32 byte ngẫu nhiên. DB chỉ giữ <b>SHA-256</b> của nó, hết hạn sau 60 giây, <Code>UsedAt = NULL</Code>. Đọc được DB cũng không có ticket gốc.</> },
    retUrl: { label: 'url?sso_ticket=…', title: 'Trả url kèm ticket', body: <>Url của site (hoặc <Code>returnUrl</Code>) + <Code>?sso_ticket=…</Code>. Ticket gốc chỉ xuất hiện trong response này, đúng 1 lần.</> },
    navigate: { label: 'chuyển sang url', title: 'Trình duyệt sang backlog kèm vé', body: <>Bấm card: tab trống ở bước “mở tab trống” chuyển sang url. Mở thẳng: sso.html <Code>location.replace</Code> về đúng trang ban đầu.</> },
    stripUrl: { label: 'xoá ?sso_ticket', title: 'Xoá ticket khỏi thanh địa chỉ', body: <>Làm ngay khi trang load, trước khi vẽ giao diện: không nằm lại trong lịch sử, F5 hay copy link cũng không còn.</> },
    exchange: { label: 'POST /sso/exchange', title: 'Đổi ticket', body: <>Gửi <Code>{'{ ticket }'}</Code> lên <Code>/api/production-control/auth/sso/exchange</Code>. Endpoint public (không cần token) — nó tự kiểm tra ticket.</> },
    consume: { label: 'UPDATE … SET UsedAt', title: 'Dùng ticket — đúng 1 lần', body: <>Một lệnh <Code>UPDATE … SET UsedAt, UsedBy = 'PCW' OUTPUT INSERTED.EmpCode WHERE UsedAt IS NULL AND ExpiresAt {'>'} now</Code>. Ra 1 dòng → EmpCode; 0 dòng → 401. Hai request cùng lúc chỉ 1 cái thắng.</> },
    insertSession: { label: 'INSERT Session', title: 'Tạo phiên riêng của backlog', body: <>Y hệt đăng nhập bằng mật khẩu: 1 dòng <b>Session</b> mới, hạn cố định 30 ngày kể từ lúc này. Phiên dashboard không bị đụng tới.</> },
    retToken: { label: '{ token, roles… }', title: 'Trả token giống /login', body: <>Response giống hệt <Code>/login</Code>: token + hạn. Quyền PCW lấy sau qua <Code>/auth/me</Code>.</> },
    home: { label: 'lưu token → vẽ trang', title: 'Vào thẳng trang', body: <>FE lưu token; token cũ khác trên trình duyệt này bị huỷ. Đổi ticket xong mới vẽ trang nên không nháy màn đăng nhập. Mở thẳng: ở lại đúng trang đã mở.</> },
  },
  scenarios: [
    {
      id: 'ok',
      outcome: 'ok',
      label: 'Bấm card',
      path: CLICK_PATH,
      notes: {},
      status: 'Đã đăng nhập',
      message: <>Vào thẳng trang chủ, URL không còn <Code>sso_ticket</Code>.</>,
    },
    {
      id: 'direct',
      outcome: 'ok',
      label: 'Mở thẳng backlog',
      path: DIRECT_PATH,
      urls: DIRECT_URLS,
      notes: {
        reqTicket: <>sso.html đọc token dashboard ở <Code>localStorage['itpro.auth']</Code>, gửi <Code>{'{ returnUrl }'}</Code>. Địa chỉ API ghi cứng trong sso.html — không nhận từ URL, để token không bị gửi đi nơi khác.</>,
        retUrl: <>url = <Code>returnUrl</Code> + <Code>?sso_ticket=…</Code> (bỏ <Code>sso_error</Code> nếu có).</>,
        navigate: 'sso.html chuyển về đúng trang ban đầu, kèm vé.',
      },
      status: 'Đã đăng nhập · đúng trang',
      message: 'Cả chuyến khoảng 1 giây, người dùng không phải gõ mật khẩu.',
    },
    {
      id: 'noDash',
      outcome: 'info',
      label: 'Dashboard chưa đăng nhập',
      path: ['open', 'bounce', 'navigate', 'stripUrl'],
      noCarry: ['navigate'],
      urls: {
        open: DEEP,
        bounce: `${DASH}/sso.html?return=${DEEP}`,
        navigate: `${DEEP}?sso_error=login_required`,
        stripUrl: `${HOST}/login`,
      },
      notes: {
        bounce: <>sso.html không thấy token dashboard (hoặc ticket trả 401) → không có vé.</>,
        navigate: <>Quay về kèm <Code>?sso_error=login_required</Code>. Chỉ tự quay về khi Referer đúng là site đó; không có Referer thì sso.html hiện link “Quay lại …” cho người dùng bấm.</>,
        stripUrl: <>backlog-web xoá <Code>sso_error</Code>; tab này đã thử trong 60 giây nên không chuyển nữa → trang đăng nhập.</>,
      },
      status: 'Trang đăng nhập backlog',
      message: 'Đăng nhập backlog bằng mã NV như thường, hoặc đăng nhập dashboard rồi mở lại tab mới.',
    },
    {
      id: 'expired',
      outcome: 'fail',
      label: 'Vé quá hạn / đã dùng',
      path: CLICK_PATH.slice(0, CLICK_PATH.indexOf('consume') + 1),
      failAt: 'consume',
      urls: { consume: `${HOST}/login` },
      notes: {
        consume: <>Ticket đã có <Code>UsedAt</Code> hoặc quá hạn → UPDATE không ra dòng nào → <b>401</b>.</>,
      },
      status: '401 → trang đăng nhập',
      message: 'Hiếm khi do người dùng (vé mới mỗi lần bấm). Hay gặp nhất khi 2 BE lệch quy ước giờ — xem Vận hành & kiểm tra.',
    },
    {
      id: 'disabled',
      outcome: 'info',
      label: 'Site chưa bật SSO',
      path: ['click', 'navigate'],
      noCarry: ['navigate'],
      urls: { navigate: `${HOST}/login` },
      notes: {
        click: <>Site <Code>sso_enabled = 0</Code> → dashboard mở url thường, không báo gì. Còn nếu xin vé lỗi thật (phiên dashboard hết, BE lỗi…) → vẫn mở url thường nhưng dashboard hiện thông báo lý do.</>,
        navigate: 'Mở url thường, không có ticket — luồng cũ không đổi.',
      },
      status: 'Trang đăng nhập',
      message: 'Gõ mã NV / mật khẩu như trước. SSO hỏng không làm hỏng đăng nhập thường.',
    },
    {
      id: 'noPerm',
      outcome: 'info',
      label: 'Không có quyền PCW',
      path: CLICK_PATH,
      notes: {
        insertSession: 'Session vẫn được tạo: SSO chỉ chứng minh bạn là ai.',
        home: 'Menu sinh từ quyền PCW. Không có quyền → menu trống, API trả 403.',
      },
      status: 'Vào được · thiếu menu / 403',
      message: <>SSO không cấp thêm quyền: dashboard đọc <Code>ITPRO</Code>, backlog đọc <Code>PCW</Code>.</>,
    },
  ],
  pick: 'Chạy thử:',
  play: 'Chạy',
  pause: 'Dừng',
  replay: 'Chạy lại',
  prev: 'Bước trước',
  next: 'Bước tiếp',
  step: 'Bước',
  idleTitle: 'Chọn 1 tình huống hoặc bấm “Chạy” để xem vé đi từng bước',
  legend: ['Mũi tên liền = gọi đi', 'Nét đứt = trả về', 'Viên màu = thứ được mang theo', 'Dòng mờ = tình huống này không đi qua'],
  notInPath: 'Tình huống này không đi qua bước này.',
  forScenario: 'Trong tình huống',
  urlBar: 'Thanh địa chỉ tab backlog',
  urlNone: 'chưa mở tab',
  ticketState: { none: 'chưa có', alive: 'còn hạn · chưa dùng', used: 'ĐÃ DÙNG', rejected: 'HẾT HẠN / ĐÃ DÙNG' },
  sessionState: { none: 'chưa có', created: 'dòng mới · 30 ngày' },
  result: 'Kết quả',
}

const EN: Content = {
  actors: {
    user: { name: 'User', sub: 'browser' },
    dash: { name: 'Dashboard', sub: 'web_stack · sso.html' },
    dmbe: { name: 'dev_manager_be', sub: 'dashboard BE' },
    db: { name: 'F2Database', sub: 'SsoTicket · Session' },
    bweb: { name: 'backlog-web', sub: 'backlog FE' },
    bbe: { name: 'backlog-be', sub: 'backlog BE' },
  },
  phases: {
    ask: { title: 'Dashboard asks for a ticket', hint: 'Card click, or backlog comes to ask → a 60-second ticket' },
    carry: { title: 'Carry it to backlog', hint: 'The ticket rides on the URL, removed on arrival' },
    swap: { title: 'Backlog swaps it for a session', hint: 'Takes the ticket, issues its own session (PCW)' },
  },
  steps: {
    open: { label: 'open URL directly', title: 'Open backlog directly', body: <>Bookmark, typed address, a shared link… backlog-web starts with no token, or <Code>GET /auth/me</Code> returns 401 (backlog session ended).</> },
    bounce: { label: '→ sso.html?return=…', title: 'Go ask the dashboard', body: <><Code>location.replace(&lt;dashboard&gt;/sso.html?return=&lt;current url&gt;)</Code> — a static page, no Flutter app load, so it is fast. Loop guard: once per tab every 60 s (sessionStorage); skipped in a tab that just signed out. Needs <Code>VITE_DASHBOARD_URL</Code> at backlog-web build time.</> },
    click: { label: 'click card', title: 'Click a site card', body: <>SSO runs when the site has <Code>sso_enabled = 1</Code> and you are signed in to the dashboard (also the ↗ button in preview and “Open website” in My sites). Otherwise the plain url opens.</> },
    blank: { label: 'open blank tab', title: 'Open a blank tab right away', body: <>Browsers allow <Code>window.open</Code> only inside the click. Opening after awaiting the API would be blocked — so the tab opens first.</> },
    reqTicket: { label: 'POST /sso/ticket', title: 'Ask for a ticket', body: <>With the dashboard token, sends <Code>{'{ websiteId }'}</Code> (card click) or <Code>{'{ returnUrl }'}</Code> (from sso.html). BE checks the dashboard session, site live, SSO on, visible to you. For <Code>returnUrl</Code>: same scheme + host + port as the card url in <Code>F2_websites</Code>, else 400 <Code>SSO_DISABLED</Code>.</> },
    insertTicket: { label: 'INSERT SsoTicket', title: 'Store the ticket — hash only', body: <>Ticket = 32 random bytes. DB keeps only its <b>SHA-256</b>, expiring in 60 s, <Code>UsedAt = NULL</Code>. Reading the DB never reveals the ticket.</> },
    retUrl: { label: 'url?sso_ticket=…', title: 'Return the url with the ticket', body: <>Site url (or <Code>returnUrl</Code>) + <Code>?sso_ticket=…</Code>. The raw ticket appears only in this response, once.</> },
    navigate: { label: 'go to url', title: 'Browser goes to backlog with the ticket', body: <>Card click: the blank tab navigates to the url. Direct open: sso.html <Code>location.replace</Code>s back to the original page.</> },
    stripUrl: { label: 'remove ?sso_ticket', title: 'Remove the ticket from the address bar', body: <>Done as soon as the page loads, before rendering: not in history; F5 or a copied link no longer has it.</> },
    exchange: { label: 'POST /sso/exchange', title: 'Exchange the ticket', body: <>Sends <Code>{'{ ticket }'}</Code> to <Code>/api/production-control/auth/sso/exchange</Code>. Public endpoint (no token) — it checks the ticket itself.</> },
    consume: { label: 'UPDATE … SET UsedAt', title: 'Use the ticket — exactly once', body: <>One <Code>UPDATE … SET UsedAt, UsedBy = 'PCW' OUTPUT INSERTED.EmpCode WHERE UsedAt IS NULL AND ExpiresAt {'>'} now</Code>. One row → EmpCode; zero rows → 401. Two concurrent requests: only one wins.</> },
    insertSession: { label: 'INSERT Session', title: 'Create backlog’s own session', body: <>Same as a password login: a new <b>Session</b> row, fixed 30 days from now. The dashboard session is untouched.</> },
    retToken: { label: '{ token, roles… }', title: 'Return a token like /login', body: <>Same response as <Code>/login</Code>: token + expiry. PCW permissions come next from <Code>/auth/me</Code>.</> },
    home: { label: 'save token → render', title: 'Straight in', body: <>FE stores the token; a different older token on this browser is revoked. The exchange runs before rendering, so login never flashes. Direct open: you stay on the page you opened.</> },
  },
  scenarios: [
    {
      id: 'ok',
      outcome: 'ok',
      label: 'Card click',
      path: CLICK_PATH,
      notes: {},
      status: 'Signed in',
      message: <>Lands on the home page; the URL no longer has <Code>sso_ticket</Code>.</>,
    },
    {
      id: 'direct',
      outcome: 'ok',
      label: 'Open backlog directly',
      path: DIRECT_PATH,
      urls: DIRECT_URLS,
      notes: {
        reqTicket: <>sso.html reads the dashboard token from <Code>localStorage['itpro.auth']</Code> and sends <Code>{'{ returnUrl }'}</Code>. The API address is hard-coded in sso.html — never taken from the URL, so the token cannot be sent elsewhere.</>,
        retUrl: <>url = <Code>returnUrl</Code> + <Code>?sso_ticket=…</Code> (any <Code>sso_error</Code> dropped).</>,
        navigate: 'sso.html goes back to the original page, with the ticket.',
      },
      status: 'Signed in · same page',
      message: 'About one second end to end; the user never types a password.',
    },
    {
      id: 'noDash',
      outcome: 'info',
      label: 'Dashboard not signed in',
      path: ['open', 'bounce', 'navigate', 'stripUrl'],
      noCarry: ['navigate'],
      urls: {
        open: DEEP,
        bounce: `${DASH}/sso.html?return=${DEEP}`,
        navigate: `${DEEP}?sso_error=login_required`,
        stripUrl: `${HOST}/login`,
      },
      notes: {
        bounce: <>sso.html finds no dashboard token (or the ticket call returns 401) → no ticket.</>,
        navigate: <>Back with <Code>?sso_error=login_required</Code>. Goes back automatically only when the Referer is that site; without a Referer sso.html shows a “Back to …” link.</>,
        stripUrl: <>backlog-web drops <Code>sso_error</Code>; this tab already tried within 60 s, so it does not bounce again → login page.</>,
      },
      status: 'Backlog login page',
      message: 'Sign in to backlog with the employee code as usual, or sign in to the dashboard and open a new tab.',
    },
    {
      id: 'expired',
      outcome: 'fail',
      label: 'Ticket expired / used',
      path: CLICK_PATH.slice(0, CLICK_PATH.indexOf('consume') + 1),
      failAt: 'consume',
      urls: { consume: `${HOST}/login` },
      notes: {
        consume: <>Ticket already has <Code>UsedAt</Code> or is expired → UPDATE matches no row → <b>401</b>.</>,
      },
      status: '401 → login page',
      message: 'Rarely the user’s fault (a new ticket per click). Most often the two BEs use different time conventions — see Operate & check.',
    },
    {
      id: 'disabled',
      outcome: 'info',
      label: 'SSO not enabled',
      path: ['click', 'navigate'],
      noCarry: ['navigate'],
      urls: { navigate: `${HOST}/login` },
      notes: {
        click: <>Site has <Code>sso_enabled = 0</Code> → the dashboard opens the plain url silently. If the ticket request really fails (dashboard session ended, BE error…) it still opens the plain url but shows the reason.</>,
        navigate: 'Opens the plain url, no ticket — the old flow is unchanged.',
      },
      status: 'Login page',
      message: 'Type employee code / password as before. A broken SSO never breaks normal login.',
    },
    {
      id: 'noPerm',
      outcome: 'info',
      label: 'No PCW permission',
      path: CLICK_PATH,
      notes: {
        insertSession: 'The session is still created: SSO only proves who you are.',
        home: 'The menu comes from PCW permissions. None → empty menu, APIs return 403.',
      },
      status: 'Signed in · no menu / 403',
      message: <>SSO grants no extra rights: the dashboard reads <Code>ITPRO</Code>, backlog reads <Code>PCW</Code>.</>,
    },
  ],
  pick: 'Try it:',
  play: 'Play',
  pause: 'Pause',
  replay: 'Replay',
  prev: 'Previous step',
  next: 'Next step',
  step: 'Step',
  idleTitle: 'Pick a scenario or press “Play” to watch the ticket move',
  legend: ['Solid arrow = request', 'Dashed = response', 'Colored pill = what is carried', 'Faded row = not used in this scenario'],
  notInPath: 'This scenario does not go through this step.',
  forScenario: 'In scenario',
  urlBar: 'Backlog tab address bar',
  urlNone: 'tab not open yet',
  ticketState: { none: 'none yet', alive: 'valid · unused', used: 'USED', rejected: 'EXPIRED / USED' },
  sessionState: { none: 'none yet', created: 'new row · 30 days' },
  result: 'Result',
}

// =========================================================
// MÀU + HIỆU ỨNG
// =========================================================

const pulse = keyframes`
  0% { box-shadow: 0 0 0 0 var(--pulse-color); }
  70% { box-shadow: 0 0 0 7px transparent; }
  100% { box-shadow: 0 0 0 0 transparent; }
`

const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(3px); }
  to { opacity: 1; transform: none; }
`

const popIn = keyframes`
  0% { opacity: 0; transform: scale(1.5); }
  60% { opacity: 1; transform: scale(0.95); }
  100% { opacity: 1; transform: scale(1); }
`

function useSsoActorColors(): Record<Actor, string> {
  const theme = useTheme()
  const dark = theme.palette.mode === 'dark'
  return {
    user: theme.palette.text.secondary,
    dash: theme.palette.primary.main,
    dmbe: theme.palette.secondary.main,
    db: dark ? '#FBBF24' : '#D97706',
    bweb: theme.palette.info.main,
    bbe: theme.palette.success.main,
  }
}

function useOutcomeColors(): Record<Outcome, string> {
  const theme = useTheme()
  return { ok: theme.palette.success.main, fail: theme.palette.error.main, info: theme.palette.info.main }
}

const OUTCOME_ICON: Record<Outcome, ReactNode> = {
  ok: <CheckRoundedIcon sx={{ fontSize: 15 }} />,
  fail: <BlockRoundedIcon sx={{ fontSize: 15 }} />,
  info: <InfoOutlinedIcon sx={{ fontSize: 15 }} />,
}

const cardSx = {
  borderRadius: uiTokens.card.borderRadius,
  border: 1,
  borderColor: 'divider',
} as const

// Viên nhãn chạy dọc mũi tên (SMIL bắt đầu thủ công: phần tử chèn động thì begin="0s" đã qua)
function Mover({ d, color, label }: { d: string; color: string; label?: string }) {
  const ref = useRef<SVGElement>(null)
  useLayoutEffect(() => {
    (ref.current as SVGAnimationElement | null)?.beginElement()
  }, [])
  const w = label ? label.length * 6.2 + 12 : 0

  return (
    <g>
      <animateMotion ref={ref} begin="indefinite" dur="0.85s" fill="freeze" path={d} calcMode="spline" keyTimes="0;1" keySplines="0.4 0 0.2 1" />
      {label ? (
        <>
          <rect x={-w / 2} y={-8} width={w} height={16} rx={8} fill={color} stroke="#fff" strokeWidth={1.5} />
          <text x={0} y={3.5} textAnchor="middle" fontSize={10.5} fontWeight={800} fill="#fff" style={{ fontFamily: codeFontFamily }}>
            {label}
          </text>
        </>
      ) : (
        <circle r={5} fill={color} stroke="#fff" strokeWidth={2} />
      )}
    </g>
  )
}

function Pill({ color, icon, children }: { color: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.5,
        px: 0.875,
        py: '1px',
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 800,
        color,
        bgcolor: alpha(color, 0.12),
        border: 1,
        borderColor: alpha(color, 0.35),
        whiteSpace: 'nowrap',
      }}
    >
      {icon}
      {children}
    </Box>
  )
}

function ActorTag({ actor, name }: { actor: Actor; name: string }) {
  const color = useSsoActorColors()[actor]
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.4,
        px: 0.75,
        borderRadius: 999,
        fontSize: 11,
        fontWeight: 700,
        lineHeight: '18px',
        whiteSpace: 'nowrap',
        color,
        bgcolor: alpha(color, 0.1),
        border: `1px solid ${alpha(color, 0.35)}`,
      }}
    >
      {ACTOR_ICON[actor]}
      {name}
    </Box>
  )
}

function SideLabel({ children }: { children: ReactNode }) {
  return (
    <Typography sx={{ fontSize: 11, fontWeight: 700, color: 'text.secondary', letterSpacing: '0.04em', textTransform: 'uppercase', mb: 0.5 }}>
      {children}
    </Typography>
  )
}

// =========================================================
// PLAYER
// =========================================================

export function SsoFlowPlayer() {
  const { language } = useI18n()
  const c = language === 'en' ? EN : VI
  const theme = useTheme()
  const dark = theme.palette.mode === 'dark'
  const actorColor = useSsoActorColors()
  const outcomeColor = useOutcomeColors()
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const uid = `ssoflow${useId().replace(/:/g, '')}`

  const [scenarioId, setScenarioId] = useState('ok')
  const [progress, setProgress] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [focus, setFocus] = useState<StepId | null>(null)

  const scenario = c.scenarios.find((s) => s.id === scenarioId) ?? c.scenarios[0]
  const total = scenario.path.length
  const finished = progress >= total

  useEffect(() => {
    if (!playing || finished) return
    const timer = window.setTimeout(() => {
      const next = progress + 1
      setProgress(next)
      setFocus(scenario.path[next - 1])
      if (next >= total) setPlaying(false)
    }, progress === 0 ? 200 : STEP_MS)
    return () => window.clearTimeout(timer)
  }, [playing, finished, progress, scenario, total])

  function pick(id: string) {
    setScenarioId(id)
    setProgress(0)
    setFocus(null)
    setPlaying(true)
  }

  function goTo(step: number) {
    const clamped = Math.min(Math.max(step, 1), total)
    setPlaying(false)
    setProgress(clamped)
    setFocus(scenario.path[clamped - 1])
  }

  function clickRow(id: StepId) {
    const index = scenario.path.indexOf(id)
    if (index >= 0) {
      goTo(index + 1)
    } else {
      setPlaying(false)
      setFocus(id)
    }
  }

  function clickPhase(phase: Phase) {
    const index = scenario.path.findIndex((id) => STEPS[STEP_INDEX[id]].phase === phase)
    if (index >= 0) goTo(index + 1)
  }

  function togglePlay() {
    if (finished) {
      setProgress(0)
      setFocus(null)
      setPlaying(true)
      return
    }
    setPlaying((p) => !p)
  }

  function stateOf(id: StepId): StepState {
    const index = scenario.path.indexOf(id)
    if (index < 0) return 'dimmed'
    if (progress === 0) return 'normal'
    if (index < progress - 1 || (finished && index === progress - 1)) return 'done'
    if (index === progress - 1) return 'current'
    return 'pending'
  }

  const currentId = progress > 0 ? scenario.path[progress - 1] : null
  const reached = scenario.path.slice(0, progress)
  const currentPhase = currentId ? STEPS[STEP_INDEX[currentId]].phase : null

  // ---- trạng thái "đang xảy ra" ----
  let url: string | null = null
  for (const id of reached) {
    const u = scenario.urls?.[id] ?? DEFAULT_URL[id]
    if (u !== undefined) url = u
  }
  const ticket: keyof Content['ticketState'] = reached.includes('consume')
    ? (scenario.failAt === 'consume' ? 'rejected' : 'used')
    : reached.includes('insertTicket') ? 'alive' : 'none'
  const session: keyof Content['sessionState'] = reached.includes('insertSession') ? 'created' : 'none'

  // ---- khung giải thích ----
  const focusStep = focus ? STEPS[STEP_INDEX[focus]] : null
  const focusFailed = focus !== null && focus === scenario.failAt && reached.includes(focus)
  const focusColor = focusStep ? (focusFailed ? theme.palette.error.main : actorColor[focusStep.from]) : theme.palette.primary.main
  const focusInPath = focus ? scenario.path.includes(focus) : true
  const focusNote = focus ? scenario.notes[focus] : undefined

  const ticketColor = ticket === 'rejected' ? theme.palette.error.main : ticket === 'used' ? theme.palette.text.secondary : actorColor.db
  const phaseColor: Record<Phase, string> = { ask: actorColor.dash, carry: actorColor.bweb, swap: actorColor.bbe }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {/* tình huống */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.625, flexWrap: 'wrap' }}>
        <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: 'text.secondary', mr: 0.25 }}>{c.pick}</Typography>
        {c.scenarios.map((s) => {
          const selected = s.id === scenarioId
          const color = outcomeColor[s.outcome]
          return (
            <ButtonBase
              key={s.id}
              onClick={() => pick(s.id)}
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.5,
                px: 1,
                py: 0.375,
                borderRadius: 999,
                border: 1.5,
                borderColor: selected ? color : 'divider',
                bgcolor: selected ? alpha(color, 0.12) : 'background.paper',
                color: 'text.primary',
                fontSize: 12.5,
                fontWeight: selected ? 700 : 500,
                transition: 'border-color 150ms, background-color 150ms',
                '&:hover': { borderColor: color, bgcolor: alpha(color, 0.08) },
              }}
            >
              <Box component="span" sx={{ display: 'flex', color }}>{OUTCOME_ICON[s.outcome]}</Box>
              {s.label}
            </ButtonBase>
          )
        })}
      </Box>

      {/* 3 giai đoạn = ví dụ đời thường; bấm để nhảy tới */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 0.75 }}>
        {PHASES.map((phase, i) => {
          const inPath = scenario.path.some((id) => STEPS[STEP_INDEX[id]].phase === phase)
          const active = currentPhase === phase
          const passed = !active && reached.some((id) => STEPS[STEP_INDEX[id]].phase === phase)
          const color = phaseColor[phase]
          return (
            <ButtonBase
              key={phase}
              disabled={!inPath}
              onClick={() => clickPhase(phase)}
              sx={{
                justifyContent: 'flex-start',
                gap: 1,
                px: 1.25,
                py: 0.75,
                borderRadius: 1.5,
                border: 1.5,
                textAlign: 'left',
                borderColor: active ? color : passed ? alpha(color, 0.5) : 'divider',
                bgcolor: active ? alpha(color, dark ? 0.18 : 0.1) : 'transparent',
                opacity: inPath ? 1 : 0.4,
                transition: 'all 250ms',
                '&:hover': { borderColor: color },
              }}
            >
              <Box
                sx={{
                  width: 24,
                  height: 24,
                  flexShrink: 0,
                  borderRadius: '50%',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 12,
                  fontWeight: 800,
                  color: active || passed ? '#fff' : color,
                  bgcolor: active || passed ? color : alpha(color, 0.14),
                }}
              >
                {passed ? <CheckRoundedIcon sx={{ fontSize: 14 }} /> : i + 1}
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontSize: 13, fontWeight: 800, lineHeight: 1.25 }}>{c.phases[phase].title}</Typography>
                <Typography sx={{ fontSize: 11.5, color: 'text.secondary', lineHeight: 1.35 }}>{c.phases[phase].hint}</Typography>
              </Box>
            </ButtonBase>
          )
        })}
      </Box>

      {/* sơ đồ | giải thích + trạng thái */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 330px' }, gap: 1 }}>
        <Paper elevation={0} sx={{ ...cardSx, overflowX: 'auto', p: 0.75, display: 'flex', alignItems: 'center' }}>
          <Box component="svg" viewBox={`0 0 ${VB_W} ${VB_H}`} role="img" aria-label="SSO" sx={{ display: 'block', width: '100%', minWidth: 660, height: 'auto' }}>
            <defs>
              {(Object.keys(actorColor) as Actor[]).map((a) => (
                <marker key={a} id={`${uid}-a-${a}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M0 0 L10 5 L0 10 z" fill={actorColor[a]} />
                </marker>
              ))}
              <marker id={`${uid}-a-off`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M0 0 L10 5 L0 10 z" fill={theme.palette.divider} />
              </marker>
              <marker id={`${uid}-a-fail`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M0 0 L10 5 L0 10 z" fill={theme.palette.error.main} />
              </marker>
            </defs>

            {/* nền giai đoạn bên trái */}
            {PHASES.map((phase) => {
              const ids = STEPS.filter((s) => s.phase === phase).map((s) => STEP_INDEX[s.id])
              const y1 = rowY(Math.min(...ids)) - ROW_H / 2 + 2
              const y2 = rowY(Math.max(...ids)) + ROW_H / 2 - 2
              return <rect key={phase} x={3} y={y1} width={4} height={y2 - y1} rx={2} fill={alpha(phaseColor[phase], currentPhase === phase ? 0.9 : 0.35)} />
            })}

            {/* dải sáng dòng đang xem */}
            {STEPS.map((step, i) => {
              const st = stateOf(step.id)
              if (!(st === 'current' || (focus === step.id && st !== 'dimmed'))) return null
              return <rect key={`band-${step.id}`} x={10} y={rowY(i) - ROW_H / 2 + 2} width={VB_W - 12} height={ROW_H - 4} rx={6} fill={alpha(actorColor[step.from], 0.1)} />
            })}

            {/* đường đời */}
            {(Object.keys(COL_X) as Actor[]).map((a) => (
              <line key={`life-${a}`} x1={COL_X[a]} x2={COL_X[a]} y1={HEAD_H + 4} y2={VB_H - 4} stroke={alpha(actorColor[a], 0.4)} strokeWidth={1.25} strokeDasharray="3 4" />
            ))}

            {/* đầu cột */}
            {(Object.keys(COL_X) as Actor[]).map((a) => {
              const color = actorColor[a]
              const cur = currentId ? STEPS[STEP_INDEX[currentId]] : null
              const busy = cur !== null && (cur.from === a || cur.to === a)
              return (
                <foreignObject key={`head-${a}`} x={COL_X[a] - HEAD_W / 2} y={2} width={HEAD_W} height={HEAD_H + 2}>
                  <Box
                    sx={{
                      '--pulse-color': alpha(color, 0.5),
                      height: HEAD_H,
                      mx: '2px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: a === 'db' ? '10px / 14px' : 1.25,
                      border: 1.5,
                      borderColor: busy ? color : alpha(color, 0.4),
                      bgcolor: busy ? alpha(color, 0.16) : alpha(color, 0.06),
                      transition: 'background-color 250ms, border-color 250ms',
                      animation: busy && !reduceMotion ? `${pulse} 1.2s ease-out infinite` : 'none',
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.3, color, fontSize: 11.5, fontWeight: 800, lineHeight: 1.2, whiteSpace: 'nowrap' }}>
                      {ACTOR_ICON[a]}
                      {c.actors[a].name}
                    </Box>
                    <Box sx={{ fontSize: 9.5, color: 'text.secondary', lineHeight: 1.25, whiteSpace: 'nowrap' }}>{c.actors[a].sub}</Box>
                  </Box>
                </foreignObject>
              )
            })}

            {/* các bước */}
            {STEPS.map((step, i) => {
              const y = rowY(i)
              const st = stateOf(step.id)
              const failed = step.id === scenario.failAt && reached.includes(step.id)
              const color = failed ? theme.palette.error.main : actorColor[step.from]
              const off = st === 'dimmed'
              const lit = st === 'done' || st === 'current'
              const x1 = COL_X[step.from]
              const x2 = COL_X[step.to]
              const self = step.kind === 'self'

              return (
                <g key={step.id} style={{ cursor: 'pointer' }} onClick={() => clickRow(step.id)}>
                  <rect x={0} y={y - ROW_H / 2} width={VB_W} height={ROW_H} fill="transparent" />
                  <g opacity={off ? 0.3 : st === 'pending' ? 0.3 : 1} style={{ transition: 'opacity 250ms' }}>
                    <circle cx={20} cy={y} r={8.5} fill={lit ? color : alpha(color, 0.14)} />
                    <text x={20} y={y + 3.5} textAnchor="middle" fontSize={10} fontWeight={800} fill={lit ? '#fff' : color}>{i + 1}</text>

                    <path
                      d={arrowPath(step, y)}
                      fill="none"
                      stroke={off ? theme.palette.divider : color}
                      strokeWidth={st === 'current' ? 2.75 : 1.75}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray={step.kind === 'reply' ? '5 4' : undefined}
                      markerEnd={`url(#${uid}-a-${off ? 'off' : failed ? 'fail' : step.from})`}
                    />
                    <text
                      x={self ? x1 + 36 : (x1 + x2) / 2}
                      y={self ? y + 4 : y - 5}
                      textAnchor={self ? 'start' : 'middle'}
                      fontSize={11}
                      fontWeight={st === 'current' ? 800 : 600}
                      fill={off ? theme.palette.text.disabled : theme.palette.text.primary}
                      stroke={theme.palette.background.paper}
                      strokeWidth={4}
                      paintOrder="stroke"
                    >
                      {c.steps[step.id].label}
                    </text>
                  </g>

                  {failed && (
                    <g transform={`translate(${x2}, ${y})`}>
                      <circle r={8.5} fill={theme.palette.error.main} stroke="#fff" strokeWidth={2} />
                      <text y={4} textAnchor="middle" fontSize={11} fontWeight={900} fill="#fff">✕</text>
                    </g>
                  )}
                </g>
              )
            })}

            {currentId && !reduceMotion && (() => {
              const step = STEPS[STEP_INDEX[currentId]]
              const carry = scenario.noCarry?.includes(currentId) ? undefined : step.carry
              return (
                <Mover
                  key={`${scenarioId}-${progress}`}
                  d={arrowPath(step, rowY(STEP_INDEX[currentId]))}
                  color={step.id === scenario.failAt ? theme.palette.error.main : actorColor[step.from]}
                  label={carry}
                />
              )
            })()}
          </Box>
        </Paper>

        {/* panel bên phải */}
        <Paper elevation={0} sx={{ ...cardSx, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {/* điều khiển — cố định trên cùng */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, px: 1, py: 0.75, borderBottom: 1, borderColor: 'divider' }}>
            <Button
              size="small"
              variant="contained"
              startIcon={finished ? <ReplayRoundedIcon /> : playing ? <PauseRoundedIcon /> : <PlayArrowRoundedIcon />}
              onClick={togglePlay}
              sx={{ textTransform: 'none', minWidth: 92, py: 0.25 }}
            >
              {finished ? c.replay : playing ? c.pause : c.play}
            </Button>
            <IconButton size="small" aria-label={c.prev} title={c.prev} disabled={progress <= 1} onClick={() => goTo(progress - 1)}>
              <ChevronLeftRoundedIcon fontSize="small" />
            </IconButton>
            <IconButton size="small" aria-label={c.next} title={c.next} disabled={finished} onClick={() => goTo(progress + 1)}>
              <ChevronRightRoundedIcon fontSize="small" />
            </IconButton>
            <Box sx={{ display: 'flex', gap: '3px', flex: 1, minWidth: 40, ml: 0.5 }}>
              {scenario.path.map((id, i) => (
                <Box
                  key={id}
                  onClick={() => goTo(i + 1)}
                  title={c.steps[id].title}
                  sx={{
                    flex: 1,
                    height: 5,
                    borderRadius: 999,
                    cursor: 'pointer',
                    bgcolor: i < progress ? (id === scenario.failAt ? 'error.main' : actorColor[STEPS[STEP_INDEX[id]].from]) : 'action.selected',
                    transition: 'background-color 250ms',
                  }}
                />
              ))}
            </Box>
            <Typography sx={{ fontSize: 11.5, fontWeight: 700, color: 'text.secondary', minWidth: 32, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
              {progress}/{total}
            </Typography>
          </Box>

          {/* giải thích bước */}
          <Box key={`${scenarioId}-${focus ?? 'idle'}`} sx={{ px: 1.5, py: 1.25, borderLeft: 3, borderColor: focusColor, animation: `${fadeIn} 220ms ease-out`, flex: 1 }}>
            {focusStep && focus ? (
              <>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap', mb: 0.5 }}>
                  <Typography sx={{ fontSize: 11.5, fontWeight: 800, color: focusColor, mr: 0.25 }}>
                    {c.step} {STEP_INDEX[focus] + 1}
                  </Typography>
                  <ActorTag actor={focusStep.from} name={c.actors[focusStep.from].name} />
                  {focusStep.kind !== 'self' && (
                    <>
                      <Box component="span" sx={{ color: 'text.secondary', fontSize: 11 }}>→</Box>
                      <ActorTag actor={focusStep.to} name={c.actors[focusStep.to].name} />
                    </>
                  )}
                </Box>
                <Typography sx={{ fontSize: 15, fontWeight: 800, lineHeight: 1.3, mb: 0.5 }}>{c.steps[focus].title}</Typography>
                <Typography component="div" sx={{ fontSize: 13, lineHeight: 1.6, color: 'text.secondary' }}>{c.steps[focus].body}</Typography>
                {(focusNote || !focusInPath) && (
                  <Box sx={{ mt: 1, px: 1, py: 0.75, borderRadius: 1, bgcolor: focusInPath ? alpha(focusColor, 0.1) : 'action.hover' }}>
                    <Typography sx={{ fontSize: 11, fontWeight: 700, color: 'text.secondary' }}>{c.forScenario}: “{scenario.label}”</Typography>
                    <Typography component="div" sx={{ fontSize: 13, fontWeight: 600, lineHeight: 1.5 }}>{focusInPath ? focusNote : c.notInPath}</Typography>
                  </Box>
                )}
              </>
            ) : (
              <>
                <Typography sx={{ fontSize: 15, fontWeight: 800, lineHeight: 1.35, mb: 0.75 }}>{c.idleTitle}</Typography>
                <Box component="ul" sx={{ m: 0, pl: 2, fontSize: 12.5, lineHeight: 1.7, color: 'text.secondary' }}>
                  {c.legend.map((line) => <li key={line}>{line}</li>)}
                </Box>
              </>
            )}
          </Box>

          {/* trạng thái đang xảy ra */}
          <Box sx={{ px: 1.5, py: 1, borderTop: 1, borderColor: 'divider', bgcolor: 'action.hover', display: 'flex', flexDirection: 'column', gap: 0.875 }}>
            <Box>
              <SideLabel>{c.urlBar}</SideLabel>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, px: 1, py: 0.5, borderRadius: 999, bgcolor: 'background.paper', border: 1, borderColor: 'divider', minWidth: 0 }}>
                <Box sx={{ display: 'flex', gap: '3px', flexShrink: 0 }}>
                  {['#F87171', '#FBBF24', '#34D399'].map((dot) => <Box key={dot} sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: dot }} />)}
                </Box>
                <Box key={url ?? 'none'} sx={{ fontFamily: codeFontFamily, fontSize: 11, minWidth: 0, overflowWrap: 'anywhere', animation: `${fadeIn} 220ms ease-out`, color: url ? 'text.primary' : 'text.disabled' }}>
                  {url === null ? c.urlNone : url.includes('?sso_ticket=') ? (
                    <>
                      {url.split('?sso_ticket=')[0]}
                      <Box component="span" sx={{ px: 0.3, borderRadius: 0.5, fontWeight: 800, color: actorColor.db, bgcolor: alpha(actorColor.db, 0.16) }}>
                        ?sso_ticket={url.split('?sso_ticket=')[1]}
                      </Box>
                    </>
                  ) : url}
                </Box>
              </Box>
            </Box>

            <Box>
              <SideLabel>F2Database</SideLabel>
              <DbLine name="SsoTicket" detail="TicketHash (SHA-256)" state={c.ticketState[ticket]} color={ticketColor} empty={ticket === 'none'} stamp={ticket === 'used' || ticket === 'rejected'} reduceMotion={reduceMotion} />
              <DbLine name="Session" detail="backlog · TokenHash" state={c.sessionState[session]} color={actorColor.bbe} empty={session === 'none'} stamp={session === 'created'} reduceMotion={reduceMotion} />
            </Box>

            {finished && (
              <Box key={scenarioId} sx={{ animation: `${fadeIn} 250ms ease-out` }}>
                <SideLabel>{c.result}</SideLabel>
                <Pill color={outcomeColor[scenario.outcome]} icon={OUTCOME_ICON[scenario.outcome]}>{scenario.status}</Pill>
                <Typography component="div" sx={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.5, mt: 0.5 }}>{scenario.message}</Typography>
              </Box>
            )}
          </Box>
        </Paper>
      </Box>
    </Box>
  )
}

interface DbLineProps {
  name: string
  detail: string
  state: string
  color: string
  empty: boolean
  stamp: boolean
  reduceMotion: boolean
}

// 1 dòng bảng DB: tên · mô tả ngắn · trạng thái (đổi trạng thái thì "đóng dấu")
function DbLine({ name, detail, state, color, empty, stamp, reduceMotion }: DbLineProps) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, py: 0.375, minWidth: 0 }}>
      <Box sx={{ width: 6, height: 6, borderRadius: '50%', flexShrink: 0, bgcolor: empty ? 'action.disabled' : color }} />
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Box component="span" sx={{ fontFamily: codeFontFamily, fontSize: 11.5, fontWeight: 700, color: empty ? 'text.disabled' : 'text.primary' }}>{name}</Box>
        <Box component="span" sx={{ fontSize: 10.5, color: 'text.disabled', ml: 0.5 }}>{detail}</Box>
      </Box>
      <Box
        key={state}
        component="span"
        sx={{
          flexShrink: 0,
          px: 0.75,
          borderRadius: 0.75,
          fontSize: 11,
          fontWeight: 800,
          lineHeight: '18px',
          whiteSpace: 'nowrap',
          color: empty ? 'text.disabled' : color,
          border: 1,
          borderStyle: empty ? 'dashed' : 'solid',
          borderColor: empty ? 'divider' : alpha(color, 0.5),
          bgcolor: empty ? 'transparent' : alpha(color, 0.1),
          animation: stamp && !reduceMotion ? `${popIn} 380ms ease-out` : 'none',
        }}
      >
        {state}
      </Box>
    </Box>
  )
}
