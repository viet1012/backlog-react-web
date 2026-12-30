import { Box, Chip, Switch, Typography } from '@mui/material'
import { CelebrationRounded } from '@mui/icons-material'

import { useI18n } from '../../i18n/useI18n'
import { setHolidayEnabled, setHolidayTheme, useHoliday } from './holidayStore'

/** Mục trong Cài đặt, chỉ hiện khi đang có dịp lễ: bật / tắt và chọn theme. */
export function HolidaySettings() {
  const { t } = useI18n()
  const { holiday, theme, enabled } = useHoliday()
  if (!holiday) return null

  return (
    <Box sx={{ px: 0.75, py: 0.6, borderRadius: '10px', bgcolor: 'action.hover' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <CelebrationRounded sx={{ fontSize: 17, color: 'text.secondary' }} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography noWrap sx={{ fontSize: 12, fontWeight: 700, lineHeight: 1.2 }}>
            {t.holiday.title}
          </Typography>
          <Typography noWrap sx={{ fontSize: 10, color: 'text.secondary', lineHeight: 1.2 }}>
            {t.holiday.names[holiday.id]}
          </Typography>
        </Box>
        <Switch
          size="small"
          checked={enabled}
          onChange={(event) => setHolidayEnabled(event.target.checked)}
          slotProps={{ input: { 'aria-label': t.holiday.title } }}
        />
      </Box>

      {enabled && holiday.themes.length > 1 && (
        <Box role="group" aria-label={t.holiday.pick} sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.75 }}>
          {holiday.themes.map((option) => (
            <Chip
              key={option}
              size="small"
              label={t.holiday.themes[option]}
              color={option === theme ? 'primary' : 'default'}
              variant={option === theme ? 'filled' : 'outlined'}
              aria-pressed={option === theme}
              onClick={() => setHolidayTheme(holiday, option)}
              sx={{ height: 22, fontSize: 11, fontWeight: 600 }}
            />
          ))}
        </Box>
      )}
    </Box>
  )
}
