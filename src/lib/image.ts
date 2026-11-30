import type { ImagePayload } from '../services/gemini'

const PASS_THROUGH_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
/** 이보다 작은 JPEG · PNG · WebP 는 글자가 흐려지지 않게 그대로 보낸다 */
const MAX_BYTES_AS_IS = 3.5 * 1024 * 1024
/** 긴 스크롤 캡처도 글자를 읽을 수 있게 가로를 기준으로 줄인다 */
const MAX_WIDTH = 1440
const MAX_HEIGHT = 7200

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result)
      resolve(result.slice(result.indexOf(',') + 1))
    }
    reader.onerror = () => reject(reader.error ?? new Error('파일을 읽지 못했어요'))
    reader.readAsDataURL(blob)
  })
}

async function loadImage(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file)
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
    } catch {
      // HTMLImageElement 로 다시 시도
    }
  }
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.decoding = 'async'
  img.src = url
  try {
    await img.decode()
  } catch {
    URL.revokeObjectURL(url)
    throw new Error('이미지를 열 수 없어요. JPG 나 PNG 캡처로 다시 시도해 주세요.')
  }
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) }
}

/** Gemini 에 보낼 이미지: 작으면 그대로, 크면 JPEG 로 줄인다 */
export async function prepareImage(file: File): Promise<ImagePayload> {
  if (PASS_THROUGH_TYPES.has(file.type) && file.size <= MAX_BYTES_AS_IS) {
    return { base64: await blobToBase64(file), mimeType: file.type }
  }
  const image = await loadImage(file)
  try {
    const scale = Math.min(1, MAX_WIDTH / image.width, MAX_HEIGHT / image.height)
    const width = Math.max(1, Math.round(image.width * scale))
    const height = Math.max(1, Math.round(image.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('이미지를 줄이지 못했어요')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(image.source, 0, 0, width, height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88))
    if (!blob) throw new Error('이미지를 줄이지 못했어요')
    return { base64: await blobToBase64(blob), mimeType: 'image/jpeg' }
  } finally {
    image.close()
  }
}
