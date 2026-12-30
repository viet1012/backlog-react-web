import { Box } from '@mui/material'
import { alpha, keyframes, useTheme } from '@mui/material/styles'

import type { HolidayTheme } from '../../utils/holidays'
import { HolidayGlyph, HolidayScene } from './HolidayScene'

/*
 * Lớp trang trí ngày lễ nằm DƯỚI nội dung (z-index -1), không nhận chuột, không in.
 * Chỉ animate transform / opacity để nhẹ; tôn trọng "giảm chuyển động" của máy.
 */

const tints: Record<HolidayTheme, [string, string]> = {
  sunrise: ['#fb923c', '#facc15'],
  fireworks: ['#6366f1', '#ec4899'],
  blossom: ['#f43f5e', '#facc15'],
  lion: ['#dc2626', '#f59e0b'],
  town: ['#f59e0b', '#dc2626'],
  village: ['#22c55e', '#facc15'],
  rose: ['#f43f5e', '#f9a8d4'],
  national: ['#dc2626', '#facc15'],
  gratitude: ['#9f1239', '#f59e0b'],
  moon: ['#6366f1', '#facc15'],
  culture: ['#b45309', '#0d9488'],
  christmas: ['#16a34a', '#ef4444'],
}

// Rơi được thì rơi, còn đèn / sao / mặt trời thì đứng yên và sáng dần, tối dần
const falling: ReadonlySet<HolidayTheme> = new Set(['blossom', 'village', 'rose', 'christmas'])

const fall = keyframes`
  0% { transform: translate(0, -18px) rotate(0); opacity: 0; }
  12%, 82% { opacity: var(--glyph); }
  100% { transform: translate(var(--drift), var(--fall)) rotate(200deg); opacity: 0; }
`

const twinkle = keyframes`
  0%, 100% { opacity: calc(var(--glyph) * .35); transform: scale(.86); }
  50% { opacity: var(--glyph); transform: scale(1.06); }
`

interface DecorProps {
  theme: HolidayTheme
}

interface Spot {
  left: string
  // chỗ đứng khi không rơi
  top: string
  size: number
}

function Glyphs({ theme, spots, strength, distance }: DecorProps & { spots: readonly Spot[], strength: number, distance: string }) {
  const dark = useTheme().palette.mode === 'dark'
  const falls = falling.has(theme)

  return spots.map((spot, i) => (
    <Box
      key={spot.left + spot.top}
      component="svg"
      viewBox="-9 -9 18 18"
      sx={{
        '--glyph': strength,
        '--fall': distance,
        '--drift': `${i % 2 ? -14 : 16}px`,
        position: 'absolute',
        left: spot.left,
        top: falls ? 0 : spot.top,
        width: spot.size,
        height: spot.size,
        overflow: 'visible',
        opacity: strength,
        // thời gian lệch nhau để không cùng nhịp; độ trễ âm: vào trang là đã đang chạy
        animation: falls
          ? `${fall} ${11 + (i * 5) % 7}s linear ${-i * 2.7}s infinite`
          : `${twinkle} ${4 + (i * 3) % 5}s ease-in-out ${-i * 1.3}s infinite`,
        '@media (prefers-reduced-motion: reduce)': { animation: 'none', top: spot.top },
      }}
    >
      <HolidayGlyph theme={theme} dark={dark} i={i} />
    </Box>
  ))
}

const layerSx = {
  position: 'absolute',
  inset: 0,
  zIndex: -1,
  overflow: 'hidden',
  pointerEvents: 'none',
  '@media print': { display: 'none' },
} as const

const headerSpots: readonly Spot[] = [
  { left: '19%', top: '20%', size: 15 },
  { left: '27%', top: '52%', size: 12 },
  { left: '35%', top: '12%', size: 14 },
  { left: '66%', top: '14%', size: 13 },
  { left: '74%', top: '50%', size: 15 },
  { left: '82%', top: '18%', size: 12 },
]

const sidebarSpots: readonly Spot[] = [
  { left: '10%', top: '9%', size: 14 },
  { left: '68%', top: '24%', size: 12 },
  { left: '6%', top: '43%', size: 12 },
  { left: '72%', top: '61%', size: 14 },
  { left: '12%', top: '80%', size: 13 },
]

