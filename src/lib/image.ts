/**
 * Client-side image preparation for the private launch portrait.
 * Photographs are re-encoded in the browser before they ever leave the device,
 * which keeps uploads small and strips EXIF metadata (including GPS).
 */

const MAX_DIMENSION = 1400

export interface PreparedImage {
  blob: Blob
  file: File
  width: number
  height: number
  previewUrl: string
}

export async function preparePortrait(file: File): Promise<PreparedImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a photograph (JPEG, PNG or WebP).')
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('That photograph is over 20 MB. Please choose a smaller one.')
  }

  const bitmap = await loadBitmap(file)
  const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height))
  const width = Math.round(bitmap.width * scale)
  const height = Math.round(bitmap.height * scale)

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Your browser could not prepare this photograph.')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, width, height)
  if ('close' in bitmap && typeof bitmap.close === 'function') bitmap.close()

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error('Could not process the image.'))),
      'image/jpeg',
      0.86,
    )
  })

  const outFile = new File([blob], 'evora-portrait.jpg', { type: 'image/jpeg' })
  return {
    blob,
    file: outFile,
    width,
    height,
    previewUrl: URL.createObjectURL(blob),
  }
}

async function loadBitmap(file: File): Promise<ImageBitmap> {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file)
    } catch {
      /* fall through to <img> */
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('That file could not be read as an image.'))
      el.src = url
    })
    return await createImageBitmap(img)
  } finally {
    URL.revokeObjectURL(url)
  }
}
