import { DASHBOARD_URL } from '../config/api'

// =========================================================
// SSO tự động từ IT PRO Dashboard (không cần bấm từ dashboard)
//
// Mở backlog mà chưa có phiên hợp lệ -> chuyển sang <DASHBOARD_URL>/sso.html?return=<url hiện tại>.
// Dashboard còn phiên -> quay về kèm ?sso_ticket=… (main.tsx đổi lấy token như bấm từ dashboard).
// Dashboard không có phiên / lỗi -> quay về kèm ?sso_error=… -> hiện trang login như thường.
//
// Chống lặp: mỗi tab chỉ thử 1 lần / 60s (sessionStorage). Đăng xuất chủ động -> tắt trong tab đó,
// không thì vừa đăng xuất đã bị đăng nhập lại ngay.
// Chưa cấu hình VITE_DASHBOARD_URL -> tắt, chạy như cũ.
// =========================================================

export const SSO_ERROR_PARAM = 'sso_error'

const TICKET_PARAM = 'sso_ticket'
const TRIED_AT_KEY = 'sso.redirectAt'
const SUPPRESS_KEY = 'sso.suppress'
const RETRY_MS = 60_000

/** Bỏ ?sso_error khỏi thanh địa chỉ (dashboard đã trả về: không cấp được ticket). */
export function consumeSsoError(): void {
  const url = new URL(window.location.href)
  if (!url.searchParams.has(SSO_ERROR_PARAM)) return
  url.searchParams.delete(SSO_ERROR_PARAM)
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
}

/**
 * Chưa có phiên -> chuyển sang dashboard xin ticket.
 * Trả true nếu đã chuyển trang (người gọi không render / không hiện trang login).
 */
export function redirectToDashboardSso(): boolean {
  if (!DASHBOARD_URL) return false

  try {
    if (sessionStorage.getItem(SUPPRESS_KEY)) return false
    const last = Number(sessionStorage.getItem(TRIED_AT_KEY) ?? 0)
    if (Date.now() - last < RETRY_MS) return false
    sessionStorage.setItem(TRIED_AT_KEY, String(Date.now()))
  } catch {
    // storage bị chặn: không chống lặp được -> không chuyển
    return false
  }

  const back = new URL(window.location.href)
  back.searchParams.delete(TICKET_PARAM)
  back.searchParams.delete(SSO_ERROR_PARAM)

  let target: URL
  try {
    target = new URL('sso.html', DASHBOARD_URL.endsWith('/') ? DASHBOARD_URL : `${DASHBOARD_URL}/`)
  } catch {
    return false
  }
  target.searchParams.set('return', back.href)

  window.location.replace(target.href)
  return true
}

/** Đăng xuất chủ động: tab này không tự đăng nhập lại qua dashboard nữa. */
export function suppressDashboardSso(): void {
  try {
    sessionStorage.setItem(SUPPRESS_KEY, '1')
  } catch {
    // bỏ qua
  }
}
