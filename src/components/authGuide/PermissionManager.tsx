import AddRoundedIcon from '@mui/icons-material/AddRounded'
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded'
import LockRoundedIcon from '@mui/icons-material/LockRounded'
import PersonSearchOutlinedIcon from '@mui/icons-material/PersonSearchOutlined'
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded'
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import { alpha } from '@mui/material/styles'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'

import { useI18n } from '../../i18n/useI18n'
import { ACTION, appPages, PERM } from '../../routes/appPages'
import {
  addAssign,
  deleteAssign,
  fetchEmpAccess,
  fetchPermissionOverview,
  saveRolePerm,
  type AssignRow,
  type EmpAccess,
  type PermissionOverview,
} from '../../services/permissionAdminService'
import { usePerm } from '../auth/useAuth'
import { notify } from '../common/notify/notifyStore'
import { Block, Card, Code } from './AuthGuideParts'

// =========================================================
// QUẢN LÝ QUYỀN (tab con "Quản lý quyền" của Phân quyền, trang Admin)
// Ghi thẳng F2_ProductionControl_RolePerm / _Assign của app PCW qua BE – không cần SQL.
// BE luôn kiểm quyền PERMISSION (V/E) và chặn các thao tác nguy hiểm (dòng '*', ADMIN cuối cùng).
// =========================================================

const ACTIONS = [ACTION.VIEW, ACTION.CREATE, ACTION.EDIT, ACTION.DELETE, ACTION.EXPORT] as const

const ACTION_LABEL: Record<string, { vi: string; en: string }> = {
  V: { vi: 'Xem', en: 'View' },
  C: { vi: 'Tạo', en: 'Create' },
  E: { vi: 'Sửa', en: 'Edit' },
  D: { vi: 'Xóa', en: 'Delete' },
  X: { vi: 'Xuất/nhập', en: 'Export' },
}

const EMPTY_ASSIGN: AssignRow = {
  roleCode: '', empCode: null, fac: null, dept: null, section: null, line: null, grp: null,
  maxBand: null, validTo: null, note: null,
}

const CODE_RE = /^[A-Z0-9_]{1,50}$/

const tableBoxSx = {
  mt: 1,
  border: 1,
  borderColor: 'divider',
  borderRadius: 1.5,
  '& th': { fontSize: 13.5, fontWeight: 800 },
  '& td': { fontSize: 13.5 },
  '& td code': { fontSize: 13 },
} as const

/** Chip chọn (role / lọc). Theme MuiChip ép nền trắng → tự set màu, tránh chữ trắng trên nền trắng. */
function SelectChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <Chip
      label={label}
      onClick={onClick}
      aria-pressed={active}
      sx={(theme) => ({
        height: 30,
        fontSize: 13,
        fontWeight: active ? 800 : 600,
        color: active ? theme.palette.primary.contrastText : theme.palette.text.primary,
        bgcolor: active ? theme.palette.primary.main : 'transparent',
        borderColor: active ? theme.palette.primary.main : theme.palette.divider,
        '&:hover, &.MuiChip-clickable:hover': {
          bgcolor: active ? theme.palette.primary.dark : alpha(theme.palette.primary.main, 0.08),
        },
      })}
    />
  )
}

function useEn() {
  return useI18n().language === 'en'
}

/** Feature → các màn hình dùng feature đó (từ appPages) */
function useFeatureScreens(): Map<string, string[]> {
  const { t } = useI18n()
  return useMemo(() => {
    const map = new Map<string, string[]>()
    for (const page of appPages) {
      if (!page.perm) continue
      const name = page.label ? t.nav[page.label] : page.path
      const list = map.get(page.perm[0]) ?? []
      if (!list.includes(name)) list.push(name)
      map.set(page.perm[0], list)
    }
    return map
  }, [t])
}

function assignKey(row: AssignRow): string {
  return [row.roleCode, row.empCode, row.fac, row.dept, row.section, row.line, row.grp, row.maxBand, row.validTo].join('|')
}

