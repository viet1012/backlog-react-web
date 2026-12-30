import { lazy, Suspense } from 'react'

import { useHoliday } from './holidayStore'

// Tranh vẽ chỉ tải khi đang có dịp lễ
const HeaderDecor = lazy(() => import('./HolidayDecor').then((m) => ({ default: m.HolidayHeaderDecor })))
const SidebarDecor = lazy(() => import('./HolidayDecor').then((m) => ({ default: m.HolidaySidebarDecor })))
const BrandDecor = lazy(() => import('./HolidayDecor').then((m) => ({ default: m.HolidayBrandDecor })))
const LogoBadge = lazy(() => import('./HolidayDecor').then((m) => ({ default: m.HolidayLogoBadge })))

export function HeaderHoliday({ quietMedia }: { quietMedia?: string }) {
  const { theme, enabled } = useHoliday()
  return theme && enabled ? <Suspense fallback={null}><HeaderDecor theme={theme} quietMedia={quietMedia} /></Suspense> : null
}

export function SidebarHoliday() {
  const { theme, enabled } = useHoliday()
  return theme && enabled ? <Suspense fallback={null}><SidebarDecor theme={theme} /></Suspense> : null
}

export function BrandHoliday() {
  const { theme, enabled } = useHoliday()
  return theme && enabled ? <Suspense fallback={null}><BrandDecor theme={theme} /></Suspense> : null
}

export function LogoHoliday() {
  const { theme, enabled } = useHoliday()
  return theme && enabled ? <Suspense fallback={null}><LogoBadge theme={theme} /></Suspense> : null
}
