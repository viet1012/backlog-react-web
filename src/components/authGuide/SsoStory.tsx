import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded'
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded'
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded'
import ConfirmationNumberRoundedIcon from '@mui/icons-material/ConfirmationNumberRounded'
import DashboardRoundedIcon from '@mui/icons-material/DashboardRounded'
import EditRoundedIcon from '@mui/icons-material/EditRounded'
import HelpOutlineRoundedIcon from '@mui/icons-material/HelpOutlineRounded'
import HourglassTopRoundedIcon from '@mui/icons-material/HourglassTopRounded'
import LinkRoundedIcon from '@mui/icons-material/LinkRounded'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded'
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded'
import PauseRoundedIcon from '@mui/icons-material/PauseRounded'
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined'
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded'
import ReplayRoundedIcon from '@mui/icons-material/ReplayRounded'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import TimerOutlinedIcon from '@mui/icons-material/TimerOutlined'
import TouchAppRoundedIcon from '@mui/icons-material/TouchAppRounded'
import ViewListRoundedIcon from '@mui/icons-material/ViewListRounded'
import { Box, Button, ButtonBase, IconButton, Typography, useMediaQuery, useTheme } from '@mui/material'
import { alpha, keyframes } from '@mui/material/styles'
import { useEffect, useState, type ReactNode } from 'react'

import { useI18n } from '../../i18n/useI18n'
import { useAuth } from '../auth/useAuth'
import { codeFontFamily } from '../machineLocator/machineLocatorColors'

/*
 * "Hiểu nhanh" SSO cho mọi người: 2 app + 1 tấm vé + 1 cuốn SỔ CHUNG.
 * Ý chính: vé KHÔNG chứa MSNV — chỉ là dãy ký tự ngẫu nhiên. dev_manager_be ghi "vé này = MSNV …" vào
 * bảng F2_ProductionControl_SsoTicket (sổ chung); backlog-be đem vé tra sổ để biết MSNV.
 *
 * 2 cách vào (chọn ở trên sân khấu):
 *  - click : bấm card trên dashboard → dashboard xin vé → tab mới mang vé sang backlog.
 *  - direct: mở thẳng backlog (bookmark / gõ địa chỉ) khi chưa có phiên → backlog-web chuyển sang
 *            <dashboard>/sso.html?return=… → sso.html xin vé { returnUrl } → quay về kèm vé.
 *            Code: backlog-web services/ssoRedirect.ts, web_stack web/sso.html, dev_manager_be SsoController.
 * Mỗi bước có lời thường + 1 dòng "Kỹ thuật". Sơ đồ đầy đủ (14 bước) ở SsoFlowPlayer.
 */

type Route = 'click' | 'direct'
type Tone = 'dash' | 'ticket' | 'backlog'
type LedgerState = 'empty' | 'write' | 'fresh' | 'read' | 'used'

const STAGE_MS = 3600
const TICKET_CODE = 'k3J9xQv7…'

/** Hình ảnh của 1 bước trên sân khấu */
interface Frame {
  tone: Tone
  dashActive: boolean
  backlogActive: boolean
  /** Vị trí vé trên đường nối (% từ trái); null = chưa có vé */
  ticket: null | { left: number; used?: boolean; pop?: boolean }
  /** Chữ chạy trên đường nối (chiều + màu) */
  path: null | { label: string; dir: 'right' | 'left'; kind: 'ticket' | 'ask' }
  ledger: LedgerState
  backlog: { s: string; t: 'ok' | 'wait' | 'off' }
  dashBadge: null | { label: string; kind: 'click' | 'check' }
}

interface Stage {
  title: string
  body: ReactNode
  tech: string
  frame: Frame
}

interface RouteContent {
  tab: string
  tabSub: string
  stages: Stage[]
  /** Ghi chú dưới sân khấu (tình huống không trơn tru) */
  footnote: ReactNode
}

