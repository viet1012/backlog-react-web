import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded'
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded'
import CloseRoundedIcon from '@mui/icons-material/CloseRounded'
import FilterAltRoundedIcon from '@mui/icons-material/FilterAltRounded'
import ArrowDropDownRoundedIcon from '@mui/icons-material/ArrowDropDownRounded'
import ArrowDownwardRoundedIcon from '@mui/icons-material/ArrowDownwardRounded'
import ArrowUpwardRoundedIcon from '@mui/icons-material/ArrowUpwardRounded'
import UnfoldMoreRoundedIcon from '@mui/icons-material/UnfoldMoreRounded'
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import UndoRoundedIcon from '@mui/icons-material/UndoRounded'
import SubdirectoryArrowRightRoundedIcon from '@mui/icons-material/SubdirectoryArrowRightRounded'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  InputBase,
  LinearProgress,
  MenuItem,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material'
import { alpha } from '@mui/material/styles'
import dayjs from 'dayjs'
import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from 'react'
import {
  COST_TX_DEFAULT_PAGE_SIZE,
  useCostTransactionFacets,
  useCostTransactionsPage,
} from '../../hooks/useCostMonitoring'
import { usePerm } from '../auth/useAuth'
import { ACTION, PERM } from '../../routes/appPages'
import {
  exportCostTransactionsXlsx,
  type CostTxFacetColumn,
  type CostTxServerQuery,
  type CostTxSortField,
} from '../../services/costMonitoringService'
import type {
  CostDetailTarget,
  CostDetailTransaction,
  CostDetailTransactionPage,
} from '../../types/costMonitoring'
import { TABULAR_NUMS } from './costChartConfig'
import { CostTxColumnFilter, type FilterOption } from './CostTxColumnFilter'
import { formatNum } from './costDetailUtils'
import { useI18n } from '../../i18n/useI18n'
import { notifyExport } from '../common/notify'
import { statusTextColor } from '../../theme/statusTones'

interface CostDetailTransactionTableProps {
  target: CostDetailTarget
  // trang đầu (cả kỳ) đi kèm response detail; from / to = kỳ của Actual
  initial: CostDetailTransactionPage
  // "YYYY-MM-DD" (bấm cột chart); null = cả kỳ
  filterDate: string | null
  onClearFilter: () => void
  // tên file export, không đuôi
  exportName: string
  // tiêu đề nằm cùng dòng toolbar (tiết kiệm chiều cao)
  title?: string
  // true → giãn hết chiều cao cha (cha phải là flex column), bảng tự cuộn bên trong
  fill?: boolean
}

type OptionalColumn = 'category' | 'costCenter' | 'machine'
type ColumnFilters = Partial<Record<CostTxFacetColumn, string[]>>
// cột số sắp xếp được (cột Ngày lọc bằng dropdown)
type SortColumn = Exclude<CostTxSortField, 'date'>
type SortState = { field: SortColumn; dir: 'asc' | 'desc' } | null

// BE cho tối đa 200 dòng / trang
// BE cho tối đa 1000 dòng / trang (CostMonitoringDetailService.MAX_PAGE_SIZE)
const ROWS_PER_PAGE_OPTIONS = [25, 50, 100, 200, 500, 1000]
// gõ xong mới gọi BE (không gửi mỗi phím)
const SEARCH_DEBOUNCE_MS = 300
const cellSx = { ...TABULAR_NUMS, fontSize: 12.5, py: 0.375, px: 1 } as const
const headSx = { ...cellSx, py: 0.5, fontWeight: 700, whiteSpace: 'nowrap', bgcolor: 'background.paper' } as const

function isReturnTx(tx: CostDetailTransaction) {
  return tx.returns != null && tx.amountK != null && tx.amountK < 0
}

// Vị trí 1 dòng trong cặp xuất – trả kho (BE xếp dòng trả ngay dưới dòng xuất được ghép)
interface PairInfo {
  // số thứ tự cặp trong trang – để tô nền xen kẽ
  group: number
  // dòng trả nằm dưới dòng xuất của nó (vẽ mũi tên ↳)
  joined: boolean
  // dòng cuối của cặp (kẻ đậm bên dưới)
  last: boolean
}

