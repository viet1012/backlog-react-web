import { detect } from './detect'
import type { Detection } from './project'

export interface DetectRequest {
  rgba: Uint8ClampedArray<ArrayBuffer>
  w: number
  h: number
  // mét / pixel
  k: number
  // khung nhà theo pixel
  frame: number[]
}

export type DetectResponse = { ok: Detection } | { error: string }

self.onmessage = ({ data }: MessageEvent<DetectRequest>) => {
  let response: DetectResponse

  try {
    const { rgba, w, h, k, frame } = data
    const gray = new Uint8Array(w * h)

    for (let i = 0; i < gray.length; i++) {
      const j = i * 4
      gray[i] = rgba[j] * 0.3 + rgba[j + 1] * 0.59 + rgba[j + 2] * 0.11
    }
    response = { ok: detect(gray, w, h, k, frame) }
  } catch (e) {
    response = { error: e instanceof Error ? e.message : String(e) }
  }

  self.postMessage(response)
}
