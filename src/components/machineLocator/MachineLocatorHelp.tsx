import CloseRoundedIcon from '@mui/icons-material/CloseRounded'
import {
  Box,
  Dialog,
  DialogContent,
  DialogTitle,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material'
import {
  Fragment,
  useState,
} from 'react'

import { uiTokens } from '../../theme/uiTokens'
import {
  FIT_CONFIG,
  FIT_GAP_MAX,
  FIT_GAP_MIN,
  FIT_MODE_LABEL,
  FIT_MODES,
  TIDY_LEVEL_MAX,
  TIDY_LEVEL_MIN,
} from '../../utils/machineLocatorFit'
import { AppButton } from '../common/AppButton'
import { Kbd } from '../facConfirm/guide/GuideInline'

// =========================================================
// HƯỚNG DẪN (nút "?" / phím ?): thao tác + phím tắt theo nhóm, ô tìm lọc theo tên / phím.
// Phím tắt lấy theo code hiện tại (useMachineLocator, MapCanvas, MachineInfo) – đổi phím ở đó thì sửa cả đây
// =========================================================

interface HelpItem {
  name: string
  // các cách bấm thay thế nhau; mỗi cách là tổ hợp phím / thao tác chuột (hiện nối bằng +)
  keys: string[][]
  desc: string
}

interface HelpGroup {
  id: string
  title: string
  // chỉ có ở chế độ sửa (ADMIN)
  write: boolean
  // tab có sơ đồ luồng phía trên danh sách
  flow?: boolean
  items: HelpItem[]
}

// =========================================================
// LUỒNG XUẤT S-PATROL (nút "Xuất S-Patrol" -> POST /api/machine-locator/export-spatrol)
// Đổi hành vi ở SpatrolLayoutExportService (backlog-be) / useMachineLocator.exportSpatrol thì sửa cả đây
// =========================================================

interface FlowStep {
  title: string
  where: string
  desc: string
}

const SPATROL_FLOW: FlowStep[] = [
  {
    title: 'Chỉnh khung máy và bấm Lưu',
    where: 'Machine Locator',
    desc: 'Sửa vị trí máy như bình thường rồi bấm “Lưu”. Mỗi lần lưu, phiên bản (version) của xưởng tăng thêm 1.',
  },
  {
    title: 'Bấm “Xuất S-Patrol”',
    where: 'Machine Locator',
    desc: 'Nút ở chân khung bên phải. Một lần bấm xuất cả 3 xưởng (Fac A, B, C), không phụ thuộc tab đang mở.',
  },
  {
    title: 'Server backlog tạo file bản đồ',
    where: 'Server backlog',
    desc: 'Lấy dữ liệu ĐÃ LƯU của từng xưởng, tạo: ảnh bản vẽ, ảnh xem toàn cảnh (thu nhỏ nhưng giữ rõ nét) và danh sách vị trí máy. '
      + 'Tạo xong hết mới ghi; ghi kiểu thay file an toàn nên app đang đọc cũng không bị lỗi.',
  },
  {
    title: 'Server S-Patrol có bản mới ngay',
    where: 'Server S-Patrol',
    desc: 'File nằm trong thư mục mà server S-Patrol đang phục vụ. Không cần khởi động lại hay làm gì thêm.',
  },
  {
    title: 'App S-Patrol hiện bản đồ mới',
    where: 'Điện thoại',
    desc: 'Lần tới app tải bản đồ (mở lại màn hình bản đồ hoặc mở lại app) sẽ thấy vị trí máy mới. '
      + 'App thấy version đổi nên tải lại cả ảnh bản vẽ.',
  },
]

function SpatrolFlow() {
  return (
    <Box component="ol" sx={{ m: 0, p: 0, listStyle: 'none', display: 'grid' }}>
      {SPATROL_FLOW.map((s, i) => {
        const last = i === SPATROL_FLOW.length - 1

        return (
          <Box component="li" key={s.title} sx={{ display: 'flex', gap: 1.25 }}>
            {/* số bước + đường nối xuống bước sau */}
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: '0 0 auto' }}>
              <Box
                sx={{
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  bgcolor: 'primary.main',
                  color: 'primary.contrastText',
                  fontSize: 12,
                  fontWeight: 700,
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                {i + 1}
              </Box>
              {!last && <Box sx={{ flex: 1, width: 2, bgcolor: 'divider', my: 0.5 }} />}
            </Box>

            <Box sx={{ pb: last ? 0 : 1.5, minWidth: 0, fontSize: 12.5, lineHeight: 1.5 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap', minHeight: 24 }}>
                <Box sx={{ fontWeight: 700, color: 'text.primary' }}>{s.title}</Box>
                <Box
                  sx={{
                    px: 0.75,
                    borderRadius: 1,
                    border: 1,
                    borderColor: 'divider',
                    fontSize: 11,
                    color: 'text.secondary',
                  }}
                >
                  {s.where}
                </Box>
              </Box>
              <Box sx={{ color: 'text.secondary' }}>{s.desc}</Box>
            </Box>
          </Box>
        )
      })}
    </Box>
  )
}

const GROUPS: HelpGroup[] = [
  {
    id: 'view',
    title: 'Xem & chọn máy',
    write: false,
    items: [
      { name: 'Phóng to / thu nhỏ', keys: [['Lăn chuột']], desc: 'Lăn chuột trên bản vẽ, nút + / − ở góc dưới, hoặc chụm 2 ngón trên màn hình cảm ứng.' },
      { name: 'Xem toàn bộ', keys: [], desc: 'Nút “Xem toàn bộ” ở góc dưới: đưa cả bản vẽ vào khung nhìn.' },
      { name: 'Kéo bản vẽ', keys: [['Kéo chuột']], desc: 'Kéo trên nền bản vẽ để di chuyển khung nhìn.' },
      { name: 'Chọn máy', keys: [['Click']], desc: 'Click máy trên bản vẽ hoặc mã máy trong danh sách bên phải.' },
      { name: 'Bỏ chọn máy', keys: [['Esc']], desc: 'Hoặc click vào nền trống của bản vẽ.' },
      { name: 'Tìm máy', keys: [['Enter']], desc: 'Gõ mã vào ô tìm (vd 1443); Enter chọn mã đầu tiên khớp. Mã nằm ở layout khác sẽ được gợi ý.' },
      { name: 'Ẩn / hiện nhóm máy', keys: [['Click']], desc: 'Click nhóm trên chú giải ở góc trên-trái bản vẽ.' },
      { name: 'Mở hướng dẫn', keys: [['?']], desc: 'Mở bảng hướng dẫn này.' },
    ],
  },
  {
    id: 'draw',
    title: 'Vẽ khung',
    write: true,
    items: [
      { name: 'Vẽ khung mới', keys: [['Kéo chuột']], desc: 'Bấm “Vẽ khung” / “Vẽ lại khung” / “Thêm vị trí” rồi kéo trên bản vẽ; Esc để huỷ.' },
      { name: 'Di chuyển / đổi cỡ khung', keys: [['Kéo chuột']], desc: 'Kéo khung để di chuyển, kéo ô vuông ở cạnh / góc để đổi kích thước.' },
      { name: 'Dịch khung', keys: [['Mũi tên'], ['Shift', 'Mũi tên']], desc: 'Dịch khung đang chọn 0,5 pt (giữ Shift: 3 pt).' },
      { name: 'Không tự ôm khi thả', keys: [['Alt']], desc: 'Giữ Alt khi thả chuột (vẽ / kéo / đổi cỡ): giữ nguyên khung chữ nhật.' },
      { name: 'Chỉ tìm trong khung', keys: [['Shift']], desc: 'Giữ Shift khi thả chuột: ôm chỉ trong khung, không nới vùng tìm.' },
      { name: 'Tự ôm khi chỉnh', keys: [], desc: 'Công tắc “Tự ôm khi chỉnh”: tắt thì thả chuột không tự ôm (vẫn ôm được bằng F).' },
    ],
  },
  {
    id: 'fit',
    title: 'Ôm tự động',
    write: true,
    items: [
      { name: 'Ôm theo máy', keys: [['F']], desc: 'Ôm khung đang chọn theo nét bản vẽ (nút “Ôm theo máy (F)”).' },
      { name: 'Ôm, đảo giới hạn khung', keys: [['Shift', 'F']], desc: 'Ôm với “Giới hạn trong khung” đảo lại riêng lần này (Shift + bấm nút cũng được).' },
      { name: 'Chế độ fit', keys: [['Click']], desc: 'Bật “Chế độ fit” rồi click vào máy để ôm quanh điểm click; ngoài khung đang chọn chỉ xem trước. Esc để thoát.' },
      { name: 'Kiểu ôm', keys: [], desc: `${FIT_MODES.map((m) => FIT_MODE_LABEL[m]).join(' · ')} – chọn ở thẻ máy hoặc ô xem trước, được nhớ làm mặc định.` },
      { name: 'Độ sát', keys: [], desc: 'Thanh 1–10: càng lớn đường bao càng bám sát nét (nhiều đỉnh hơn).' },
      { name: 'Bịt hở', keys: [], desc: `Thanh ${FIT_GAP_MIN}–${FIT_GAP_MAX} px: bịt khe hở của viền trước khi tìm viền kín (kiểu “${FIT_MODE_LABEL.closed}”).` },
      { name: 'Nắn vuông góc', keys: [], desc: `Cạnh lệch ≤ ${FIT_CONFIG.orthoDeg}° so với ngang / dọc được nắn thẳng.` },
      { name: 'Giới hạn trong khung', keys: [], desc: `Kết quả không vượt khung gốc quá ${FIT_CONFIG.boxOverflowPx} px ảnh (mặc định bật).` },
      { name: 'Nhận / huỷ kết quả ôm', keys: [['Enter'], ['Esc']], desc: 'Enter nhận; Esc huỷ về khung trước khi ôm. Bản xem trước nét đứt: Enter áp dụng, Esc bỏ.' },
    ],
  },
  {
    id: 'edit',
    title: 'Chỉnh tay',
    write: true,
    items: [
      { name: 'Kéo đỉnh', keys: [['Kéo đỉnh']], desc: `Sửa đường bao (cần bật “Khung theo hình CAD”); thả ra tự bắt dính vào nét mực gần nhất (≤ ${FIT_CONFIG.snapPx} px).` },
      { name: 'Đường gióng', keys: [['Kéo đỉnh']], desc: 'x / y khớp đỉnh khác cùng khung (±3 px màn hình) thì tự hút thẳng hàng, hiện đường gióng xanh.' },
      { name: 'Tắt hút / bắt dính', keys: [['Ctrl']], desc: 'Giữ Ctrl khi kéo / thả đỉnh: không hút theo đỉnh khác, không bắt dính nét.' },
      { name: 'Thêm đỉnh', keys: [['Nhấp đúp']], desc: 'Nhấp đúp gần cạnh đường bao.' },
      { name: 'Xoá đỉnh đang chọn', keys: [['Delete'], ['Backspace']], desc: 'Click chọn đỉnh rồi bấm Delete / Backspace (đa giác giữ tối thiểu 3 đỉnh).' },
      { name: 'Xoá đỉnh nhanh', keys: [['Alt', 'Click'], ['Chuột phải']], desc: 'Xoá ngay đỉnh dưới con trỏ.' },
    ],
  },
  {
    id: 'tidy',
    title: 'Làm gọn',
    write: true,
    items: [
      { name: 'Làm gọn', keys: [['G']], desc: 'Rút gọn đường bao hiện tại, không ôm lại; xem trước: cũ mờ, mới nét đứt.' },
      { name: 'Mức gọn', keys: [], desc: `Thanh ${TIDY_LEVEL_MIN}–${TIDY_LEVEL_MAX}: càng lớn càng ít đỉnh, càng thẳng.` },
      { name: 'Áp dụng / bỏ', keys: [['Enter'], ['Esc']], desc: 'Enter áp dụng (1 bước hoàn tác); Esc bỏ.' },
    ],
  },
  {
    id: 'pen',
    title: 'Bút & cắt',
    write: true,
    items: [
      { name: 'Thêm / bớt khối', keys: [['Click']], desc: 'Ngay sau khi ôm (trước khi Enter): click khối ứng viên – xanh = đang dùng, xám = bỏ.' },
      { name: 'Cắt máy dính', keys: [['Alt', 'Click']], desc: 'Alt+click vào nét nối giữa 2 máy trong vùng tìm để tách.' },
      { name: 'Bút loại trừ', keys: [['Alt', 'Kéo']], desc: 'Tô vùng không thuộc máy trong vùng tìm.' },
      { name: 'Bút bổ sung', keys: [['Shift', 'Kéo']], desc: 'Tô thêm vùng thuộc máy trong vùng tìm.' },
    ],
  },
  {
    id: 'save',
    title: 'Lưu & hoàn tác',
    write: true,
    items: [
      { name: 'Hoàn tác', keys: [['Ctrl', 'Z']], desc: 'Hoàn tác thao tác chỉnh khung (trong phiên sửa).' },
      { name: 'Làm lại', keys: [['Ctrl', 'Y'], ['Ctrl', 'Shift', 'Z']], desc: 'Làm lại bước vừa hoàn tác.' },
      { name: 'Lưu', keys: [], desc: 'Nút “Lưu”: ghi thay đổi của máy đang sửa.' },
      { name: 'Hủy thay đổi', keys: [], desc: 'Nút “Hủy thay đổi”: bỏ mọi thay đổi chưa lưu của máy này.' },
      { name: 'Đúng rồi', keys: [], desc: 'Máy cần soát: nút “Đúng rồi” đánh dấu đã soát, giữ nguyên khung hiện tại.' },
    ],
  },
  {
    id: 'spatrol',
    title: 'Xuất S-Patrol',
    write: false,
    flow: true,
    items: [
      { name: 'Xuất S-Patrol dùng để làm gì?', keys: [], desc: 'Đưa vị trí máy trong Machine Locator sang app S-Patrol trên điện thoại, để người đi tuần xem máy trên bản đồ.' },
      { name: 'Ai bấm được?', keys: [], desc: 'Người có quyền Xuất / Nhập của Machine Locator. Không thấy nút “Xuất S-Patrol” nghĩa là chưa có quyền – liên hệ quản trị (IT).' },
      { name: 'Chỉ xuất dữ liệu đã lưu', keys: [], desc: 'Đang sửa dở một máy hoặc còn kết quả ôm hàng loạt chưa lưu thì nút sẽ nhắc Lưu / Hủy trước, để không xuất thiếu.' },
      { name: 'Xuất xong thấy gì?', keys: [], desc: 'Dòng trạng thái báo “Đã xuất sang S-Patrol: Fac A 213, Fac B 137, Fac C 165 máy” – số máy của từng xưởng vừa xuất.' },
      { name: 'Xuất bị lỗi thì sao?', keys: [], desc: 'Hiện “Xuất S-Patrol thất bại: …”. Khi đó không file nào bị thay, app vẫn dùng bản cũ. Chụp lại nội dung lỗi gửi IT.' },
      { name: 'Bấm nhiều lần có sao không?', keys: [], desc: 'Không sao. Mỗi lần bấm ghi đè bằng dữ liệu mới nhất; bấm khi không có gì thay đổi thì app vẫn như cũ.' },
      { name: 'Bao lâu app thấy thay đổi?', keys: [], desc: 'Server có bản mới ngay sau khi xuất (vài giây). Trên điện thoại: mở lại màn hình bản đồ, nếu chưa thấy thì mở lại app.' },
      { name: 'Chỉ đổi ảnh bản vẽ, app vẫn hiện ảnh cũ', keys: [], desc: 'App chỉ tải lại ảnh khi version xưởng đổi. Lưu lại một máy bất kỳ (version tăng) rồi bấm “Xuất S-Patrol” lần nữa.' },
      { name: 'Sửa xong quên xuất', keys: [], desc: 'Lưu trong Machine Locator KHÔNG tự đưa sang app. Phải bấm “Xuất S-Patrol” thì app mới có bản mới.' },
    ],
  },
]

// bỏ dấu tiếng Việt, chữ thường – để gõ "lam gon" cũng tìm được "Làm gọn"
function norm(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase()
}

// Mọi từ của ô tìm (tách theo khoảng trắng / +) đều có trong tên hoặc phím
function matches(item: HelpItem, q: string): boolean {
  const hay = norm(`${item.name} ${item.keys.map((k) => k.join('+')).join(' ')}`)

  return norm(q).split(/[\s+]+/).filter(Boolean).every((w) => hay.includes(w))
}

function Keys({ keys }: { keys: string[][] }) {
  return (
    <Box component="span" sx={{ whiteSpace: 'nowrap' }}>
      {keys.map((combo, i) => (
        <Fragment key={i}>
          {i > 0 && <Box component="span" sx={{ mx: 0.25, color: 'text.secondary' }}>/</Box>}
          {combo.map((k, j) => (
            <Fragment key={j}>
              {j > 0 && '+'}
              <Kbd>{k}</Kbd>
            </Fragment>
          ))}
        </Fragment>
      ))}
    </Box>
  )
}

function ItemList({ items }: { items: HelpItem[] }) {
  return (
    <Box sx={{ display: 'grid', borderRadius: 1.5, border: 1, borderColor: 'divider', overflow: 'hidden' }}>
      {items.map((it, i) => (
        <Box
          key={it.name}
          sx={{ px: 1.25, py: 0.9, fontSize: 12.5, lineHeight: 1.5, borderTop: i ? 1 : 0, borderColor: 'divider' }}
        >
          <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}>
            <Box sx={{ fontWeight: 700, color: 'text.primary', mr: 'auto' }}>{it.name}</Box>
            {it.keys.length > 0 && <Keys keys={it.keys} />}
          </Box>
          <Box sx={{ color: 'text.secondary' }}>{it.desc}</Box>
        </Box>
      ))}
    </Box>
  )
}

interface MachineLocatorHelpProps {
  open: boolean
  // false: chỉ hiện nhóm xem & chọn máy
  canWrite: boolean
  onClose: () => void
}

export function MachineLocatorHelp({ open, canWrite, onClose }: MachineLocatorHelpProps) {
  const groups = GROUPS.filter((g) => canWrite || !g.write)
  const [tab, setTab] = useState(groups[0].id)
  const [query, setQuery] = useState('')
  const q = query.trim()
  const found = q
    ? groups.map((g) => ({ ...g, items: g.items.filter((it) => matches(it, q)) })).filter((g) => g.items.length)
    : []
  const active = groups.find((g) => g.id === tab) ?? groups[0]

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      // phím trong hộp thoại không lọt xuống phím tắt của bản đồ (Enter / Esc / F / G / Delete…)
      onKeyDown={(e) => e.stopPropagation()}
      slotProps={{ paper: { sx: { borderRadius: uiTokens.dialog.borderRadius, height: 'min(640px, 90vh)' } } }}
    >
      <DialogTitle
        sx={{ display: 'flex', alignItems: 'center', gap: 1, pb: 1, borderBottom: 1, borderColor: 'divider' }}
      >
        <Typography sx={{ fontSize: uiTokens.dialogTypography.titleFontSize, fontWeight: 700, mr: 'auto' }}>
          Hướng dẫn Machine Locator
        </Typography>
        <AppButton compact aria-label="Đóng" onClick={onClose} icon={<CloseRoundedIcon />} />
      </DialogTitle>

      <DialogContent sx={{ pt: '12px !important', display: 'flex', flexDirection: 'column', gap: 1.25 }}>
        <TextField
          size="small"
          type="search"
          autoFocus
          value={query}
          placeholder="Tìm thao tác hoặc phím, vd: đỉnh, Ctrl+Z"
          autoComplete="off"
          onChange={(e) => setQuery(e.target.value)}
          slotProps={{ htmlInput: { 'aria-label': 'Tìm trong hướng dẫn' } }}
        />

        {q ? (
          found.length ? (
            found.map((g) => (
              <Box key={g.id}>
                <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary', mb: 0.5 }}>
                  {g.title}
                </Typography>
                <ItemList items={g.items} />
              </Box>
            ))
          ) : (
            <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
              Không có thao tác nào khớp “{q}”.
            </Typography>
          )
        ) : (
          <>
            {groups.length > 1 && (
              <Tabs
                value={active.id}
                onChange={(_, v: string) => setTab(v)}
                variant="scrollable"
                scrollButtons={false}
                sx={{
                  minHeight: 32,
                  borderBottom: 1,
                  borderColor: 'divider',
                  '& .MuiTab-root': { minHeight: 32, py: 0.5, px: 1.25, fontSize: 12.5, textTransform: 'none' },
                }}
              >
                {groups.map((g) => (
                  <Tab key={g.id} value={g.id} label={g.title} />
                ))}
              </Tabs>
            )}
            {active.flow && (
              <>
                <SpatrolFlow />
                <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary', mt: 0.5 }}>
                  Câu hỏi thường gặp
                </Typography>
              </>
            )}
            <ItemList items={active.items} />
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