// Dòng xuất có trả kho mở 1 cặp; các dòng trả liền sau cùng mã vật tư thuộc cặp đó; dòng trả không ghép được = cặp riêng
function pairLayout(items: CostDetailTransaction[]): (PairInfo | null)[] {
  const result: (PairInfo | null)[] = []
  let group = 0
  items.forEach((tx, i) => {
    if (!tx.returns) {
      result.push(null)
      return
    }
    const prev = i > 0 ? result[i - 1] : null
    const joined = isReturnTx(tx) && prev != null && items[i - 1].code === tx.code
    if (!joined) group += 1
    if (prev && joined) prev.last = false
    result.push({ group, joined, last: true })
  })
  return result
}

function costCenterText(tx: CostDetailTransaction) {
  return tx.costCenterName ?? tx.costCenter
}

function qtyText(value: number | null, unit: string | null) {
  if (value == null) return '–'
  return `${formatNum(value, value % 1 === 0 ? 0 : 2)}${unit ? ` ${unit}` : ''}`
}

// Nhãn nhỏ cạnh tên vật tư: BE ghép mỗi dòng trả kho với 1 dòng xuất (cặp), số trong badge là của cặp
//   dòng xuất → "Đã trả kho 2/2 ST" / "Đã trả kho 1/2 ST" (xanh)
//   dòng trả kho lẻ (không ghép được dòng xuất) → "Trả kho"; dòng trả đã ghép thì không hiện nhãn
function ReturnBadge({ tx, isReturnRow }: { tx: CostDetailTransaction; isReturnRow: boolean }) {
  const { t } = useI18n()
  const labels = t.costDetail.tx
  const r = tx.returns
  if (!r) return null

  const matched = r.issuedQty != null && r.issuedQty > 0
  const tooltip = !isReturnRow
    ? labels.returnTooltip(
        qtyText(r.issuedQty, tx.qtyUnit),
        formatNum(r.issuedK, 3),
        qtyText(r.returnedQty, tx.qtyUnit),
        formatNum(r.returnedK, 3),
        formatNum(r.netK, 3),
      )
    : matched
      ? labels.returnRowTooltip(qtyText(Math.abs(tx.qty ?? 0), tx.qtyUnit), formatNum(Math.abs(tx.amountK ?? 0), 3), qtyText(r.issuedQty, tx.qtyUnit))
      : labels.returnUnmatchedTooltip(qtyText(Math.abs(tx.qty ?? 0), tx.qtyUnit), formatNum(Math.abs(tx.amountK ?? 0), 3))

  // "Đã trả kho 1/2 ST": số trả không kèm đơn vị, số xuất kèm đơn vị
  const label = isReturnRow
    ? labels.returnRow
    : labels.partlyReturned(
        r.returnedQty == null ? '–' : formatNum(r.returnedQty, r.returnedQty % 1 === 0 ? 0 : 2),
        qtyText(r.issuedQty, tx.qtyUnit),
      )

  // nền nhạt + chữ đậm màu cho dễ đọc: dòng xuất (trả một phần / trả hết) = xanh, dòng trả lẻ = đỏ
  const tone = isReturnRow ? 'error' : 'info'

  return (
    <Tooltip arrow title={tooltip}>
      <Chip
        size="small"
        icon={<UndoRoundedIcon />}
        label={label}
        sx={(theme) => {
          const main = theme.palette[tone].main
          const dark = theme.palette.mode === 'dark'
          const text = dark ? theme.palette[tone].light : theme.palette[tone].dark
          return {
            ml: 0.75,
            height: 20,
            fontSize: 11,
            fontWeight: 800,
            verticalAlign: 'text-bottom',
            color: text,
            bgcolor: alpha(main, dark ? 0.22 : 0.14),
            border: `1px solid ${alpha(main, 0.5)}`,
            '& .MuiChip-label': { px: 0.7 },
            '& .MuiChip-icon': { fontSize: 13, ml: 0.5, mr: -0.25, color: text },
          }
        }}
      />
    </Tooltip>
  )
}

