import { useSyncExternalStore } from 'react'

import { HOLIDAYS, holidayOn, type Holiday, type HolidayTheme } from '../../utils/holidays'
import { loadPreference, savePreference } from '../../utils/uiPreferences'

export interface HolidayState {
  holiday: Holiday | null
  // theme người dùng chọn cho dịp này (chưa chọn: theme đầu tiên)
  theme: HolidayTheme | null
  enabled: boolean
}

const CHECK_INTERVAL_MS = 60_000
const listeners = new Set<() => void>()

// Chỉ khi dev: ?holiday=tet hoặc ?holiday=tet.lion để xem thử. Bản production bỏ qua param này
const forced = import.meta.env.DEV && typeof window !== 'undefined'
  ? new URLSearchParams(window.location.search).get('holiday')?.split('.') ?? null
  : null

function read(): HolidayState {
  const holiday = HOLIDAYS.find((h) => h.id === forced?.[0]) ?? holidayOn(new Date())
  if (!holiday) return { holiday: null, theme: null, enabled: false }

  const chosen = forced?.[1] ?? loadPreference(`holiday-theme:${holiday.id}`)

  return {
    holiday,
    theme: holiday.themes.find((theme) => theme === chosen) ?? holiday.themes[0],
    enabled: loadPreference('holiday-decor') !== false,
  }
}

let state = read()

function refresh() {
  const next = read()
  if (next.holiday === state.holiday && next.theme === state.theme && next.enabled === state.enabled) return
  state = next
  listeners.forEach((listener) => listener())
}

let timer: number | undefined

function subscribe(listener: () => void) {
  listeners.add(listener)
  // màn hình mở suốt ngày đêm: qua 0h thì tự đổi
  timer ??= window.setInterval(refresh, CHECK_INTERVAL_MS)

  return () => {
    listeners.delete(listener)
    if (listeners.size) return
    window.clearInterval(timer)
    timer = undefined
  }
}

export const useHoliday = () => useSyncExternalStore(subscribe, () => state)

export function setHolidayTheme(holiday: Holiday, theme: HolidayTheme) {
  savePreference(`holiday-theme:${holiday.id}`, theme)
  if (forced) state = { ...state, theme }
  if (forced) listeners.forEach((listener) => listener())
  else refresh()
}

export function setHolidayEnabled(enabled: boolean) {
  savePreference('holiday-decor', enabled)
  refresh()
}
