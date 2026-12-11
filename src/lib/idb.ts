/**
 * Tiny IndexedDB wrapper. Used for two things only:
 *  1. Cache the private profile photograph locally so the launch screen is
 *     instant and works offline. It never leaves the device except to her
 *     own private Supabase bucket.
 *  2. Cache the session hint so we know whether to skip the sign-in screen.
 */

const DB_NAME = 'evora-private'
const DB_VERSION = 1
const PHOTO_STORE = 'launch-photo'
const META_STORE = 'meta'

let opening: Promise<IDBDatabase | null> | null = null

function openDb(): Promise<IDBDatabase | null> {
  if (opening) return opening
  opening = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null)
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(PHOTO_STORE)) db.createObjectStore(PHOTO_STORE)
      if (!db.objectStoreNames.contains(META_STORE)) db.createObjectStore(META_STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => {
      console.warn('[EVORA] private store unavailable', request.error)
      resolve(null)
    }
  })
  return opening
}

async function withStore<T>(
  store: string,
  mode: IDBTransactionMode,
  action: (s: IDBObjectStore) => IDBRequest,
): Promise<T | null> {
  const db = await openDb()
  if (!db) return null
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, mode)
      const request = action(tx.objectStore(store))
      request.onsuccess = () => resolve((request.result as T) ?? null)
      request.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

export interface CachedPhoto {
  blob: Blob
  ownerId: string
  savedAt: number
}

export async function cacheLaunchPhoto(ownerId: string, blob: Blob): Promise<void> {
  await withStore(PHOTO_STORE, 'readwrite', (s) =>
    s.put({ blob, ownerId, savedAt: Date.now() } satisfies CachedPhoto, 'launch'),
  )
}

export async function readCachedLaunchPhoto(
  ownerId: string,
): Promise<{ url: string; savedAt: number } | null> {
  const record = await withStore<CachedPhoto>(PHOTO_STORE, 'readonly', (s) => s.get('launch'))
  if (!record || record.ownerId !== ownerId || !record.blob) return null
  return { url: URL.createObjectURL(record.blob), savedAt: record.savedAt }
}

export async function readCachedLaunchPhotoBlob(ownerId: string): Promise<Blob | null> {
  const record = await withStore<CachedPhoto>(PHOTO_STORE, 'readonly', (s) => s.get('launch'))
  if (!record || record.ownerId !== ownerId) return null
  return record.blob ?? null
}

export async function clearLaunchPhoto(): Promise<void> {
  await withStore(PHOTO_STORE, 'readwrite', (s) => s.delete('launch'))
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await withStore(META_STORE, 'readwrite', (s) => s.put(value, key))
}

export async function getMeta<T>(key: string): Promise<T | null> {
  return withStore<T>(META_STORE, 'readonly', (s) => s.get(key))
}

export async function deleteMeta(key: string): Promise<void> {
  await withStore(META_STORE, 'readwrite', (s) => s.delete(key))
}