function content(en: boolean, emp: string) {
  const Emp = () => <Box component="b" sx={{ fontFamily: codeFontFamily }}>{emp}</Box>
  const Tk = () => <Box component="b" sx={{ fontFamily: codeFontFamily }}>{TICKET_CODE}</Box>

  const t = en
    ? {
        notSignedIn: 'Does not know you yet',
        asking: 'Asking the Dashboard…',
        checking: 'Looking up the ledger…',
        ownSession: `Signed in: ${emp}`,
        click: 'click card',
        check: `you: ${emp} ✓`,
        newTab: 'new tab →',
        ask: '← ask the Dashboard',
        back: 'back to Backlog →',
      }
    : {
        notSignedIn: 'Chưa biết bạn là ai',
        asking: 'Đang hỏi Dashboard…',
        checking: 'Đang tra sổ…',
        ownSession: `Đã đăng nhập: ${emp}`,
        click: 'bấm card',
        check: `bạn: ${emp} ✓`,
        newTab: 'tab mới →',
        ask: '← hỏi Dashboard',
        back: 'quay về Backlog →',
      }

  // Khung hình dùng chung cho 2 cách (từ lúc có vé trở đi)
  const off = { s: t.notSignedIn, t: 'off' as const }
  const wait = (s: string) => ({ s, t: 'wait' as const })
  const lookUp: Frame = { tone: 'backlog', dashActive: false, backlogActive: true, ticket: { left: 94 }, path: null, ledger: 'read', backlog: wait(t.checking), dashBadge: null }
  const signedIn: Frame = { tone: 'backlog', dashActive: false, backlogActive: true, ticket: { left: 94, used: true }, path: null, ledger: 'used', backlog: { s: t.ownSession, t: 'ok' }, dashBadge: null }

  const routes: Record<Route, RouteContent> = en
    ? {
        click: {
          tab: 'Click a card on the Dashboard',
          tabSub: 'the usual way',
          footnote: <>Click and still get the login page? The Dashboard shows the reason at the bottom of the screen (e.g. your Dashboard session ended, or SSO is off for that site). Each click makes a <b>new</b> ticket, so the 60 s limit is never the cause.</>,
          stages: [
            { title: 'You are on the Dashboard', body: <>The Dashboard knows who you are because you signed in there: <Emp />.</>, tech: 'Every dashboard request carries its token → dev_manager_be finds your EmpCode in F2_ProductionControl_Session.', frame: { tone: 'dash', dashActive: true, backlogActive: false, ticket: null, path: null, ledger: 'empty', backlog: off, dashBadge: null } },
            { title: 'Click Backlog → the Dashboard makes a ticket and writes it in the ledger', body: <>Ticket <Tk /> is just random characters. The ledger gets one line: <b>ticket <Tk /> = employee <Emp />, valid 60 s, unused</b>.</>, tech: 'POST /api/auth/sso/ticket { websiteId } → 32 random bytes; INSERT SsoTicket(TicketHash = SHA-256, EmpCode, ExpiresAt = +60 s).', frame: { tone: 'dash', dashActive: true, backlogActive: false, ticket: { left: 6, pop: true }, path: null, ledger: 'write', backlog: off, dashBadge: { label: t.click, kind: 'click' } } },
            { title: 'A new tab carries the ticket to Backlog', body: <>Only the random string travels — your employee code and password never leave.</>, tech: 'URL ?sso_ticket=…; backlog-web removes it from the address bar on arrival, before drawing the page.', frame: { tone: 'ticket', dashActive: false, backlogActive: false, ticket: { left: 50 }, path: { label: t.newTab, dir: 'right', kind: 'ticket' }, ledger: 'fresh', backlog: off, dashBadge: null } },
            { title: 'Backlog looks the ticket up in the ledger', body: <>No password needed: the line for <Tk /> says <b>employee <Emp /></b>, still valid, unused → Backlog knows it is you. The line is crossed out as used.</>, tech: 'POST /api/production-control/auth/sso/exchange → UPDATE … SET UsedAt OUTPUT INSERTED.EmpCode WHERE TicketHash = … AND UsedAt IS NULL AND not expired.', frame: lookUp },
            { title: 'Straight into Backlog — signed in', body: <>Backlog opens its own session for <Emp />. The menu still follows your Backlog permissions.</>, tech: 'New Session row (30 days from now), PCW permissions — same as a password login.', frame: signedIn },
          ],
        },
        direct: {
          tab: 'Open Backlog directly',
          tabSub: 'bookmark, typed address, a link',
          footnote: <>Not signed in to the Dashboard on this browser? You come straight back and see the normal Backlog login page — nothing breaks. Signed out of Backlog in a tab? That tab will not sign you in again by itself.</>,
          stages: [
            { title: 'You open Backlog directly', body: <>From a bookmark or a link. Backlog has no session for you yet (or it expired).</>, tech: 'backlog-web starts with no token, or GET /auth/me returns 401.', frame: { tone: 'backlog', dashActive: false, backlogActive: true, ticket: null, path: null, ledger: 'empty', backlog: off, dashBadge: null } },
            { title: 'Backlog asks the Dashboard: “do you know this person?”', body: <>The browser jumps to a tiny Dashboard page for a split second (“Signing in…”). The Dashboard app itself does not load.</>, tech: 'location.replace(<dashboard>/sso.html?return=<backlog url>). At most once per tab every 60 s, so it can never loop.', frame: { tone: 'ticket', dashActive: true, backlogActive: false, ticket: null, path: { label: t.ask, dir: 'left', kind: 'ask' }, ledger: 'empty', backlog: wait(t.asking), dashBadge: null } },
            { title: 'You are signed in there → the Dashboard writes a ticket in the ledger', body: <>Same ticket as when you click a card: <b>ticket <Tk /> = employee <Emp />, valid 60 s, unused</b>.</>, tech: 'sso.html reads the dashboard token → POST /api/auth/sso/ticket { returnUrl }; issued only if returnUrl is on a registered SSO site.', frame: { tone: 'dash', dashActive: true, backlogActive: false, ticket: { left: 6, pop: true }, path: null, ledger: 'write', backlog: wait(t.asking), dashBadge: { label: t.check, kind: 'check' } } },
            { title: 'Back to Backlog, carrying the ticket', body: <>You return to exactly the page you opened.</>, tech: 'location.replace(<backlog url>?sso_ticket=…); backlog-web removes it from the address bar on arrival.', frame: { tone: 'ticket', dashActive: false, backlogActive: false, ticket: { left: 50 }, path: { label: t.back, dir: 'right', kind: 'ticket' }, ledger: 'fresh', backlog: wait(t.asking), dashBadge: null } },
            { title: 'Backlog looks the ticket up in the ledger', body: <>Same as clicking a card: the line says <b>employee <Emp /></b> → it is you. The line is crossed out.</>, tech: 'POST …/auth/sso/exchange → UPDATE … SET UsedAt OUTPUT INSERTED.EmpCode … (one use only).', frame: lookUp },
            { title: 'Signed in — on the page you wanted', body: <>The whole trip takes about a second. You never typed a password.</>, tech: 'New Session row (30 days from now); the app renders only after the exchange, so the login page never flashes.', frame: signedIn },
          ],
        },
      }
    : {
        click: {
          tab: 'Bấm card trên Dashboard',
          tabSub: 'cách thường dùng',
          footnote: <>Bấm mà vẫn ra trang đăng nhập? Dashboard sẽ hiện lý do ở cuối màn hình (vd phiên Dashboard đã hết, hoặc site chưa bật SSO). Mỗi lần bấm là một vé <b>mới</b>, nên hạn 60 giây không bao giờ là nguyên nhân.</>,
          stages: [
            { title: 'Bạn đang ở Dashboard', body: <>Dashboard biết bạn là ai vì bạn đã đăng nhập ở đó: MSNV <Emp />.</>, tech: 'Mỗi request của dashboard kèm token → dev_manager_be tra F2_ProductionControl_Session ra EmpCode.', frame: { tone: 'dash', dashActive: true, backlogActive: false, ticket: null, path: null, ledger: 'empty', backlog: off, dashBadge: null } },
            { title: 'Bấm card Backlog → Dashboard tạo vé và ghi vào sổ chung', body: <>Vé <Tk /> chỉ là dãy ký tự ngẫu nhiên. Sổ chung có thêm 1 dòng: <b>vé <Tk /> = MSNV <Emp />, hạn 60 giây, chưa dùng</b>.</>, tech: 'POST /api/auth/sso/ticket { websiteId } → 32 byte ngẫu nhiên; INSERT SsoTicket(TicketHash = SHA-256, EmpCode, ExpiresAt = +60 giây).', frame: { tone: 'dash', dashActive: true, backlogActive: false, ticket: { left: 6, pop: true }, path: null, ledger: 'write', backlog: off, dashBadge: { label: t.click, kind: 'click' } } },
            { title: 'Tab mới mang vé sang Backlog', body: <>Chỉ dãy ký tự ngẫu nhiên đi qua — MSNV và mật khẩu của bạn không đi đâu cả.</>, tech: 'URL ?sso_ticket=…; backlog-web xoá khỏi thanh địa chỉ ngay khi tới, trước khi vẽ trang.', frame: { tone: 'ticket', dashActive: false, backlogActive: false, ticket: { left: 50 }, path: { label: t.newTab, dir: 'right', kind: 'ticket' }, ledger: 'fresh', backlog: off, dashBadge: null } },
            { title: 'Backlog đem vé đi tra sổ chung', body: <>Không cần mật khẩu: dòng của vé <Tk /> ghi <b>MSNV <Emp /></b>, còn hạn, chưa dùng → Backlog biết ngay đó là bạn. Dòng đó bị gạch: đã dùng.</>, tech: 'POST /api/production-control/auth/sso/exchange → UPDATE … SET UsedAt OUTPUT INSERTED.EmpCode WHERE TicketHash = … AND UsedAt IS NULL AND còn hạn.', frame: lookUp },
            { title: 'Vào thẳng Backlog — đã đăng nhập', body: <>Backlog mở phiên đăng nhập riêng cho <Emp />. Menu vẫn theo quyền của bạn trong Backlog.</>, tech: 'Tạo dòng Session mới (30 ngày kể từ lúc này), quyền PCW — như đăng nhập bằng mật khẩu.', frame: signedIn },
          ],
        },
        direct: {
          tab: 'Mở thẳng Backlog',
          tabSub: 'bookmark, gõ địa chỉ, link được gửi',
          footnote: <>Dashboard trên trình duyệt này chưa đăng nhập? Bạn được đưa về ngay và thấy trang đăng nhập Backlog như bình thường — không hỏng gì. Vừa bấm Đăng xuất ở 1 tab Backlog? Tab đó sẽ không tự đăng nhập lại.</>,
          stages: [
            { title: 'Bạn mở thẳng Backlog', body: <>Từ bookmark hoặc link. Backlog chưa có phiên của bạn (hoặc phiên đã hết hạn).</>, tech: 'backlog-web khởi động không có token, hoặc GET /auth/me trả 401.', frame: { tone: 'backlog', dashActive: false, backlogActive: true, ticket: null, path: null, ledger: 'empty', backlog: off, dashBadge: null } },
            { title: 'Backlog hỏi Dashboard: “anh có biết người này không?”', body: <>Trình duyệt chuyển rất nhanh sang 1 trang nhỏ của Dashboard (chớp chữ “Đang đăng nhập…”). Không phải mở cả app Dashboard.</>, tech: 'location.replace(<dashboard>/sso.html?return=<url backlog>). Mỗi tab tối đa 1 lần / 60 giây nên không bao giờ bị lặp.', frame: { tone: 'ticket', dashActive: true, backlogActive: false, ticket: null, path: { label: t.ask, dir: 'left', kind: 'ask' }, ledger: 'empty', backlog: wait(t.asking), dashBadge: null } },
            { title: 'Bạn đang đăng nhập ở đó → Dashboard ghi vé vào sổ', body: <>Đúng loại vé như khi bấm card: <b>vé <Tk /> = MSNV <Emp />, hạn 60 giây, chưa dùng</b>.</>, tech: 'sso.html đọc token dashboard → POST /api/auth/sso/ticket { returnUrl }; chỉ cấp khi returnUrl thuộc site đã bật SSO.', frame: { tone: 'dash', dashActive: true, backlogActive: false, ticket: { left: 6, pop: true }, path: null, ledger: 'write', backlog: wait(t.asking), dashBadge: { label: t.check, kind: 'check' } } },
            { title: 'Quay về Backlog, mang theo vé', body: <>Bạn trở lại đúng trang đã mở lúc đầu.</>, tech: 'location.replace(<url backlog>?sso_ticket=…); backlog-web xoá khỏi thanh địa chỉ ngay khi tới.', frame: { tone: 'ticket', dashActive: false, backlogActive: false, ticket: { left: 50 }, path: { label: t.back, dir: 'right', kind: 'ticket' }, ledger: 'fresh', backlog: wait(t.asking), dashBadge: null } },
            { title: 'Backlog đem vé đi tra sổ chung', body: <>Giống hệt khi bấm card: dòng của vé ghi <b>MSNV <Emp /></b> → đúng là bạn. Dòng bị gạch: đã dùng.</>, tech: 'POST …/auth/sso/exchange → UPDATE … SET UsedAt OUTPUT INSERTED.EmpCode … (chỉ dùng được 1 lần).', frame: lookUp },
            { title: 'Đã đăng nhập — đúng trang bạn cần', body: <>Cả chuyến đi mất khoảng 1 giây. Bạn không phải gõ mật khẩu.</>, tech: 'Tạo dòng Session mới (30 ngày kể từ lúc này); đổi vé xong mới vẽ trang nên không nháy trang đăng nhập.', frame: signedIn },
          ],
        },
      }

  const common = en
    ? {
        heading: 'How does Backlog know who you are without a password?',
        answer: <>The ticket does <b>not</b> contain your employee code — it is just a random string. The Dashboard writes <b>“this ticket = employee <Emp />”</b> into a <b>shared ledger</b> that both sides can read. Backlog simply looks the ticket up there.</>,
        analogy: 'Like a parking stub: the stub only has a number; the lot’s ledger knows which car it belongs to.',
        routeLabel: 'How do you get to Backlog?',
        dash: 'IT PRO Dashboard',
        backlog: 'Backlog',
        signedIn: 'Signed in',
        ticket: 'Ticket',
        ticketSub: 'no employee code inside',
        used: 'USED',
        ledger: 'Shared ledger',
        ledgerSub: 'F2Database · table SsoTicket',
        ledgerEmpty: 'empty',
        colTicket: 'Ticket',
        colEmp: 'Employee',
        colState: 'Status',
        stateFresh: 'valid 60 s · unused',
        stateUsed: 'used',
        dashWrites: 'Dashboard writes',
        backlogReads: 'Backlog looks up',
        tech: 'Technical',
        play: 'Replay',
        pause: 'Pause',
        start: 'Play',
        prev: 'Previous step',
        next: 'Next step',
        sessionTitle: 'When do I have to sign in again?',
        sessionHint: 'Each app keeps its own sign-in (session). The ticket is only the hand-over between them.',
        sessions: [
          { icon: <DashboardRoundedIcon />, title: 'Dashboard', body: <>Stays signed in while you use it. Expires after <b>30 days without use</b> — every visit pushes that back.</> },
          { icon: <ViewListRoundedIcon />, title: 'Backlog', body: <>Valid <b>30 days from sign-in</b>, even if used daily. When it ends, Backlog quietly gets a new one through the Dashboard (if you are signed in there).</> },
          { icon: <LogoutRoundedIcon />, title: 'Signing out', body: <>Sign out of one app → the other stays signed in. To leave completely, sign out of <b>both</b> (otherwise a new Backlog tab signs you in again via the Dashboard).</> },
        ],
        trustTitle: 'Why can Backlog trust the ledger?',
        trust: [
          { icon: <EditRoundedIcon />, title: 'Only the Dashboard writes', body: 'And only after checking you are signed in there.' },
          { icon: <LockOutlinedIcon />, title: 'Unguessable ticket', body: '256 random bits — nobody can invent a ticket for someone else.' },
          { icon: <TimerOutlinedIcon />, title: '60 seconds, once', body: 'Crossed out at first use — an old or copied link gets nobody in.' },
          { icon: <PlaceOutlinedIcon />, title: 'Only to registered sites', body: 'Tickets are sent back only to an address IT has registered with SSO on.' },
        ],
        faqTitle: 'Common questions',
        faq: [
          { q: 'Clicked a card but got the login page?', a: 'Read the message the Dashboard shows at the bottom. Usually your Dashboard session ended (sign in to the Dashboard again) or SSO is not enabled for that site (tell IT). Sign in normally meanwhile — that always works.' },
          { q: 'Opened Backlog directly and got the login page?', a: 'The Dashboard on this browser is not signed in, or this tab already tried in the last minute. Sign in to the Dashboard, then open Backlog in a new tab.' },
          { q: 'Signed in to Backlog but menus are missing?', a: 'The ledger only says who you are; it grants nothing. Missing menus mean Backlog permissions — ask an admin.' },
        ],
      }
    : {
        heading: 'Vì sao Backlog biết bạn là ai mà không cần mật khẩu?',
        answer: <>Tấm vé <b>không</b> ghi MSNV — nó chỉ là một dãy ký tự ngẫu nhiên. Dashboard ghi <b>“vé này = MSNV <Emp />”</b> vào một <b>cuốn sổ chung</b> mà cả hai bên cùng đọc được. Backlog chỉ việc đem vé đi tra sổ.</>,
        analogy: 'Giống phiếu gửi xe: phiếu chỉ có con số, sổ của bãi xe mới biết số đó là xe nào.',
        routeLabel: 'Bạn vào Backlog bằng cách nào?',
        dash: 'IT PRO Dashboard',
        backlog: 'Backlog',
        signedIn: 'Đã đăng nhập',
        ticket: 'Vé',
        ticketSub: 'không ghi MSNV',
        used: 'ĐÃ DÙNG',
        ledger: 'Sổ chung',
        ledgerSub: 'F2Database · bảng SsoTicket',
        ledgerEmpty: 'trống',
        colTicket: 'Vé',
        colEmp: 'MSNV',
        colState: 'Trạng thái',
        stateFresh: 'còn 60 giây · chưa dùng',
        stateUsed: 'đã dùng',
        dashWrites: 'Dashboard ghi',
        backlogReads: 'Backlog tra',
        tech: 'Kỹ thuật',
        play: 'Xem lại',
        pause: 'Dừng',
        start: 'Chạy',
        prev: 'Bước trước',
        next: 'Bước tiếp',
        sessionTitle: 'Khi nào phải đăng nhập lại?',
        sessionHint: 'Mỗi app giữ phiên đăng nhập riêng. Tấm vé chỉ là bước bàn giao giữa hai bên.',
        sessions: [
          { icon: <DashboardRoundedIcon />, title: 'Dashboard', body: <>Còn dùng là còn đăng nhập. Chỉ hết khi <b>30 ngày không dùng</b> — mỗi lần vào lại được tính lại từ đầu.</> },
          { icon: <ViewListRoundedIcon />, title: 'Backlog', body: <>Có hạn <b>30 ngày kể từ lúc đăng nhập</b>, dù dùng hằng ngày. Hết hạn thì Backlog tự lấy phiên mới qua Dashboard (nếu Dashboard đang đăng nhập).</> },
          { icon: <LogoutRoundedIcon />, title: 'Đăng xuất', body: <>Đăng xuất 1 app thì app kia vẫn đăng nhập. Muốn thoát hẳn thì đăng xuất <b>cả hai</b> (không thì mở tab Backlog mới sẽ lại tự vào qua Dashboard).</> },
        ],
        trustTitle: 'Vì sao Backlog tin được cuốn sổ?',
        trust: [
          { icon: <EditRoundedIcon />, title: 'Chỉ Dashboard được ghi', body: 'Và chỉ ghi sau khi đã kiểm tra bạn đang đăng nhập Dashboard.' },
          { icon: <LockOutlinedIcon />, title: 'Vé không đoán được', body: 'Ngẫu nhiên 256 bit — không ai tự bịa ra vé của người khác.' },
          { icon: <TimerOutlinedIcon />, title: '60 giây, 1 lần', body: 'Dùng lần đầu là dòng bị gạch — link cũ hay link chép lại đều vô dụng.' },
          { icon: <PlaceOutlinedIcon />, title: 'Chỉ gửi về site đã đăng ký', body: 'Vé chỉ được gửi về địa chỉ IT đã đăng ký và bật SSO.' },
        ],
        faqTitle: 'Câu hỏi hay gặp',
        faq: [
          { q: 'Bấm card mà vẫn ra trang đăng nhập?', a: 'Xem thông báo Dashboard hiện ở cuối màn hình. Thường là phiên Dashboard đã hết (đăng nhập lại Dashboard) hoặc site chưa bật SSO (báo IT). Trong lúc đó cứ đăng nhập bình thường — cách này luôn dùng được.' },
          { q: 'Mở thẳng Backlog mà vẫn ra trang đăng nhập?', a: 'Dashboard trên trình duyệt này chưa đăng nhập, hoặc tab này vừa thử trong 1 phút trước. Đăng nhập Dashboard rồi mở Backlog ở tab mới.' },
          { q: 'Vào được Backlog nhưng thiếu menu?', a: 'Sổ chỉ cho biết bạn là ai, không cấp thêm quyền. Thiếu menu là do quyền trong Backlog — nhờ admin cấp.' },
        ],
      }

  return { ...common, routes }
}