function describeAssign(row: AssignRow, en: boolean): string {
  const parts = [
    row.empCode && `${en ? 'Emp' : 'MSNV'} ${row.empCode}`,
    row.fac && `Fac ${row.fac}`,
    row.dept && `Dept ${row.dept}`,
    row.section && `Section ${row.section}`,
    row.line && `Line ${row.line}`,
    row.grp && `Group ${row.grp}`,
    row.maxBand != null && `Band ≤ ${row.maxBand}`,
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : (en ? 'Everyone' : 'Mọi người')
}

// =========================================================
// MAIN
// =========================================================

export function PermissionManager() {
  const en = useEn()
  const canView = usePerm(PERM.PERMISSION, ACTION.VIEW)
  const canEdit = usePerm(PERM.PERMISSION, ACTION.EDIT)

  const [data, setData] = useState<PermissionOverview | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setData(await fetchPermissionOverview())
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (canView) void load()
  }, [canView, load])

  if (!canView) {
    return (
      <Alert severity="info" variant="outlined">
        {en
          ? <>You need <Code>PERMISSION / V</Code> to manage permissions (ADMIN has it).</>
          : <>Cần quyền <Code>PERMISSION / V</Code> để quản lý phân quyền (ADMIN có sẵn).</>}
      </Alert>
    )
  }

  return (
    <>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
        <Typography color="text.secondary" sx={{ fontSize: 14 }}>
          {en
            ? 'Changes are written straight to RolePerm / Assign (app PCW) and apply within 60 seconds — no SQL, no BE code change.'
            : 'Thay đổi ghi thẳng vào RolePerm / Assign (app PCW), có hiệu lực trong vòng 60 giây — không cần SQL, không sửa code BE.'}
        </Typography>
        <Button size="small" startIcon={loading ? <CircularProgress size={14} /> : <RefreshRoundedIcon />} onClick={() => void load()} disabled={loading}>
          {en ? 'Reload' : 'Tải lại'}
        </Button>
      </Stack>

      {!canEdit && (
        <Alert severity="warning" variant="outlined" sx={{ py: 0 }}>
          {en ? <>Read-only: you lack <Code>PERMISSION / E</Code>.</> : <>Chỉ xem: bạn chưa có quyền <Code>PERMISSION / E</Code>.</>}
        </Alert>
      )}

      {error && <Alert severity="error">{error}</Alert>}

      {data && (
        <>
          <RolePermMatrix data={data} canEdit={canEdit} onChanged={load} />
          <AssignList data={data} canEdit={canEdit} onChanged={load} />
        </>
      )}

      <EmpAccessChecker />

      <Alert severity="warning" variant="outlined" sx={{ py: 0.25 }}>
        {en
          ? <>Re-running <Code>sql/f2_pc_permission_seed.sql</Code> deletes everything added here.</>
          : <>Chạy lại <Code>sql/f2_pc_permission_seed.sql</Code> sẽ xóa mọi quyền đã thêm ở màn này.</>}
      </Alert>
    </>
  )
}

// =========================================================
// 1. ROLE × FEATURE × ACTION
// =========================================================

interface SectionProps {
  data: PermissionOverview
  canEdit: boolean
  onChanged: () => Promise<void>
}

