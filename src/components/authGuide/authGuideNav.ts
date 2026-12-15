import { createContext, useContext } from 'react'

import { loadPreference, savePreference } from '../../utils/uiPreferences'
import type { AuthGuideSection } from './authGuideSections'

// Tab SSO & Session: chọn theo người đọc (Hiểu cách chạy | Thêm SSO cho web khác | Vận hành)
export type SsoView = 'flow' | 'integrate' | 'ops'
const SSO_VIEW_PREF = 'ai-logs:sso-view'

export function loadSsoView(): SsoView {
  const v = loadPreference(SSO_VIEW_PREF)
  return v === 'integrate' || v === 'ops' ? v : 'flow'
}

export function saveSsoView(view: SsoView) {
  savePreference(SSO_VIEW_PREF, view)
}

// Chuyển tab con Phân quyền từ trong nội dung (thẻ "Bạn muốn làm gì?", link "xem thêm")
export const AuthGuideNavContext = createContext<(section: AuthGuideSection) => void>(() => {})

export function useAuthGuideNav() {
  return useContext(AuthGuideNavContext)
}