/** Thanh tiêu đề trang. `quietMedia`: khi khớp, có chữ nằm giữa thanh nên cảnh mờ hơn. */
export function HolidayHeaderDecor({ theme, quietMedia }: DecorProps & { quietMedia?: string }) {
  const dark = useTheme().palette.mode === 'dark'
  const [first, second] = tints[theme]

  return (
    <Box
      aria-hidden
      sx={{
        ...layerSx,
        backgroundImage: `linear-gradient(100deg, transparent 12%, ${alpha(first, dark ? 0.2 : 0.13)} 42%, ${alpha(second, dark ? 0.16 : 0.15)} 66%, transparent 94%)`,
      }}
    >
      <Box
        component="svg"
        viewBox="0 0 720 64"
        sx={{
          position: 'absolute',
          left: 'calc(50% + 40px)',
          bottom: 0,
          transform: 'translateX(-50%)',
          height: 'min(100%, 66px)',
          aspectRatio: '720 / 64',
          opacity: dark ? 0.6 : 0.62,
          maskImage: 'linear-gradient(90deg, transparent, #000 30%, #000 70%, transparent)',
          WebkitMaskImage: 'linear-gradient(90deg, transparent, #000 30%, #000 70%, transparent)',
          // màn hẹp: tiêu đề và nút chiếm hết chỗ
          '@media (max-width: 1099px)': { display: 'none' },
          ...(quietMedia && { [quietMedia]: { opacity: 0.3 } }),
        }}
      >
        <HolidayScene theme={theme} dark={dark} />
      </Box>
      <Glyphs theme={theme} spots={headerSpots} strength={dark ? 0.6 : 0.65} distance="110px" />
    </Box>
  )
}

/** Thanh menu trái: chỉ nền phớt màu và vài họa tiết nhỏ sau các biểu tượng. */
export function HolidaySidebarDecor({ theme }: DecorProps) {
  const dark = useTheme().palette.mode === 'dark'
  const [first, second] = tints[theme]

  return (
    <Box
      aria-hidden
      sx={{
        ...layerSx,
        backgroundImage: `linear-gradient(180deg, ${alpha(first, dark ? 0.24 : 0.17)}, transparent 34%, transparent 66%, ${alpha(second, dark ? 0.2 : 0.2)})`,
      }}
    >
      <Glyphs theme={theme} spots={sidebarSpots} strength={dark ? 0.4 : 0.45} distance="100vh" />
    </Box>
  )
}

// Mép trái của đoạn cảnh (rộng 150, trong khung 720 x 64) đưa vào thẻ tên app: chỗ có hình chính
const brandCrop: Record<HolidayTheme, number> = {
  sunrise: 262,
  fireworks: 380,
  blossom: 440,
  lion: 372,
  town: 285,
  village: 255,
  rose: 262,
  national: 290,
  gratitude: 262,
  moon: 262,
  culture: 262,
  christmas: 262,
}

/** Thẻ tên app ở đầu menu trái: cảnh thu nhỏ bên phải, mờ dần về phía chữ. */
export function HolidayBrandDecor({ theme }: DecorProps) {
  const dark = useTheme().palette.mode === 'dark'
  const [first, second] = tints[theme]
  const fade = 'linear-gradient(90deg, transparent, #000 62%)'

  return (
    <Box
      aria-hidden
      sx={{
        ...layerSx,
        borderRadius: 'inherit',
        backgroundImage: `linear-gradient(110deg, ${alpha(first, dark ? 0.2 : 0.12)}, ${alpha(second, dark ? 0.26 : 0.24)})`,
        boxShadow: `inset 0 0 0 1px ${alpha(first, dark ? 0.4 : 0.28)}`,
      }}
    >
      <Box
        component="svg"
        viewBox={`${brandCrop[theme]} 0 150 64`}
        sx={{
          position: 'absolute',
          right: 0,
          bottom: 0,
          height: '100%',
          aspectRatio: '150 / 64',
          opacity: dark ? 0.6 : 0.65,
          maskImage: fade,
          WebkitMaskImage: fade,
        }}
      >
        <HolidayScene theme={theme} dark={dark} />
      </Box>
    </Box>
  )
}

/** Huy hiệu nhỏ ở góc logo: còn thấy cả khi menu thu gọn. */
export function HolidayLogoBadge({ theme }: DecorProps) {
  const muiTheme = useTheme()
  const dark = muiTheme.palette.mode === 'dark'

  return (
    <Box
      aria-hidden
      component="svg"
      viewBox="-12 -12 24 24"
      sx={{
        position: 'absolute',
        right: -5,
        bottom: -5,
        width: 19,
        height: 19,
        pointerEvents: 'none',
        '@media print': { display: 'none' },
      }}
    >
      <circle r={11} fill={dark ? '#1e293b' : '#ffffff'} stroke={alpha(tints[theme][0], 0.6)} strokeWidth={1.4} />
      <HolidayGlyph theme={theme} dark={dark} />
    </Box>
  )
}
