import CheckRoundedIcon from '@mui/icons-material/CheckRounded'
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded'
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded'
import DnsOutlinedIcon from '@mui/icons-material/DnsOutlined'
import DriveFileMoveOutlinedIcon from '@mui/icons-material/DriveFileMoveOutlined'
import ErrorOutlineRoundedIcon from '@mui/icons-material/ErrorOutlineRounded'
import FactCheckOutlinedIcon from '@mui/icons-material/FactCheckOutlined'
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined'
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined'
import IosShareRoundedIcon from '@mui/icons-material/IosShareRounded'
import PauseRoundedIcon from '@mui/icons-material/PauseRounded'
import PhoneIphoneOutlinedIcon from '@mui/icons-material/PhoneIphoneOutlined'
import PhotoSizeSelectLargeOutlinedIcon from '@mui/icons-material/PhotoSizeSelectLargeOutlined'
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined'
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded'
import ReplayRoundedIcon from '@mui/icons-material/ReplayRounded'
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined'
import StorageRoundedIcon from '@mui/icons-material/StorageRounded'
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded'
import {
  Box,
  Button,
  ButtonBase,
  Paper,
  Typography,
  useTheme,
} from '@mui/material'
import { alpha, keyframes } from '@mui/material/styles'
import type { ReactNode } from 'react'
import { useEffect, useId, useState } from 'react'

import { useI18n } from '../../i18n/useI18n'
import { uiTokens } from '../../theme/uiTokens'

/*
 * Tab "Luồng xuất S-Patrol" (Machine Locator): giải thích cho người dùng nút "Xuất S-Patrol" chạy thế nào,
 * từ lúc bấm đến khi app S-Patrol trên điện thoại thấy vị trí máy mới.
 * Cùng kiểu với tab "Luồng AI" (AiFlowPanel): sơ đồ ngang + giải thích bước đang xem + khung kết quả,
 * chọn tình huống mẫu để xem chạy qua từng bước. Chỉ minh họa, không gọi API.
 *
 * Nội dung theo SpatrolLayoutExportService (backlog-be) và useMachineLocator.exportSpatrol –
 * đổi hành vi ở đó thì sửa cả đây (và tab "Xuất S-Patrol" trong MachineLocatorHelp).
 *
 * Không dùng <Chip color="primary"> (theme override nền Chip) – nút chọn tự vẽ bằng ButtonBase.
 */

type StepId =
  | 'save'
  | 'click'
  | 'check'
  | 'read'
  | 'png'
  | 'overview'
  | 'json'
  | 'write'
  | 'serve'
  | 'app'
  | 'stop'

// nơi diễn ra bước: trình duyệt / server backlog / S-Patrol; stop = báo lỗi
type Lane = 'browser' | 'server' | 'spatrol' | 'stop'
type Route = 'ok' | 'blocked' | 'error' | 'warn'

const STEP_LANE: Record<StepId, Lane> = {
  save: 'browser',
  click: 'browser',
  check: 'browser',
  read: 'server',
  png: 'server',
  overview: 'server',
  json: 'server',
  write: 'server',
  serve: 'spatrol',
  app: 'spatrol',
  stop: 'stop',
}

const STEP_ICON: Record<StepId, ReactNode> = {
  save: <SaveOutlinedIcon fontSize="small" />,
  click: <IosShareRoundedIcon fontSize="small" />,
  check: <FactCheckOutlinedIcon fontSize="small" />,
  read: <StorageRoundedIcon fontSize="small" />,
  png: <ImageOutlinedIcon fontSize="small" />,
  overview: <PhotoSizeSelectLargeOutlinedIcon fontSize="small" />,
  json: <PlaceOutlinedIcon fontSize="small" />,
  write: <DriveFileMoveOutlinedIcon fontSize="small" />,
  serve: <DnsOutlinedIcon fontSize="small" />,
  app: <PhoneIphoneOutlinedIcon fontSize="small" />,
  stop: <ErrorOutlineRoundedIcon fontSize="small" />,
}

const STEP_NO: Record<StepId, string> = {
  save: '1',
  click: '2',
  check: '3',
  read: '4',
  png: '5a',
  overview: '5b',
  json: '5c',
  write: '6',
  serve: '7',
  app: '8',
  stop: '!',
}

// ---- Sơ đồ: toạ độ trong viewBox (SVG co giãn theo bề ngang khung) ----
const VB_W = 1180
const VB_H = 392
const MAIN_Y = 200
const STOP_Y = 326

const POS: Record<StepId, { x: number, y: number }> = {
  save: { x: 70, y: MAIN_Y },
  click: { x: 180, y: MAIN_Y },
  check: { x: 290, y: MAIN_Y },
  read: { x: 420, y: MAIN_Y },
  png: { x: 530, y: MAIN_Y },
  overview: { x: 635, y: MAIN_Y },
  json: { x: 740, y: MAIN_Y },
  write: { x: 860, y: MAIN_Y },
  serve: { x: 980, y: MAIN_Y },
  app: { x: 1105, y: MAIN_Y },
  stop: { x: 290, y: STOP_Y },
}

// 3 cột nền theo nơi diễn ra + khung "làm cho từng xưởng"
const COLUMNS: { lane: Exclude<Lane, 'stop'>, x1: number, x2: number }[] = [
  { lane: 'browser', x1: 12, x2: 352 },
  { lane: 'server', x1: 362, x2: 922 },
  { lane: 'spatrol', x1: 932, x2: 1168 },
]
const COL_Y1 = 38
const COL_Y2 = 386
const FLOOR_BOX = { x1: 478, x2: 792, y1: 128, y2: 282 }

type EdgeKind = Exclude<Lane, 'stop'> | 'blocked' | 'error'

interface Edge {
  from: StepId
  to: StepId
  d: string
  kind: EdgeKind
}

