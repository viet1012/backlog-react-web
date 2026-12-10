// Mở 1 chủ đề trong mục "Explore 8 Topics" từ nơi khác trên trang (Roadmap, …) mà không phải nâng state lên page.
const OPEN_MODULE_EVENT = 'pc-training:open-module'

export function openTrainingModule(moduleId: string) {
  window.dispatchEvent(new CustomEvent<string>(OPEN_MODULE_EVENT, { detail: moduleId }))
}

export function onOpenTrainingModule(handler: (moduleId: string) => void): () => void {
  const listener = (event: Event) => handler((event as CustomEvent<string>).detail)
  window.addEventListener(OPEN_MODULE_EVENT, listener)
  return () => window.removeEventListener(OPEN_MODULE_EVENT, listener)
}

export const trainingModuleAnchorId = (moduleId: string) => `module-${moduleId}`