const popIn = keyframes`
  0% { opacity: 0; transform: translate(-50%, -50%) scale(0.4); }
  70% { opacity: 1; transform: translate(-50%, -50%) scale(1.08); }
  100% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
`

const rowIn = keyframes`
  0% { opacity: 0; transform: translateY(-6px); }
  100% { opacity: 1; transform: none; }
`

const stampIn = keyframes`
  0% { opacity: 0; transform: rotate(-12deg) scale(1.8); }
  100% { opacity: 1; transform: rotate(-12deg) scale(1); }
`

const pulseRing = keyframes`
  0% { box-shadow: 0 0 0 0 var(--ring); }
  70% { box-shadow: 0 0 0 10px transparent; }
  100% { box-shadow: 0 0 0 0 transparent; }
`

const dashMoveRight = keyframes`
  to { background-position: 24px 0; }
`

const dashMoveLeft = keyframes`
  to { background-position: -24px 0; }
`

const fadeUp = keyframes`
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: none; }
`

// Ô app (Dashboard / Backlog) với trạng thái đăng nhập
function AppBox({ icon, name, status, tone, color, active, children }: {
  icon: ReactNode
  name: string
  status: string
  tone: 'ok' | 'wait' | 'off'
  color: string
  active: boolean
  children?: ReactNode
}) {
  const theme = useTheme()
  const dark = theme.palette.mode === 'dark'
  const toneColor = tone === 'ok' ? theme.palette.success.main : tone === 'wait' ? theme.palette.warning.main : theme.palette.text.disabled

  return (
    <Box
      sx={{
        '--ring': alpha(color, 0.45),
        position: 'relative',
        p: 1.25,
        borderRadius: 2.5,
        border: 2,
        borderColor: active ? color : alpha(color, 0.3),
        bgcolor: alpha(color, dark ? 0.12 : 0.05),
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 0.5,
        textAlign: 'center',
        transition: 'border-color 300ms',
        animation: active ? `${pulseRing} 1.6s ease-out infinite` : 'none',
      }}
    >
      <Box sx={{ width: 42, height: 42, borderRadius: 2, display: 'grid', placeItems: 'center', color: '#fff', bgcolor: color, '& svg': { fontSize: 24 } }}>
        {icon}
      </Box>
      <Typography sx={{ fontSize: 14.5, fontWeight: 800, lineHeight: 1.2 }}>{name}</Typography>
      <Box
        key={status}
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 0.5,
          px: 1,
          borderRadius: 999,
          fontSize: 12,
          fontWeight: 700,
          lineHeight: '22px',
          color: toneColor,
          bgcolor: alpha(toneColor, 0.12),
          animation: `${fadeUp} 300ms ease-out`,
          '& svg': { fontSize: 15 },
        }}
      >
        {tone === 'ok' ? <CheckCircleRoundedIcon /> : tone === 'wait' ? <HourglassTopRoundedIcon /> : null}
        {status}
      </Box>
      {children}
    </Box>
  )
}