const EDGES: Edge[] = [
  { from: 'save', to: 'click', d: 'M96 200 L152 200', kind: 'browser' },
  { from: 'click', to: 'check', d: 'M206 200 L262 200', kind: 'browser' },
  { from: 'check', to: 'read', d: 'M318 200 L392 200', kind: 'server' },
  { from: 'read', to: 'png', d: 'M446 200 L502 200', kind: 'server' },
  { from: 'png', to: 'overview', d: 'M556 200 L607 200', kind: 'server' },
  { from: 'overview', to: 'json', d: 'M661 200 L712 200', kind: 'server' },
  { from: 'json', to: 'write', d: 'M766 200 L832 200', kind: 'server' },
  { from: 'write', to: 'serve', d: 'M886 200 L952 200', kind: 'spatrol' },
  { from: 'serve', to: 'app', d: 'M1006 200 L1077 200', kind: 'spatrol' },
  // còn thay đổi chưa lưu: quay về bước Lưu
  { from: 'check', to: 'save', d: 'M290 172 Q290 100 250 100 L110 100 Q70 100 70 170', kind: 'blocked' },
  // lỗi ở server: dừng, báo lỗi
  { from: 'png', to: 'stop', d: `M560 ${FLOOR_BOX.y2} C 560 ${STOP_Y + 6}, 420 ${STOP_Y}, 320 ${STOP_Y}`, kind: 'error' },
]

// thời gian mỗi bước khi tự chạy (đủ để đọc phần giải thích)
const STEP_MS = 2400

interface StepText {
  short: string
  title: string
  body: string
}

interface Example {
  id: string
  route: Route
  label: string
  path: StepId[]
  notes: Partial<Record<StepId, string>>
  // dòng trạng thái trên Machine Locator khi chạy xong
  status: string
  failed?: StepId
}

interface FileRow {
  name: string
  desc: string
  // index.json: ghi sau cùng
  last?: boolean
}

interface FlowContent {
  title: string
  subtitle: string
  pickLabel: string
  routeLabel: Record<Route, string>
  lane: Record<Exclude<Lane, 'stop'>, string>
  floorBox: string
  bypass: string
  failPath: string
  idleHint: string
  forExample: string
  notInPath: string
  stepWord: string
  prev: string
  next: string
  play: string
  pause: string
  replay: string
  running: string
  resultIdle: string
  folderTitle: string
  folderSub: string
  perFloor: string
  fileState: { old: string, writing: string, waiting: string, fresh: string, kept: string }
  statusTitle: string
  files: FileRow[]
  steps: Record<StepId, StepText>
  examples: Example[]
}

