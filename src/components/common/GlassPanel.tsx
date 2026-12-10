import { Paper, type PaperProps, type SxProps, type Theme } from '@mui/material'
import type { ReactNode } from 'react'
import { glassPanelSx, uiTokens } from '../../theme/uiTokens'

// Thuộc tính HTML khác (role, tabIndex, onClick, aria-*…) được chuyển thẳng xuống Paper
interface GlassPanelProps extends Omit<PaperProps, 'children' | 'sx' | 'elevation' | 'className'> {
  children: ReactNode
  sx?: SxProps<Theme>
}

export function GlassPanel({ children, sx, ...rest }: GlassPanelProps) {
  const additionalSx = Array.isArray(sx) ? sx : sx ? [sx] : []

  return (
    <Paper
      {...rest}
      elevation={0}
      // marker for MainLayout: blur is paused while the page slides
      className="app-glass"
      sx={[
        (theme) => ({
          ...glassPanelSx(theme),
          borderRadius: uiTokens.card.borderRadius,
        }),
        ...additionalSx,
      ]}
    >
      {children}
    </Paper>
  )
}
