import { layoutImageFile, layoutImageUrl } from '../../../utils/layoutImage'

// Mặt bằng có sẵn. Ảnh nền dùng chung với bản đồ Machine Locator (cùng bản vẽ, cùng số pixel).
export const PRESET_KEYS = ['A', 'B', 'C'] as const

export type PresetKey = (typeof PRESET_KEYS)[number]

interface Preset {
  name: string
  imageUrl: string
  load: () => Promise<{ default: string }>
}

const imageUrl = (file: string) => layoutImageUrl(`assets/machine-locator/${file}`)

export const PRESETS: Record<PresetKey, Preset> = {
  A: {
    name: 'Factory A',
    imageUrl: imageUrl('factory-a-f1.png'),
    load: () => import('../../../data/machineLocator3d/factoryA.json?raw'),
  },
  B: {
    name: 'Factory B',
    imageUrl: imageUrl('factory-b-f1.png'),
    load: () => import('../../../data/machineLocator3d/factoryB.json?raw'),
  },
  C: {
    name: 'Factory C',
    imageUrl: imageUrl('factory-c-f1.png'),
    load: () => import('../../../data/machineLocator3d/factoryC.json?raw'),
  },
}

export const isPresetKey = (key: unknown): key is PresetKey => (PRESET_KEYS as readonly unknown[]).includes(key)

// Layout của Machine Locator vẽ trên đúng ảnh nền của mặt bằng 3D này
export const usesPresetImage = (key: PresetKey, layoutImage: string) =>
  layoutImageFile(layoutImage) === layoutImageFile(PRESETS[key].imageUrl)

// id layout của Machine Locator (factoryA-f1, factory-a-f1) -> mặt bằng 3D tương ứng
export function presetOfLayout(layoutId: string): PresetKey {
  const letter = /^factory-?([abc])\b/i.exec(layoutId)?.[1].toUpperCase()
  return isPresetKey(letter) ? letter : 'B'
}