const VI: FlowContent = {
  title: 'Xuất S-Patrol hoạt động thế nào?',
  subtitle: 'Từ lúc bạn bấm nút “Xuất S-Patrol” đến khi điện thoại của người đi tuần thấy vị trí máy mới.',
  pickLabel: 'Chọn 1 tình huống để xem chạy thử:',
  routeLabel: {
    ok: 'Xuất thành công',
    blocked: 'Chưa lưu – dừng lại',
    error: 'Lỗi – không ghi gì',
    warn: 'Thành công, cần lưu ý',
  },
  lane: {
    browser: 'Machine Locator (trình duyệt của bạn)',
    server: 'Server backlog',
    spatrol: 'S-Patrol',
  },
  floorBox: 'Làm cho từng xưởng: Fac A · Fac B · Fac C',
  bypass: 'Còn thay đổi chưa lưu → nhắc Lưu / Hủy',
  failPath: 'Lỗi → dừng, không ghi file nào',
  idleHint: 'Bấm vào một bước trên sơ đồ để xem giải thích, hoặc chọn tình huống mẫu để xem nó chạy qua từng bước.',
  forExample: 'Trong tình huống này',
  notInPath: 'Tình huống này không đi qua bước này.',
  stepWord: 'Bước',
  prev: 'Bước trước',
  next: 'Bước tiếp',
  play: 'Chạy tiếp',
  pause: 'Tạm dừng',
  replay: 'Chạy lại',
  running: 'Đang xử lý…',
  resultIdle: 'Chọn tình huống ở trên để xem file nào được thay và Machine Locator báo gì.',
  folderTitle: 'Thư mục bản đồ của S-Patrol',
  folderSub: 'Server S-Patrol phục vụ các file này cho app',
  perFloor: 'Mỗi xưởng (factoryA-f1, factoryB-f1, factoryC-f1)',
  fileState: { old: 'bản cũ', writing: 'đang ghi…', waiting: 'chờ', fresh: 'bản mới', kept: 'giữ nguyên' },
  statusTitle: 'Machine Locator báo',
  files: [
    { name: '<xưởng>.png', desc: 'Ảnh bản vẽ gốc' },
    { name: '<xưởng>_overview.png', desc: 'Ảnh xem toàn cảnh' },
    { name: '<xưởng>.json', desc: 'Vị trí các máy' },
    { name: 'index.json', desc: 'Danh sách xưởng – ghi sau cùng', last: true },
  ],
  steps: {
    save: {
      short: 'Lưu layout',
      title: 'Chỉnh khung máy và bấm Lưu',
      body: 'Sửa vị trí máy trong Machine Locator rồi bấm “Lưu”. Dữ liệu được lưu trên server backlog; mỗi lần lưu, phiên bản (version) của xưởng tăng thêm 1.',
    },
    click: {
      short: 'Bấm xuất',
      title: 'Bấm “Xuất S-Patrol”',
      body: 'Nút ở chân khung bên phải (cần quyền Xuất / Nhập của Machine Locator). Một lần bấm xuất cả 3 xưởng, không phụ thuộc tab đang mở.',
    },
    check: {
      short: 'Kiểm tra',
      title: 'Kiểm tra trước khi xuất',
      body: 'Server chỉ xuất dữ liệu ĐÃ LƯU. Nếu còn máy đang sửa dở hoặc kết quả ôm hàng loạt chưa lưu, nút dừng lại và nhắc bạn Lưu / Hủy trước – để không xuất thiếu.',
    },
    read: {
      short: 'Đọc dữ liệu',
      title: 'Server đọc dữ liệu đã lưu',
      body: 'Server backlog lấy từng xưởng trong cơ sở dữ liệu: tên xưởng, version, vùng bản vẽ và khung của mọi máy.',
    },
    png: {
      short: 'Ảnh gốc',
      title: 'Lấy ảnh bản vẽ gốc',
      body: 'Lấy đúng file ảnh bản vẽ đang dùng trong Machine Locator, giữ nguyên chất lượng. App dùng ảnh này khi người dùng phóng to.',
    },
    overview: {
      short: 'Ảnh toàn cảnh',
      title: 'Tạo ảnh xem toàn cảnh',
      body: 'Thu nhỏ bản vẽ còn tối đa 1800 px chiều ngang, ảnh đen trắng. Khi thu nhỏ luôn giữ lại nét tối nhất nên đường mảnh vẫn rõ, không bị mờ. Điện thoại tải nhanh hơn ảnh gốc nhiều.',
    },
    json: {
      short: 'Vị trí máy',
      title: 'Tạo danh sách vị trí máy',
      body: 'Mỗi máy gồm: mã máy, khung vị trí và đường bao theo hình CAD. Bỏ các thông tin chỉ dùng lúc chỉnh sửa (trạng thái soát, kiểu ôm…).',
    },
    write: {
      short: 'Ghi file',
      title: 'Ghi file an toàn',
      body: 'Chỉ ghi khi cả 3 xưởng đã tạo xong. Mỗi file được ghi ra bản tạm rồi mới thay file cũ, nên app đang tải giữa chừng cũng không nhận phải file hỏng. Danh sách xưởng (index.json) ghi sau cùng.',
    },
    serve: {
      short: 'Server S-Patrol',
      title: 'Server S-Patrol có bản mới',
      body: 'Các file nằm trong thư mục mà server S-Patrol đang phục vụ, nên có hiệu lực ngay – không cần khởi động lại gì.',
    },
    app: {
      short: 'App tải bản đồ',
      title: 'App S-Patrol hiện bản đồ mới',
      body: 'Lần tới app tải bản đồ (mở lại màn hình bản đồ hoặc mở lại app) sẽ nhận vị trí máy mới. Version của xưởng đổi thì app tải lại cả ảnh; version không đổi thì app dùng ảnh đã lưu trong điện thoại.',
    },
    stop: {
      short: 'Báo lỗi',
      title: 'Dừng và báo lỗi',
      body: 'Có lỗi ở bất kỳ bước nào trên server thì dừng ngay, KHÔNG file nào bị thay – app vẫn dùng bản cũ. Machine Locator hiện “Xuất S-Patrol thất bại: …” kèm lý do để gửi IT.',
    },
  },
  examples: [
    {
      id: 'ok',
      route: 'ok',
      label: 'Sửa máy rồi xuất',
      path: ['save', 'click', 'check', 'read', 'png', 'overview', 'json', 'write', 'serve', 'app'],
      notes: {
        save: 'Bạn chỉnh khung A-1487 ở Fac B rồi bấm Lưu → Fac B lên version mới.',
        click: 'Bấm “Xuất S-Patrol”. Đang mở tab Fac B nhưng cả 3 xưởng đều được xuất.',
        check: 'Không còn gì chưa lưu → cho qua, gửi yêu cầu lên server.',
        read: 'Đọc dữ liệu Fac A, Fac B, Fac C.',
        png: 'Lấy 3 ảnh bản vẽ gốc.',
        overview: 'Tạo 3 ảnh toàn cảnh rộng 1800 px.',
        json: 'Fac A 213 máy, Fac B 137 máy, Fac C 165 máy.',
        write: 'Thay 10 file: 3 xưởng × (ảnh gốc, ảnh toàn cảnh, vị trí máy) + index.json.',
        serve: 'Bản mới có ngay trên server S-Patrol.',
        app: 'Fac B có version mới → app tải lại ảnh và vị trí, thấy A-1487 ở chỗ mới.',
      },
      status: 'Đã xuất sang S-Patrol: Fac A 213, Fac B 137, Fac C 165 máy.',
    },
    {
      id: 'unsaved',
      route: 'blocked',
      label: 'Đang sửa dở, chưa bấm Lưu',
      path: ['click', 'check', 'save'],
      notes: {
        click: 'Bạn đang kéo khung A-1487 nhưng chưa bấm Lưu, rồi bấm “Xuất S-Patrol”.',
        check: 'Phát hiện thay đổi chưa lưu → dừng lại, chưa gửi gì lên server.',
        save: 'Bấm Lưu (hoặc Hủy thay đổi) rồi bấm “Xuất S-Patrol” lần nữa.',
      },
      status: 'Lưu hoặc hủy thay đổi của A-1487 trước khi xuất S-Patrol.',
    },
    {
      id: 'error',
      route: 'error',
      label: 'Server không đọc được ảnh bản vẽ',
      path: ['click', 'check', 'read', 'png', 'stop'],
      failed: 'png',
      notes: {
        click: 'Bấm “Xuất S-Patrol”.',
        check: 'Không có gì chưa lưu → cho qua.',
        read: 'Đọc dữ liệu 3 xưởng.',
        png: 'Không đọc được file ảnh bản vẽ của Fac C (ví dụ file bị xoá hoặc đổi chỗ).',
        stop: 'Dừng ngay: chưa ghi file nào, app vẫn hiện bản cũ. Chụp lại dòng lỗi gửi IT.',
      },
      status: 'Xuất S-Patrol thất bại: factoryC-f1: cannot read layout image …',
    },
    {
      id: 'image-only',
      route: 'warn',
      label: 'Chỉ thay ảnh bản vẽ, không sửa máy',
      path: ['click', 'check', 'read', 'png', 'overview', 'json', 'write', 'serve', 'app'],
      notes: {
        click: 'IT vừa thay ảnh bản vẽ Fac B, không ai sửa máy nào → version Fac B vẫn như cũ.',
        check: 'Không có gì chưa lưu → cho qua.',
        png: 'Lấy ảnh bản vẽ MỚI của Fac B.',
        write: 'Các file vẫn được thay bằng bản mới.',
        app: 'Version giống lần trước → app có thể vẫn dùng ảnh cũ đã lưu trong điện thoại.',
      },
      status: 'Xuất thành công, nhưng điện thoại có thể vẫn hiện ảnh cũ. Cách xử lý: lưu lại 1 máy bất kỳ của Fac B (version tăng) rồi bấm “Xuất S-Patrol” lần nữa.',
    },
  ],
}

