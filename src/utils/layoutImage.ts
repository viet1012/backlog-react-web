import imageRev from '../data/machineLocator/imageRev.json'

// Ảnh nền layout giữ nguyên tên file khi cập nhật bản vẽ: thêm ?v= để trình duyệt không dùng ảnh cũ
export const layoutImageUrl = (path: string) =>
  `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}?v=${imageRev.rev}`

export const layoutImageFile = (url: string) => url.split('?')[0].split('/').pop() ?? ''
