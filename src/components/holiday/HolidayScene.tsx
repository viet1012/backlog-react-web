import type { ReactNode } from 'react'

import type { HolidayTheme } from '../../utils/holidays'

/*
 * Cảnh vẽ SVG cho thanh tiêu đề, khung 720 x 64, mặt đất ở y = 64.
 * Chỉ là hình trang trí: không chữ, không nhận chuột.
 */

const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const round = (n: number) => Math.round(n * 10) / 10

// ---------------------------------------------------------------- họa tiết nhỏ (gốc toạ độ ở giữa)

function Flower({ x = 0, y = 0, r = 5, fill, core = '#c2410c' }: { x?: number, y?: number, r?: number, fill: string, core?: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {range(5).map((i) => (
        <ellipse key={i} cx={0} cy={-r * 0.58} rx={r * 0.44} ry={r * 0.55} fill={fill} transform={`rotate(${i * 72})`} />
      ))}
      <circle r={r * 0.24} fill={core} />
    </g>
  )
}

const starPoints = (r: number, inner = 0.382) => range(10)
  .map((i) => {
    const a = (i * 36 - 90) * Math.PI / 180
    const d = i % 2 ? r * inner : r
    return `${round(Math.cos(a) * d)},${round(Math.sin(a) * d)}`
  })
  .join(' ')

function Star({ x = 0, y = 0, r = 5, fill = '#facc15' }: { x?: number, y?: number, r?: number, fill?: string }) {
  return <polygon points={starPoints(r)} fill={fill} transform={`translate(${x} ${y})`} />
}

function Lantern({ x = 0, y = 0, s = 1, fill = '#dc2626' }: { x?: number, y?: number, s?: number, fill?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0-10V-6.5M0 6.5V13" stroke="#b45309" strokeWidth={0.9} />
      <ellipse rx={7} ry={6} fill={fill} />
      <ellipse rx={3.2} ry={6} fill="none" stroke="#ffffff" strokeOpacity={0.4} strokeWidth={0.8} />
      <rect x={-3} y={-7.4} width={6} height={2} rx={0.8} fill="#f59e0b" />
      <rect x={-3} y={5.4} width={6} height={2} rx={0.8} fill="#f59e0b" />
      <path d="M-1.5 8v5M1.5 8v5" stroke={fill} strokeWidth={0.8} />
    </g>
  )
}

// Đèn ông sao
function StarLantern({ x = 0, y = 0, r = 9, fill = '#ef4444' }: { x?: number, y?: number, r?: number, fill?: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={`M0 ${r}V${r + 9}`} stroke="#92400e" strokeWidth={1} />
      <circle r={r * 1.06} fill="none" stroke="#f59e0b" strokeWidth={0.9} />
      <polygon points={starPoints(r, 0.45)} fill={fill} stroke="#fde047" strokeWidth={0.8} strokeLinejoin="round" />
      <polygon points={starPoints(r * 0.42, 0.45)} fill="#fde047" />
    </g>
  )
}

function Snowflake({ x = 0, y = 0, r = 5, stroke }: { x?: number, y?: number, r?: number, stroke: string }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke={stroke} strokeWidth={r * 0.16} strokeLinecap="round" fill="none">
      {range(6).map((i) => (
        <path
          key={i}
          d={`M0 0V${-r}M0 ${-r * 0.6}L${-r * 0.28} ${-r * 0.86}M0 ${-r * 0.6}L${r * 0.28} ${-r * 0.86}`}
          transform={`rotate(${i * 60})`}
        />
      ))}
    </g>
  )
}