const EN: FlowContent = {
  title: 'How does S-Patrol export work?',
  subtitle: 'From pressing “Export S-Patrol” to the patrol phone showing the new machine positions.',
  pickLabel: 'Pick a scenario to watch it run:',
  routeLabel: {
    ok: 'Export succeeded',
    blocked: 'Unsaved – stopped',
    error: 'Error – nothing written',
    warn: 'Succeeded, with a catch',
  },
  lane: {
    browser: 'Machine Locator (your browser)',
    server: 'Backlog server',
    spatrol: 'S-Patrol',
  },
  floorBox: 'For each factory: Fac A · Fac B · Fac C',
  bypass: 'Unsaved changes → asks to Save / Cancel',
  failPath: 'Error → stop, no file written',
  idleHint: 'Click a step on the diagram to read about it, or pick a scenario to watch it go through each step.',
  forExample: 'In this scenario',
  notInPath: 'This scenario does not go through this step.',
  stepWord: 'Step',
  prev: 'Previous',
  next: 'Next',
  play: 'Continue',
  pause: 'Pause',
  replay: 'Replay',
  running: 'Working…',
  resultIdle: 'Pick a scenario above to see which files are replaced and what Machine Locator shows.',
  folderTitle: 'S-Patrol map folder',
  folderSub: 'The S-Patrol server serves these files to the app',
  perFloor: 'Per factory (factoryA-f1, factoryB-f1, factoryC-f1)',
  fileState: { old: 'old', writing: 'writing…', waiting: 'waiting', fresh: 'new', kept: 'unchanged' },
  statusTitle: 'Machine Locator shows',
  files: [
    { name: '<factory>.png', desc: 'Original drawing' },
    { name: '<factory>_overview.png', desc: 'Overview image' },
    { name: '<factory>.json', desc: 'Machine positions' },
    { name: 'index.json', desc: 'Factory list – written last', last: true },
  ],
  steps: {
    save: {
      short: 'Save layout',
      title: 'Edit machine boxes and press Save',
      body: 'Edit machine positions in Machine Locator and press “Save”. Data is stored on the backlog server; every save raises the factory version by 1.',
    },
    click: {
      short: 'Export',
      title: 'Press “Export S-Patrol”',
      body: 'Button at the bottom of the right panel (needs the Machine Locator Export / Import permission). One press exports all 3 factories, whichever tab is open.',
    },
    check: {
      short: 'Check',
      title: 'Check before exporting',
      body: 'The server only exports SAVED data. If a machine is still being edited or batch-fit results are unsaved, the button stops and asks you to Save / Cancel first.',
    },
    read: {
      short: 'Read data',
      title: 'Server reads saved data',
      body: 'The backlog server loads each factory from the database: name, version, drawing area and the boxes of every machine.',
    },
    png: {
      short: 'Original',
      title: 'Take the original drawing',
      body: 'Takes the exact drawing image used in Machine Locator, at full quality. The app uses it when the user zooms in.',
    },
    overview: {
      short: 'Overview',
      title: 'Build the overview image',
      body: 'Shrinks the drawing to at most 1800 px wide, black and white. Shrinking keeps the darkest stroke, so thin lines stay sharp. Much faster for phones than the original.',
    },
    json: {
      short: 'Positions',
      title: 'Build the machine position list',
      body: 'Each machine: code, position box and CAD outline. Editor-only info (review status, fit mode…) is dropped.',
    },
    write: {
      short: 'Write files',
      title: 'Write files safely',
      body: 'Writes only after all 3 factories are built. Each file is written to a temporary copy, then swapped in, so an app downloading mid-way never gets a broken file. The factory list (index.json) is written last.',
    },
    serve: {
      short: 'S-Patrol server',
      title: 'S-Patrol server has the new version',
      body: 'The files live in the folder the S-Patrol server serves, so they take effect immediately – nothing to restart.',
    },
    app: {
      short: 'App loads map',
      title: 'S-Patrol app shows the new map',
      body: 'The next time the app loads the map (reopen the map screen or the app) it gets the new positions. A new factory version makes the app reload the image too; same version → it keeps the image cached on the phone.',
    },
    stop: {
      short: 'Error',
      title: 'Stop and report the error',
      body: 'Any error on the server stops the export at once and NO file is replaced – the app keeps the old version. Machine Locator shows “S-Patrol export failed: …” with the reason to send to IT.',
    },
  },
  examples: [
    {
      id: 'ok',
      route: 'ok',
      label: 'Edit a machine, then export',
      path: ['save', 'click', 'check', 'read', 'png', 'overview', 'json', 'write', 'serve', 'app'],
      notes: {
        save: 'You adjust A-1487 in Fac B and press Save → Fac B gets a new version.',
        click: 'Press “Export S-Patrol”. The Fac B tab is open, but all 3 factories are exported.',
        check: 'Nothing unsaved → continue, request sent to the server.',
        read: 'Loads Fac A, Fac B, Fac C.',
        png: 'Takes the 3 original drawings.',
        overview: 'Builds 3 overview images, 1800 px wide.',
        json: 'Fac A 213, Fac B 137, Fac C 165 machines.',
        write: 'Replaces 10 files: 3 factories × (original, overview, positions) + index.json.',
        serve: 'The new version is live on the S-Patrol server.',
        app: 'Fac B has a new version → the app reloads image and positions and shows A-1487 in its new place.',
      },
      status: 'Exported to S-Patrol: Fac A 213, Fac B 137, Fac C 165 machines.',
    },
    {
      id: 'unsaved',
      route: 'blocked',
      label: 'Still editing, not saved',
      path: ['click', 'check', 'save'],
      notes: {
        click: 'You are dragging A-1487 without saving, then press “Export S-Patrol”.',
        check: 'Unsaved changes found → stop, nothing sent to the server.',
        save: 'Press Save (or Cancel changes), then press “Export S-Patrol” again.',
      },
      status: 'Save or cancel changes to A-1487 before exporting to S-Patrol.',
    },
    {
      id: 'error',
      route: 'error',
      label: 'Server cannot read the drawing',
      path: ['click', 'check', 'read', 'png', 'stop'],
      failed: 'png',
      notes: {
        click: 'Press “Export S-Patrol”.',
        check: 'Nothing unsaved → continue.',
        read: 'Loads the 3 factories.',
        png: 'The Fac C drawing file cannot be read (e.g. deleted or moved).',
        stop: 'Stops at once: no file written, the app keeps the old version. Send the error line to IT.',
      },
      status: 'S-Patrol export failed: factoryC-f1: cannot read layout image …',
    },
    {
      id: 'image-only',
      route: 'warn',
      label: 'Drawing replaced, no machine edited',
      path: ['click', 'check', 'read', 'png', 'overview', 'json', 'write', 'serve', 'app'],
      notes: {
        click: 'IT replaced the Fac B drawing, nobody edited a machine → Fac B version unchanged.',
        check: 'Nothing unsaved → continue.',
        png: 'Takes the NEW Fac B drawing.',
        write: 'Files are still replaced with the new ones.',
        app: 'Same version as before → the app may keep the old image cached on the phone.',
      },
      status: 'Exported, but phones may still show the old image. Fix: save any Fac B machine (version goes up) and press “Export S-Patrol” again.',
    },
  ],
}