// Dòng chi phí chung (F2 / HT2 / HT-G): thành tiền = tiền của cả dòng × tỷ lệ bộ phận chịu
function SharedBadge({ tx }: { tx: CostDetailTransaction }) {
  const { t } = useI18n()
  const labels = t.costDetail.tx
  if (!tx.share) return null

  const pct = formatNum(tx.share * 100, 1)
  const fullK = tx.amountK == null ? '–' : formatNum(tx.amountK / tx.share, 3)

  return (
    <Tooltip arrow title={labels.sharedTooltip(pct, fullK)}>
      <Chip
        size="small"
        variant="outlined"
        label={labels.shared(pct)}
        sx={{
          ml: 0.75,
          height: 20,
          fontSize: 11,
          fontWeight: 700,
          verticalAlign: 'text-bottom',
          color: 'text.secondary',
          '& .MuiChip-label': { px: 0.7 },
        }}
      />
    </Tooltip>
  )
}

const headButtonSx = {
  all: 'unset',
  boxSizing: 'border-box',
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  gap: 0.25,
  px: 1,
  py: 0.5,
  cursor: 'pointer',
  fontFamily: 'inherit',
  fontSize: 12.5,
  fontWeight: 700,
  whiteSpace: 'nowrap',
  '&:hover': { bgcolor: 'action.hover' },
  '&:hover .head-icon': { opacity: 1 },
  '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
} as const

// Tiêu đề có dropdown lọc: ▾ (chưa lọc) / phễu xanh (đang lọc)
function FilterHead({ label, ariaLabel, active, onOpen }: {
  label: ReactNode
  ariaLabel: string
  active: boolean
  onOpen: (event: MouseEvent<HTMLElement>) => void
}) {
  return (
    <TableCell sx={{ ...headSx, p: 0 }}>
      <Box
        component="button"
        type="button"
        aria-haspopup="dialog"
        aria-label={ariaLabel}
        onClick={onOpen}
        sx={{ ...headButtonSx, color: active ? 'primary.main' : 'text.primary' }}
      >
        {label}
        {active ? (
          <FilterAltRoundedIcon sx={{ fontSize: 15, ml: 0.25 }} />
        ) : (
          <ArrowDropDownRoundedIcon className="head-icon" sx={{ fontSize: 20, opacity: 0.55, ml: -0.25 }} />
        )}
      </Box>
    </TableCell>
  )
}

// Tiêu đề cột số: bấm → giảm dần → tăng dần → bỏ sắp xếp
function SortHead({ label, tooltip, dir, onToggle }: {
  label: string
  tooltip: string
  dir: 'asc' | 'desc' | null
  onToggle: () => void
}) {
  const Icon = dir === 'asc' ? ArrowUpwardRoundedIcon : dir === 'desc' ? ArrowDownwardRoundedIcon : UnfoldMoreRoundedIcon

  return (
    <TableCell
      align="right"
      sx={{ ...headSx, p: 0 }}
      aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none'}
    >
      <Tooltip title={tooltip} arrow disableInteractive>
        <Box
          component="button"
          type="button"
          onClick={onToggle}
          sx={{
            ...headButtonSx,
            justifyContent: 'flex-end',
            gap: 0.4,
            color: dir ? 'primary.main' : 'text.primary',
            ...(dir ? {} : { '&:hover .head-icon': { opacity: 1, color: 'primary.main' } }),
          }}
        >
          {label}
          {/* sau chữ giống cột lọc ▾; đang sort → mũi tên trắng trên nền xanh tròn, chưa sort → ⇅ xám rõ */}
          <Box
            component="span"
            className="head-icon"
            sx={(theme) => ({
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 16,
              height: 16,
              borderRadius: '50%',
              flexShrink: 0,
              transition: theme.transitions.create(['opacity', 'color', 'background-color']),
              ...(dir
                ? { color: theme.palette.primary.contrastText, bgcolor: theme.palette.primary.main }
                : { color: theme.palette.text.secondary, opacity: 0.75 }),
            })}
          >
            <Icon sx={{ fontSize: dir ? 12 : 16 }} />
          </Box>
        </Box>
      </Tooltip>
    </TableCell>
  )
}