function Rose({ x = 0, y = 0, r = 7, fill = '#e11d48' }: { x?: number, y?: number, r?: number, fill?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 7})`}>
      <path d="M-4 5C-9 4-12 7-12 7S-8 10-4 7ZM4 5C9 4 12 7 12 7S8 10 4 7Z" fill="#16a34a" />
      <circle r={7} fill={fill} />
      <path d="M-7 0C-6-6 0-8 4-5.5M7 1C5 7-2 8-5.5 4.5M-4 0C-4-4 2-5 3.8-1.5M4 1C3 4-2 4.5-3 2M-1.3 0a1.6 1.6 0 1 1 2.4 1" fill="none" stroke="#fff1f2" strokeOpacity={0.75} strokeWidth={0.9} strokeLinecap="round" />
    </g>
  )
}

const Heart = ({ x = 0, y = 0, s = 1, fill = '#fb7185' }: { x?: number, y?: number, s?: number, fill?: string }) => (
  <path d="M0 4C-6-1-4-5-1.8-5-.6-5 0-3.8 0-3.2 0-3.8.6-5 1.8-5 4-5 6-1 0 4Z" fill={fill} transform={`translate(${x} ${y}) scale(${s})`} />
)

function Lotus({ x = 0, y = 0, s = 1, leaf }: { x?: number, y?: number, s?: number, leaf?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {leaf && <path d="M-26 3C-14-4 14-4 26 3 14 8-14 8-26 3Z" fill={leaf} />}
      <path d="M0 0C-16 0-19-8-20-12-12-12-5-8 0 0ZM0 0C16 0 19-8 20-12 12-12 5-8 0 0Z" fill="#f9a8d4" />
      <path d="M0 0C-12-3-13-13-11-19-4-15 0-8 0 0ZM0 0C12-3 13-13 11-19 4-15 0-8 0 0Z" fill="#f472b6" />
      <path d="M0 1C-7-6-6-17 0-23 6-17 7-6 0 1Z" fill="#fbcfe8" />
    </g>
  )
}

// Ngọn nến, gốc ở chân nến
function Candle({ x = 0, y = 0, s = 1 }: { x?: number, y?: number, s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle cy={-15} r={9} fill="#fde047" fillOpacity={0.22} />
      <rect x={-2.4} y={-10} width={4.8} height={10} rx={0.8} fill="#fef3c7" stroke="#d97706" strokeWidth={0.6} />
      <path d="M0-20C3-16 3.200-11.500 0-11.200-3.200-11.500-3-16 0-20Z" fill="#f97316" />
      <path d="M0-16.500C1.500-14.500 1.500-12 0-11.800-1.500-12-1.500-14.500 0-16.500Z" fill="#fef08a" />
    </g>
  )
}

// Mặt trống đồng: sao nhiều cánh ở giữa, các vành hoa văn
function BronzeDrum({ x = 0, y = 0, s = 1 }: { x?: number, y?: number, s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle r={30} fill="#b45309" />
      <circle r={27.5} fill="#d97706" />
      <circle r={24.5} fill="none" stroke="#78350f" strokeWidth={3.4} strokeDasharray="1.6 1.6" />
      <circle r={21} fill="none" stroke="#fde68a" strokeWidth={0.8} />
      {range(10).map((i) => (
        <path key={i} d="M-4.500-15.500 0-17.500 5-16 1.500-15 0-13.500-1-15Z" fill="#fde68a" transform={`rotate(${i * 36})`} />
      ))}
      <circle r={12} fill="#b45309" stroke="#fde68a" strokeWidth={0.8} />
      {range(12).map((i) => <path key={i} d="M-1.600-3.500 0-10.500 1.600-3.500Z" fill="#fde68a" transform={`rotate(${i * 30})`} />)}
      <circle r={4} fill="#fde68a" />
    </g>
  )
}

const Bird = ({ x, y, s = 1, stroke }: { x: number, y: number, s?: number, stroke: string }) => (
  <path d="M-6-2Q-3-5 0 0 3-5 6-2" fill="none" stroke={stroke} strokeWidth={1.1} strokeLinecap="round" transform={`translate(${x} ${y}) scale(${s})`} />
)

const Cloud = ({ x, y, s = 1, fill }: { x: number, y: number, s?: number, fill: string }) => (
  <path d="M-16 5a5 5 0 0 1 1-9.8A8 8 0 0 1-1-8 7 7 0 0 1 11-4a4.6 4.6 0 0 1 3 9Z" fill={fill} transform={`translate(${x} ${y}) scale(${s})`} />
)

// Dây treo võng xuống giữa 2 điểm; trả về cả toạ độ các điểm chia đều để treo đồ
function hang(x0: number, x1: number, y: number, sag: number, n: number) {
  const at = range(n).map((i) => {
    const t = (i + 0.5) / n
    return [round(x0 + (x1 - x0) * t), round(y + 4 * sag * t * (1 - t))] as const
  })
  return { d: `M${x0} ${y}Q${(x0 + x1) / 2} ${y + 2 * sag} ${x1} ${y}`, at }
}

// ---------------------------------------------------------------- cảnh

interface SceneProps {
  dark: boolean
}

function Sunrise({ dark }: SceneProps) {
  return (
    <>
      {[92, 66, 42].map((r) => <circle key={r} cx={360} cy={50} r={r} fill="#fdba74" fillOpacity={0.2} />)}
      {range(11).map((i) => (
        <path key={i} d="M0-27V-40" stroke="#f59e0b" strokeWidth={2} strokeLinecap="round" transform={`translate(360 50) rotate(${(i - 5) * 16})`} />
      ))}
      <circle cx={360} cy={50} r={21} fill="#fb923c" />
      <circle cx={360} cy={50} r={16} fill="#fbbf24" />
      <Cloud x={250} y={20} s={1.1} fill={dark ? '#475569' : '#fed7aa'} />
      <Cloud x={468} y={16} s={0.9} fill={dark ? '#475569' : '#fecdd3'} />
      <Cloud x={150} y={30} s={0.7} fill={dark ? '#334155' : '#fde68a'} />
      <Bird x={300} y={18} stroke="#c2410c" />
      <Bird x={315} y={11} s={0.7} stroke="#c2410c" />
      <Bird x={421} y={22} s={0.8} stroke="#c2410c" />
      <path d="M0 64C70 44 130 38 200 48S330 62 390 52 520 32 590 44 690 60 720 64Z" fill={dark ? '#7c2d12' : '#fdba74'} />
      <path d="M60 64C140 52 210 50 290 57S430 64 500 56 640 52 700 64Z" fill={dark ? '#14532d' : '#86efac'} />
    </>
  )
}

function Fireworks({ dark }: SceneProps) {
  const bursts: [number, number, number, string][] = [
    [120, 26, 17, '#38bdf8'], [205, 16, 12, '#f472b6'], [300, 24, 21, '#f59e0b'],
    [395, 17, 14, '#22c55e'], [480, 25, 20, '#ef4444'], [570, 16, 12, '#a78bfa'], [635, 28, 15, '#f59e0b'],
  ]
  const towers = [18, 11, 24, 14, 30, 12, 20, 16, 26, 10, 22, 34, 14, 19, 12, 27, 15, 21, 11, 17]
  return (
    <>
      {towers.map((h, i) => (
        <g key={i}>
          <rect x={70 + i * 29} y={64 - h} width={24} height={h} fill={dark ? '#334155' : '#cbd5e1'} />
          {range(Math.floor(h / 7)).map((k) => (
            <path key={k} d={`M${75 + i * 29} ${68 - h + k * 6}h3m5 0h3`} stroke="#fbbf24" strokeWidth={1.8} />
          ))}
        </g>
      ))}
      {bursts.map(([x, y, r, color]) => (
        <g key={x} transform={`translate(${x} ${y})`} stroke={color} strokeLinecap="round">
          {range(12).map((i) => (
            <g key={i} transform={`rotate(${i * 30})`}>
              <path d={`M0 ${round(-r * 0.3)}V${round(-r * 0.78)}`} strokeWidth={1.3} />
              <circle cy={-r} r={1.2} fill={color} stroke="none" />
              <circle cy={round(-r * 0.62)} r={0.8} fill="#fde047" stroke="none" transform="rotate(15)" />
            </g>
          ))}
          <circle r={1.6} fill="#fef08a" stroke="none" />
        </g>
      ))}
    </>
  )
}

function Blossom({ dark }: SceneProps) {
  const pink: [number, number, number][] = [
    [70, 40, 7], [98, 30, 8], [122, 38, 6], [146, 22, 9], [170, 31, 7], [196, 16, 8], [214, 27, 6], [240, 14, 7], [262, 22, 5], [284, 11, 5.5],
  ]
  const yellow: [number, number, number][] = [
    [650, 40, 7], [622, 30, 8], [598, 38, 6], [574, 22, 9], [550, 31, 7], [524, 16, 8], [506, 27, 6], [480, 14, 7], [458, 22, 5], [436, 11, 5.5],
  ]
  const bark = dark ? '#a16207' : '#78350f'
  const branch = (
    <>
      <path d="M20 62C70 44 110 36 160 26S250 16 296 8" fill="none" stroke={bark} strokeWidth={2.6} strokeLinecap="round" />
      <path d="M92 41C104 34 110 34 124 38M150 28C164 32 170 34 178 40M186 21C204 25 212 28 222 32M110 37C112 28 118 22 126 16" fill="none" stroke={bark} strokeWidth={1.4} strokeLinecap="round" />
    </>
  )
  return (
    <>
      {branch}
      <g transform="translate(720 0) scale(-1 1)">{branch}</g>
      {pink.map(([x, y, r], i) => <Flower key={x} x={x} y={y} r={r} fill={i % 3 ? '#fb7185' : '#fda4af'} core="#fde047" />)}
      {yellow.map(([x, y, r], i) => <Flower key={x} x={x} y={y} r={r} fill={i % 3 ? '#facc15' : '#fde047'} />)}
      {[[126, 14], [222, 34], [178, 42], [594, 14], [498, 34], [542, 42]].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={2.2} fill={x < 360 ? '#f43f5e' : '#84cc16'} />
      ))}
      <Lantern x={330} y={22} s={1.15} />
      <Lantern x={360} y={30} s={1.35} />
      <Lantern x={390} y={22} s={1.15} />
      <path d="M330 0V11M360 0V17M390 0V11" stroke="#b45309" strokeWidth={0.9} />
    </>
  )
}

function LionDance({ dark }: SceneProps) {
  const cord = dark ? '#d97706' : '#b45309'
  const left = hang(20, 222, 0, 9, 5)
  const right = hang(498, 700, 0, 9, 5)
  const colors = ['#dc2626', '#f59e0b', '#16a34a', '#f59e0b', '#dc2626']
  const lion = (body: string, trim: string) => (
    <>
      {/* thân + chân */}
      <path d="M18 33C40 22 62 40 84 28 92 24 98 28 98 36V46C90 42 78 52 62 48 46 44 34 50 20 48Z" fill={body} />
      <path d="M20 47q5 5 10 1t10-1 10 2 10 1 10-1 10-4 10-1 8 2" fill="none" stroke={trim} strokeWidth={3} strokeLinecap="round" />
      <path d="M34 48V61M46 47V61M76 48V61M88 45V61" stroke="#1f2937" strokeWidth={3.4} strokeLinecap="round" />
      <path d="M32 62h6M44 62h6M74 62h6M86 62h6" stroke={trim} strokeWidth={3} strokeLinecap="round" />
      <path d="M97 32C106 26 104 18 110 16" fill="none" stroke={trim} strokeWidth={3} strokeLinecap="round" />
      {/* đầu */}
      <path d="M-4 22C-4 10 10 6 20 9 30 11 34 20 32 32 31 42 22 48 12 48 2 48-6 42-8 34Z" fill={body} />
      <path d="M10 8 13-1 18 8Z" fill={trim} />
      <circle cx={13.5} cy={-1} r={2.3} fill="#ef4444" />
      <path d="M24 10C34 6 38 12 36 18ZM0 12C-6 6-12 10-9 17Z" fill={trim} />
      <path d="M-6 20Q12 10 32 21" fill="none" stroke="#ffffff" strokeWidth={3} strokeDasharray="2.5 1.2" />
      <circle cx={4} cy={25} r={4.6} fill="#ffffff" /><circle cx={3} cy={25.5} r={2.3} fill="#111827" />
      <circle cx={20} cy={25} r={4.6} fill="#ffffff" /><circle cx={19} cy={25.5} r={2.3} fill="#111827" />
      <ellipse cx={11} cy={31} rx={3.4} ry={2.4} fill={trim} />
      <path d="M-7 35Q11 44 29 35 27 46 11 46.5-4 46-7 35Z" fill="#7f1d1d" />
      <path d="M-4 37.500Q11 43 26 37.5" fill="none" stroke="#ffffff" strokeWidth={2.2} strokeDasharray="2.6 1" />
      <path d="M-3 47q3 6 6 1t6 1 6 0 6-3" fill="none" stroke="#ffffff" strokeWidth={2.4} strokeLinecap="round" />
    </>
  )
  return (
    <>
      <path d={left.d} fill="none" stroke={cord} strokeWidth={1} />
      <path d={right.d} fill="none" stroke={cord} strokeWidth={1} />
      {left.at.map(([x, y], i) => <Lantern key={x} x={x} y={y + 10} s={0.95} fill={colors[i]} />)}
      {right.at.map(([x, y], i) => <Lantern key={x} x={x} y={y + 10} s={0.95} fill={colors[4 - i]} />)}
      <g transform="translate(236 2) scale(.96)">{lion('#dc2626', '#fbbf24')}</g>
      <g transform="translate(484 2) scale(-.96 .96)">{lion('#f59e0b', '#dc2626')}</g>
      {/* trống */}
      <g transform="translate(360 50)">
        <path d="M-12-9C-16-3-16 6-12 12H12C16 6 16-3 12-9Z" fill="#b91c1c" />
        <ellipse cy={-9} rx={12} ry={3.6} fill="#fef3c7" stroke="#f59e0b" strokeWidth={1.4} />
        <path d="M-13.5 6Q0 11 13.5 6" fill="none" stroke="#fbbf24" strokeWidth={1.6} />
        <path d="M-9-22-3-10M9-22 3-10" stroke="#92400e" strokeWidth={1.8} strokeLinecap="round" />
      </g>
    </>
  )
}

function OldTown({ dark }: SceneProps) {
  const walls = dark ? ['#b45309', '#a16207', '#92400e'] : ['#fcd34d', '#fbbf24', '#fde68a']
  const roof = dark ? '#7c2d12' : '#9a3412'
  const houses: [number, number, number][] = [
    [30, 62, 27], [96, 54, 33], [154, 70, 25], [228, 56, 34], [288, 66, 28],
    [358, 56, 35], [418, 70, 26], [492, 56, 33], [552, 64, 28], [620, 66, 24],
  ]
  const lights = ['#ef4444', '#f59e0b', '#22c55e', '#ec4899', '#3b82f6', '#a855f7']
  const ropes = [hang(10, 246, 0, 6, 7), hang(246, 480, 0, 6, 7), hang(480, 712, 0, 6, 7)]
  return (
    <>
      {houses.map(([x, w, h], i) => (
        <g key={x} transform={`translate(${x} ${64 - h})`}>
          <rect width={w} height={h} fill={walls[i % 3]} />
          <path d={`M-4 3 3-7H${w - 3}L${w + 4} 3Z`} fill={roof} />
          <path d={`M-4 3H${w + 4}`} stroke="#f97316" strokeWidth={1.5} strokeDasharray="3 1.4" />
          {h > 30 && <path d={`M${w * 0.22} 8h8v6h-8zM${w * 0.62} 8h8v6h-8z`} fill={dark ? '#fde68a' : '#166534'} />}
          <rect x={w / 2 - 6} y={h - 15} width={12} height={15} fill={dark ? '#451a03' : '#7c2d12'} />
          <path d={`M${w / 2} ${h - 15}V${h}`} stroke="#fcd34d" strokeWidth={0.8} />
          <rect x={5} y={h - 14} width={8} height={8} fill={dark ? '#fde68a' : '#166534'} />
          <rect x={w - 13} y={h - 14} width={8} height={8} fill={dark ? '#fde68a' : '#166534'} />
          <Lantern x={w / 2 - 11} y={h - 18} s={0.42} />
          <Lantern x={w / 2 + 11} y={h - 18} s={0.42} />
        </g>
      ))}
      {ropes.map((rope, k) => (
        <g key={rope.d}>
          <path d={rope.d} fill="none" stroke={dark ? '#94a3b8' : '#78716c'} strokeWidth={0.8} />
          {rope.at.map(([x, y], i) => <Lantern key={x} x={x} y={y + 7} s={0.68} fill={lights[(i + k * 2) % 6]} />)}
        </g>
      ))}
    </>
  )
}

function Village({ dark }: SceneProps) {
  const leaf = dark ? '#15803d' : '#22c55e'
  const hut = (x: number, s: number) => (
    <g transform={`translate(${x} 60) scale(${s})`}>
      <rect x={-20} y={-15} width={40} height={16} fill={dark ? '#a16207' : '#fde68a'} />
      <path d="M-28-13C-20-20-14-28-10-31H10C14-28 20-20 28-13Z" fill={dark ? '#78350f' : '#d97706'} />
      <path d="M-18-17-9-29M-6-15-3-30M6-15 3-30M18-17 9-29" stroke="#92400e" strokeWidth={0.8} />
      <rect x={-5} y={-12} width={10} height={13} fill="#78350f" />
      <rect x={-16} y={-10} width={7} height={6} fill="#92400e" /><rect x={9} y={-10} width={7} height={6} fill="#92400e" />
    </g>
  )
  const palm = (x: number, h: number) => (
    <g transform={`translate(${x} 61)`}>
      <path d={`M0 0C2 ${-h * 0.4}-1 ${-h * 0.7} 1 ${-h}`} fill="none" stroke="#a16207" strokeWidth={2.2} />
      {[-78, -42, -10, 26, 60, 96].map((a) => (
        <path key={a} d="M0 0Q8-6 17-1 9-2 0 1Z" fill={leaf} transform={`translate(1 ${-h}) rotate(${a - 10})`} />
      ))}
      {[180, 215, 150].map((a) => (
        <path key={a} d="M0 0Q8-6 17-1 9-2 0 1Z" fill={leaf} transform={`translate(1 ${-h}) rotate(${a})`} />
      ))}
    </g>
  )
  return (
    <>
      <path d="M0 64C80 40 150 42 220 52S360 36 440 46 620 38 720 64Z" fill={dark ? '#14532d' : '#bbf7d0'} />
      <circle cx={560} cy={16} r={9} fill="#fbbf24" />
      <Cloud x={420} y={14} s={0.8} fill={dark ? '#475569' : '#e0f2fe'} />
      <Cloud x={130} y={16} s={0.9} fill={dark ? '#475569' : '#e0f2fe'} />
      <Bird x={470} y={20} s={0.8} stroke="#64748b" /><Bird x={486} y={14} s={0.6} stroke="#64748b" />
      {palm(196, 42)}{palm(214, 33)}{palm(500, 40)}
      {hut(260, 1.05)}{hut(455, 0.9)}
      {/* trâu + chú bé thổi sáo */}
      <g transform="translate(356 60)">
        <path d="M-17-13C-10-17 8-17 14-14L22-17C26-16 27-12 25-9L18-8C16-5 12-4 10-4H-14C-18-6-19-10-17-13Z" fill={dark ? '#94a3b8' : '#475569'} />
        <path d="M-13-5V2M-7-4V2M6-4V2M11-5V2" stroke={dark ? '#94a3b8' : '#475569'} strokeWidth={2.8} strokeLinecap="round" />
        <path d="M20-17C17-23 22-26 25-24M24-17C27-22 32-22 32-18" fill="none" stroke={dark ? '#e2e8f0' : '#334155'} strokeWidth={1.5} strokeLinecap="round" />
        <path d="M-17-12C-22-10-21-4-22-2" fill="none" stroke={dark ? '#94a3b8' : '#475569'} strokeWidth={1.3} />
        <path d="M-5-15C-5-23 3-23 3-15Z" fill="#b45309" />
        <circle cx={-0.5} cy={-25} r={3.4} fill="#fcd9b6" />
        <path d="M-8-26-.5-32 7-26Z" fill="#facc15" />
        <path d="M2-22.5 11-21" stroke="#92400e" strokeWidth={1.3} strokeLinecap="round" />
      </g>
      {range(46).map((i) => (
        <path key={i} d="M0 0Q-1-5-3-7M0 0V-8M0 0Q1-5 3-7" fill="none" stroke={i % 3 ? leaf : '#eab308'} strokeWidth={1.1} transform={`translate(${26 + i * 14.6} 64)`} />
      ))}
    </>
  )
}

function Roses({ dark }: SceneProps) {
  const vine = dark ? '#4ade80' : '#16a34a'
  const half = (
    <>
      <path d="M24 60C70 30 110 62 156 40S240 26 312 44" fill="none" stroke={vine} strokeWidth={1.8} strokeLinecap="round" />
      {[[48, 46, -40], [98, 50, 30], [134, 50, -150], [186, 33, 20], [226, 33, -30], [276, 37, 30], [300, 41, 160]].map(([x, y, a]) => (
        <path key={x} d="M0 0C4-6 11-6 14 0 9 4 4 4 0 0Z" fill={vine} transform={`translate(${x} ${y}) rotate(${a})`} />
      ))}
      <Rose x={72} y={43} r={10} />
      <Rose x={118} y={49} r={7.5} fill="#f472b6" />
      <Rose x={158} y={38} r={11} fill="#f43f5e" />
      <Rose x={206} y={33} r={8} fill="#fb7185" />
      <Rose x={252} y={35} r={10} />
      <Heart x={96} y={20} s={1.2} /><Heart x={186} y={14} s={0.9} fill="#f9a8d4" /><Heart x={230} y={13} s={1.1} fill="#fda4af" />
    </>
  )
  return (
    <>
      {half}
      <g transform="translate(720 0) scale(-1 1)">{half}</g>
      <Rose x={336} y={44} r={11} fill="#f472b6" />
      <Rose x={384} y={44} r={11} fill="#f43f5e" />
      <Rose x={360} y={36} r={15} />
      <Heart x={360} y={11} s={1.7} fill="#fb7185" />
      <Heart x={332} y={17} s={1} fill="#f9a8d4" /><Heart x={388} y={17} s={1} fill="#f9a8d4" />
    </>
  )
}

function National({ dark }: SceneProps) {
  const ropes = [hang(12, 250, 0, 8, 11), hang(470, 708, 0, 8, 11)]
  const flag = (x: number, h: number) => (
    <g transform={`translate(${x} ${64 - h})`}>
      <path d={`M0 0V${h}`} stroke={dark ? '#cbd5e1' : '#64748b'} strokeWidth={1.6} strokeLinecap="round" />
      <circle r={1.8} fill="#facc15" />
      <path d="M1 3C10-1 18 7 34 3V25C18 29 10 21 1 25Z" fill="#da251d" />
      <Star x={17.5} y={14.5} r={6.8} fill="#ffff00" />
    </g>
  )
  return (
    <>
      {ropes.map((rope) => (
        <g key={rope.d}>
          <path d={rope.d} fill="none" stroke={dark ? '#94a3b8' : '#a8a29e'} strokeWidth={0.9} />
          {rope.at.map(([x, y], i) => <path key={x} d={`M${x - 7} ${y - 0.5}H${x + 7}L${x} ${y + 13}Z`} fill={i % 2 ? '#facc15' : '#da251d'} />)}
        </g>
      ))}
      {flag(270, 48)}{flag(318, 60)}{flag(366, 60)}{flag(414, 48)}
      {[[110, 0.95], [190, 1.2], [530, 1.2], [610, 0.95]].map(([x, s]) => <Lotus key={x} x={x} y={60} s={s} leaf={dark ? '#166534' : '#4ade80'} />)}
      <Bird x={74} y={34} s={1.1} stroke={dark ? '#e2e8f0' : '#94a3b8'} /><Bird x={652} y={32} s={1.1} stroke={dark ? '#e2e8f0' : '#94a3b8'} />
    </>
  )
}

// 27/7: đài tưởng niệm, hoa đăng trên sông. Trang nghiêm nên không dây cờ, không đèn màu
function Gratitude({ dark }: SceneProps) {
  const stone = dark ? '#94a3b8' : '#cbd5e1'
  const shade = dark ? '#64748b' : '#94a3b8'
  const wing = dark ? '#e2e8f0' : '#94a3b8'
  return (
    <>
      <path d="M0 64C90 50 200 54 360 54S630 50 720 64Z" fill={dark ? '#1e3a8a' : '#bfdbfe'} />
      <path d="M120 60h34M206 61h26M286 60h20M414 60h20M488 61h26M566 60h34" stroke={dark ? '#60a5fa' : '#ffffff'} strokeWidth={1.2} strokeLinecap="round" />
      {[50, 38, 26].map((r) => <circle key={r} cx={360} cy={24} r={r} fill="#fbbf24" fillOpacity={0.16} />)}
      {/* đài */}
      <path d="M326 58H394V53H326ZM334 53H386V48H334Z" fill={shade} />
      <path d="M342 48H378V44H342Z" fill={stone} />
      <path d="M350 44 353 10 360 4 367 10 370 44Z" fill={stone} />
      <path d="M360 4 367 10 370 44H360Z" fill={shade} fillOpacity={0.5} />
      <Star x={360} y={20} r={6} fill="#dc2626" />
      <Candle x={339} y={48} s={0.62} /><Candle x={381} y={48} s={0.62} />
      {[[64, 0.62], [116, 0.8], [178, 0.95], [246, 0.8], [300, 0.62], [420, 0.62], [474, 0.8], [542, 0.95], [604, 0.8], [656, 0.62]].map(([x, s]) => (
        <g key={x}>
          <Candle x={x} y={58 - 15 * s} s={s} />
          <Lotus x={x} y={58} s={s} />
        </g>
      ))}
      <Bird x={212} y={14} s={1.1} stroke={wing} /><Bird x={236} y={8} s={0.8} stroke={wing} /><Bird x={500} y={12} s={1.1} stroke={wing} /><Bird x={522} y={19} s={0.8} stroke={wing} />
    </>
  )
}

// 24/11: trống đồng, Khuê Văn Các, chim Lạc, nón lá
function Culture({ dark }: SceneProps) {
  const wood = '#b91c1c'
  const tile = '#9a3412'
  const wall = dark ? '#a8a29e' : '#fef3c7'
  const pavilion = (x: number) => (
    <g transform={`translate(${x} 62)`}>
      <path d="M-30 2H30V-2H-30Z" fill="#a8a29e" />
      <path d="M-20-2V-22H-14V-2ZM14-2V-22H20V-2Z" fill={wall} stroke="#a16207" strokeWidth={0.7} />
      <path d="M-7-2V-22H-3V-2ZM3-2V-22H7V-2Z" fill={wall} stroke="#a16207" strokeWidth={0.7} />
      <rect x={-23} y={-25} width={46} height={3.5} fill={wood} />
      <rect x={-17} y={-39} width={34} height={14} fill={wood} />
      <circle cy={-32} r={5.6} fill="#fde047" />
      <path d="M0-37.600V-26.400M-5.600-32H5.600M-4-36 4-28M4-36-4-28" stroke={wood} strokeWidth={0.9} />
      <path d="M-27-37C-21-39-19-42-17-45H17C19-42 21-39 27-37L25-36H-25Z" fill={tile} />
      <rect x={-12} y={-48} width={24} height={3} fill={wood} />
      <path d="M-20-46C-15-48-12-51-10-55H10C12-51 15-48 20-46Z" fill={tile} />
      <path d="M-10-55-13-58M10-55 13-58M-10-55H10" stroke={tile} strokeWidth={1.6} strokeLinecap="round" />
    </g>
  )
  // chim Lạc bay, mỏ dài về bên phải
  const lac = (x: number, y: number, s: number) => (
    <path
      d="M24-3 9-4C7-7 3-7 1-4L-8-14-5-2-20 1-5 3-9 13 3 3C7 3 9 1 10-1Z"
      fill={dark ? '#f59e0b' : '#b45309'}
      transform={`translate(${x} ${y}) scale(${s})`}
    />
  )
  const hat = (x: number, s: number) => (
    <g transform={`translate(${x} 61) scale(${s})`}>
      <path d="M-20 0 0-19 20 0Q0 6-20 0Z" fill="#fde68a" stroke="#ca8a04" strokeWidth={0.9} strokeLinejoin="round" />
      <path d="M-13.500-6Q0-2 13.500-6M-7-12.500Q0-10 7-12.500" fill="none" stroke="#ca8a04" strokeWidth={0.8} />
    </g>
  )
  const leaf = dark ? '#166534' : '#4ade80'
  return (
    <>
      <path d="M0 64C80 54 160 58 240 60S480 60 540 58 650 54 720 64Z" fill={dark ? '#134e4a' : '#99f6e4'} />
      {[44, 38].map((r) => <circle key={r} cx={360} cy={33} r={r} fill="#fbbf24" fillOpacity={0.18} />)}
      <BronzeDrum x={360} y={33} />
      {pavilion(218)}{pavilion(502)}
      {lac(286, 20, 0.85)}{lac(150, 18, 0.7)}
      <g transform="translate(720 0) scale(-1 1)">{lac(286, 20, 0.85)}{lac(150, 18, 0.7)}</g>
      {hat(296, 0.8)}{hat(424, 0.8)}
      <Lotus x={150} y={60} s={0.95} leaf={leaf} /><Lotus x={570} y={60} s={0.95} leaf={leaf} />
      <Lotus x={92} y={61} s={0.7} leaf={leaf} /><Lotus x={628} y={61} s={0.7} leaf={leaf} />
    </>
  )
}

function MidAutumn({ dark }: SceneProps) {
  const cloud = dark ? '#475569' : '#c7d2fe'
  return (
    <>
      {[52, 43, 34].map((r) => <circle key={r} cx={360} cy={33} r={r} fill="#fde047" fillOpacity={0.2} />)}
      <circle cx={360} cy={33} r={27} fill="#fde047" />
      <circle cx={349} cy={22} r={4} fill="#facc15" /><circle cx={373} cy={18} r={2.6} fill="#facc15" /><circle cx={377} cy={34} r={3.4} fill="#facc15" />
      {/* thỏ ngọc */}
      <g fill="#ffffff" stroke="#f59e0b" strokeWidth={0.7}>
        <ellipse cx={356} cy={47} rx={9} ry={6.5} /><circle cx={347} cy={51} r={2.4} />
        <path d="M364 36C360 28 361 22 364 22S367 29 366.5 36ZM368 36C368 28 371 23 373.5 24S372 32 370 37Z" />
        <circle cx={366} cy={40} r={5.4} />
      </g>
      <circle cx={368} cy={39.5} r={0.9} fill="#111827" />
      <Cloud x={312} y={52} s={1.3} fill={cloud} /><Cloud x={412} y={50} s={1.2} fill={cloud} />
      <Cloud x={200} y={18} s={0.8} fill={cloud} /><Cloud x={524} y={18} s={0.8} fill={cloud} />
      <StarLantern x={90} y={28} r={13} /><StarLantern x={150} y={38} r={10} fill="#22c55e" /><StarLantern x={236} y={34} r={12} fill="#f97316" />
      <StarLantern x={484} y={34} r={12} fill="#ec4899" /><StarLantern x={570} y={38} r={10} fill="#3b82f6" /><StarLantern x={630} y={28} r={13} />
      {[[60, 12], [122, 14], [190, 44], [272, 16], [448, 14], [530, 46], [600, 14], [664, 12]].map(([x, y]) => (
        <Star key={x} x={x} y={y} r={3} fill={dark ? '#fde047' : '#eab308'} />
      ))}
    </>
  )
}

function Christmas({ dark }: SceneProps) {
  const snow = dark ? '#e2e8f0' : '#ffffff'
  const edge = dark ? '#94a3b8' : '#bae6fd'
  const pine = (x: number, s: number, decorated = false) => (
    <g key={x} transform={`translate(${x} 60) scale(${s})`}>
      <rect x={-2.5} y={-6} width={5} height={7} fill="#92400e" />
      <path d="M0-46-10-31H-6L-15-19H-9L-19-5H19L9-19H15L6-31H10Z" fill={dark ? '#166534' : '#16a34a'} />
      <path d="M0-46-5-38.500Q0-36 5-38.500ZM-15-19-11-24Q-5-20 0-22T11-24L15-19Q8-17 0-18T-15-19Z" fill={snow} />
      {decorated && (
        <>
          <Star y={-47} r={6} />
          {[[-5, -28, '#ef4444'], [4, -26, '#facc15'], [-9, -10, '#facc15'], [0, -12, '#ef4444'], [9, -9, '#38bdf8'], [1, -34, '#38bdf8']].map(([a, b, c]) => (
            <circle key={`${a}`} cx={Number(a)} cy={Number(b)} r={1.9} fill={String(c)} />
          ))}
        </>
      )}
    </g>
  )
  const gift = (x: number, w: number, h: number, box: string, tie: string) => (
    <g transform={`translate(${x} ${61 - h})`}>
      <rect width={w} height={h} rx={1} fill={box} />
      <path d={`M${w / 2} 0V${h}M0 ${h * 0.4}H${w}`} stroke={tie} strokeWidth={2} />
      <path d={`M${w / 2} 0C${w / 2 - 7}-7 ${w / 2 - 8} 0 ${w / 2} 0 ${w / 2 + 8} 0 ${w / 2 + 7}-7 ${w / 2} 0`} fill="none" stroke={tie} strokeWidth={1.5} />
    </g>
  )
  const ropes = [hang(6, 240, 0, 5, 12), hang(240, 480, 0, 5, 12), hang(480, 714, 0, 5, 12)]
  const bulbs = ['#ef4444', '#facc15', '#22c55e', '#38bdf8']
  return (
    <>
      {ropes.map((rope) => (
        <g key={rope.d}>
          <path d={rope.d} fill="none" stroke={dark ? '#64748b' : '#4d7c0f'} strokeWidth={0.9} />
          {rope.at.map(([x, y], i) => <ellipse key={x} cx={x} cy={y + 3} rx={1.9} ry={2.9} fill={bulbs[i % 4]} />)}
        </g>
      ))}
      {[[80, 0.6], [118, 0.85], [160, 0.65], [214, 0.95], [508, 0.95], [560, 0.65], [602, 0.85], [642, 0.6]].map(([x, s]) => pine(x, s))}
      {pine(360, 1.08, true)}
      <path d="M0 64C90 52 160 56 240 58S420 54 500 58 640 54 720 64Z" fill={snow} stroke={edge} strokeWidth={0.8} />
      {gift(322, 16, 12, '#ef4444', '#fde047')}{gift(384, 14, 15, '#3b82f6', '#ffffff')}{gift(402, 17, 10, '#f59e0b', '#b91c1c')}
      {/* người tuyết */}
      <g transform="translate(270 60)" stroke={edge} strokeWidth={0.8}>
        <circle cy={-8} r={10} fill={snow} /><circle cy={-24} r={7.5} fill={snow} />
        <path d="M-7-19Q0-15 7-19L9-10" fill="none" stroke="#ef4444" strokeWidth={2.8} />
        <path d="M-6-30H6V-31H4V-38H-4V-31H-6Z" fill="#1f2937" stroke="none" />
        <circle cx={-2.5} cy={-25} r={0.9} fill="#111827" stroke="none" /><circle cx={2.5} cy={-25} r={0.9} fill="#111827" stroke="none" />
        <path d="M0-23.5 6-22 0-21.500Z" fill="#f97316" stroke="none" />
      </g>
      {/* tuần lộc */}
      <g transform="translate(456 60)" fill={dark ? '#d97706' : '#92400e'} stroke={dark ? '#d97706' : '#92400e'} strokeLinecap="round">
        <ellipse cx={4} cy={-13} rx={11} ry={5.5} />
        <path d="M-4-10V0M0-9V0M9-9V0M13-10V0M-5-15-11-25" fill="none" strokeWidth={2.2} />
        <ellipse cx={-13} cy={-26} rx={5} ry={3.2} />
        <path d="M-10-29C-9-34-12-37-13-39M-10-33-6-37M-12-29C-14-33-18-34-19-37M-15-33-19-31" fill="none" strokeWidth={1.2} />
        <circle cx={-18} cy={-25.5} r={1.7} fill="#ef4444" stroke="none" />
      </g>
    </>
  )
}

const scenes: Record<HolidayTheme, (props: SceneProps) => ReactNode> = {
  sunrise: Sunrise,
  fireworks: Fireworks,
  blossom: Blossom,
  lion: LionDance,
  town: OldTown,
  village: Village,
  rose: Roses,
  national: National,
  gratitude: Gratitude,
  moon: MidAutumn,
  culture: Culture,
  christmas: Christmas,
}

export function HolidayScene({ theme, dark }: SceneProps & { theme: HolidayTheme }) {
  const Scene = scenes[theme]
  return <Scene dark={dark} />
}

// Họa tiết nhỏ bay / treo, theo theme (khung 16 x 16, gốc ở giữa); i để xen kẽ màu
export function HolidayGlyph({ theme, dark, i = 0 }: { theme: HolidayTheme, dark: boolean, i?: number }) {
  const odd = i % 2 === 1
  switch (theme) {
    case 'sunrise':
      return odd ? <Flower r={6} fill="#fdba74" core="#ea580c" /> : (
        <g>
          <circle r={3.6} fill="#fbbf24" />
          {range(8).map((k) => <path key={k} d="M0-5V-7" stroke="#f59e0b" strokeWidth={1.3} strokeLinecap="round" transform={`rotate(${k * 45})`} />)}
        </g>
      )
    case 'fireworks':
      return (
        <g stroke={['#f59e0b', '#ec4899', '#38bdf8'][i % 3]} strokeWidth={1.2} strokeLinecap="round">
          {range(8).map((k) => <path key={k} d="M0-2.500V-6.5" transform={`rotate(${k * 45})`} />)}
        </g>
      )
    case 'blossom':
      return <Flower r={6.5} fill={odd ? '#facc15' : '#fb7185'} core={odd ? '#c2410c' : '#fde047'} />
    case 'lion':
    case 'town':
      return <Lantern s={0.62} fill={theme === 'lion' ? ['#dc2626', '#f59e0b'][i % 2] : ['#ef4444', '#22c55e', '#f59e0b', '#3b82f6'][i % 4]} />
    case 'village':
      return <path d="M-6 5C-6-3 0-7 7-7 7 0 2 6-4 5L-7 8" fill={dark ? '#22c55e' : '#4ade80'} stroke="#15803d" strokeWidth={0.8} strokeLinecap="round" />
    case 'rose':
      return odd ? <Heart s={1.2} /> : <Rose r={5} />
    case 'national':
      return <Star r={7} fill={odd ? '#dc2626' : '#eab308'} />
    case 'gratitude':
      return odd ? <Star r={5} fill="#eab308" /> : <Candle y={8} s={0.8} />
    case 'moon':
      return odd ? <Star r={5} fill="#eab308" /> : <StarLantern r={5.5} y={-2} />
    case 'culture':
      return odd ? <Lotus y={5} s={0.4} /> : <BronzeDrum s={0.26} />
    case 'christmas':
      return <Snowflake r={6.5} stroke={dark ? '#e0f2fe' : '#38bdf8'} />
  }
}
