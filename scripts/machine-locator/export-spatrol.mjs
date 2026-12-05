#!/usr/bin/env node
// =========================================================
// Xuất layout máy cho app S-Patrol (npm run export:spatrol)
//
// BE S-Patrol phục vụ thư mục đích qua GET /api/machine-layout/{file}; app tải
// index.json -> <id>.json -> <id>.png / <id>_overview.png. Định dạng phải khớp
// chính xác đặc tả (không sửa được BE/app).
//
// Nguồn: object `const LAYOUT = {...}` trong public/machine-layout-factory-{a,b,c}.html
// (bản chụp floor từ backlog-be; GET /api/machine-locator cần đăng nhập nên script
// không đọc thẳng API).
//
// Thư mục đích: --out <dir> | SPATROL_LAYOUT_DIR | D:/Viet/Backlog/spatrol/machine-layout
// Ghi đè file cùng tên, không xoá file khác; ghi <tên>.tmp rồi rename đè lên file thật.
// =========================================================

import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { PNG } from 'pngjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const SOURCES = ['a', 'b', 'c'].map((f) => path.join(ROOT, 'public', `machine-layout-factory-${f}.html`))
const DEFAULT_OUT = 'D:/Viet/Backlog/spatrol/machine-layout'
const OVERVIEW_MAX_W = 1800
const ID_RE = /^[A-Za-z0-9_-]+$/

// ---------------------------------------------------------
// CLI
// ---------------------------------------------------------

function outDir() {
  const i = process.argv.indexOf('--out')

  if (i >= 0) {
    const v = process.argv[i + 1]
    if (!v || v.startsWith('--')) throw new Error('Thiếu giá trị cho --out')
    return path.resolve(v)
  }

  return path.resolve(process.env.SPATROL_LAYOUT_DIR || DEFAULT_OUT)
}

// ---------------------------------------------------------
// ĐỌC LAYOUT
// ---------------------------------------------------------

function readLayout(file) {
  const html = fs.readFileSync(file, 'utf8')
  const marker = 'const LAYOUT = '
  const start = html.indexOf(marker)

  if (start < 0) throw new Error(`${path.basename(file)}: không thấy "${marker}"`)

  const end = html.indexOf('};', start)

  if (end < 0) throw new Error(`${path.basename(file)}: không thấy "};" kết thúc LAYOUT`)

  let layout

  try {
    layout = JSON.parse(html.slice(start + marker.length, end + 1))
  } catch (e) {
    throw new Error(`${path.basename(file)}: LAYOUT không phải JSON hợp lệ (${e.message})`)
  }

  const where = `${path.basename(file)} (${layout?.id})`

  if (typeof layout?.id !== 'string' || !ID_RE.test(layout.id)) {
    throw new Error(`${where}: id không hợp lệ, chỉ dùng [A-Za-z0-9_-]`)
  }
  if (typeof layout.name !== 'string' || !layout.name) throw new Error(`${where}: thiếu name`)
  if (!Number.isInteger(layout.version)) throw new Error(`${where}: version phải là số nguyên`)
  if (!Array.isArray(layout.crop) || layout.crop.length !== 4 || !layout.crop.every(Number.isFinite)) {
    throw new Error(`${where}: crop phải là [x, y, w, h]`)
  }
  if (!layout.m || typeof layout.m !== 'object') throw new Error(`${where}: thiếu m`)

  return layout
}

function decodeImage(layout) {
  const m = /^data:image\/png;base64,(.+)$/s.exec(layout.imageUrl || '')

  if (!m) throw new Error(`${layout.id}: imageUrl không phải data:image/png;base64,...`)

  const buf = Buffer.from(m[1], 'base64')

  if (!buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    throw new Error(`${layout.id}: imageUrl giải base64 không ra PNG`)
  }

  return buf
}

// Kích thước từ IHDR (byte 16..23)
function pngSize(buf) {
  if (buf.toString('latin1', 12, 16) !== 'IHDR') throw new Error('PNG thiếu IHDR')
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)]
}

// ---------------------------------------------------------
// OVERVIEW: min-pool grayscale, trộn alpha lên nền trắng
// ---------------------------------------------------------

function buildOverview(pngBuf) {
  // pngjs tự giải palette (PLTE/tRNS), grayscale, 16-bit... ra RGBA 8-bit
  const src = PNG.sync.read(pngBuf)
  const W = src.width
  const H = src.height
  const d = src.data
  const w = Math.min(OVERVIEW_MAX_W, W)
  const h = Math.round(H * w / W)

  // L từng pixel gốc
  const lum = new Uint8Array(W * H)

  for (let i = 0, p = 0; i < lum.length; i++, p += 4) {
    const l = (d[p] + d[p + 1] + d[p + 2]) / 3
    lum[i] = Math.round(255 - d[p + 3] * (255 - l) / 255)
  }

  const cells = (n, N) => {
    const a = new Int32Array(n)
    const b = new Int32Array(n)

    for (let k = 0; k < n; k++) {
      a[k] = Math.floor(k * N / n)
      b[k] = Math.max(a[k] + 1, Math.floor((k + 1) * N / n))
    }

    return [a, b]
  }

  const [x0, x1] = cells(w, W)
  const [y0, y1] = cells(h, H)
  const out = new Uint8Array(w * h)

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = 255

      for (let sy = y0[y]; sy < y1[y] && v > 0; sy++) {
        const row = sy * W

        for (let sx = x0[x]; sx < x1[x]; sx++) {
          const l = lum[row + sx]
          if (l < v) v = l
        }
      }

      out[y * w + x] = v
    }
  }

  return { buf: encodeGray(out, w, h), size: [w, h] }
}