// Bảng giao dịch 1 khung. Tìm / lọc cột / sắp xếp / phân trang đều do BE xử lý
// (/detail/transactions, /facets, /export) – mỗi thao tác 1 request, không tải toàn bộ về trình duyệt.
export function CostDetailTransactionTable({
  target,
  initial,
  filterDate,
  onClearFilter,
  exportName,
  title,
  fill = false,
}: CostDetailTransactionTableProps) {
  const { t } = useI18n()
  const labels = t.costDetail.tx

  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(COST_TX_DEFAULT_PAGE_SIZE)
  const [exporting, setExporting] = useState(false)
  const canExport = usePerm(PERM.COST_MONITORING, ACTION.EXPORT)

  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  useEffect(() => {
    const timer = window.setTimeout(() => setQ(search.trim()), SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [search])

  // lọc cột kiểu Excel (Ngày / Mã / Tên / Category / Cost center / Máy)
  const [columnFilters, setColumnFilters] = useState<ColumnFilters>({})
  const [openFilter, setOpenFilter] = useState<{ key: CostTxFacetColumn; anchor: HTMLElement } | null>(null)
  const activeFilterCount = Object.keys(columnFilters).length

  const [sort, setSort] = useState<SortState>(null)

  function toggleSort(field: SortColumn) {
    setSort((prev) => {
      if (prev?.field !== field) return { field, dir: 'desc' }
      return prev.dir === 'desc' ? { field, dir: 'asc' } : null
    })
  }

  // đổi bộ lọc ngày (chart) / dữ liệu gốc / từ khóa / lọc cột / sắp xếp → về trang đầu
  const resetKey = JSON.stringify([filterDate, q, columnFilters, sort])
  const [prevResetKey, setPrevResetKey] = useState(resetKey)
  const [prevInitial, setPrevInitial] = useState(initial)
  if (prevResetKey !== resetKey || prevInitial !== initial) {
    setPrevResetKey(resetKey)
    setPrevInitial(initial)
    setPage(0)
  }

  // Kỳ: bấm cột chart → đúng ngày đó; không thì cả kỳ của Actual (from / to của /detail)
  const from = filterDate ?? initial.from
  const to = filterDate ?? initial.to

  const query = useMemo<CostTxServerQuery | null>(
    () => (from && to ? { from, to, q, sort, filters: columnFilters } : null),
    [from, to, q, sort, columnFilters],
  )

  const hasConditions = q !== '' || activeFilterCount > 0
  // trang đầu mặc định → dùng luôn initial của /detail, không gọi API
  const isDefault = !hasConditions && sort === null && filterDate === null
    && page === 0 && rowsPerPage === COST_TX_DEFAULT_PAGE_SIZE

  const { data, loading, error, retry } = useCostTransactionsPage(target, isDefault ? null : query, page, rowsPerPage, initial)

  const facets = useCostTransactionFacets(
    target,
    query ?? { from: '', to: '', q: '', sort: null, filters: {} },
    query ? openFilter?.key ?? null : null,
  )

  const items = useMemo(() => data?.items ?? [], [data])
  const pairs = useMemo(() => pairLayout(items), [items])
  const total = data?.totalElements ?? 0
  const totalAmountK = data?.totalAmountK ?? null
  // chênh với Act MTD chỉ có nghĩa với cả kỳ, không lọc
  const allocationK = !filterDate && !hasConditions ? initial.allocationK : null

  const pageCount = Math.max(1, Math.ceil(total / rowsPerPage))
  const from1 = total === 0 ? 0 : page * rowsPerPage + 1
  const toN = Math.min(total, (page + 1) * rowsPerPage)

  // cột phụ: ẩn khi cả trang không có giá trị (đang lọc cột đó thì luôn hiện để mở lại dropdown)
  const optional: { key: OptionalColumn; label: string; value: (tx: CostDetailTransaction) => string | null }[] = [
    { key: 'category', label: labels.category, value: (tx) => tx.category },
    { key: 'costCenter', label: labels.costCenter, value: costCenterText },
    { key: 'machine', label: labels.machine, value: (tx) => tx.machine },
  ]
  const optionalColumns = optional.filter((c) => columnFilters[c.key] || items.some((tx) => c.value(tx)))
  const colCount = 6 + optionalColumns.length

  const filterOptions: FilterOption[] = useMemo(
    () => (facets.data?.values ?? []).map((v) => ({ value: v.value, count: v.count })),
    [facets.data],
  )

  async function handleExport() {
    if (!query) return

    setExporting(true)

    try {
      // .xlsx do BE tạo theo đúng bộ lọc / thứ tự đang xem; toast tiến trình / lỗi dùng chung
      await notifyExport((onProgress) =>
        exportCostTransactionsXlsx(target, query, `${exportName}.xlsx`, onProgress))
    } finally {
      setExporting(false)
    }
  }

  return (
    <Stack sx={{ gap: 0.5, ...(fill && { flex: 1, minHeight: 0 }) }}>
      {/* Toolbar 1 dòng: tiêu đề · tổng · lọc ngày · tìm · phân trang · xuất */}
      <Stack
        direction="row"
        sx={{ alignItems: 'center', columnGap: 1, rowGap: 0.5, flexWrap: 'wrap', flexShrink: 0, minHeight: 32 }}
      >
        {title && (
          <Typography sx={{ fontSize: 12.5, fontWeight: 800, whiteSpace: 'nowrap' }}>{title}</Typography>
        )}

        <Typography sx={{ ...TABULAR_NUMS, fontSize: 12, color: 'text.secondary', whiteSpace: 'nowrap' }}>
          {labels.count(total)}
          {totalAmountK != null && ` · ${formatNum(totalAmountK, 2)} K$`}
        </Typography>

        {/* tổng bảng phải khớp Act MTD; dưới 0.1 K$ chỉ là lệch làm tròn (Act 1 số lẻ) */}
        {allocationK != null && Math.abs(allocationK) >= 0.1 && (
          <Tooltip title={labels.allocation(formatNum(allocationK, 2))} arrow>
            <InfoOutlinedIcon sx={{ fontSize: 15, color: 'text.disabled', cursor: 'help' }} />
          </Tooltip>
        )}

        {filterDate && (
          // theme MuiChip.root ép nền trắng → tự set màu, tránh chữ trắng trên nền trắng
          <Chip
            size="small"
            label={labels.filteredBy(dayjs(filterDate).format('DD/MM'))}
            onDelete={onClearFilter}
            sx={{
              height: 22,
              bgcolor: 'primary.main',
              borderColor: 'primary.main',
              color: 'primary.contrastText',
              '&:hover': { bgcolor: 'primary.dark' },
              '& .MuiChip-deleteIcon': {
                color: 'primary.contrastText',
                opacity: 0.8,
                '&:hover': { color: 'primary.contrastText', opacity: 1 },
              },
            }}
          />
        )}

        {activeFilterCount > 0 && (
          <Chip
            size="small"
            color="primary"
            variant="outlined"
            icon={<FilterAltRoundedIcon sx={{ fontSize: 15 }} />}
            label={labels.filter.active(activeFilterCount)}
            onDelete={() => setColumnFilters({})}
            sx={{ height: 22, fontSize: 11.5, fontWeight: 700 }}
          />
        )}

        {loading && <CircularProgress size={14} />}

        {/* ô tìm */}
        <Box
          sx={(theme) => ({
            ml: 'auto',
            display: 'flex',
            alignItems: 'center',
            gap: 0.5,
            height: 30,
            width: { xs: '100%', sm: 260 },
            px: 1,
            borderRadius: 1,
            border: 1,
            borderColor: q ? 'primary.main' : 'divider',
            bgcolor: q ? alpha(theme.palette.primary.main, 0.04) : 'background.paper',
            transition: 'border-color 120ms',
            '&:focus-within': { borderColor: 'primary.main', boxShadow: `0 0 0 3px ${alpha(theme.palette.primary.main, 0.15)}` },
          })}
        >
          <SearchRoundedIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
          <InputBase
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                // Enter → tìm ngay, không chờ debounce
                setQ(search.trim())
              }
              if (event.key === 'Escape' && search) {
                // Esc lần 1 xóa ô tìm, không thoát chế độ focus
                event.preventDefault()
                setSearch('')
                setQ('')
              }
            }}
            placeholder={labels.searchPlaceholder}
            // data-shortcut: phím "/" nhảy vào ô này khi đang xem chi tiết
            inputProps={{ 'aria-label': labels.searchPlaceholder, maxLength: 200, 'data-shortcut': 'search', title: t.shortcuts.searchTitle }}
            sx={{ flex: 1, fontSize: 12.5 }}
          />
          {search && (
            <IconButton
              size="small"
              aria-label={labels.searchClear}
              onClick={() => {
                setSearch('')
                setQ('')
              }}
              sx={{ p: 0.25 }}
            >
              <CloseRoundedIcon sx={{ fontSize: 16 }} />
            </IconButton>
          )}
        </Box>

        {/* phân trang gọn: số dòng · 1–50 / 10.168 · ‹ › */}
        <Stack direction="row" sx={{ alignItems: 'center', gap: 0.25 }}>
          <Tooltip title={labels.rowsPerPage} arrow>
            <Select
              size="small"
              variant="standard"
              disableUnderline
              value={rowsPerPage}
              onChange={(event) => {
                setRowsPerPage(Number(event.target.value))
                setPage(0)
              }}
              sx={{ fontSize: 12, '& .MuiSelect-select': { py: 0.25, pl: 0.5 } }}
            >
              {ROWS_PER_PAGE_OPTIONS.map((size) => (
                <MenuItem key={size} value={size} sx={{ fontSize: 12.5 }}>{size}</MenuItem>
              ))}
            </Select>
          </Tooltip>
          <Typography sx={{ ...TABULAR_NUMS, fontSize: 12, color: 'text.secondary', whiteSpace: 'nowrap', mx: 0.5 }}>
            {`${from1.toLocaleString('en-US')}–${toN.toLocaleString('en-US')} / ${total.toLocaleString('en-US')}`}
          </Typography>
          <IconButton size="small" disabled={page === 0} onClick={() => setPage((p) => p - 1)} sx={{ p: 0.25 }}>
            <ChevronLeftRoundedIcon fontSize="small" />
          </IconButton>
          <IconButton size="small" disabled={page + 1 >= pageCount} onClick={() => setPage((p) => p + 1)} sx={{ p: 0.25 }}>
            <ChevronRightRoundedIcon fontSize="small" />
          </IconButton>
        </Stack>

        {/* Xuất Excel giao dịch cần COST_MONITORING X */}
        {canExport && (
          <Tooltip title={labels.exportExcel} arrow>
            <span>
              <IconButton
                size="small"
                aria-label={labels.exportExcel}
                disabled={total === 0 || exporting || !query}
                onClick={() => void handleExport()}
                sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 0.5 }}
              >
                {exporting ? <CircularProgress size={16} /> : <FileDownloadOutlinedIcon sx={{ fontSize: 18 }} />}
              </IconButton>
            </span>
          </Tooltip>
        )}
      </Stack>

      {/* lỗi xuất file đã báo qua toast (notifyExport) */}
      {error && (
        <Alert
          severity="error"
          sx={{ py: 0, flexShrink: 0 }}
          action={<Button color="inherit" size="small" onClick={retry}>{t.common.retry}</Button>}
        >
          {error}
        </Alert>
      )}

      <TableContainer
        // CostDetailFocusView: mũi tên trong bảng để cuộn, không đổi khung
        data-cost-tx-table=""
        sx={{
          position: 'relative',
          border: 1,
          borderColor: 'divider',
          borderRadius: 1,
          // cuộn trong bảng, header dính trên; fill → giãn hết phần còn lại
          // (màn nhỏ cột xếp dọc, không có chiều cao cố định → vẫn giới hạn)
          ...(fill ? { flex: 1, minHeight: 160, maxHeight: { xs: 420, md: 'none' } } : { maxHeight: 360 }),
          opacity: loading ? 0.6 : 1,
          transition: 'opacity 120ms',
        }}
      >
        {loading && (
          <LinearProgress sx={{ position: 'sticky', top: 0, zIndex: 3, height: 2 }} />
        )}

        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              <FilterHead
                label={labels.date}
                ariaLabel={labels.filter.title(labels.date)}
                active={Boolean(columnFilters.date)}
                onOpen={(event) => setOpenFilter({ key: 'date', anchor: event.currentTarget })}
              />
              {(['code', 'name'] as const).map((key) => (
                <FilterHead
                  key={key}
                  label={labels[key]}
                  ariaLabel={labels.filter.title(labels[key])}
                  active={Boolean(columnFilters[key])}
                  onOpen={(event) => setOpenFilter({ key, anchor: event.currentTarget })}
                />
              ))}
              {optionalColumns.map((c) => (
                <FilterHead
                  key={c.key}
                  label={c.label}
                  ariaLabel={labels.filter.title(c.label)}
                  active={Boolean(columnFilters[c.key])}
                  onOpen={(event) => setOpenFilter({ key: c.key, anchor: event.currentTarget })}
                />
              ))}
              {([
                ['qty', labels.qty],
                ['unitPrice', labels.unitPrice],
                ['amountK', labels.amount],
              ] as [SortColumn, string][]).map(([field, label]) => {
                const dir = sort?.field === field ? sort.dir : null
                return (
                  <SortHead
                    key={field}
                    label={label}
                    dir={dir}
                    tooltip={dir === 'desc' ? labels.sort.asc : dir === 'asc' ? labels.sort.none : labels.sort.desc}
                    onToggle={() => toggleSort(field)}
                  />
                )
              })}
            </TableRow>
          </TableHead>

          <TableBody
            sx={(theme) => {
              // rê chuột 1 dòng của cặp → sáng cả cặp (dòng trên / dòng dưới liền kề)
              const hoverBg = alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.22 : 0.12)
              return {
                '& tr[data-pair-next]:has(+ tr:hover) > td, & tr[data-pair-next]:hover + tr > td, & tr[data-pair]:hover > td': {
                  bgcolor: hoverBg,
                },
              }
            }}
          >
            {items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={colCount} align="center" sx={{ ...cellSx, py: 2, color: 'text.secondary' }}>
                  {loading ? '…' : hasConditions ? labels.searchEmpty : labels.empty}
                </TableCell>
              </TableRow>
            ) : items.map((tx, index) => {
              // vật tư có trả kho: dòng xuất trả hết → mờ + gạch số tiền; dòng nhóm có vạch màu bên trái
              const isReturnRow = isReturnTx(tx)
              const fullyReturnedIssue = tx.returns?.fullyReturned === true && !isReturnRow
              const pair = pairs[index]
              return (
              // BE không có id → khóa theo vị trí trong trang
              <TableRow
                key={`${page}-${index}`}
                hover
                data-pair={pair ? '' : undefined}
                data-pair-next={pair && !pair.last ? '' : undefined}
                sx={(theme) => {
                  const dark = theme.palette.mode === 'dark'
                  // cặp xen kẽ 2 nền; trong cặp nét đứt mờ, hết cặp kẻ đậm → mắt gom 2 dòng thành 1 khối
                  return {
                    '& > td': {
                      color: fullyReturnedIssue ? 'text.secondary' : undefined,
                      bgcolor: !pair
                        ? undefined
                        : pair.group % 2
                          ? alpha(theme.palette.primary.main, dark ? 0.1 : 0.045)
                          : alpha(theme.palette.text.primary, dark ? 0.06 : 0.03),
                      borderBottom: !pair
                        ? undefined
                        : pair.last
                          ? `2px solid ${alpha(theme.palette.text.primary, dark ? 0.3 : 0.22)}`
                          : `1px dashed ${alpha(theme.palette.text.primary, 0.12)}`,
                    },
                  }
                }}
              >
                <TableCell
                  sx={(theme) => ({
                    ...cellSx,
                    whiteSpace: 'nowrap',
                    // vạch nhóm: xám = trả hết, xanh = trả một phần
                    boxShadow: tx.returns
                      ? `inset 3px 0 0 ${tx.returns.fullyReturned ? theme.palette.text.disabled : theme.palette.info.main}`
                      : undefined,
                  })}
                >
                  {tx.date ? dayjs(tx.date).format('DD/MM/YYYY') : '–'}
                </TableCell>
                <TableCell sx={{ ...cellSx, whiteSpace: 'nowrap' }}>{tx.code ?? '–'}</TableCell>
                <TableCell sx={{ ...cellSx, wordBreak: 'break-word', minWidth: 160 }}>
                  {pair?.joined && (
                    <SubdirectoryArrowRightRoundedIcon
                      aria-hidden
                      sx={{ fontSize: 15, color: 'text.disabled', mr: 0.4, verticalAlign: 'text-bottom' }}
                    />
                  )}
                  {tx.name ?? '–'}
                  {/* chỉ dòng xuất mang nhãn "Đã trả kho x/y"; dòng trả đã ghép cặp (↳) không cần nhãn */}
                  {tx.returns && !pair?.joined && <ReturnBadge tx={tx} isReturnRow={isReturnRow} />}
                  <SharedBadge tx={tx} />
                </TableCell>
                {optionalColumns.map((c) => (
                  <TableCell key={c.key} sx={{ ...cellSx, wordBreak: 'break-word' }}>
                    {c.value(tx) ?? '–'}
                  </TableCell>
                ))}
                <TableCell align="right" sx={{ ...cellSx, whiteSpace: 'nowrap' }}>
                  {tx.qty == null ? '–' : `${formatNum(tx.qty, tx.qty % 1 === 0 ? 0 : 2)}${tx.qtyUnit ? ` ${tx.qtyUnit}` : ''}`}
                </TableCell>
                <TableCell align="right" sx={{ ...cellSx, whiteSpace: 'nowrap' }}>
                  {formatNum(tx.unitPrice, 2)}
                </TableCell>
                <TableCell
                  align="right"
                  sx={(theme) => ({
                    ...cellSx,
                    whiteSpace: 'nowrap',
                    fontWeight: 600,
                    color: tx.amountK != null && tx.amountK < 0
                      ? statusTextColor(theme, 'error')
                      : fullyReturnedIssue ? 'text.secondary' : 'text.primary',
                    textDecoration: fullyReturnedIssue ? 'line-through' : undefined,
                  })}
                >
                  {formatNum(tx.amountK, 3)}
                </TableCell>
              </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </TableContainer>

      {openFilter && (
        <CostTxColumnFilter
          // options về sau (đang tải) → popover tự đồng bộ nháp
          key={openFilter.key}
          anchorEl={openFilter.anchor}
          label={labels[openFilter.key]}
          pick={openFilter.key === 'code' || openFilter.key === 'name'}
          formatValue={openFilter.key === 'date' ? (value) => dayjs(value).format('DD/MM/YYYY (ddd)') : undefined}
          options={filterOptions}
          selected={columnFilters[openFilter.key] ? new Set(columnFilters[openFilter.key]) : null}
          loading={facets.loading}
          error={facets.error}
          truncatedTotal={facets.data?.truncated ? facets.data.total : null}
          onClose={() => setOpenFilter(null)}
          onApply={(selected) => {
            const key = openFilter.key
            setColumnFilters((prev) => {
              const next = { ...prev }
              if (selected) next[key] = [...selected]
              else delete next[key]
              return next
            })
            setOpenFilter(null)
          }}
        />
      )}
    </Stack>
  )
}