function RolePermMatrix({ data, canEdit, onChanged }: SectionProps) {
  const en = useEn()
  const screens = useFeatureScreens()

  const [role, setRole] = useState<string>(() => data.roles.find((r) => r === 'PC') ?? data.roles[0] ?? '')
  const [extraRoles, setExtraRoles] = useState<string[]>([])
  const [newRole, setNewRole] = useState('')
  const [newFeature, setNewFeature] = useState('')
  /** Feature vừa thêm / vừa sửa của role đang chọn: vẫn hiện dù chưa (hoặc không còn) quyền nào, tới khi đổi role */
  const [pinned, setPinned] = useState<string[]>([])
  const [saving, setSaving] = useState<string | null>(null)

  function selectRole(next: string) {
    setRole(next)
    setPinned([])
    setNewFeature('')
  }

  const roles = useMemo(() => [...new Set([...data.roles, ...extraRoles])].sort(), [data.roles, extraRoles])

  const rowsOfRole = useMemo(
    () => data.rolePerms.filter((r) => r.roleCode.toUpperCase() === role),
    [data.rolePerms, role],
  )
  const superRow = rowsOfRole.find((r) => r.locked)

  const allFeatures = useMemo(() => {
    const set = new Set<string>(Object.values(PERM))
    data.rolePerms.forEach((r) => { if (!r.locked) set.add(r.feature.toUpperCase()) })
    return [...set].sort()
  }, [data.rolePerms])

  function actionsOf(feature: string): string[] {
    return rowsOfRole.find((r) => r.feature.toUpperCase() === feature)?.actions ?? []
  }

  // Chỉ hiện feature role đang có quyền (+ feature vừa thêm/sửa); còn lại nằm trong ô "Cấp thêm feature"
  const visible = useMemo(() => {
    const set = new Set<string>(pinned)
    rowsOfRole.forEach((r) => { if (!r.locked && r.actions.length) set.add(r.feature.toUpperCase()) })
    return [...set].sort()
  }, [rowsOfRole, pinned])

  const available = useMemo(() => allFeatures.filter((f) => !visible.includes(f)), [allFeatures, visible])

  async function toggle(feature: string, action: string) {
    const current = actionsOf(feature)
    const next = current.includes(action) ? current.filter((a) => a !== action) : [...current, action]
    setSaving(feature)
    setPinned((prev) => (prev.includes(feature) ? prev : [...prev, feature]))
    try {
      await saveRolePerm(role, feature, next)
      notify.success(en ? `Saved ${role} · ${feature}` : `Đã lưu ${role} · ${feature}`)
      await onChanged()
    } catch (e) {
      notify.error(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(null)
    }
  }

  function addRole(event: FormEvent) {
    event.preventDefault()
    const code = newRole.trim().toUpperCase()
    if (!CODE_RE.test(code)) {
      notify.error(en ? 'Role code: A-Z, 0-9, _ only.' : 'Mã role chỉ gồm A-Z, 0-9, _.')
      return
    }
    setExtraRoles((prev) => [...prev, code])
    selectRole(code)
    setNewRole('')
  }

  function addFeature(value: string | null) {
    const code = (value ?? '').trim().toUpperCase()
    if (!code) return
    if (!CODE_RE.test(code)) {
      notify.error(en ? 'Feature code: A-Z, 0-9, _ only.' : 'Mã feature chỉ gồm A-Z, 0-9, _.')
      return
    }
    setPinned((prev) => (prev.includes(code) ? prev : [...prev, code]))
    setNewFeature('')
  }

  const screenText = (feature: string) =>
    screens.get(feature)?.join(', ') ?? (en ? 'API / not in menu' : 'API / không có trong menu')

  return (
    <Block title={en ? '1. What each role can do (RolePerm)' : '1. Role được làm gì (RolePerm)'}>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.6, alignItems: 'center' }}>
        {roles.map((r) => (
          <SelectChip key={r} label={r} active={r === role} onClick={() => selectRole(r)} />
        ))}
        {canEdit && (
          <Box component="form" onSubmit={addRole} sx={{ display: 'flex', gap: 0.5 }}>
            <TextField size="small" value={newRole} onChange={(e) => setNewRole(e.target.value)} placeholder={en ? 'New role' : 'Role mới'} sx={{ width: 130 }} />
            <IconButton type="submit" size="small" aria-label={en ? 'Add role' : 'Thêm role'}><AddRoundedIcon /></IconButton>
          </Box>
        )}
      </Stack>

      {superRow ? (
        <Alert severity="info" icon={<LockRoundedIcon />} sx={{ mt: 1 }}>
          {en
            ? <>Role <b>{role}</b> has full access (<Code>*</Code>). This row can only be changed in the DB.</>
            : <>Role <b>{role}</b> có toàn quyền (<Code>*</Code>). Dòng này chỉ sửa được trong DB.</>}
        </Alert>
      ) : role && visible.length === 0 ? (
        <Alert severity="info" variant="outlined" sx={{ mt: 1 }}>
          {en
            ? <>Role <b>{role}</b> has no permissions yet{canEdit ? ' — pick a feature below to grant one.' : '.'}</>
            : <>Role <b>{role}</b> chưa có quyền nào{canEdit ? ' — chọn feature bên dưới để cấp quyền.' : '.'}</>}
        </Alert>
      ) : role ? (
        <TableContainer sx={tableBoxSx}>
          <Table size="small" aria-label={en ? 'Permissions of role' : 'Quyền của role'}>
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 800 }}>Feature</TableCell>
                <TableCell sx={{ fontWeight: 800 }}>{en ? 'Screens' : 'Màn hình'}</TableCell>
                {ACTIONS.map((a) => (
                  <TableCell key={a} align="center" sx={{ fontWeight: 800, width: 64 }}>
                    <Tooltip title={ACTION_LABEL[a][en ? 'en' : 'vi']}><span>{a}</span></Tooltip>
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {visible.map((feature) => {
                const actions = actionsOf(feature)
                const busy = saving === feature
                return (
                  <TableRow key={feature} hover sx={{ opacity: actions.length ? 1 : 0.65 }}>
                    <TableCell><Code>{feature}</Code></TableCell>
                    <TableCell sx={{ fontSize: 13.5, color: 'text.secondary' }}>{screenText(feature)}</TableCell>
                    {ACTIONS.map((a) => (
                      <TableCell key={a} align="center" padding="checkbox">
                        {busy ? <CircularProgress size={14} /> : (
                          <Checkbox
                            size="small"
                            checked={actions.includes(a) || actions.includes('*')}
                            disabled={!canEdit || saving != null || actions.includes('*')}
                            onChange={() => void toggle(feature, a)}
                            slotProps={{ input: { 'aria-label': `${role} ${feature} ${a}` } }}
                          />
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </TableContainer>
      ) : null}

      {canEdit && !superRow && role && (
        <Box sx={{ mt: 1, display: 'flex', gap: 0.75, alignItems: 'center', flexWrap: 'wrap' }}>
          <Autocomplete
            freeSolo
            size="small"
            options={available}
            value={null}
            inputValue={newFeature}
            onInputChange={(_, value, reason) => { if (reason !== 'reset') setNewFeature(value) }}
            onChange={(_, value) => addFeature(typeof value === 'string' ? value : null)}
            sx={{ width: 340 }}
            renderOption={({ key, ...props }, option) => (
              <Box component="li" key={key} {...props} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start !important' }}>
                <Typography sx={{ fontSize: 13.5, fontWeight: 700 }}>{option}</Typography>
                <Typography color="text.secondary" sx={{ fontSize: 12.5 }}>{screenText(option)}</Typography>
              </Box>
            )}
            renderInput={(params) => (
              <TextField {...params} placeholder={en ? `Grant ${role} another feature…` : `Cấp thêm feature cho ${role}…`} />
            )}
          />
          <IconButton size="small" onClick={() => addFeature(newFeature)} disabled={!newFeature.trim()} aria-label={en ? 'Add feature row' : 'Thêm dòng feature'}>
            <AddRoundedIcon />
          </IconButton>
          <Typography color="text.disabled" sx={{ fontSize: 12.5 }}>
            {en ? 'Pick a feature, then tick V/C/E/D/X. Unticking everything removes it.' : 'Chọn feature rồi tick V/C/E/D/X. Bỏ tick hết = thu hồi.'}
          </Typography>
        </Box>
      )}
    </Block>
  )
}

// =========================================================
// 2. ASSIGN
// =========================================================

function AssignList({ data, canEdit, onChanged }: SectionProps) {
  const en = useEn()
  const [filterRole, setFilterRole] = useState<string>('')
  const [form, setForm] = useState<AssignRow>(EMPTY_ASSIGN)
  const [adding, setAdding] = useState(false)
  const [confirm, setConfirm] = useState<AssignRow | null>(null)
  const [deleting, setDeleting] = useState(false)

  const rows = useMemo(
    () => (filterRole ? data.assigns.filter((a) => a.roleCode.toUpperCase() === filterRole) : data.assigns),
    [data.assigns, filterRole],
  )

  function setField<K extends keyof AssignRow>(key: K, value: string) {
    const v = value.trim() === '' ? null : value
    setForm((prev) => ({ ...prev, [key]: key === 'maxBand' ? (v == null ? null : Number(v)) : v }))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setAdding(true)
    try {
      await addAssign({ ...form, roleCode: form.roleCode.trim().toUpperCase() })
      notify.success(en ? 'Assignment added' : 'Đã thêm dòng gán quyền')
      setForm({ ...EMPTY_ASSIGN, roleCode: form.roleCode })
      await onChanged()
    } catch (e) {
      notify.error(e instanceof Error ? e.message : String(e))
    } finally {
      setAdding(false)
    }
  }

  async function doDelete() {
    if (!confirm) return
    setDeleting(true)
    try {
      await deleteAssign(confirm)
      notify.success(en ? 'Assignment removed' : 'Đã xóa dòng gán quyền')
      setConfirm(null)
      await onChanged()
    } catch (e) {
      notify.error(e instanceof Error ? e.message : String(e))
    } finally {
      setDeleting(false)
    }
  }

  const today = new Date().toISOString().slice(0, 10)

  return (
    <Block title={en ? '2. Who has which role (Assign)' : '2. Ai có role nào (Assign)'}>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.6 }}>
        <SelectChip label={en ? 'All' : 'Tất cả'} active={filterRole === ''} onClick={() => setFilterRole('')} />
        {data.roles.map((r) => (
          <SelectChip key={r} label={r} active={r === filterRole} onClick={() => setFilterRole(r)} />
        ))}
      </Stack>

      <TableContainer sx={{ ...tableBoxSx, maxHeight: 420 }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 800 }}>Role</TableCell>
              <TableCell sx={{ fontWeight: 800 }}>{en ? 'Applies to' : 'Áp dụng cho'}</TableCell>
              <TableCell sx={{ fontWeight: 800 }}>{en ? 'Valid to' : 'Hết hạn'}</TableCell>
              <TableCell sx={{ fontWeight: 800 }}>{en ? 'Note' : 'Ghi chú'}</TableCell>
              {canEdit && <TableCell sx={{ width: 48 }} />}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row, index) => {
              const expired = row.validTo != null && row.validTo < today
              return (
                <TableRow key={`${assignKey(row)}#${index}`} hover sx={{ opacity: expired ? 0.5 : 1 }}>
                  <TableCell><Code>{row.roleCode}</Code></TableCell>
                  <TableCell sx={{ fontSize: 13.5 }}>{describeAssign(row, en)}</TableCell>
                  <TableCell sx={{ fontSize: 13.5, whiteSpace: 'nowrap' }}>
                    {row.validTo ?? '—'}{expired && <Chip size="small" label={en ? 'expired' : 'hết hạn'} sx={{ ml: 0.5 }} />}
                  </TableCell>
                  <TableCell sx={{ fontSize: 13.5, color: 'text.secondary' }}>{row.note}</TableCell>
                  {canEdit && (
                    <TableCell padding="checkbox">
                      <IconButton size="small" color="error" aria-label={en ? 'Remove' : 'Xóa'} onClick={() => setConfirm(row)}>
                        <DeleteOutlineRoundedIcon fontSize="small" />
                      </IconButton>
                    </TableCell>
                  )}
                </TableRow>
              )
            })}
            {rows.length === 0 && (
              <TableRow><TableCell colSpan={5} sx={{ textAlign: 'center', color: 'text.secondary' }}>{en ? 'No rows' : 'Không có dòng nào'}</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {canEdit && (
        <Card sx={{ mt: 1 }}>
          <Typography sx={{ fontSize: 14, fontWeight: 800, mb: 1 }}>{en ? 'Add assignment' : 'Thêm dòng gán quyền'}</Typography>
          <Box
            component="form"
            onSubmit={submit}
            sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, gap: 1 }}
          >
            <TextField
              select size="small" required label="Role" value={form.roleCode}
              onChange={(e) => setForm((prev) => ({ ...prev, roleCode: e.target.value }))}
            >
              {data.roles.map((r) => <MenuItem key={r} value={r}>{r}</MenuItem>)}
            </TextField>
            <TextField size="small" label={en ? 'Employee code' : 'MSNV'} value={form.empCode ?? ''} onChange={(e) => setField('empCode', e.target.value)} />
            <TextField size="small" label="Fac" value={form.fac ?? ''} onChange={(e) => setField('fac', e.target.value)} />
            <TextField size="small" label="Dept" value={form.dept ?? ''} onChange={(e) => setField('dept', e.target.value)} />
            <TextField size="small" label="Section" value={form.section ?? ''} onChange={(e) => setField('section', e.target.value)} />
            <TextField size="small" label="Line" value={form.line ?? ''} onChange={(e) => setField('line', e.target.value)} />
            <TextField size="small" label="Group" value={form.grp ?? ''} onChange={(e) => setField('grp', e.target.value)} />
            <TextField size="small" type="number" label="Max band" value={form.maxBand ?? ''} onChange={(e) => setField('maxBand', e.target.value)} slotProps={{ htmlInput: { min: 1, max: 20 } }} />
            <TextField size="small" type="date" label={en ? 'Valid to' : 'Hết hạn'} value={form.validTo ?? ''} onChange={(e) => setField('validTo', e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField size="small" label={en ? 'Note / approver' : 'Ghi chú / người duyệt'} value={form.note ?? ''} onChange={(e) => setField('note', e.target.value)} sx={{ gridColumn: { md: 'span 2' } }} />
            <Button type="submit" variant="contained" startIcon={adding ? <CircularProgress size={14} color="inherit" /> : <AddRoundedIcon />} disabled={adding || !form.roleCode}>
              {en ? 'Add' : 'Thêm'}
            </Button>
          </Box>
          <Typography color="text.disabled" sx={{ mt: 0.75, fontSize: 12.5 }}>
            {en
              ? 'Empty fields = no filter on that column. At least one condition is required (except role USER).'
              : 'Ô để trống = không lọc theo cột đó. Phải có ít nhất 1 điều kiện (trừ role USER).'}
          </Typography>
        </Card>
      )}

      <Dialog open={confirm != null} onClose={() => !deleting && setConfirm(null)}>
        <DialogTitle>{en ? 'Remove assignment?' : 'Xóa dòng gán quyền?'}</DialogTitle>
        <DialogContent>
          {confirm && (
            <Typography sx={{ fontSize: 14.5 }}>
              <Code>{confirm.roleCode}</Code> — {describeAssign(confirm, en)}
              {confirm.validTo && ` (${en ? 'valid to' : 'hết hạn'} ${confirm.validTo})`}
            </Typography>
          )}
          <Typography color="text.secondary" sx={{ mt: 1, fontSize: 13.5 }}>
            {en ? 'Affected employees lose this role within 60 seconds.' : 'Nhân viên liên quan sẽ mất role này trong vòng 60 giây.'}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(null)} disabled={deleting}>{en ? 'Cancel' : 'Hủy'}</Button>
          <Button color="error" variant="contained" onClick={() => void doDelete()} disabled={deleting}>
            {deleting ? <CircularProgress size={16} color="inherit" /> : (en ? 'Remove' : 'Xóa')}
          </Button>
        </DialogActions>
      </Dialog>
    </Block>
  )
}

// =========================================================
// 3. KIỂM TRA QUYỀN 1 NV
// =========================================================

function EmpAccessChecker() {
  const en = useEn()
  const [empCode, setEmpCode] = useState('')
  const [result, setResult] = useState<EmpAccess | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function check(event: FormEvent) {
    event.preventDefault()
    if (!empCode.trim()) return
    setLoading(true)
    setError(null)
    try {
      setResult(await fetchEmpAccess(empCode))
    } catch (e) {
      setResult(null)
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  const perms = result ? Object.entries(result.perms).sort(([a], [b]) => a.localeCompare(b)) : []

  return (
    <Block title={en ? '3. Check an employee' : '3. Kiểm tra quyền 1 nhân viên'}>
      <Box component="form" onSubmit={check} sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
        <TextField size="small" value={empCode} onChange={(e) => setEmpCode(e.target.value)} placeholder={en ? 'Employee code' : 'MSNV'} sx={{ width: 200 }} />
        <Button type="submit" variant="outlined" startIcon={loading ? <CircularProgress size={14} /> : <PersonSearchOutlinedIcon />} disabled={loading || !empCode.trim()}>
          {en ? 'Check' : 'Kiểm tra'}
        </Button>
      </Box>
      {error && <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>}
      {result && (
        <Card sx={{ mt: 1 }}>
          <Typography sx={{ fontSize: 14 }}>
            <b>{result.empCode}</b> — {en ? 'roles' : 'role'}:{' '}
            {result.roles.length ? result.roles.map((r) => <Chip key={r} size="small" label={r} sx={{ mr: 0.5 }} />) : (en ? 'none' : 'không có')}
          </Typography>
          {perms.length > 0 ? (
            <Box sx={{ mt: 1, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' }, gap: 0.5 }}>
              {perms.map(([feature, actions]) => (
                <Typography key={feature} sx={{ fontSize: 13.5 }}>
                  <Code>{feature}</Code> {actions.join(', ')}
                </Typography>
              ))}
            </Box>
          ) : (
            <Typography color="text.secondary" sx={{ mt: 0.75, fontSize: 13.5 }}>{en ? 'No permissions.' : 'Không có quyền nào.'}</Typography>
          )}
        </Card>
      )}
    </Block>
  )
}
