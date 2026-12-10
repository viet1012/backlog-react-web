import { ChevronLeftRounded, ChevronRightRounded, CloseRounded, CollectionsRounded } from '@mui/icons-material'
import { Box, ButtonBase, Dialog, IconButton, Stack, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import { useCallback, useEffect, useState } from 'react'
import { pcSlideImages, slideImageUrl, slideThumbUrl } from '../../data/training/pcSlideImages'

// Dải ảnh slide gốc của 1 chủ đề + xem phóng to (← → chuyển ảnh, Esc đóng)

export function PcSlideGallery({ moduleId }: { moduleId: string }) {
  const slides = pcSlideImages[moduleId] ?? []
  const [openIndex, setOpenIndex] = useState<number | null>(null)

  const step = useCallback((delta: number) => {
    setOpenIndex((index) => (index == null ? index : (index + delta + slides.length) % slides.length))
  }, [slides.length])

  useEffect(() => {
    if (openIndex == null) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') step(1)
      if (event.key === 'ArrowLeft') step(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openIndex, step])

  if (slides.length === 0) return null
  const current = openIndex == null ? null : slides[openIndex]

  return (
    <Box sx={{ mb: 1.5 }}>
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', mb: 0.75 }}>
        <CollectionsRounded sx={{ fontSize: 17, color: 'primary.main' }} />
        <Typography sx={{ fontSize: 12.5, fontWeight: 900, color: 'text.secondary' }}>
          HÌNH MINH HỌA ({slides.length} slide) · bấm để phóng to
        </Typography>
      </Stack>

      <Box
        sx={{
          display: 'flex', gap: 1, overflowX: 'auto', pb: 0.75, scrollSnapType: 'x mandatory',
          '&::-webkit-scrollbar': { height: 6 },
          '&::-webkit-scrollbar-thumb': { borderRadius: 3, bgcolor: 'divider' },
        }}
      >
        {slides.map((item, index) => (
          <ButtonBase
            key={item.slide}
            onClick={() => setOpenIndex(index)}
            aria-label={`Phóng to slide ${item.slide}: ${item.caption}`}
            sx={(theme) => ({
              flex: '0 0 auto', width: 220, display: 'block', textAlign: 'left', scrollSnapAlign: 'start',
              borderRadius: 1.5, overflow: 'hidden', border: 1, borderColor: 'divider', bgcolor: 'background.paper',
              transition: 'border-color 150ms ease, box-shadow 150ms ease',
              '&:hover, &:focus-visible': { borderColor: 'primary.main', boxShadow: `0 4px 14px ${alpha(theme.palette.primary.main, 0.18)}` },
            })}
          >
            <Box
              component="img"
              src={slideThumbUrl(item.slide)}
              alt=""
              loading="lazy"
              decoding="async"
              sx={{ display: 'block', width: '100%', aspectRatio: '16 / 9', objectFit: 'cover', bgcolor: 'action.hover' }}
            />
            <Box sx={{ px: 0.9, py: 0.6 }}>
              <Typography color="text.disabled" sx={{ fontSize: 11, fontWeight: 800 }}>SLIDE {item.slide}</Typography>
              <Typography sx={{ fontSize: 12.5, fontWeight: 700, lineHeight: 1.35, display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2, overflow: 'hidden' }}>
                {item.caption}
              </Typography>
            </Box>
          </ButtonBase>
        ))}
      </Box>

      <Dialog
        open={current != null}
        onClose={() => setOpenIndex(null)}
        maxWidth={false}
        aria-label={current ? `Slide ${current.slide}: ${current.caption}` : undefined}
        slotProps={{ paper: { sx: { m: { xs: 1, md: 3 }, width: 'min(1280px, 100%)', bgcolor: 'background.paper', overflow: 'hidden' } } }}
      >
        {current && openIndex != null && (
          <>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', px: 1.5, py: 0.75, borderBottom: 1, borderColor: 'divider' }}>
              <Typography color="text.disabled" sx={{ fontSize: 12.5, fontWeight: 800, flexShrink: 0 }}>
                SLIDE {current.slide} · {openIndex + 1}/{slides.length}
              </Typography>
              <Typography sx={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 800 }} noWrap>{current.caption}</Typography>
              <IconButton size="small" onClick={() => setOpenIndex(null)} aria-label="Đóng"><CloseRounded /></IconButton>
            </Stack>
            <Box sx={{ position: 'relative', bgcolor: 'common.white' }}>
              <Box
                component="img"
                src={slideImageUrl(current.slide)}
                alt={`Slide ${current.slide}: ${current.caption}`}
                sx={{ display: 'block', width: '100%', maxHeight: 'calc(100vh - 140px)', objectFit: 'contain' }}
              />
              {slides.length > 1 && (
                <>
                  <IconButton onClick={() => step(-1)} aria-label="Slide trước" sx={navButtonSx('left')}><ChevronLeftRounded /></IconButton>
                  <IconButton onClick={() => step(1)} aria-label="Slide sau" sx={navButtonSx('right')}><ChevronRightRounded /></IconButton>
                </>
              )}
            </Box>
          </>
        )}
      </Dialog>
    </Box>
  )
}

const navButtonSx = (side: 'left' | 'right') => ({
  position: 'absolute' as const,
  top: '50%',
  [side]: 8,
  transform: 'translateY(-50%)',
  color: 'common.white',
  bgcolor: 'rgba(15, 23, 42, 0.55)',
  '&:hover': { bgcolor: 'rgba(15, 23, 42, 0.75)' },
})
