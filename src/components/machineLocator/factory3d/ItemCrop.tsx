import { Box } from '@mui/material'
import { useEffect, useRef, useState } from 'react'

import { PanelButton } from '../MachineInfo'
import type { FactoryEditor } from './FactoryEditor'
import type { Rect } from './types'
import { useFactory3DMessages } from './useFactory3DMessages'

// Mảnh bản vẽ gốc phóng to quanh một khung, để đọc mã
export function ItemCrop({ editor, rect }: { editor: FactoryEditor, rect: Rect }) {
  const t = useFactory3DMessages()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [turns, setTurns] = useState(0)

  const [x0, y0, x1, y1] = rect
  const ratio = turns % 2 ? (x1 - x0) / (y1 - y0) : (y1 - y0) / (x1 - x0)
  const height = Math.round(Math.min(560, Math.max(260, 600 * ratio)))

  useEffect(() => {
    if (canvasRef.current) editor.drawCrop(canvasRef.current, [x0, y0, x1, y1], turns)
  }, [editor, x0, y0, x1, y1, turns, height])

  return (
    <Box sx={{ my: 1 }}>
      <Box
        component="canvas"
        ref={canvasRef}
        width={600}
        height={height}
        sx={{ display: 'block', width: '100%', border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: '#fff' }}
      />
      <PanelButton sx={{ mt: 0.75 }} onClick={() => setTurns((n) => (n + 1) % 4)}>{t.rotateCrop}</PanelButton>
    </Box>
  )
}