const pulse = keyframes`
  0% { box-shadow: 0 0 0 0 var(--pulse-color); }
  70% { box-shadow: 0 0 0 10px transparent; }
  100% { box-shadow: 0 0 0 0 transparent; }
`

// nét đứt chạy dọc mũi tên (14 = 8 + 6 của strokeDasharray)
const dashFlow = keyframes`
  to { stroke-dashoffset: -14; }
`

const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: none; }
`

function useColors() {
  const theme = useTheme()
  const dark = theme.palette.mode === 'dark'
  const lane: Record<Lane, string> = {
    browser: theme.palette.primary.main,
    server: dark ? '#A78BFA' : '#7C3AED',
    spatrol: dark ? '#34D399' : '#059669',
    stop: theme.palette.error.main,
  }
  const route: Record<Route, string> = {
    ok: lane.spatrol,
    blocked: theme.palette.warning.main,
    error: theme.palette.error.main,
    warn: dark ? '#FBBF24' : '#B45309',
  }
  const edge: Record<EdgeKind, string> = {
    browser: lane.browser,
    server: lane.server,
    spatrol: lane.spatrol,
    blocked: route.blocked,
    error: route.error,
  }
  return { lane, route, edge }
}

const ROUTE_ICON: Record<Route, ReactNode> = {
  ok: <CheckRoundedIcon sx={{ fontSize: 16 }} />,
  blocked: <SaveOutlinedIcon sx={{ fontSize: 16 }} />,
  error: <ErrorOutlineRoundedIcon sx={{ fontSize: 16 }} />,
  warn: <WarningAmberRoundedIcon sx={{ fontSize: 16 }} />,
}

const cardSx = {
  p: 1.5,
  borderRadius: uiTokens.card.borderRadius,
  border: 1,
  borderColor: 'divider',
} as const

function Pill({ color, icon, children }: { color: string, icon?: ReactNode, children: ReactNode }) {
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.5,
        px: 1,
        py: 0.25,
        borderRadius: 999,
        fontSize: 11.5,
        fontWeight: 700,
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

type StepState = 'normal' | 'done' | 'current' | 'pending' | 'dimmed'

interface NodeProps {
  id: StepId
  label: string
  color: string
  state: StepState
  focused: boolean
  failed: boolean
  onClick: () => void
}

const dimOpacity = (state: StepState) => (state === 'dimmed' ? 0.25 : state === 'pending' ? 0.5 : 1)

// Nút tròn (bước "Kiểm tra" là hình thoi) + tên ngắn bên dưới, vẽ trong foreignObject của SVG
function DiagramNode({ id, label, color, state, focused, failed, onClick }: NodeProps) {
  const pending = state === 'pending'
  const diamond = id === 'check'
  const { x, y } = POS[id]

  return (
    <foreignObject x={x - 56} y={y - 26} width={112} height={92} style={{ overflow: 'visible' }}>
      <ButtonBase
        onClick={onClick}
        sx={{
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 0.5,
          pt: '2px',
          borderRadius: 2,
          opacity: dimOpacity(state),
          transition: 'opacity 250ms',
          '&:hover .node-shape': { transform: diamond ? 'rotate(45deg) scale(1.08)' : 'scale(1.08)' },
        }}
      >
        <Box
          className="node-shape"
          sx={{
            '--pulse-color': alpha(color, 0.55),
            width: diamond ? 36 : 48,
            height: diamond ? 36 : 48,
            my: diamond ? '6px' : 0,
            borderRadius: diamond ? '8px' : '50%',
            transform: diamond ? 'rotate(45deg)' : 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            bgcolor: pending ? 'text.disabled' : color,
            boxShadow: focused ? `0 0 0 3px ${alpha(color, 0.35)}` : 'none',
            transition: 'transform 150ms, box-shadow 150ms',
            animation: state === 'current' ? `${pulse} 1.2s ease-out infinite` : 'none',
          }}
        >
          <Box sx={{ display: 'flex', transform: diamond ? 'rotate(-45deg)' : 'none' }}>
            {failed
              ? <ErrorOutlineRoundedIcon fontSize="small" />
              : state === 'done' && id !== 'stop' ? <CheckRoundedIcon fontSize="small" /> : STEP_ICON[id]}
          </Box>
        </Box>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 0.4,
            px: 0.75,
            py: '1px',
            borderRadius: 1,
            bgcolor: focused ? alpha(color, 0.14) : 'background.paper',
            fontSize: 12.5,
            fontWeight: 700,
            lineHeight: 1.3,
            textAlign: 'center',
            color: 'text.primary',
          }}
        >
          <Box component="span" sx={{ fontSize: 10.5, fontWeight: 800, color: pending ? 'text.disabled' : color }}>
            {STEP_NO[id]}
          </Box>
          {label}
        </Box>
      </ButtonBase>
    </foreignObject>
  )
}

type FileState = keyof FlowContent['fileState']

export function SpatrolFlowPanel() {
  const { language } = useI18n()
  const c = language === 'en' ? EN : VI
  const colors = useColors()
  const theme = useTheme()
  // id marker SVG riêng cho mỗi instance (bỏ dấu ":" của useId để url(#…) hợp lệ)
  const uid = `spflow${useId().replace(/:/g, '')}`

  const [exampleId, setExampleId] = useState<string | null>(null)
  // số bước của tình huống đang chạy đã tới (1 = đang ở bước đầu)
  const [progress, setProgress] = useState(0)
  const [playing, setPlaying] = useState(false)
  // bước đang xem giải thích ở khung dưới
  const [focus, setFocus] = useState<StepId>('click')

  const example = c.examples.find((e) => e.id === exampleId) ?? null
  const total = example?.path.length ?? 0
  const finished = example !== null && progress >= total

  useEffect(() => {
    if (!example || !playing || finished) return
    const timer = window.setTimeout(() => {
      const next = progress + 1
      setProgress(next)
      setFocus(example.path[next - 1])
      if (next >= example.path.length) setPlaying(false)
    }, STEP_MS)
    return () => window.clearTimeout(timer)
  }, [example, playing, finished, progress])

  function pick(id: string) {
    const ex = c.examples.find((e) => e.id === id)
    if (!ex) return
    setExampleId(id)
    setProgress(1)
    setFocus(ex.path[0])
    setPlaying(true)
  }

  function goTo(step: number) {
    if (!example) return
    const clamped = Math.min(Math.max(step, 1), total)
    setPlaying(false)
    setProgress(clamped)
    setFocus(example.path[clamped - 1])
  }

  function clickNode(id: StepId) {
    const index = example?.path.indexOf(id) ?? -1
    if (example && index >= 0) {
      goTo(index + 1)
    } else {
      setPlaying(false)
      setFocus(id)
    }
  }

  function stateOf(id: StepId): StepState {
    if (!example) return 'normal'
    const index = example.path.indexOf(id)
    if (index < 0) return 'dimmed'
    if (index < progress - 1 || (finished && index === progress - 1)) return 'done'
    if (index === progress - 1) return 'current'
    return 'pending'
  }

  // idle = chưa chọn tình huống; passed / pending = thuộc đường đi, đã / chưa chạy qua; off = không thuộc đường đi
  function edgeState(edge: Edge): 'idle' | 'passed' | 'pending' | 'off' {
    if (!example) return 'idle'
    const from = example.path.indexOf(edge.from)
    const to = example.path.indexOf(edge.to)
    if (from < 0 || to !== from + 1) return 'off'
    return to <= progress - 1 ? 'passed' : 'pending'
  }

  // mũi tên dẫn vào bước vừa tới → chấm sáng chạy dọc theo nó
  const activeEdge = example && progress >= 2
    ? EDGES.find((e) => e.from === example.path[progress - 2] && e.to === example.path[progress - 1])
    : undefined

  function nodeProps(id: StepId): NodeProps {
    const state = stateOf(id)
    const reached = state === 'done' || state === 'current'
    const failed = reached && example?.failed === id
    return {
      id,
      label: c.steps[id].short,
      color: failed ? theme.palette.error.main : colors.lane[STEP_LANE[id]],
      state,
      focused: focus === id,
      failed,
      onClick: () => clickNode(id),
    }
  }

  const focusLane = STEP_LANE[focus]
  const focusColor = example?.failed === focus ? theme.palette.error.main : colors.lane[focusLane]
  const focusInPath = !example || example.path.includes(focus)
  const focusNote = example?.notes[focus]

  // Trạng thái file trong thư mục S-Patrol theo tiến độ tình huống
  function fileState(row: FileRow): FileState {
    if (!example) return 'old'
    const writeAt = example.path.indexOf('write')
    if (writeAt < 0) return finished ? 'kept' : 'old'
    const at = progress - 1
    if (at < writeAt) return 'old'
    if (at === writeAt && !finished) return row.last ? 'waiting' : 'writing'
    return 'fresh'
  }

  const fileColor: Record<FileState, string> = {
    old: theme.palette.text.disabled,
    kept: theme.palette.text.secondary,
    writing: colors.lane.server,
    waiting: colors.lane.server,
    fresh: colors.lane.spatrol,
  }

  const labels = [
    { x: 180, y: 94, text: c.bypass, color: colors.route.blocked, dim: example !== null && example.route !== 'blocked' },
    { x: 440, y: STOP_Y + 26, text: c.failPath, color: colors.route.error, dim: example !== null && example.route !== 'error' },
  ]

  return (
    <Box
      sx={{
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        gap: 1.25,
      }}
    >
      {/* Tiêu đề + chọn tình huống */}
      <Paper elevation={0} sx={{ ...cardSx, py: 1.25, flexShrink: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Box
            sx={{
              width: 44,
              height: 44,
              flexShrink: 0,
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              bgcolor: colors.lane.spatrol,
            }}
          >
            <PhoneIphoneOutlinedIcon />
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={{ fontSize: 17, fontWeight: 800, lineHeight: 1.3 }}>{c.title}</Typography>
            <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>{c.subtitle}</Typography>
          </Box>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap', mt: 1.25 }}>
          <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: 'text.secondary', mr: 0.5 }}>{c.pickLabel}</Typography>
          {c.examples.map((e) => {
            const selected = e.id === exampleId
            const color = colors.route[e.route]
            return (
              <ButtonBase
                key={e.id}
                onClick={() => pick(e.id)}
                title={c.routeLabel[e.route]}
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 0.75,
                  maxWidth: '100%',
                  px: 1.25,
                  py: 0.625,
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
                <Box component="span" sx={{ display: 'flex', color }}>{ROUTE_ICON[e.route]}</Box>
                <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {e.label}
                </Box>
              </ButtonBase>
            )
          })}
        </Box>
      </Paper>

      {/* Sơ đồ ngang – màn hẹp thì cuộn ngang */}
      <Paper elevation={0} sx={{ ...cardSx, flexShrink: 0, overflowX: 'auto', p: 1 }}>
        <Box
          component="svg"
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          role="img"
          aria-label={c.title}
          sx={{
            display: 'block',
            width: '100%',
            // nhỏ hơn mức này chữ trong sơ đồ < ~11px → cuộn ngang thay vì co tiếp
            minWidth: 1000,
            height: 'auto',
            maxHeight: '46vh',
            '& .flow': { strokeDasharray: '8 6', animation: `${dashFlow} 0.9s linear infinite` },
            '@media (prefers-reduced-motion: reduce)': { '& .flow': { animation: 'none' } },
          }}
        >
          <defs>
            {(Object.keys(colors.edge) as EdgeKind[]).map((k) => (
              <marker
                key={k}
                id={`${uid}-arrow-${k}`}
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M0 0 L10 5 L0 10 z" fill={colors.edge[k]} />
              </marker>
            ))}
            <marker id={`${uid}-arrow-off`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" fill={theme.palette.divider} />
            </marker>
          </defs>

          {/* 3 cột: nơi diễn ra */}
          {COLUMNS.map((col) => (
            <g key={col.lane}>
              <rect
                x={col.x1}
                y={COL_Y1}
                width={col.x2 - col.x1}
                height={COL_Y2 - COL_Y1}
                rx={14}
                fill={alpha(colors.lane[col.lane], 0.05)}
                stroke={alpha(colors.lane[col.lane], 0.35)}
                strokeDasharray="5 4"
              />
              <text x={col.x1 + 14} y={COL_Y1 + 20} fontSize={12} fontWeight={800} fill={colors.lane[col.lane]}>
                {c.lane[col.lane]}
              </text>
            </g>
          ))}

          {/* khung lặp cho từng xưởng */}
          <rect
            x={FLOOR_BOX.x1}
            y={FLOOR_BOX.y1}
            width={FLOOR_BOX.x2 - FLOOR_BOX.x1}
            height={FLOOR_BOX.y2 - FLOOR_BOX.y1}
            rx={12}
            fill={alpha(colors.lane.server, 0.07)}
            stroke={alpha(colors.lane.server, 0.5)}
          />
          <text x={FLOOR_BOX.x1 + 12} y={FLOOR_BOX.y1 + 18} fontSize={11.5} fontWeight={700} fill={colors.lane.server}>
            {c.floorBox}
          </text>

          {/* mũi tên */}
          {EDGES.map((edge) => {
            const s = edgeState(edge)
            const side = edge.kind === 'blocked' || edge.kind === 'error'
            const flowing = s === 'passed' || (s === 'idle' && !side)
            const opacity = s === 'off' ? 0.6 : s === 'pending' ? 0.35 : s === 'idle' && side ? 0.55 : 1
            return (
              <path
                key={`${edge.from}-${edge.to}`}
                d={edge.d}
                fill="none"
                stroke={s === 'off' ? theme.palette.divider : colors.edge[edge.kind]}
                strokeWidth={s === 'passed' ? 3 : 2}
                strokeOpacity={opacity}
                strokeLinecap="round"
                strokeDasharray={flowing ? undefined : '6 6'}
                className={flowing ? 'flow' : undefined}
                markerEnd={`url(#${uid}-arrow-${s === 'off' ? 'off' : edge.kind})`}
                style={{ transition: 'stroke-opacity 250ms' }}
              />
            )
          })}

          {/* nhãn đường tắt (viền nền để chữ không lẫn vào nét vẽ) */}
          {labels.map((l) => (
            <text
              key={l.text}
              x={l.x}
              y={l.y}
              textAnchor="middle"
              fontSize={11.5}
              fontWeight={700}
              fill={l.color}
              stroke={theme.palette.background.paper}
              strokeWidth={4}
              paintOrder="stroke"
              opacity={l.dim ? 0.3 : 1}
            >
              {l.text}
            </text>
          ))}

          {/* chấm sáng chạy theo tình huống */}
          {activeEdge && (
            <circle key={`${exampleId}-${progress}`} r={6} fill={colors.edge[activeEdge.kind]} stroke="#fff" strokeWidth={2}>
              <animateMotion dur="0.7s" fill="freeze" path={activeEdge.d} />
            </circle>
          )}

          {(Object.keys(POS) as StepId[]).map((id) => <DiagramNode key={id} {...nodeProps(id)} />)}
        </Box>
      </Paper>

      {/* Giải thích bước đang xem + thư mục S-Patrol */}
      <Box
        sx={{
          flex: 1,
          minHeight: 240,
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) 380px' },
          gap: 1.25,
        }}
      >
        <Paper
          elevation={0}
          sx={{
            ...cardSx,
            p: 2,
            minHeight: 0,
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            borderTop: 4,
            borderTopColor: focusColor,
          }}
        >
          <Box key={focus} sx={{ animation: `${fadeIn} 250ms ease-out`, flex: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, mb: 1 }}>
              <Box
                sx={{
                  width: 48,
                  height: 48,
                  flexShrink: 0,
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fff',
                  bgcolor: focusColor,
                }}
              >
                {STEP_ICON[focus]}
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontSize: 12, fontWeight: 700, color: focusColor }}>
                  {focus === 'stop' ? '' : `${c.stepWord} ${STEP_NO[focus]} · `}
                  {focusLane === 'stop' ? c.lane.server : c.lane[focusLane]}
                </Typography>
                <Typography sx={{ fontSize: 20, fontWeight: 800, lineHeight: 1.3 }}>{c.steps[focus].title}</Typography>
              </Box>
            </Box>

            <Typography sx={{ fontSize: 15, lineHeight: 1.65, color: 'text.secondary' }}>{c.steps[focus].body}</Typography>

            {example && (
              <Box
                sx={{
                  mt: 1.5,
                  px: 1.5,
                  py: 1,
                  borderRadius: 1.5,
                  borderLeft: 4,
                  borderColor: focusInPath ? focusColor : 'divider',
                  bgcolor: focusInPath ? alpha(focusColor, 0.1) : 'action.hover',
                }}
              >
                <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary' }}>
                  {c.forExample}: “{example.label}”
                </Typography>
                <Typography sx={{ fontSize: 15, fontWeight: 600, mt: 0.25, lineHeight: 1.55 }}>
                  {focusInPath ? (focusNote ?? '✓') : c.notInPath}
                </Typography>
              </Box>
            )}

            {!example && (
              <Typography sx={{ mt: 1.5, fontSize: 13, color: 'text.secondary', fontStyle: 'italic' }}>{c.idleHint}</Typography>
            )}
          </Box>

          {/* điều khiển chạy thử */}
          {example && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1.5, flexWrap: 'wrap' }}>
              <Box sx={{ display: 'flex', gap: 0.5, flex: 1, minWidth: 120 }}>
                {example.path.map((id, i) => (
                  <Box
                    key={id}
                    onClick={() => goTo(i + 1)}
                    title={c.steps[id].short}
                    sx={{
                      flex: 1,
                      height: 6,
                      borderRadius: 999,
                      cursor: 'pointer',
                      bgcolor: i < progress
                        ? (example.failed === id ? theme.palette.error.main : colors.lane[STEP_LANE[id]])
                        : 'action.selected',
                      transition: 'background-color 250ms',
                    }}
                  />
                ))}
              </Box>
              <Button size="small" startIcon={<ChevronLeftRoundedIcon />} disabled={progress <= 1} onClick={() => goTo(progress - 1)} sx={{ textTransform: 'none' }}>
                {c.prev}
              </Button>
              {finished ? (
                <Button size="small" variant="contained" startIcon={<ReplayRoundedIcon />} onClick={() => pick(example.id)} sx={{ textTransform: 'none' }}>
                  {c.replay}
                </Button>
              ) : (
                <Button
                  size="small"
                  variant="contained"
                  startIcon={playing ? <PauseRoundedIcon /> : <PlayArrowRoundedIcon />}
                  onClick={() => setPlaying((p) => !p)}
                  sx={{ textTransform: 'none', minWidth: 110 }}
                >
                  {playing ? c.pause : c.play}
                </Button>
              )}
              <Button size="small" endIcon={<ChevronRightRoundedIcon />} disabled={finished} onClick={() => goTo(progress + 1)} sx={{ textTransform: 'none' }}>
                {c.next}
              </Button>
            </Box>
          )}
        </Paper>

        {/* Thư mục S-Patrol + dòng trạng thái */}
        <Paper
          elevation={0}
          sx={{ ...cardSx, minHeight: 0, overflowY: 'auto', bgcolor: 'action.hover', display: 'flex', flexDirection: 'column', gap: 1 }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <FolderOutlinedIcon sx={{ color: colors.lane.spatrol }} />
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: 13, fontWeight: 800, lineHeight: 1.3 }}>{c.folderTitle}</Typography>
              <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>{c.folderSub}</Typography>
            </Box>
          </Box>

          <Box sx={{ borderRadius: 1.5, border: 1, borderColor: 'divider', bgcolor: 'background.paper', overflow: 'hidden' }}>
            <Typography sx={{ px: 1.25, pt: 0.75, fontSize: 11, fontWeight: 700, color: 'text.secondary' }}>
              {c.perFloor}
            </Typography>
            {c.files.map((f) => {
              const s = fileState(f)
              return (
                <Box
                  key={f.name}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                    px: 1.25,
                    py: 0.75,
                    borderTop: f.last ? 1 : 0,
                    borderColor: 'divider',
                    mt: f.last ? 0.5 : 0,
                  }}
                >
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography sx={{ fontSize: 12, fontWeight: 700, fontFamily: 'monospace', wordBreak: 'break-all' }}>{f.name}</Typography>
                    <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>{f.desc}</Typography>
                  </Box>
                  <Pill color={fileColor[s]} icon={s === 'fresh' ? <CheckRoundedIcon sx={{ fontSize: 14 }} /> : undefined}>
                    {c.fileState[s]}
                  </Pill>
                </Box>
              )
            })}
          </Box>

          <Box sx={{ mt: 'auto' }}>
            <Typography sx={{ fontSize: 11, color: 'text.secondary', mb: 0.25 }}>{c.statusTitle}</Typography>
            {example ? (
              <Box
                key={finished ? 'done' : 'running'}
                sx={{
                  px: 1.25,
                  py: 0.75,
                  borderRadius: 1.5,
                  bgcolor: 'background.paper',
                  border: 1,
                  borderColor: finished ? colors.route[example.route] : 'divider',
                  color: finished ? colors.route[example.route] : 'text.secondary',
                  fontSize: 13,
                  fontWeight: finished ? 600 : 400,
                  fontStyle: finished ? 'normal' : 'italic',
                  animation: `${fadeIn} 250ms ease-out`,
                }}
              >
                {finished ? example.status : `${c.running} (${progress}/${total})`}
              </Box>
            ) : (
              <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>{c.resultIdle}</Typography>
            )}
            {example && finished && (
              <Box sx={{ mt: 0.75 }}>
                <Pill color={colors.route[example.route]} icon={ROUTE_ICON[example.route]}>
                  {c.routeLabel[example.route]}
                </Pill>
              </Box>
            )}
          </Box>
        </Paper>
      </Box>
    </Box>
  )
}