// PNG grayscale 8-bit (color type 0), mỗi dòng chọn filter có tổng |byte| nhỏ nhất
function encodeGray(px, w, h) {
  const raw = Buffer.alloc((w + 1) * h)
  const cand = Array.from({ length: 5 }, () => Buffer.alloc(w))

  for (let y = 0; y < h; y++) {
    const cur = px.subarray(y * w, (y + 1) * w)
    const up = y ? px.subarray((y - 1) * w, y * w) : null
    let best = 0
    let bestSum = Infinity

    for (let f = 0; f < 5; f++) {
      const c = cand[f]
      let sum = 0

      for (let x = 0; x < w; x++) {
        const a = x ? cur[x - 1] : 0
        const b = up ? up[x] : 0
        const cc = up && x ? up[x - 1] : 0
        let pred = 0

        if (f === 1) pred = a
        else if (f === 2) pred = b
        else if (f === 3) pred = (a + b) >> 1
        else if (f === 4) {
          const p = a + b - cc
          const pa = Math.abs(p - a)
          const pb = Math.abs(p - b)
          const pc = Math.abs(p - cc)
          pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : cc
        }

        const v = (cur[x] - pred) & 255
        c[x] = v
        sum += v < 128 ? v : 256 - v
      }

      if (sum < bestSum) {
        bestSum = sum
        best = f
      }
    }

    raw[y * (w + 1)] = best
    cand[best].copy(raw, y * (w + 1) + 1)
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 0 // grayscale
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  const crc = Buffer.alloc(4)
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data])

  len.writeUInt32BE(data.length)
  crc.writeUInt32BE(zlib.crc32(td))

  return Buffer.concat([len, td, crc])
}

// ---------------------------------------------------------
// JSON
// ---------------------------------------------------------

const r2 = (v) => {
  const n = Math.round(v * 100) / 100
  return Object.is(n, -0) ? 0 : n
}

// Làm tròn mọi số trong cấu trúc lồng nhau, giữ nguyên null
function roundDeep(v) {
  if (Array.isArray(v)) return v.map(roundDeep)
  if (typeof v === 'number') return r2(v)
  return v
}

function buildMachines(layout) {
  const out = {}

  for (const [code, raw] of Object.entries(layout.m)) {
    if (!Array.isArray(raw?.b) || !raw.b.length) throw new Error(`${layout.id}: máy ${code} thiếu "b"`)

    // chỉ giữ b, p; bỏ field editor (fit, u, src, r, t...)
    out[code] = {
      b: raw.b.map((box) => roundDeep(box.slice(0, 4))),
      ...(Array.isArray(raw.p) ? { p: roundDeep(raw.p) } : {}),
    }
  }

  return out
}

// ---------------------------------------------------------
// GHI AN TOÀN
// ---------------------------------------------------------

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

function writeAtomic(dir, name, data) {
  if (!/^[A-Za-z0-9_-]+\.(json|png)$/.test(name)) throw new Error(`Tên file không hợp lệ: ${name}`)

  const target = path.join(dir, name)
  const tmp = `${target}.tmp`

  fs.writeFileSync(tmp, data)

  // Windows: rename có thể EPERM/EBUSY khi BE đang đọc file -> thử lại vài lần
  for (let attempt = 0; ; attempt++) {
    try {
      fs.renameSync(tmp, target)
      return
    } catch (e) {
      if (attempt >= 20 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) {
        try { fs.unlinkSync(tmp) } catch { /* bỏ qua */ }
        throw new Error(`Không ghi được ${target}: ${e.message}`)
      }
      sleep(100 * (attempt + 1))
    }
  }
}

// ---------------------------------------------------------
// MAIN
// ---------------------------------------------------------

function main() {
  const dir = outDir()

  fs.mkdirSync(dir, { recursive: true })

  // Đọc + dựng toàn bộ trước khi ghi: lỗi ở layout nào thì không ghi gì
  const built = SOURCES.map((file) => {
    const layout = readLayout(file)
    const image = decodeImage(layout)
    const imageSize = pngSize(image)
    const overview = buildOverview(image)
    const machines = buildMachines(layout)
    const id = layout.id

    const json = {
      id,
      name: layout.name,
      title: layout.drawingTitle ?? layout.name,
      version: layout.version,
      crop: layout.crop,
      image: `${id}.png`,
      imageSize,
      overview: `${id}_overview.png`,
      overviewSize: pngSize(overview.buf),
      m: machines,
    }

    return { layout, image, imageSize, overview, json }
  })

  const ids = new Set()

  for (const { json } of built) {
    if (ids.has(json.id)) throw new Error(`Trùng id layout: ${json.id}`)
    ids.add(json.id)
  }

  for (const { layout, image, imageSize, overview, json } of built) {
    const id = layout.id

    writeAtomic(dir, `${id}.png`, image)
    writeAtomic(dir, `${id}_overview.png`, overview.buf)
    writeAtomic(dir, `${id}.json`, Buffer.from(JSON.stringify(json), 'utf8'))

    console.log(`${id}: ${Object.keys(json.m).length} máy, ảnh ${imageSize[0]}x${imageSize[1]}, v${layout.version}`)
  }

  // index.json ghi sau cùng
  const index = built.map(({ json }) => ({ id: json.id, name: json.name, asset: `${json.id}.json` }))

  writeAtomic(dir, 'index.json', Buffer.from(JSON.stringify(index), 'utf8'))
  console.log(`index.json: ${index.length} layout -> ${dir}`)
}

try {
  main()
} catch (e) {
  console.error(`export:spatrol lỗi: ${e instanceof Error ? e.message : e}`)
  process.exit(1)
}