// Chọn cách vào Backlog
function RoutePicker({ value, onChange, label, routes }: {
  value: Route
  onChange: (r: Route) => void
  label: string
  routes: Record<Route, RouteContent>
}) {
  const theme = useTheme()
  const dark = theme.palette.mode === 'dark'
  const items: { id: Route; icon: ReactNode; color: string }[] = [
    { id: 'click', icon: <TouchAppRoundedIcon />, color: theme.palette.primary.main },
    { id: 'direct', icon: <LinkRoundedIcon />, color: theme.palette.success.main },
  ]

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 1.5 }}>
      <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: 'text.secondary' }}>{label}</Typography>
      <Box role="tablist" aria-label={label} sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
        {items.map((it, i) => {
          const active = it.id === value
          return (
            <ButtonBase
              key={it.id}
              role="tab"
              aria-selected={active}
              onClick={() => onChange(it.id)}
              sx={{
                gap: 0.75,
                px: 1.25,
                py: 0.5,
                borderRadius: 2,
                border: 1.5,
                textAlign: 'left',
                borderColor: active ? it.color : 'divider',
                bgcolor: active ? alpha(it.color, dark ? 0.16 : 0.08) : 'background.paper',
                transition: 'border-color 150ms, background-color 150ms',
                '&:hover': { borderColor: it.color },
              }}
            >
              <Box sx={{ width: 22, height: 22, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 800, color: active ? '#fff' : it.color, bgcolor: active ? it.color : alpha(it.color, 0.14) }}>
                {i + 1}
              </Box>
              <Box sx={{ display: 'flex', color: active ? it.color : 'text.secondary', '& svg': { fontSize: 18 } }}>{it.icon}</Box>
              <Box>
                <Typography sx={{ fontSize: 13, fontWeight: 800, lineHeight: 1.25, color: active ? 'text.primary' : 'text.secondary' }}>{routes[it.id].tab}</Typography>
                <Typography sx={{ fontSize: 11, color: active ? it.color : 'text.disabled', fontWeight: 600, lineHeight: 1.3 }}>{routes[it.id].tabSub}</Typography>
              </Box>
            </ButtonBase>
          )
        })}
      </Box>
    </Box>
  )
}

