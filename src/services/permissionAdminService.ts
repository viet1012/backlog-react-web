import { API_BASE_URL } from '../config/api'
import { apiFetch, errorMessageOf } from './apiClient'

// =========================================================
// QUẢN LÝ QUYỀN – API backlog-be /api/production-control/admin/permissions
// (feature PERMISSION: V xem, E sửa; chỉ AppCode PCW). Xem backlog-be docs/auth/README.md mục 10.
// =========================================================

const API_URL = `${API_BASE_URL.replace(/\/$/, '')}/api/production-control/admin/permissions`

export interface RolePermRow {
  roleCode: string
  feature: string
  actions: string[]
  /** Dòng '*' (toàn quyền) – chỉ sửa trong DB */
  locked: boolean
}

export interface AssignRow {
  roleCode: string
  empCode: string | null
  fac: string | null
  dept: string | null
  section: string | null
  line: string | null
  grp: string | null
  maxBand: number | null
  /** yyyy-MM-dd */
  validTo: string | null
  note: string | null
}

export interface PermissionOverview {
  rolePerms: RolePermRow[]
  assigns: AssignRow[]
  roles: string[]
  actions: string[]
}

export interface EmpAccess {
  empCode: string
  roles: string[]
  perms: Record<string, string[]>
}

export class PermissionAdminError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'PermissionAdminError'
    this.status = status
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (init.body) headers['Content-Type'] = 'application/json'

  let res: Response
  try {
    // 403 đã có toast chung trong apiFetch → silentForbidden để không báo 2 lần
    res = await apiFetch(`${API_URL}${path}`, { cache: 'no-store', ...init, headers, silentForbidden: true })
  } catch (e) {
    throw new PermissionAdminError(e instanceof Error ? e.message : 'Không kết nối được máy chủ.', 0)
  }

  if (res.status === 204 || res.status === 201) return undefined as T

  const body = await res.json().catch(() => null)

  if (!res.ok) {
    throw new PermissionAdminError(errorMessageOf(body) ?? `HTTP ${res.status}`, res.status)
  }

  return body as T
}

export function fetchPermissionOverview(): Promise<PermissionOverview> {
  return request<PermissionOverview>('')
}

export function fetchEmpAccess(empCode: string): Promise<EmpAccess> {
  return request<EmpAccess>(`/employees/${encodeURIComponent(empCode.trim())}`)
}

/** actions rỗng = xóa dòng RolePerm */
export function saveRolePerm(roleCode: string, feature: string, actions: string[]): Promise<void> {
  return request<void>('/role-perm', { method: 'PUT', body: JSON.stringify({ roleCode, feature, actions }) })
}

export function addAssign(row: AssignRow): Promise<void> {
  return request<void>('/assign', { method: 'POST', body: JSON.stringify(row) })
}

export function deleteAssign(row: AssignRow): Promise<void> {
  return request<void>('/assign/delete', { method: 'POST', body: JSON.stringify(row) })
}
