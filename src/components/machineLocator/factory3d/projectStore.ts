// Kho dự án 3D trong trình duyệt (IndexedDB): bản đang sửa của Fac A / B / C và các bản vẽ người dùng thêm.
// Chỉ nằm trên máy này; muốn chuyển sang máy khác thì xuất file .xuong.

export interface StoredProject {
  // serializeProject()
  project: Record<string, unknown>
  // ảnh bản vẽ người dùng thêm (Fac A / B / C dùng ảnh có sẵn của app)
  image: Blob | null
}

const DB_NAME = 'machine-locator-3d'
const STORE = 'projects'

let dbPromise: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  }).catch((error: unknown) => {
    // cho phép thử lại ở lần sau
    dbPromise = null
    throw error
  })

  return dbPromise
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await openDb()).transaction(STORE, mode)
  const request = action(tx.objectStore(STORE))

  return new Promise((resolve, reject) => {
    // chờ cả giao dịch xong: hết dung lượng thì lỗi báo ở tx, không phải ở request
    tx.oncomplete = () => resolve(request.result)
    tx.onerror = () => reject(tx.error ?? request.error)
    tx.onabort = () => reject(tx.error)
  })
}

export const loadStoredProject = (key: string) =>
  run<StoredProject | undefined>('readonly', (s) => s.get(key) as IDBRequest<StoredProject | undefined>)

export const saveStoredProject = (key: string, value: StoredProject) =>
  run('readwrite', (s) => s.put(value, key))

export const deleteStoredProject = (key: string) =>
  run('readwrite', (s) => s.delete(key))

export async function listStoredProjects(): Promise<{ key: string, name: string }[]> {
  const keys = await run('readonly', (s) => s.getAllKeys())
  const values = await run<StoredProject[]>('readonly', (s) => s.getAll())

  return keys.map((key, i) => ({ key: String(key), name: String(values[i]?.project?.name ?? key) }))
}