export function SsoStory() {
  const { language } = useI18n()
  const { user } = useAuth()
  const emp = user?.employeeId || '12345'
  const c = content(language === 'en', emp)
  const theme = useTheme()
  const dark = theme.palette.mode === 'dark'
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')

  const [route, setRoute] = useState<Route>('click')
  const [stage, setStage] = useState(0)
  const [playing, setPlaying] = useState(!reduceMotion)

  const stages = c.routes[route].stages
  const total = stages.length
  const last = stage === total - 1

  useEffect(() => {
    if (!playing || last) return
    const timer = window.setTimeout(() => {
      const next = stage + 1
      setStage(next)
      if (next === total - 1) setPlaying(false)
    }, STAGE_MS)
    return () => window.clearTimeout(timer)
  }, [playing, stage, last, total])

  function pickRoute(next: Route) {
    setRoute(next)
    setStage(0)
    setPlaying(!reduceMotion)
  }

  function goTo(next: number) {
    setPlaying(false)
    setStage(Math.min(Math.max(next, 0), total - 1))
  }

  function togglePlay() {
    if (last) {
      setStage(0)
      setPlaying(true)
      return
    }
    setPlaying((p) => !p)
  }

  const dashColor = theme.palette.primary.main
  const backlogColor = theme.palette.success.main
  const ticketColor = dark ? '#FBBF24' : '#D97706'
  const ledgerColor = theme.palette.secondary.main
  const toneColor: Record<Tone, string> = { dash: dashColor, ticket: ticketColor, backlog: backlogColor }

  const text = stages[stage]
  const f = text.frame
  const pathColor = f.path?.kind === 'ask' ? backlogColor : ticketColor
  const lineLit = f.path !== null || f.ticket !== null
  const ledgerAction = f.ledger === 'write' ? { label: c.dashWrites, icon: <EditRoundedIcon />, color: dashColor, side: 'left' as const }
    : f.ledger === 'read' ? { label: c.backlogReads, icon: <SearchRoundedIcon />, color: backlogColor, side: 'right' as const }
      : null

  return (
    <Box component="section" sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      {/* Câu trả lời ngắn */}
      <Box sx={{ p: 1.5, borderRadius: 2, borderLeft: 4, borderColor: ledgerColor, bgcolor: alpha(ledgerColor, dark ? 0.12 : 0.05) }}>
        <Typography component="h2" sx={{ fontSize: 17, fontWeight: 800, letterSpacing: '-0.01em', lineHeight: 1.35 }}>{c.heading}</Typography>
        <Typography component="div" sx={{ fontSize: 14, lineHeight: 1.65, mt: 0.5 }}>{c.answer}</Typography>
        <Typography sx={{ fontSize: 12.5, color: 'text.secondary', mt: 0.5, fontStyle: 'italic' }}>{c.analogy}</Typography>
      </Box>

      {/* Sân khấu: Dashboard ⇄ Backlog, sổ chung ở giữa */}
      <Box sx={{ p: { xs: 1.5, md: 2 }, borderRadius: 3, border: 1, borderColor: 'divider', bgcolor: alpha(theme.palette.text.primary, dark ? 0.03 : 0.015) }}>
        <RoutePicker value={route} onChange={pickRoute} label={c.routeLabel} routes={c.routes} />

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: '190px minmax(80px, 1fr) 190px' }, alignItems: 'center', columnGap: { xs: 1, sm: 0 }, rowGap: 1.5 }}>
          <AppBox icon={<DashboardRoundedIcon />} name={c.dash} status={`${c.signedIn} · ${emp}`} tone="ok" color={dashColor} active={f.dashActive}>
            {f.dashBadge && (
              <Box key={f.dashBadge.label} sx={{ position: 'absolute', right: -8, bottom: -10, display: 'flex', alignItems: 'center', gap: 0.25, px: 0.75, borderRadius: 999, bgcolor: 'background.paper', border: 1, borderColor: dashColor, color: dashColor, fontSize: 11, fontWeight: 800, animation: `${fadeUp} 300ms ease-out`, '& svg': { fontSize: 16 } }}>
                {f.dashBadge.kind === 'click' ? <TouchAppRoundedIcon /> : <CheckCircleRoundedIcon />}
                {f.dashBadge.label}
              </Box>
            )}
          </AppBox>

          {/* đường nối 2 app: vé đi sang phải, lời hỏi đi sang trái */}
          <Box sx={{ position: 'relative', height: 84, mx: { sm: 1.5 }, gridColumn: { xs: '1 / -1', sm: 'auto' }, gridRow: { xs: 2, sm: 'auto' } }}>
            <Box
              sx={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: '50%',
                height: 4,
                mt: '-2px',
                borderRadius: 2,
                backgroundImage: `linear-gradient(90deg, ${alpha(pathColor, lineLit ? 0.7 : 0.25)} 50%, transparent 50%)`,
                backgroundSize: '12px 4px',
                animation: f.path && !reduceMotion ? `${f.path.dir === 'left' ? dashMoveLeft : dashMoveRight} 0.6s linear infinite` : 'none',
              }}
            />
            {f.path && (
              <Typography key={f.path.label} sx={{ position: 'absolute', left: '50%', top: 0, transform: 'translateX(-50%)', fontSize: 11.5, fontWeight: 800, color: pathColor, whiteSpace: 'nowrap', animation: `${fadeUp} 300ms ease-out` }}>
                {f.path.label}
              </Typography>
            )}
            {f.ticket && (
              <Box
                key={`${route}-ticket`}
                sx={{
                  position: 'absolute',
                  top: '50%',
                  left: `${f.ticket.left}%`,
                  transform: 'translate(-50%, -50%)',
                  transition: reduceMotion ? 'none' : 'left 900ms cubic-bezier(0.4, 0, 0.2, 1)',
                  animation: f.ticket.pop && !reduceMotion ? `${popIn} 450ms ease-out` : 'none',
                  zIndex: 1,
                }}
              >
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 0.75,
                    pl: 0.75,
                    pr: 1.25,
                    py: 0.5,
                    borderRadius: 1.5,
                    border: 2,
                    borderStyle: 'dashed',
                    borderColor: ticketColor,
                    bgcolor: 'background.paper',
                    boxShadow: `0 4px 14px ${alpha(ticketColor, 0.3)}`,
                    opacity: f.ticket.used ? 0.55 : 1,
                    transition: 'opacity 300ms',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <ConfirmationNumberRoundedIcon sx={{ color: ticketColor, fontSize: 24 }} />
                  <Box>
                    <Typography sx={{ fontSize: 12.5, fontWeight: 800, lineHeight: 1.15 }}>
                      {c.ticket} <Box component="span" sx={{ fontFamily: codeFontFamily }}>{TICKET_CODE}</Box>
                    </Typography>
                    <Typography sx={{ fontSize: 10.5, fontWeight: 700, color: ticketColor, lineHeight: 1.2 }}>{c.ticketSub}</Typography>
                  </Box>
                </Box>
                {f.ticket.used && (
                  <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none' }}>
                    <Box sx={{ px: 0.75, border: 2, borderColor: 'error.main', borderRadius: 1, color: 'error.main', fontSize: 13, fontWeight: 900, letterSpacing: '0.08em', bgcolor: alpha(theme.palette.background.paper, 0.85), animation: reduceMotion ? 'none' : `${stampIn} 350ms ease-out`, transform: 'rotate(-12deg)' }}>
                      {c.used}
                    </Box>
                  </Box>
                )}
              </Box>
            )}
          </Box>

          <AppBox icon={<ViewListRoundedIcon />} name={c.backlog} status={f.backlog.s} tone={f.backlog.t} color={backlogColor} active={f.backlogActive} />
        </Box>

        {/* Sổ chung */}
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 1.5 }}>
          <Box
            sx={{
              position: 'relative',
              width: '100%',
              maxWidth: 560,
              borderRadius: 2,
              border: 2,
              borderColor: ledgerAction ? ledgerAction.color : alpha(ledgerColor, 0.4),
              bgcolor: 'background.paper',
              transition: 'border-color 300ms',
              overflow: 'hidden',
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, px: 1.25, py: 0.625, bgcolor: alpha(ledgerColor, dark ? 0.16 : 0.08) }}>
              <MenuBookRoundedIcon sx={{ fontSize: 18, color: ledgerColor }} />
              <Typography sx={{ fontSize: 13.5, fontWeight: 800 }}>{c.ledger}</Typography>
              <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>{c.ledgerSub}</Typography>
              <Box sx={{ flex: 1 }} />
              {ledgerAction && (
                <Box
                  key={ledgerAction.label}
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.4,
                    px: 0.875,
                    borderRadius: 999,
                    fontSize: 11.5,
                    fontWeight: 800,
                    lineHeight: '20px',
                    color: '#fff',
                    bgcolor: ledgerAction.color,
                    animation: `${fadeUp} 300ms ease-out`,
                    '& svg': { fontSize: 14 },
                  }}
                >
                  {ledgerAction.side === 'left' && '← '}
                  {ledgerAction.icon}
                  {ledgerAction.label}
                  {ledgerAction.side === 'right' && ' →'}
                </Box>
              )}
            </Box>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1.1fr 0.9fr 1.3fr', px: 1.25, py: 0.5, fontSize: 11, fontWeight: 700, color: 'text.secondary', borderBottom: 1, borderColor: 'divider' }}>
              <span>{c.colTicket}</span>
              <span>{c.colEmp}</span>
              <span>{c.colState}</span>
            </Box>
            <Box sx={{ minHeight: 36, display: 'flex', alignItems: 'center' }}>
              {f.ledger === 'empty' ? (
                <Typography sx={{ px: 1.25, fontSize: 12, color: 'text.disabled', fontStyle: 'italic' }}>{c.ledgerEmpty}</Typography>
              ) : (
                <Box
                  sx={{
                    width: '100%',
                    display: 'grid',
                    gridTemplateColumns: '1.1fr 0.9fr 1.3fr',
                    alignItems: 'center',
                    px: 1.25,
                    py: 0.75,
                    fontSize: 12.5,
                    bgcolor: f.ledger === 'read' ? alpha(backlogColor, 0.1) : f.ledger === 'write' ? alpha(dashColor, 0.08) : 'transparent',
                    animation: f.ledger === 'write' && !reduceMotion ? `${rowIn} 400ms ease-out` : 'none',
                    transition: 'background-color 300ms',
                    textDecoration: f.ledger === 'used' ? 'line-through' : 'none',
                    color: f.ledger === 'used' ? 'text.disabled' : 'text.primary',
                  }}
                >
                  <Box sx={{ fontFamily: codeFontFamily, fontWeight: 700 }}>{TICKET_CODE}</Box>
                  <Box
                    sx={{
                      justifySelf: 'start',
                      fontFamily: codeFontFamily,
                      fontWeight: 800,
                      px: 0.5,
                      borderRadius: 0.75,
                      color: f.ledger === 'read' ? '#fff' : 'inherit',
                      bgcolor: f.ledger === 'read' ? backlogColor : 'transparent',
                      transition: 'background-color 300ms, color 300ms',
                    }}
                  >
                    {emp}
                  </Box>
                  <Box sx={{ fontWeight: 600, color: f.ledger === 'used' ? 'text.disabled' : 'success.main', textDecoration: 'none' }}>
                    {f.ledger === 'used' ? c.stateUsed : c.stateFresh}
                  </Box>
                </Box>
              )}
            </Box>
          </Box>
        </Box>

        {/* Lời kể của bước */}
        <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start', mt: 2 }}>
          <Box sx={{ width: 34, height: 34, flexShrink: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 15, fontWeight: 800, color: '#fff', bgcolor: toneColor[f.tone], transition: 'background-color 300ms' }}>
            {stage + 1}
          </Box>
          <Box key={`${route}-${stage}`} sx={{ flex: 1, minWidth: 0, minHeight: 84, animation: `${fadeUp} 300ms ease-out` }}>
            <Typography sx={{ fontSize: 17, fontWeight: 800, lineHeight: 1.35 }}>{text.title}</Typography>
            <Typography component="div" sx={{ fontSize: 14.5, lineHeight: 1.6, color: 'text.secondary', mt: 0.25 }}>{text.body}</Typography>
            <Typography sx={{ fontSize: 12, color: 'text.disabled', mt: 0.5, overflowWrap: 'anywhere' }}>
              <Box component="span" sx={{ fontWeight: 700 }}>{c.tech}: </Box>
              <Box component="span" sx={{ fontFamily: codeFontFamily, fontSize: 11.5 }}>{text.tech}</Box>
            </Typography>
          </Box>
        </Box>

        {/* Điều khiển */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mt: 1.25 }}>
          <Button
            size="small"
            variant="contained"
            startIcon={last ? <ReplayRoundedIcon /> : playing ? <PauseRoundedIcon /> : <PlayArrowRoundedIcon />}
            onClick={togglePlay}
            sx={{ textTransform: 'none', minWidth: 96 }}
          >
            {last ? c.play : playing ? c.pause : c.start}
          </Button>
          <IconButton size="small" aria-label={c.prev} title={c.prev} disabled={stage === 0} onClick={() => goTo(stage - 1)}>
            <ChevronLeftRoundedIcon />
          </IconButton>
          <IconButton size="small" aria-label={c.next} title={c.next} disabled={last} onClick={() => goTo(stage + 1)}>
            <ChevronRightRoundedIcon />
          </IconButton>
          <Box sx={{ display: 'flex', gap: 0.5, flex: 1, ml: 0.5 }}>
            {stages.map((s, i) => (
              <Box
                key={i}
                onClick={() => goTo(i)}
                title={s.title}
                sx={{
                  flex: 1,
                  height: 6,
                  borderRadius: 999,
                  cursor: 'pointer',
                  bgcolor: i <= stage ? toneColor[s.frame.tone] : 'action.selected',
                  transition: 'background-color 300ms',
                }}
              />
            ))}
          </Box>
        </Box>

        <Typography component="div" sx={{ fontSize: 12.5, color: 'text.secondary', lineHeight: 1.55, mt: 1.25, pt: 1, borderTop: 1, borderColor: 'divider' }}>
          {c.routes[route].footnote}
        </Typography>
      </Box>

      {/* Khi nào phải đăng nhập lại */}
      <Box>
        <Typography sx={{ fontSize: 14.5, fontWeight: 800 }}>{c.sessionTitle}</Typography>
        <Typography sx={{ fontSize: 12.5, color: 'text.secondary', mb: 0.75 }}>{c.sessionHint}</Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' }, gap: 1 }}>
          {c.sessions.map((s, i) => {
            const color = i === 0 ? dashColor : i === 1 ? backlogColor : theme.palette.error.main
            return (
              <Box key={s.title} sx={{ display: 'flex', gap: 1, p: 1.25, borderRadius: 2, border: 1, borderColor: alpha(color, 0.35), bgcolor: alpha(color, dark ? 0.08 : 0.03) }}>
                <Box sx={{ width: 30, height: 30, flexShrink: 0, borderRadius: 1.5, display: 'grid', placeItems: 'center', color: '#fff', bgcolor: color, '& svg': { fontSize: 18 } }}>
                  {s.icon}
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontSize: 13.5, fontWeight: 800, lineHeight: 1.3 }}>{s.title}</Typography>
                  <Typography component="div" sx={{ fontSize: 12.5, color: 'text.secondary', lineHeight: 1.55 }}>{s.body}</Typography>
                </Box>
              </Box>
            )
          })}
        </Box>
      </Box>

      {/* Vì sao tin được + câu hỏi hay gặp */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1.2fr' }, gap: 1.5 }}>
        <Box>
          <Typography sx={{ fontSize: 14.5, fontWeight: 800, mb: 0.75 }}>{c.trustTitle}</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1 }}>
            {c.trust.map((item) => (
              <Box key={item.title} sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                <Box sx={{ width: 30, height: 30, flexShrink: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', color: 'success.main', bgcolor: alpha(theme.palette.success.main, 0.12), '& svg': { fontSize: 17 } }}>
                  {item.icon}
                </Box>
                <Box>
                  <Typography sx={{ fontSize: 13.5, fontWeight: 800, lineHeight: 1.3 }}>{item.title}</Typography>
                  <Typography sx={{ fontSize: 12.5, color: 'text.secondary', lineHeight: 1.5 }}>{item.body}</Typography>
                </Box>
              </Box>
            ))}
          </Box>
        </Box>
        <Box>
          <Typography sx={{ fontSize: 14.5, fontWeight: 800, mb: 0.75 }}>{c.faqTitle}</Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
            {c.faq.map((item) => (
              <Box key={item.q} sx={{ p: 1, borderRadius: 1.5, border: 1, borderColor: 'divider' }}>
                <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'flex-start' }}>
                  <HelpOutlineRoundedIcon sx={{ fontSize: 18, color: 'primary.main', mt: '1px' }} />
                  <Box>
                    <Typography sx={{ fontSize: 13.5, fontWeight: 800, lineHeight: 1.35 }}>{item.q}</Typography>
                    <Typography sx={{ fontSize: 12.5, color: 'text.secondary', lineHeight: 1.5, mt: 0.25 }}>{item.a}</Typography>
                  </Box>
                </Box>
              </Box>
            ))}
          </Box>
        </Box>
      </Box>
    </Box>
  )
}
