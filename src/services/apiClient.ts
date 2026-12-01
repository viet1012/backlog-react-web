import { notify } from '../components/common/notify/notifyStore'
import { API_BASE_URL } from '../config/api'
import { getMessages } from '../i18n/i18nContext'
import { clearQueryCache } from '../utils/queryCache'
import { clearToken, getCurrentEmployeeId, getToken, setCurrentUser } from './authStore'

/*
 * fetch dùng chung cho mọi request tới backlog-be (/api/**, kể cả /api/pdf2cad/**):
 * - gắn Authorization: Bearer <token> (+ X-Employee-Id trong giai đoạn chuyển tiếp)
 * - 401: xóa token + user -> ProtectedRoute đưa về /login?returnUrl=<trang đang mở>
 * - 403: toast message của BE (vd "Bạn không có quyền FAC_CONFIRM/E..."), không logout
 * - 503 dạng { status, message } (không kiểm tra được phiên): toast lỗi tạm thời, không logout
 *
 * URL ngoài backlog-be (BE utility, ảnh tĩnh...) đi qua nguyên vẹn, không gắn token.
 * Các API /auth/login, /auth/register, /auth/me, /auth/logout tự gọi fetch trong authService
 * vì 401 ở đó có nghĩa khác (sai mật khẩu, token hết hạn lúc khởi động).
 */

const API_BASE = API_BASE_URL.replace(/\/+$/, '')

export interface ApiFetchInit extends RequestInit {
  /** Không hiện toast khi 403 (request nền, tự xử lý) */
  silentForbidden?: boolean
  /** Không hiện toast khi 503 (nơi gọi tự báo lỗi từ body) */
  silentUnavailable?: boolean
}

type AuthFailureOptions = Pick<ApiFetchInit, 'silentForbidden' | 'silentUnavailable'>

export function isBackendApiUrl(url: string): boolean {
  const path = url.startsWith(API_BASE) ? url.slice(API_BASE.length) : url

  return /^\/+api\//.test(path)
}

/** Header xác thực cho request tự dựng (vd. XHR upload / EventSource) */
export function authHeader(): Record<string, string> {
  const headers: Record<string, string> = {}
  const token = getToken()
  const employeeId = getCurrentEmployeeId()
  if (token) headers.Authorization = `Bearer ${token}`
  if (employeeId) headers['X-Employee-Id'] = employeeId
  return headers
}

export function handleUnauthorized(): void {
  clearToken()
  clearQueryCache()
  setCurrentUser(null)
}

/** message trong body lỗi: { status, message } (auth / Spring) hoặc { detail } (pdf2cad) */
export function errorMessageOf(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null
  const b = body as { message?: unknown; detail?: unknown }
  const value = typeof b.message === 'string' ? b.message : typeof b.detail === 'string' ? b.detail : null
  return value?.trim() || null
}

/**
 * Xử lý chung 401 / 403 / 503 sau khi đã đọc body (apiFetch, XHR upload pdf2cad).
 * Các status khác không làm gì.
 */
export function reportAuthFailure(
  status: number,
  body: unknown,
  options: AuthFailureOptions = {},
): void {
  if (status === 401) {
    handleUnauthorized()
    return
  }

  if (status === 403 && !options.silentForbidden) {
    notify.error(errorMessageOf(body) ?? getMessages().auth.forbidden, { key: 'api-forbidden' })
    return
  }

  // Chỉ lỗi phiên từ filter auth: body đúng { status, message }.
  // 503 khác (LLM bận, share OT...) có body riêng, nơi gọi tự báo.
  if (status === 503 && !options.silentUnavailable && isAuthErrorBody(body)) {
    notify.warning((body as { message: string }).message, { key: 'api-unavailable' })
  }
}

function isAuthErrorBody(body: unknown): boolean {
  if (!body || typeof body !== 'object') return false
  const keys = Object.keys(body)
  const b = body as { status?: unknown; message?: unknown }
  return keys.length === 2 && typeof b.status === 'number' && typeof b.message === 'string'
}

async function peekJson(response: Response): Promise<unknown> {
  try {
    return await response.clone().json()
  } catch {
    return null
  }
}

export async function apiFetch(
  url: string,
  init: ApiFetchInit = {},
): Promise<Response> {
  const { silentForbidden, silentUnavailable, ...requestInit } = init
  const backend = isBackendApiUrl(url)

  if (!backend) {
    return fetch(url, requestInit)
  }

  const headers = new Headers(requestInit.headers)
  const token = getToken()

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  // Giai đoạn chuyển tiếp (auth.enforce=false): BE vẫn nhận X-Employee-Id nhưng ưu tiên
  // mã NV trong token. Bỏ khi BE bật chặn.
  const employeeId = getCurrentEmployeeId()
  if (employeeId && !headers.has('X-Employee-Id')) {
    headers.set('X-Employee-Id', employeeId)
  }

  const response = await fetch(url, { ...requestInit, headers })

  if (response.status === 401) {
    handleUnauthorized()
  } else if (response.status === 403 || response.status === 503) {
    // clone: nơi gọi vẫn đọc được body
    reportAuthFailure(response.status, await peekJson(response), { silentForbidden, silentUnavailable })
  }

  return response
}
