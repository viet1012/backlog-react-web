import AccountTreeOutlinedIcon from '@mui/icons-material/AccountTreeOutlined'
import AddBoxOutlinedIcon from '@mui/icons-material/AddBoxOutlined'
import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined'
import BuildOutlinedIcon from '@mui/icons-material/BuildOutlined'
import CodeRoundedIcon from '@mui/icons-material/CodeRounded'
import ExploreOutlinedIcon from '@mui/icons-material/ExploreOutlined'
import KeyOutlinedIcon from '@mui/icons-material/KeyOutlined'
import LoginRoundedIcon from '@mui/icons-material/LoginRounded'
import ManageAccountsOutlinedIcon from '@mui/icons-material/ManageAccountsOutlined'
import RuleRoundedIcon from '@mui/icons-material/RuleRounded'
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined'
import type { ReactElement } from 'react'

import type { Language } from '../../utils/uiPreferences'
import { loadPreference, savePreference } from '../../utils/uiPreferences'

// Tab "Phân quyền" (trang Admin): 4 nhóm theo mục đích, mỗi nhóm có tab con (section).
// File nhẹ, nằm trong chunk trang; nội dung (AuthGuidePanel) tách chunk riêng.
// URL và localStorage lưu section (giữ nguyên id cũ → link cũ ?section=… vẫn mở đúng).

export type AuthGuideGroup = 'overview' | 'admin' | 'learn' | 'dev'

export type AuthGuideSection = 'mine' | 'manage' | 'roles' | 'how' | 'sso' | 'tables' | 'newScreen' | 'trouble'

export const AUTH_GUIDE_GROUPS: { value: AuthGuideGroup; icon: ReactElement; label: Record<Language, string> }[] = [
  { value: 'overview', icon: <ExploreOutlinedIcon />, label: { vi: 'Tổng quan', en: 'Overview' } },
  { value: 'admin', icon: <AdminPanelSettingsOutlinedIcon />, label: { vi: 'Quản lý quyền', en: 'Manage' } },
  { value: 'learn', icon: <AccountTreeOutlinedIcon />, label: { vi: 'Cách hoạt động', en: 'How it works' } },
  { value: 'dev', icon: <CodeRoundedIcon />, label: { vi: 'Kỹ thuật', en: 'Developer' } },
]

export const AUTH_GUIDE_SECTIONS: { value: AuthGuideSection; group: AuthGuideGroup; icon: ReactElement; label: Record<Language, string> }[] = [
  { value: 'mine', group: 'overview', icon: <ExploreOutlinedIcon />, label: { vi: 'Tổng quan', en: 'Overview' } },
  { value: 'manage', group: 'admin', icon: <ManageAccountsOutlinedIcon />, label: { vi: 'Chỉnh quyền', en: 'Edit permissions' } },
  { value: 'roles', group: 'admin', icon: <RuleRoundedIcon />, label: { vi: 'Quy tắc gán & thử', en: 'Assign rules & simulator' } },
  { value: 'how', group: 'learn', icon: <LoginRoundedIcon />, label: { vi: 'Đăng nhập & quyền', en: 'Login & permissions' } },
  { value: 'sso', group: 'learn', icon: <KeyOutlinedIcon />, label: { vi: 'SSO & Session', en: 'SSO & Session' } },
  { value: 'tables', group: 'learn', icon: <TableChartOutlinedIcon />, label: { vi: 'Bảng dữ liệu', en: 'Tables' } },
  { value: 'newScreen', group: 'dev', icon: <AddBoxOutlinedIcon />, label: { vi: 'Thêm màn hình', en: 'New screen' } },
  { value: 'trouble', group: 'dev', icon: <BuildOutlinedIcon />, label: { vi: 'Sự cố', en: 'Troubleshooting' } },
]

export const DEFAULT_AUTH_SECTION: AuthGuideSection = 'mine'

export function groupOfSection(section: AuthGuideSection): AuthGuideGroup {
  return AUTH_GUIDE_SECTIONS.find((s) => s.value === section)?.group ?? 'overview'
}

export function authSectionLabel(section: AuthGuideSection, language: Language): string {
  return AUTH_GUIDE_SECTIONS.find((s) => s.value === section)?.label[language] ?? section
}

const PREF_KEY = 'ai-logs:auth-section'

export function loadAuthGuideSection(): AuthGuideSection {
  const stored = loadPreference(PREF_KEY)
  return AUTH_GUIDE_SECTIONS.some((s) => s.value === stored) ? (stored as AuthGuideSection) : DEFAULT_AUTH_SECTION
}

export function saveAuthGuideSection(section: AuthGuideSection) {
  savePreference(PREF_KEY, section)
}
